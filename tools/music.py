"""Makes the background music: a music box over soft long chords.

python3 -I tools/music.py OUTPUT_FOLDER

It needs numpy and ffmpeg. Everything is in C major, because the notes that the game
plays for keys and taps are from the C pentatonic scale and so always fit in. Each piece
begins and ends in silence, so it can be repeated without an audible seam.
"""
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import numpy as np

RATE = 44100
STEPS = {"C": 0, "D": 2, "E": 4, "F": 5, "G": 7, "A": 9, "B": 11}
CHORDS = {
    "C": "C3 G3 E4",
    "Cadd9": "C3 G3 D4 E4",
    "Am7": "A2 E3 G3 C4",
    "F": "F2 C3 A3",
    "Fmaj9": "F2 C3 A3 E4 G4",
    "G": "G2 D3 B3",
    "Gsus": "G2 D3 A3 C4",
    "Em7": "E3 G3 B3 D4",
}


def frequency(note):
    """The pitch of a note such as "A4", which is 440 Hz."""
    semitones = STEPS[note[0]] - 9 + 12 * (int(note[1]) - 4)
    return 440 * 2 ** (semitones / 12)


class Piece:
    def __init__(self, seconds):
        self.samples = np.zeros(int(seconds * RATE))

    def add(self, start, sound):
        first = int(start * RATE)
        part = self.samples[first : first + len(sound)]
        part += sound[: len(part)]

    def bell(self, start, note, loudness=1.0):
        """A tooth of a music box: high partials fade sooner than low ones."""
        pitch = frequency(note)
        time = np.arange(int(4 * RATE)) / RATE
        last = 1.3 * (523 / pitch) ** 0.4
        sound = sum(
            level * np.sin(2 * np.pi * pitch * ratio * time) * np.exp(-time / (last * length))
            for ratio, level, length in ((1, 1, 1), (2, 0.22, 0.5), (3, 0.07, 0.3), (5.4, 0.03, 0.08))
        )
        attack = np.minimum(1, time / 0.006)
        ending = np.minimum(1, (time[-1] - time) / 0.2)
        self.add(start, 0.3 * loudness * sound * attack * ending)

    def chord(self, start, seconds, name, loudness=1.0):
        """Swells and fades, and overlaps with the next chord. Starts a little early."""
        swell = min(1.5, seconds * 0.3)
        start = max(0, start - swell / 2)
        total = seconds + swell
        time = np.arange(int(total * RATE)) / RATE
        shape = np.minimum(1, time / swell) * np.minimum(1, (total - time) / swell)
        shape = np.sin(shape * np.pi / 2) ** 2
        for note in CHORDS[name].split():
            pitch = frequency(note)
            # Two slightly different voices sound warmer than one.
            for detune in (0.9985, 1.0015):
                wave = 2 * np.pi * pitch * detune * time
                self.add(start, 0.035 * loudness * shape * (np.sin(wave) + 0.25 * np.sin(2 * wave)))

    def finish(self):
        """Adds the echo of a large room and sets the same loudness for all pieces."""
        random = np.random.default_rng(1)
        time = np.arange(int(2.5 * RATE)) / RATE
        room = random.standard_normal(len(time)) * np.exp(-time / 0.6)
        room = np.convolve(room, np.ones(12) / 12, "same")  # a room dulls high tones
        room /= np.sqrt(np.sum(room**2))
        size = 2 ** int(np.ceil(np.log2(len(self.samples) + len(room))))  # fast to compute
        echo = np.fft.irfft(np.fft.rfft(self.samples, size) * np.fft.rfft(room, size), size)
        sound = self.samples + 0.35 * echo[: len(self.samples)]
        fade = np.minimum(1, np.arange(len(sound))[::-1] / (2 * RATE))
        sound *= fade
        sound *= 0.1 / np.sqrt(np.mean(sound**2))
        assert np.abs(sound).max() < 0.95, "too loud"
        return sound


def melody(piece, start, beat, notes, loudness):
    """Plays "C5 1" pairs of a note and its length in beats; returns the end."""
    for item in notes.split(","):
        note, beats = item.split()
        piece.bell(start, note, loudness)
        start += float(beats) * beat
    return start


