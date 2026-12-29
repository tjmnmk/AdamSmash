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

To try it on your computer, run `python3 -m http.server --directory public 8000` and open <http://localhost:8000>.

## 2. Edit `public/game.json`

| Setting | Meaning |
|---|---|
| `title` | Name of the game on the start screen |
| `sourceUrl` | Link to the source code at the bottom of the start screen. Change it to your fork if you changed the code; `""` hides the link. |
| `newInstanceUrl` | GitHub page where people ask to be listed under *Other instances*. Keep it to send them to the original game; `""` hides the link. |
| `pictureFolder` | Default folder in `public/assets/pictures/` |
| `words` | Pictures and names for each letter, in Czech (`cs`) and English (`en`) |
| `shapes` | What keys such as Enter or the space bar show |
| `textInside` | Round pictures with free space in the lower half, so that the letter fits inside |
| `reactions` | What a picture does when it is tapped: `laugh`, `jump`, `spin` or `fly`. Pictures that are not listed laugh. |
| `guests` | Hidden guests: the word to type, and the picture that flies across the screen. Only the letters `a` to `z`. `{}` turns them off. |
| `emptyLetterPicture` | Picture for letters without any word |
| `sleepPicture` | Picture shown when the timer runs out |
| `photos` | Background photographs, see below |

For example, this makes the letter K show a cat or a cow:

```json
"K": { "mine/cat.png": "Kočka", "mine/cow": "Kráva" }
```

If you make a mistake, the start screen says what is wrong and where.

## 3. Add pictures

1. Make a new folder, for example `public/assets/pictures/mine/`.
2. Put square pictures with a transparent background in it. SVG is best; PNG, WebP and JPG also work, ideally 512 × 512 pixels. Use only letters without accents, digits, `-` and `_` in file names.
3. Refer to them in `game.json`:
   - `mine/cow` means `mine/cow.svg`,
   - `mine/cat.png` means exactly that file,
   - `cow` means `cow.svg` in the `pictureFolder`.

Keep `star.svg` in your `pictureFolder`: it is used to count the digits.

## 4. Add photographs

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

- `focus` is the part to keep visible on narrow screens: from the left and from the top.
- `source` can be left out for your own photographs.
- About 2000 pixels wide and under 1 MB is enough. Every visitor downloads all of them for offline play.

## 5. Voice

The names are spoken aloud by a computer voice. Each recording belongs to a picture, not to the name written in `game.json`:

- New pictures without a recording are simply silent.
- If you only **change the name** of a picture, the voice still says the old one. Replace the recording, or remove it as described below.
- To add a recording, save it as an MP3 in `public/assets/voice/cs/` (or `en/`) and add its name without `.mp3` to [public/voices.json](public/voices.json). `cow` needs `word-cow.mp3`, `mine/cat.png` needs `word-mine-cat.mp3`, and the digit 5 needs `digit-5.mp3`.
- To remove a recording, delete both the file and its line in `voices.json`.
- If you record all the words yourself, remove "computer voice" from the text `voice` in `public/i18n/cs.json` and `en.json`. Otherwise keep it, because the license of the original recordings requires it.

`node tools/voices.mjs` lists the recordings that are missing.

## 6. Licenses

- Use only pictures and photographs that you are allowed to publish, and do not remove the credits of those you keep.
- Write down where each downloaded file comes from in [ASSETS.md](ASSETS.md).
- Think twice before publishing photographs of children: anyone can open the website.

## 7. Before you publish

1. The name and the icon on the home screen are in `public/manifest.webmanifest` and `public/icons/`.
2. Only on your own web server: run `node tools/update-sw.mjs` after **every** change in `public/` (it needs [Node.js](https://nodejs.org)). It updates the list of files for offline play. Without it, people who have already visited the game keep the old version. GitHub does this for you.
3. To check your changes on your computer, `node --test tests/unit/*.test.mjs` checks that every picture exists, every word starts with its letter and every photograph is credited.

## 8. Get listed

To have your version listed in the original game under *Other instances*, [open an issue on GitHub](https://github.com/tjmnmk/AdamSmash/issues/new) with:

- the address, which must start with `https://`,
- the themes, for example space, animals or trains,
- a short note, if you want one.

The administrator looks at each version before adding it, because small children play the game.
