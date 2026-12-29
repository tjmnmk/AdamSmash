# AdamSmash – Specification (draft)

A browser game for babies and toddlers aged 0–3, played together with a parent and inspired by Baby Smash: the child bangs on the keyboard or the screen, and the game responds to every press with a picture and a sound.

## 1. Scope

**Version 1 includes:**
- a game that runs in the browser on desktop, tablet and mobile,
- the option to install the website to the home screen through a web manifest,
- offline play after the first complete load,
- Czech, English and Russian, with an easy way to add more languages.

**Version 1 does not include:**
- a native mobile app or app store releases,
- a desktop version (Electron), which may come later,
- a backend, user accounts, ads or analytics.

## 2. Game behaviour

### Designed for ages 0–3
- No goals, scores, failure or reading required: every input is a success.
- Objects are large, simple and high-contrast, with only a few on screen at once.
- Animations are slow and smooth, and sounds are soft, with no sudden loud effects.
- Without input, the scene stays calm and does not try to attract attention.

### Start screen
- A **Play** button that enables sound and enters fullscreen where the device supports it.
- An **Install as an app** button, shown only where it can help. In Chrome, Edge and other Chromium browsers it opens the browser's installation dialog. On iPhone and iPad and in Firefox, where websites cannot do that, a small window with an OK button explains how to install the game, or which browser to use instead. It is hidden in the installed game.
- A tip to play in Chrome or Edge, because they catch more keyboard shortcuts. It is shown only on a computer, in browsers without the Keyboard Lock API, such as Firefox. The game works there too.
- Settings: language, volume, voice, background music, night mode and timer. They are remembered on the device.
- An **Other instances** box (see below).
- A link to the source code on GitHub at the very bottom.

### Other instances
AdamSmash can be hosted by other people, for example with different themes. The start screen lists the known instances in a box below the Play button.

Each instance shows:

| Field | Required | Content |
|---|---|---|
| `url` | Yes | Address of the instance, `https://` only |
| `themes` | Yes | List of themes, for example space, chess, parrots |
| `note` | No | Note from the person who runs the instance |
| `adminNote` | No | Note from the AdamSmash administrator, visibly labelled as such |

- The list is stored in `instances.json` in the repository. Only the administrator edits it; there is no form or backend.
- `themes`, `note` and `adminNote` can be given in several languages. If a translation is missing, the English text is shown, or any other available one.
- All values are displayed as plain text, never as HTML.
- Links open in a new tab with `rel="noopener noreferrer"`.
- To have an instance added, its owner opens an issue on GitHub. A link below the list opens a new issue whose title and text are pre-filled in the current language, with fields for the URL, themes and note. It needs a GitHub account.
- The administrator checks each instance before adding it, because the page is meant for small children.
- The box is collapsed by default, so a child is less likely to tap a link. If the list is empty, a short text says so.

### Response to input

| Input | Response |
|---|---|
| Letter key | Picture of something starting with that letter, with the letter and its name (see *Letters and words*) |
| Digit key | Digit with that many stars below it |
| Any other key | Random shape with its name |
| Tap or click on an empty place | Random letter picture, shape or digit at the touched position |
| Tap or click on a picture | The picture reacts (see *Reactions to a tap*) |
| Press on a picture and move | The picture moves with the finger or the mouse |
| Finger drag, or mouse movement with or without a button pressed | White and golden trail, like the tail of a comet |

- The character actually typed (`event.key`) decides the response, so `ě š č ř ž ý á í é` work on a Czech keyboard.
- On a keyboard with another alphabet, for example a Czech one while the game is in Russian, every letter key stands for some letter of the chosen language, always the same one.
- Holding a key down reacts again at most four times per second.
- Multiple simultaneous touches are supported.
- Objects disappear after 5 seconds, and at most 8 are on screen. An object that a new one would cover fades out early.
- The voice says what appears, if it is turned on (see *Sound*).

### Reactions to a tap
- Each picture has one of four reactions: it **laughs** (wiggles), **jumps**, **spins** or **flies away** upwards. Earth laughs, the frog jumps, Saturn spins, the rocket flies away. Pictures without a set reaction, and digits, laugh.
- Reactions have no sounds of their own, because those were distracting. A tap plays the same quiet note as a key, and the voice says the name or the digit again.
- Each picture reacts only once. The next tap on it brings a new picture, as on an empty place, and the old one fades out. Until then, it stays for at least 2.5 seconds after reacting, unless it flew away.
- A pressed picture can be moved, also after it has reacted and several at once with more fingers. It never leaves the screen and does not disappear while it is held. Pictures that fly away wait until they are let go. The new picture after a second tap appears when the finger is lifted, because only then it is clear that it was not a move.
- With reduced motion enabled, the picture only fades slightly and back, or fades out instead of flying away.

