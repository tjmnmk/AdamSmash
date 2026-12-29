# Make your own version

You can run your own AdamSmash with your own words, pictures and photographs. Almost everything is in one file, [public/game.json](public/game.json). You do not need to program.

## 1. Copy the game

The source code is at <https://github.com/tjmnmk/AdamSmash>. There is nothing to install or build. Choose one of these ways:

**On GitHub, for free:**

1. Fork the repository.
2. In your fork, open **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Open the **Actions** tab and allow workflows to run.
4. Edit the files directly on the GitHub website. After each change on the `main` branch, GitHub checks the game and publishes it at `https://YOUR-NAME.github.io/AdamSmash/` within a few minutes. If a check fails, nothing is published and the **Actions** tab says why.

**On your own web server:** download the repository and upload the folder `public/`, which is the whole website. The server must use HTTPS.

To try it on your computer, run `python3 -m http.server --directory public 8000` and open <http://localhost:8000>. After a change, reload the page with Ctrl+Shift+R (Cmd+Shift+R on a Mac). An ordinary reload may mix new files with old ones that the browser remembers.

## 2. Edit `public/game.json`

| Setting | Meaning |
|---|---|
| `title` | Name of the game on the start screen |
| `sourceUrl` | Link to the source code at the bottom of the start screen. Change it to your fork if you changed the code; `""` hides the link. |
| `newInstanceUrl` | GitHub page where people ask to be listed under *Other instances*. Keep it to send them to the original game; `""` hides the link. |
| `pictureFolder` | Default folder in `public/assets/pictures/` |
| `words` | Pictures and names for each letter in each language, see *Add or remove a language* |
| `shapes` | What keys such as Enter or the space bar show, in each language |
| `textInside` | Round pictures with free space in the lower half, so that the letter fits inside |
| `reactions` | What a picture does when it is tapped: `laugh`, `jump`, `spin` or `fly`. Pictures that are not listed laugh. |
| `guests` | Hidden guests: the word to type, and the picture that flies across the screen. Only the letters `a` to `z`. `{}` turns them off. |
| `emptyLetterPicture` | Picture for letters without any word |
| `sleepPicture` | Picture shown when the timer runs out |
| `voiceCredit` | Who made the recordings of the voice, shown among the credits: `credit`, `license` and `source` |
| `music` | Background music, see below |
| `photos` | Background photographs, see below |

For example, this makes the letter K show a cat or a cow:

```json
"K": { "mine/cat.png": "Kočka", "mine/cow": "Kráva" }
```

If you make a mistake, the start screen says what is wrong and where.

## 3. Add or remove a language

Add its words and shapes to `game.json`, and the language appears on the start screen by itself. For example, German:

```json
"words": {
  "de": {
    "A": { "apple": "Apfel", "astronaut": "Astronaut" },
    "B": { "balloon": "Ballon" }
  }
},
"shapes": {
  "de": { "circle": "Kreis", "star": "Stern" }
}
```

