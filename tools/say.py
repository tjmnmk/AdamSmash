"""Says words with the speech model Supertonic 3, see VOICE.md.

python3 -I tools/say.py MODEL_FOLDER LANGUAGE OUTPUT_FOLDER name=text [name=text@SEED ...]

The same text and seed always give the same recording; another seed is another try.
"""
import json
import sys
import unicodedata
import wave
from pathlib import Path

import numpy as np
import onnxruntime

VOICE = "M5.json"  # the preset voice "Daniel"
SPEED = 1.1  # the default of the model is 1.05
STEPS = 16  # more steps sound cleaner and take longer
SEED = 7

folder, lang, output, *words = sys.argv[1:]
folder, output = Path(folder), Path(output)
config = json.loads((folder / "tts.json").read_text(encoding="utf-8"))
indexer = json.loads((folder / "unicode_indexer.json").read_text(encoding="utf-8"))
style = json.loads((folder / VOICE).read_text(encoding="utf-8"))
RATE = config["ae"]["sample_rate"]
CHUNK = config["ae"]["base_chunk_size"] * config["ttl"]["chunk_compress_factor"]
CHANNELS = config["ttl"]["latent_dim"] * config["ttl"]["chunk_compress_factor"]

options = onnxruntime.SessionOptions()
options.intra_op_num_threads = 4
duration, encoder, estimator, vocoder = (
    onnxruntime.InferenceSession(
        str(folder / f"{name}.onnx"), options, providers=["CPUExecutionProvider"]
    )
    for name in ("duration_predictor", "text_encoder", "vector_estimator", "vocoder")
)


def load_style(name):
    return np.array(style[name]["data"], dtype=np.float32).reshape(style[name]["dims"])


STYLE, TIMING = load_style("style_ttl"), load_style("style_dp")


def synthesize(text, seed):
    marks = f"<{lang}>{unicodedata.normalize('NFKD', text)}.</{lang}>"
    ids = np.array([[indexer[ord(mark)] for mark in marks]], dtype=np.int64)
    if (ids < 0).any():
        print(f"  {text}: the model does not know some letters")
    mask = np.ones((1, 1, ids.shape[1]), dtype=np.float32)
    seconds = duration.run(None, {"text_ids": ids, "style_dp": TIMING, "text_mask": mask})[0]
    samples = int(seconds.reshape(-1)[0] / SPEED * RATE)
    size = -(-samples // CHUNK)
    embedding = encoder.run(None, {"text_ids": ids, "style_ttl": STYLE, "text_mask": mask})[0]
    noise = np.random.default_rng(seed).standard_normal((1, CHANNELS, size))
    latent = noise.astype(np.float32)
    for step in range(STEPS):
        latent = estimator.run(None, {
            "noisy_latent": latent,
            "text_emb": embedding,
            "style_ttl": STYLE,
            "text_mask": mask,
            "latent_mask": np.ones((1, 1, size), dtype=np.float32),
            "current_step": np.array([step], dtype=np.float32),
            "total_step": np.array([STEPS], dtype=np.float32),
        })[0]
    return vocoder.run(None, {"latent": latent})[0].reshape(-1)[:samples]


def tidy(audio):
    """Cuts the silence off, softens both ends and makes all words equally loud."""
    size = RATE // 100
    level = np.sqrt(np.convolve(audio**2, np.ones(size) / size, "same"))
    loud = np.flatnonzero(level > level.max() * 0.02)
    start = max(0, loud[0] - RATE // 25)
    end = min(len(audio), loud[-1] + RATE // 12)
    audio, level = audio[start:end].copy(), level[start:end]
    voiced = audio[level > level.max() * 0.2]
    audio *= min(0.14 / np.sqrt(np.mean(voiced**2)), 0.95 / np.abs(audio).max())
    fade = np.linspace(0, 1, RATE // 100)
    audio[: len(fade)] *= fade
    audio[-len(fade) :] *= fade[::-1]
    return audio


output.mkdir(parents=True, exist_ok=True)
for word in words:
    name, text = word.split("=", 1)
    text, _, seed = text.partition("@")
    audio = tidy(synthesize(text, int(seed or SEED)))
    with wave.open(str(output / f"{name}.wav"), "wb") as file:
        file.setnchannels(1)
        file.setsampwidth(2)
        file.setframerate(RATE)
        file.writeframes((audio * 32767).astype("<i2").tobytes())
    print(f"{name:20} {len(audio) / RATE:.2f} s  {text}")
