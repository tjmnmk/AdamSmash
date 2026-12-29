# Make your own version

You can run your own AdamSmash with your own words, pictures and photographs. Almost everything is in one file, [public/game.json](public/game.json). You do not need to program.

## 1. Copy the game

The source code is at <https://github.com/tjmnmk/AdamSmash>. Fork the repository there, or download it. The folder `public/` is the whole website: put it on any web server that uses HTTPS. There is nothing to install or build.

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

## 5. Licenses

- Use only pictures and photographs that you are allowed to publish, and do not remove the credits of those you keep.
- Write down where each downloaded file comes from in [ASSETS.md](ASSETS.md).
- Think twice before publishing photographs of children: anyone can open the website.

## 6. Before you publish

1. The name and the icon on the home screen are in `public/manifest.webmanifest` and `public/icons/`.
2. Run `node tools/update-sw.mjs` after **every** change in `public/`. It updates the list of files for offline play. Without it, people who have already visited the game keep the old version.
3. If you have Node.js, `node --test tests/unit/*.test.mjs` checks that every picture exists, every word starts with its letter and every photograph is credited.

## 7. Get listed

To have your version listed in the original game under *Other instances*, [open an issue on GitHub](https://github.com/tjmnmk/AdamSmash/issues/new) with:

- the address, which must start with `https://`,
- the themes, for example space, animals or trains,
- a short note, if you want one.

The administrator looks at each version before adding it, because small children play the game.