### Night mode
Optional and off by default. The photographs and pictures are darker, sounds are quieter, deeper and softer, pictures appear slowly and stay for 8 seconds, at most 4 are on screen, and there are no sparks.

### Timer
Optional and off by default; the choices are 5, 10, 15, 20 and 30 minutes.

- During the last minute the game gradually gets darker and quieter, and slows down as in night mode.
- When the time is up, the pictures leave, a short lullaby plays once and a sleeping moon stays on the screen.
- While the game sleeps, keys and taps only make a faint, silent glimmer, and the photographs do not change.
- The remaining time is shown in small type next to the exit button, for the parents. It is in whole minutes, so that nothing keeps changing on the screen; the last minute is shown as 1. It is not shown when the timer is off or the game sleeps.
- The next game starts awake, with the full time again.

### Screen
The screen does not turn off during play, where the browser supports the Screen Wake Lock API. Once the timer runs out or the game is exited, the device may turn it off as usual.

### Letters and words
Pressing a letter makes a picture pop up whose name starts with that letter in the current language. For example, `Z` shows Earth labelled "Země" in Czech, and `E` shows Earth labelled "Earth" in English.

- The large letter is the dominant text, with the full name in smaller type below it.
- Both are drawn inside the picture when they fit legibly; otherwise the name goes directly below the picture.
- The voice says only the name ("Země"), not the letter, to keep up with fast pressing.
- When a letter has several words, one is picked at random.
- Space is the main theme, joined by chess pieces and two parrots: a kakariki and a budgie. Letters without any of these use another animal or object. Everything floats in space.
- Chess pieces are drawn as large, friendly figures. The parrots are recognisable by species: a green kakariki with a red forehead, and a green and yellow budgie with barred wings.
- An accented letter that the language does not list, such as `Ä` in Czech, uses the word of its base letter (`Ä` → `A`), but the typed letter is displayed.
- Letters with no word (Czech `Q`, `W` and the accented letters except `Č`, `Ř`, `Š`, `Ú`, `Ž`, Russian `Ъ`, `Ы`, `Ь`) appear on a plain planet, and the voice says nothing. Taps never show them.

**Word list (proposal):**

| Letter | Czech | English |
|---|---|---|
| A | Astronaut, Andulka | Astronaut |
| B | Balón | Balloon, Budgie, Bishop |
| C | Citron | Comet |
| Č | Čáp | – |
| D | Družice, Dáma | Dog |
| E | Europa (moon of Jupiter) | Earth |
| F | Fotoaparát | Fish |
| G | Galaxie | Galaxy |
| H | Hvězda | Heart |
| I | Iglú | Ice cream |
| J | Jupiter | Jupiter |
| K | Kometa, Kakariki, Král, Koník | Kite, Kakariki, King, Knight |
| L | Lev | Lion |
| M | Mars, Měsíc | Mars, Moon |
| N | Neptun | Neptune |
| O | Opice | Owl |
| P | Pluto, Planeta, Pěšák | Pluto, Planet, Pawn |
| Q | – | Queen (chess) |
| R | Raketa | Rocket, Rook |
| Ř | Ředkvička | – |
| S | Slunce, Saturn, Střelec | Sun, Saturn |
| Š | Šnek | – |
| T | Teleskop | Telescope |
| U | Uran | UFO |
| Ú | Úplněk | – |
| V | Venuše, Věžka | Venus |
| W | – | Whale |
| X | Xylofon | Xylophone |
| Y | Yetti | Yeti |
| Z | Země | Zebra |
| Ž | Žába | – |

| Letter | Russian |
|---|---|
| А | Астронавт, Аист |
| Б | Бабочка |
| В | Венера |
| Г | Галактика |
| Д | Дом |
| Е | Европа (moon of Jupiter) |
| Ё | Ёлка |
| Ж | Жук |
| З | Земля, Звезда, Зебра |
| И | Иглу |
| Й | Йети |
| К | Комета, Какарики, Кит, Ксилофон, Король, Конь |
| Л | Луна, Лев, Лимон, Лягушка, Ладья |
| М | Марс, Мороженое |
| Н | Нептун, НЛО |
| О | Обезьяна |
| П | Плутон, Планета, Попугай, Пешка |
| Р | Ракета, Рыба, Редис |
| С | Солнце, Сатурн, Спутник, Сова, Слон (chess) |
| Т | Телескоп |
| У | Уран, Улитка |
| Ф | Фотоаппарат, Ферзь |
| Х | Хомяк |
| Ц | Цветок |
| Ч | Часы |
| Ш | Шарик |
| Щ | Щенок |
| Ъ, Ы, Ь | – |
| Э | Эскимо |
| Ю | Юпитер |
| Я | Яблоко |