def among_the_stars():
    """No melody, only chords and scattered bells, so that it does not compete with the game."""
    random = np.random.default_rng(12)
    chords = "Cadd9 Am7 Fmaj9 Gsus Cadd9 Em7 Fmaj9 Gsus Am7 Fmaj9 Gsus Cadd9".split()
    length = 7
    piece = Piece(len(chords) * length + 5)
    scale = "C5 D5 E5 G5 A5 C6 D6 E6".split()
    place = 3
    for index, name in enumerate(chords):
        piece.chord(index * length, length, name, 1.3)
        for beat in sorted(random.choice(8, 4, replace=False)):
            # Small steps make the scattered bells sound like a tune.
            place = int(np.clip(place + random.integers(-2, 3), 0, len(scale) - 1))
            piece.bell(index * length + 0.6 + beat * length / 8, scale[place], random.uniform(0.3, 0.6))
    return piece


def twinkle():
    beat = 0.75
    first = "C5 1,C5 1,G5 1,G5 1,A5 1,A5 1,G5 2,F5 1,F5 1,E5 1,E5 1,D5 1,D5 1,C5 2"
    middle = "G5 1,G5 1,F5 1,F5 1,E5 1,E5 1,D5 2"
    tune = ",".join((first, middle, middle, first))
    outer = "C C F C F C G C"
    chords = f"{outer} C F C G C F C G {outer}".split()
    piece = Piece(2 * 48 * beat + 5)
    for verse in range(2):
        start = 0.5 + verse * 48 * beat
        melody(piece, start, beat, tune, loudness=0.8)
        for index, name in enumerate(chords):
            piece.chord(start + index * 2 * beat, 2 * beat, name)
            if verse == 1:  # The second verse has a few quiet bells between the notes.
                for step, note in enumerate(CHORDS[name].split()[1:]):
                    piece.bell(start + (index * 2 + 0.5 + step) * beat, f"{note[0]}5", 0.25)
    return piece


def brahms():
    beat = 0.85
    tune = (
        "E5 .5,E5 .5,G5 1.5,E5 .5,E5 1,G5 2,E5 .5,G5 .5,C6 1,B5 1.5,A5 .5,A5 1,G5 1,"
        "D5 .5,E5 .5,F5 1,D5 1,D5 .5,E5 .5,F5 2,D5 .5,F5 .5,B5 .5,A5 .5,G5 1,B5 1,C6 2,"
        "C5 .5,C5 .5,C6 2,A5 .5,F5 .5,G5 2,E5 .5,C5 .5,F5 1,G5 1,A5 1,G5 2,"
        "C5 .5,C5 .5,C6 2,A5 .5,F5 .5,G5 2,E5 .5,C5 .5,F5 1,E5 1,D5 1,C5 2"
    )
    chords = "C C C C G G G C F C G C F C G C".split()
    verse_length = 48 * beat
    piece = Piece(2 * verse_length + beat + 5)
    for verse in range(2):
        start = 0.5 + verse * verse_length
        end = melody(piece, start, beat, tune, loudness=0.8)
        assert abs(end - start - verse_length) < 0.01, "the verse has a wrong length"
        for index, name in enumerate(chords):
            bar = start + beat + index * 3 * beat
            piece.chord(bar, 3 * beat, name)
            low, *others = CHORDS[name].split()
            piece.bell(bar, f"{low[0]}4", 0.3)
            for step in (1, 2):
                piece.bell(bar + step * beat, f"{others[step % len(others)][0]}4", 0.2)
    return piece


def save(compose, file):
    samples = (compose().finish() * 32767).astype("<i2")
    raw = f"-f s16le -ar {RATE} -ac 1 -i pipe:0"
    mp3 = "-codec:a libmp3lame -b:a 64k -map_metadata -1 -bitexact"
    subprocess.run(
        ["ffmpeg", "-v", "error", "-y", *raw.split(), *mp3.split(), str(file)],
        input=samples.tobytes(),
        check=True,
    )
    return f"{file}: {len(samples) / RATE:.0f} s, {file.stat().st_size // 1024} kB"


if __name__ == "__main__":
    output = Path(sys.argv[1])
    output.mkdir(parents=True, exist_ok=True)
    pieces = {"among-the-stars": among_the_stars, "twinkle": twinkle, "brahms-lullaby": brahms}
    files = [output / f"{name}.mp3" for name in pieces]
    with ThreadPoolExecutor() as pool:
        print(*pool.map(save, pieces.values(), files), sep="\n")
