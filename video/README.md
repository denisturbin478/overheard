# Overheard demo video

The demo video is code: a [Remotion](https://www.remotion.dev) composition that plays the real
display captures from the Even Hub simulator in sync with the clip audio, with titles, callouts,
narration and sound on top. Nothing in it is a mock-up of the app.

```bash
cd overheard/video
npm install
npm run build        # prepares the assets, renders out/master.mp4, encodes ../demo/overheard-demo.mp4 (1920x1080, 30 fps)
```

`CHROME=/path/to/chrome-headless-shell npm run render` picks the browser. Use Chrome Headless Shell (the
one Playwright and Remotion install): full Chrome in the new headless mode can skip layers under load, which
shows up as words flickering in the render.

## What goes in

| Input | Where it comes from |
| --- | --- |
| `public/hud/<scene>/*.png`, `src/data/hud-*.json` | Display frames and app events captured by `../scripts/capture.mjs` from the official simulator (`../demo/raw`). 576x288, brightness in the alpha channel. |
| `public/audio/fr-weekend.wav`, `en-standup.wav`, `src/data/lines-*.json` | The demo conversations and their sentence timings (`../demo/audio`, made by `../scripts/make-clips.mjs`). |
| `src/data/bands-*.json` | 30 fps frequency bands of the clip audio; they drive the square voice picture. |
| `public/audio/n*.wav`, `src/data/narration.json` | Narration, generated with Kokoro (open neural TTS, voice `af_heart`): `$KOKORO_DIR/venv/bin/python scripts/narration.py $KOKORO_DIR`. |
| `public/audio/pad.wav`, `tick*.wav`, `chime.wav` | A soft synthesized pad and UI ticks (sox). |
| `public/hud/tg`, `src/data/hud-tg.json`, `src/data/tg-chat.json`, `tg-voice.wav` | The Telegram scene: display capture, the conversation as the Bot API saw it, and the voice note. |
| `public/phone/*.png` | Screenshots of the phone companion page. |

`npm run assets` (`scripts/prepare.py`, needs Python with Pillow and numpy, and sox) rebuilds
everything except the narration. If `../demo/raw` has no captures it keeps the frames already in
`public/hud`.

## Layout

```
src/timeline.ts        scene and narration times, in seconds
src/events.ts          callout and camera timing, read from the capture's event log
src/theme.ts           the whole look: flat black, green dots, one off-white, one dot-matrix face (Doto)
src/scenes/            Hook, Title, Glasses (French), English, Telegram, Recap, How, Outro
src/components/        Hud (frame playback with glow), VoiceSquare, Type (typed text with a block cursor),
                       Reveal (column sweep), DotWipe, Callout, Subtitles, Stage
scripts/stills.mjs     stills for review: node scripts/stills.mjs 12 34.5 80
scripts/finish.sh      final encode (size, standard colour range, audio level)
scripts/flicker.py     checks a render for single-frame glitches
scripts/contact.sh     contact sheet from the finished video
```

## Look

Everything is an LED board: no ordinary typeface anywhere, only Doto in three weights with a hairline
stroke that fattens the dots. Text is typed in behind a block cursor or swept in column by column;
scenes change through a field of dots. The only text that is not dot-matrix is inside the real
captures and the real phone screenshot.