### Hidden guests: Kuchtík and Buchtík
The author's own parrots appear as a surprise. They are not part of the word list, because other families would not know the names.

- Kuchtík is a green kakariki with a chef's hat; Buchtík is a budgie in natural colours holding a sweet bun.
- After a random number of presses or taps (60–120), one of them slowly flies across the screen with a soft chirp. This also works on phones.
- Typing `kuchtik` or `buchtik` (with or without diacritics) calls that parrot immediately.
- No name or letter is shown, and the game continues normally during the flight.
- Only one parrot flies at a time. With reduced motion enabled, it fades in and out instead of flying.

### Shapes
Circle, square, triangle, rectangle, star and heart. Each has a simple face.

### Theme: space
- Space is the primary background: real space photographs with twinkling stars drawn over them on the canvas.
- The photographs change with a slow cross-fade, every 60 seconds by default. The change does not depend on input.
- At the start of the game and after each change, a caption at the bottom of the screen says what the photograph shows, in the current language (for example "Mlhovina Carina" / "Carina Nebula"), with its full credit line in small, legible type. Both fade together after about 8 seconds, so that the credit does not seem to be about the whole game.
- The credit line begins with "Background photo". On the start screen the name and the credit stay visible all the time, and all credits are listed with links in a collapsed box called "Credits and sources", together with the music and the origin of the voice.
- Photographs are cropped to fit the screen and darkened slightly.
- The stars drift slowly in layers (parallax). With reduced motion enabled, they stay still.
- Planets appear among the random objects, alongside the basic shapes.
- The background stays darker and calmer than the objects, so letters and shapes are easy to see.

### Exiting
- A parent exits the game by holding a clearly visible corner button for 2 seconds.
- Holding Esc always exits fullscreen; the browser does not allow this to be changed.

## 3. Languages
- Czech, English and Russian. The default is the first language preferred by the browser that the game has, falling back to English.
- Languages are not built into the code. Each language with words in `game.json` is offered on the start screen, under the name that the browser knows for its code. Nothing else is required.
- The choice is stored in `localStorage`.
- The language changes the texts, the voice and the set of randomly chosen letters.
- Texts are stored in `public/i18n/`, for example `cs.json`. Missing texts, or a missing file, are replaced by the English ones.

## 4. Sound
- Effects: generated with the Web Audio API.
- Voice: pre-made MP3 files for each language (words, digits, shapes). It is optional and on by default. The setting is shown only when the current language has recordings.
- A word that has started is always finished. After it, only the most recently pressed one is said and the others are skipped, so the voice neither cuts words off nor falls behind.
- A held key says its word only once.
- All languages use the same computer voice (see [ASSETS.md](ASSETS.md)). The setting says that it is one.
- If a voice clip is missing, only the effect is played.
- Background music: quiet MP3 files that repeat during play. The start screen offers those listed in `game.json`, and silence. The one marked `"default": true` plays until the parents choose; if none is marked, music is off at first.
- The original music is in C major, because the notes for keys and taps are from the C pentatonic scale and so fit in with it. Recordings of classical music were chosen to fit too: Beethoven (A minor), Mozart (C major) and Smetana (E minor). The default is Among the Stars. Music composed or arranged by AI has "(AI)" in its name.
- The music gets quieter with everything else at night and in the last minute of the timer, and stops when the game falls asleep, before the lullaby.
- All sound pauses when the game is not on the screen, for example after switching to another app.
- `node tools/voices.mjs` lists the recordings that are still missing, with their file names and what to say. Finished ones are stored in `public/assets/voice/`, in a folder for each language, and listed in `public/voices.json`.

## 5. Child safety
- No rapid flashing: at most 3 flashes per second.
- The system's reduced motion setting is respected.
- No links are shown during the game. Links to other instances appear only on the start screen, in a collapsed box.
- The keyboard is locked in fullscreen where the browser allows it. Firefox 151 and later (`requestFullscreen` with `keyboardLock`): Esc and shortcuts of the browser. Chrome and Edge on desktop (Keyboard Lock API): also some shortcuts of the system. No web page can block all of them, for example Ctrl+Alt+Del.
- If the child still gets out of fullscreen, the next key or tap returns there. Parents leave with the exit button.
- Mobile: the help text for parents recommends app pinning (Android) or Guided Access (iOS).

## 6. Technology

**Runtime libraries: none.** The browser APIs are sufficient: Canvas 2D, Web Audio, Pointer Events and Fullscreen.

**No npm packages and no build step.** The game is plain JavaScript modules in `public/`, served exactly as they are in the repository. This avoids the risk of malicious or abandoned packages. `package.json` only names the commands and must not gain dependencies.