- Put `"de"` next to the languages that are already there, inside the same `words` and `shapes`, and separate them with commas.
- `de` is the [code of the language](https://en.wikipedia.org/wiki/List_of_ISO_639_language_codes), two or three small letters. The browser knows the name that belongs to it.
- List all letters of the language, best with at least one word each. `"Q": {}` is a letter without a word. Give every language the same shapes.
- In one language, a picture must always have the same name, because it has only one recording.

These steps are optional:

- **Texts of the start screen:** copy `public/i18n/en.json` to `public/i18n/de.json` and translate the texts on the right. Until then they are in English.
- **Names of the photographs:** add `"de": "..."` to each `name` in `photos`.
- **Voice:** see below. Without recordings, the language is silent and the voice setting is hidden.

To remove a language, delete it from both `words` and `shapes`.

## 4. Add pictures

1. Make a new folder, for example `public/assets/pictures/mine/`.
2. Put square pictures with a transparent background in it. SVG is best; PNG, WebP and JPG also work, ideally 512 × 512 pixels. Use only letters without accents, digits, `-` and `_` in file names.
3. Refer to them in `game.json`:
   - `mine/cow` means `mine/cow.svg`,
   - `mine/cat.png` means exactly that file,
   - `cow` means `cow.svg` in the `pictureFolder`.

Keep `star.svg` in your `pictureFolder`: it is used to count the digits.

## 5. Add photographs

Put them in a new folder in `public/assets/backgrounds/` and add each one to `photos`:

```json
{
  "file": "mine/garden.jpg",
  "focus": "50% 50%",
  "name": { "cs": "Naše zahrada", "en": "Our garden" },
  "credit": "Jana Nováková",
  "license": "CC BY 4.0",
  "source": "https://example.org/garden"
}
```

- `name` can miss some languages. The English name is then shown, or any other one.
- `focus` is the part to keep visible on narrow screens: from the left and from the top.
- `source` can be left out for your own photographs.
- About 2000 pixels wide and under 1 MB is enough. Every visitor downloads all of them for offline play.

## 6. Voice

The names are spoken aloud by a computer voice. Each recording belongs to a picture, not to the name written in `game.json`:

- New pictures without a recording are simply silent.
- If you only **change the name** of a picture, the voice still says the old one. Replace the recording, or remove it as described below.
- To add a recording, save it as an MP3 in the folder of the language, such as `public/assets/voice/en/`, and add its name without `.mp3` to the same language in [public/voices.json](public/voices.json). `cow` needs `word-cow.mp3`, `mine/cat.png` needs `word-mine-cat.mp3`, and the digit 5 needs `digit-5.mp3`.
- To remove a recording, delete both the file and its line in `voices.json`.
- If you record all the words yourself, remove "computer voice" from the text `voice` in all files in `public/i18n/`, and change `voiceCredit` in `game.json`. Otherwise keep both, because the license of the original recordings requires it.

`node tools/voices.mjs` lists the recordings that are missing. [VOICE.md](VOICE.md) explains how to make new ones with the same computer voice.

## 7. Music

Put MP3 files in a new folder in `public/assets/music/` and add each one to `music`:

```json
"music": [
  {
    "file": "mine/lullaby.mp3",
    "name": { "cs": "Ukolébavka", "en": "Lullaby" },
    "credit": "Jana Nováková",
    "license": "CC BY 4.0",
    "source": "https://example.org/lullaby",
    "default": true
  }
]
```

- The music with `"default": true` plays until the parents choose something else on the start screen. If none has it, music is off at first.
- `"music": []` removes the music and its setting. Delete the files too.
- `credit`, `license` and `source` can be left out for your own music. Without `credit`, it is not listed among the credits.
- Choose something quiet and calm. It plays more quietly than the voice, again and again from the beginning. A minute or two is enough, because every visitor downloads all of it for offline play.
- The notes played for keys and taps fit best with music in C major or A minor.

[tools/music.py](tools/music.py) made the original music. It needs Python with numpy, and ffmpeg.

## 8. Licenses

- Use only pictures, photographs and music that you are allowed to publish, and do not remove the credits of those you keep.
- Write down where each downloaded file comes from in [ASSETS.md](ASSETS.md).
- Think twice before publishing photographs of children: anyone can open the website.

## 9. Before you publish

1. The name and the icon on the home screen are in `public/manifest.webmanifest` and `public/icons/`.
2. Only on your own web server: run `node tools/update-sw.mjs` after **every** change in `public/` (it needs [Node.js](https://nodejs.org)). It updates the list of files for offline play. Without it, people who have already visited the game keep the old version. GitHub does this for you.
3. To check your changes on your computer, `node --test tests/unit/*.test.mjs` checks that every picture exists, every word starts with its letter and all photographs and music are credited.

## 10. Get listed

To have your version listed in the original game under *Other instances*, [open an issue on GitHub](https://github.com/tjmnmk/AdamSmash/issues/new) with:

- the address, which must start with `https://`,
- the themes, for example space, animals or trains,
- a short note, if you want one.

The administrator looks at each version before adding it, because small children play the game.
