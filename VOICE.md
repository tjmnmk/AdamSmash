# How the voice was made

All words are spoken by the model Supertonic 3 with its preset voice "Daniel" (M5). Most were typed exactly as they appear in the game. This page lists the exceptions, and explains how to make a new recording that sounds like the others.

For using your own recordings, see [CUSTOMIZE.md](CUSTOMIZE.md). For the license of the model, see [ASSETS.md](ASSETS.md).

## Words written differently

The model misreads some words, so they were typed the way they should sound. The number after `@` is the seed, which means another try at the same text. Without it, the seed is 7.

**Czech** (`public/assets/voice/cs/`)

| Recording | In the game | Typed as | Why |
|---|---|---|---|
| `word-astronaut` | Astronaut | `astro naut` | It had an English accent |
| `word-triangle` | Trojúhelník | `Trouhelník@21` | Sounds closer to everyday speech |
| `word-heart` | Srdce | `Srce` | The "d" is not pronounced |
| `word-sun` | Slunce | `Sluncé` | The last vowel was missing: "slunc" |
| `word-yeti` | Yetti | `Jety` | Written by sound |
| `digit-7` | 7 | `sedum` | Everyday pronunciation of "sedm" |
| `digit-8` | 8 | `osum` | Everyday pronunciation of "osm" |

**English** (`public/assets/voice/en/`)

| Recording | In the game | Typed as | Why |
|---|---|---|---|
| `word-ufo` | UFO | `you F owe@21` | The "O" at the end was too short |
| `word-xylophone` | Xylophone | `zyla phone@5` | The "o" in "phone" was too short |

**Russian** (`public/assets/voice/ru/`)

| Recording | In the game | Typed as | Why |
|---|---|---|---|
| `word-frog` | Лягушка | `Легушка` | The unstressed "я" sounded wrong |
| `word-ufo` | НЛО | `эн-эл-о` | Spelled out letter by letter |
| `word-heart` | Сердце | `Сердце@5` | The last vowel was almost missing |

All other digits are typed as ordinary words: `nula`, `zero`, `ноль` and so on.

## Make a new recording

You need Python with `numpy` and `onnxruntime`, and `ffmpeg`. All three are in Linux distributions, for example as `python-numpy`, `python-onnxruntime` and `ffmpeg` in Arch Linux.

1. Download these files of [Supertonic 3](https://huggingface.co/Supertone/supertonic-3) into one folder, about 400 MB in total: `duration_predictor.onnx`, `text_encoder.onnx`, `vector_estimator.onnx`, `vocoder.onnx`, `tts.json`, `unicode_indexer.json` and the voice `M5.json`.
2. Say the word. The language is its two-letter code, and the name is that of the recording, which `node tools/voices.mjs` lists for all missing words:

   ```sh
   python3 -I tools/say.py MODEL_FOLDER cs recordings word-sun=Sluncé
   ```

3. Listen to `recordings/word-sun.wav`. If it is not right, see the tips below.
4. Convert it to MP3:

   ```sh
   ffmpeg -i recordings/word-sun.wav -map_metadata -1 -ac 1 -b:a 96k public/assets/voice/cs/word-sun.mp3
   ```

5. If the recording is new, add its name to [public/voices.json](public/voices.json). If the word was typed differently, add it to the tables above.
6. Run `node tools/update-sw.mjs`.

The script sets everything else, so that the words match: speed 1.1, 16 steps, silence cut off and the same loudness.

## When a word sounds wrong

- Try other seeds first, for example `word-sun=Slunce@21`. Often only one try is bad.
- Then write the word by its sound, as in the tables above.
- A space inside the word (`astro naut`) separates the syllables and helps with foreign words.
- If the last vowel is missing, make it long (`Sluncé`) or try another seed.
- Always write digits as words.
- Listen to several versions and compare them. It is best to ask someone who speaks the language.

## Version of the model

With these files, the script makes the same recordings as those in the game. A newer version of the model may need other spellings and seeds.

| File | SHA-256 |
|---|---|
| `duration_predictor.onnx` | `c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db` |
| `text_encoder.onnx` | `c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff` |
| `vector_estimator.onnx` | `883ac868ea0275ef0e991524dc64f16b3c0376efd7c320af6b53f5b780d7c61c` |
| `vocoder.onnx` | `085de76dd8e8d5836d6ca66826601f615939218f90e519f70ee8a36ed2a4c4ba` |
| `tts.json` | `42078d3aef1cd43ab43021f3c54f47d2d75ceb4e75f627f118890128b06a0d09` |
| `unicode_indexer.json` | `9bf7346e43883a81f8645c81224f786d43c5b57f3641f6e7671a7d6c493cb24f` |
| `M5.json` | `dd22b92740314321f8ae11c5e87f8dd60d060f15dd3a632b5adf77f471f77af2` |