**Development tools**, installed from the Linux distribution:

| Tool | Purpose |
|---|---|
| `typescript` | Type checking of JavaScript through JSDoc comments |
| `eslint` | Linting with built-in rules only |
| `prettier` | Formatting |
| `node --test` | Unit tests, built into Node.js |
| `chromedriver`, `geckodriver`, `WebKitWebDriver` | Browser tests through a small WebDriver client in `tests/browser/` |

**Installation and offline play:** a hand-written manifest and a service worker that caches the whole game, including images and sounds. The file list and version in `sw.js` are generated by `npm run update-sw`, and a test checks that they are up to date. An update takes effect the next time the game starts, never during play.

**Repository and hosting:** a public GitHub repository, with the game deployed to GitHub Pages over HTTPS. The custom domain is `adamsmash.kuchtik.eu`; `kuchtik.eu` is registered and shared by several projects, each on its own subdomain. Until it is set up, the game runs under `/AdamSmash/`, so all addresses in the game are relative.

**CI (GitHub Actions):**
- On every push to `main` and every pull request: type checking, Prettier, unit tests, and browser tests in Chromium and Firefox, including phone-sized windows. ESLint, which Alpine does not have, and WebKit are only run locally.
- On every push to `main`, once all checks pass: deployment to GitHub Pages, with a freshly generated file list in `sw.js`.
- The tools come from the Alpine Linux repository in a container, not from the npm registry, and only actions made by GitHub are used. A stable Alpine release is used, so the tools do not change unexpectedly.
- Forks can use the same workflow to publish their own version. The browser tests expect the original words, so they run only in the original repository.
- Project-specific checks: every letter (including the Czech accented and the Russian ones), digit and other key has a picture; once a language has its first recording, every word, digit and shape must have one (only in the original repository, so that forks can add silent words); every downloaded photograph or piece of music is listed in `ASSETS.md`, and `instances.json` is valid with `https://` addresses only.
- The same checks can be run locally through `npm run` scripts.

**One settings file for own instances:** `public/game.json` holds the title, the links to GitHub, words, shapes, reactions, hidden guests, music and photographs, so that anyone can make their own version without programming. Mistakes in it are skipped and explained on the start screen. [CUSTOMIZE.md](CUSTOMIZE.md) is the guide.

## 7. Supported browsers
Current versions of Chrome, Edge, Firefox and Safari, including Chrome on Android and Safari on iOS. Fullscreen may be unavailable on iPhone, and the game must work without it.

## 8. Acceptance criteria
- [ ] Every key press and touch produces a visible response.
- [ ] The game works on desktop and mobile, in portrait and landscape.
- [ ] Switching the language changes both the texts and the voice.
- [ ] The start screen lists the instances from `instances.json`, and the link below them opens a pre-filled GitHub issue.
- [ ] The website can be added to the home screen on Android and iOS, and launches without the browser toolbar.
- [ ] After the first complete load, the game starts and plays without an internet connection.
- [ ] The screen stays on during play and may turn off once the timer runs out.
- [ ] Adding a language needs only its words and shapes in `game.json`.
- [ ] Changing a word, picture, photograph or music needs only `game.json` and the new files.
- [ ] Random key mashing does not exit the game, except for the limitations listed in sections 2 and 5.

## 9. Licensing and assets
- The project's own code and assets use the author's modified Beerware license, stored in [LICENSE](LICENSE).
- Files in the assets directory may have different licenses, as stated in `LICENSE`. Only licenses that allow modification and redistribution are used.
- Assets are sorted into subfolders by origin, for example `backgrounds/esa-webb/` and `pictures/adamsmash/`. Files from a new source get their own subfolder.
- Letter pictures and shapes are original SVG drawings in one shared style: thick outlines, rounded forms, bright colours, matching eyes and a white sticker edge.
- Every author whose work we download is credited in [ASSETS.md](ASSETS.md) with the source URL and license, even when the license does not require it.

**Selected backgrounds** (ESA/Webb, [CC BY 4.0](https://esawebb.org/copyright/)):

| Photograph | Czech caption | English caption | Russian caption |
|---|---|---|---|
| [weic2205a](https://esawebb.org/images/weic2205a/) | Mlhovina Carina | Carina Nebula | Туманность Киля |
| [weic2216b](https://esawebb.org/images/weic2216b/) | Pilíře stvoření | Pillars of Creation | Столпы Творения |
| [weic2212a](https://esawebb.org/images/weic2212a/) | Mlhovina Tarantule | Tarantula Nebula | Туманность Тарантул |
| [weic2211a](https://esawebb.org/images/weic2211a/) | Galaxie Kolo od vozu | Cartwheel Galaxy | Галактика Колесо Телеги |
