# Overheard

**Your vocabulary, caught in real speech.** An app for Even Realities G2 glasses.

![Overheard](docs/cover.png)

You have saved hundreds of words in your notebook. Then you stand on a platform in Lyon, and someone says one of them. Overheard makes that moment count: the word lights up on your G2 with its meaning, and the encounter counts as a review. Missed a word? Tap the temple. Overheard catches it, together with the sentence you just heard, and saves it to your notebook: it stays on your phone and lands in your Telegram chat.

![The G2 display while a friend talks](docs/hud.gif)

*The real display, captured from the official Even Hub simulator while a French voice message plays into the glasses microphone.*

**Demo video:** [`demo/overheard-demo.mp4`](demo/overheard-demo.mp4)

**Try it in your browser, no glasses needed:** https://denisturbin478.github.io/overheard/ (press **Play demo**, or **Listen** and speak French or English; the glasses display is drawn on the page by the same code that drives the G2).

## What it does

| On the glasses | How you use it |
| --- | --- |
| **Your words light up.** A word you are learning forms out of dots, flashes, and settles above its meaning. | Nothing to do: just listen. |
| **◆ Reviews in real speech.** A word that was due today arrives with a diamond: hearing it counted as the review. | Nothing to do. |
| **Understood meter.** A live bar shows how much of what you hear you understand. | Glance up. |
| **Catch a word.** The last few uncommon words you heard, each with its context and meaning. | Tap to catch, swipe to pick, tap to save. |
| **Captions or focus.** Live captions set like a page of a book, or a clean display that only shows the words. | Swipe. |
| **Session recap.** Four numbers that count up: understood, your words heard (★), reviews done (◆), words caught (+). | Double tap. Double tap again to exit. |

| A word forms out of dots | Catch | Recap |
| --- | --- | --- |
| ![Forming](docs/glasses-forming.png) | ![Catch](docs/glasses-catch.png) | ![Recap](docs/glasses-recap.png) |

| A review, heard in real speech | English: phrasal verbs in any form |
| --- | --- |
| ![Review](docs/glasses-pop.png) | ![English](docs/glasses-en.png) |

The phone page mirrors everything, in the same dot-matrix type: the live transcript with highlighted words, the same square voice picture, the words heard, and the words caught with their sentences.

<img src="docs/phone.png" width="300" alt="Phone companion page" />

## Telegram: your bot, your glasses

Languages are learned in chats as much as in the street. Connect your own Telegram bot and the two meet:

| In Telegram | On the glasses |
| --- | --- |
| A friend or tutor writes to your bot. | The message appears as it was written, and the words you are learning light up one by one. |
| | Tap: three quick replies in the language you are learning. Swipe to pick, tap to send. |
| A voice note arrives. | It plays to the recognizer like live speech: captions, your words, reviews. The transcript goes back to your chat, with your words in bold. |
| You send `la correspondance = connection`. | The glasses start listening for it. Seconds later someone says it, and it lights up. |
| The word you caught arrives with the sentence you heard and a Remove button. | You tapped the temple when you lost a word. |
| `/recap` or a double tap on the glasses: the session recap as a message. | |

**No server.** The bot is yours (created with @BotFather), its token stays on your phone, and the app is its whole backend: it long-polls the Telegram Bot API straight from the WebView. Nobody can reach your glasses without your yes: your chat is linked through a one-time code, and anyone else who writes to the bot waits until you press Allow.

Connect it in a minute:

1. In Telegram, open **@BotFather**, send `/newbot`, pick a name. It answers with a token.
2. On the phone page, open the **Telegram** card, paste the token, press **Connect**.
3. Press **Open the bot and press Start**. The bot says hello: done.
4. To let a language partner reach your glasses, share the bot with them. Their first message asks you for permission.

The bot works while the app is open (which is when you wear the glasses). Messages sent while it is closed are delivered when it opens again.

What was tested, and how. Against the real Telegram servers, from a browser: the page reaches the Bot API, the answers are readable across origins (the app only sends simple form requests, which is what Telegram allows from a web page), and a wrong token is explained on the page. The whole conversation (text, replies, Ogg Opus voice notes, buttons) runs end to end against a stand-in for the Bot API (`scripts/mock-telegram.mjs`), and the bot logic is covered by unit tests. Not tested: a conversation with a real bot, which needs a personal Telegram account to create one.

## Why glasses

You cannot look at your phone in the middle of a conversation, a lecture or a film. On the G2 the word appears where you are already looking, for two seconds, and goes away. Every action is one gesture: a tap to catch, a swipe to choose, a double tap for the recap. Nothing is typed: the meaning comes from your notebook or the dictionary, and the example sentence is the one you just heard.

## The display is drawn by hand

G2 firmware text has one font and one size, which is why most G2 apps look alike. Overheard draws everything itself, captions included, into the four image tiles a page allows. The one text container on the page stays empty: it is there to receive taps and swipes.

```
┌ voice square · language ──────────────┬ ★ + counters · understood bar ───┐
│ live captions, in dots                                                  │   2 image tiles, 288 x 144
├ empty text container: it receives the touch events ─────────────────────┤   1 text container
│ the word that was just heard, its meaning under it                      │   2 image tiles, 288 x 116
```

* **Captions read like a book.** A capital at the start of a sentence, a full stop where the speaker paused, and no marks inside the text: capitals or symbols on single words break reading. The word you are learning lights up in the card under the captions instead.
* **Pages, not scrolling.** Sentences fill the page in order and stay where they are. A sentence that does not fit starts a new page, and so does speech after a long silence; a sentence longer than a page continues on the next one. Text that is already on the display never moves while you read it, and a new word usually changes one tile only.
* **Nothing that only decorates.** No status words, tags or frames. State is carried by what moves: the voice square listens, spins while the speech model loads, and shows a pause mark when nothing is listening. Words appear only when they are the content.
* **Voice.** A 7x7 square of dots driven by an FFT of the microphone audio (12 log-spaced bands with automatic gain). Sound spreads from the centre: low frequencies in the core, high ones at the rim.
* **Motion on a slow link.** The app paces itself to at most one call per 100 ms (the host holds back anything faster), about nine calls a second. Animations are therefore a few strong frames (scan line, dots forming, an inverted flash, the settled word), drawn from the clock at send time. A scheduler shares the link between the tiles, gives the word tile priority while a word is forming, and never sends a tile that did not change. A picture that spans two tiles (a long word, a new screen, new caption text) is drawn once and sent as two calls back to back, so the display never shows two different moments side by side. The flash is counted in frames, not by the clock, so a busy link cannot skip it. The same pacing is kept in the simulator, so what you see there is what the link can carry.
* **Brightness.** The 16 levels are not linear: in the simulator, level 1 already shows at 38% and everything from level 9 up is full brightness. A lookup table maps an even design scale onto the raw levels.
* **Dot-matrix type, everywhere.** Everything on the display is set in Doto, a dot-matrix face, at sizes that are multiples of 10 px so every dot lands on whole pixels. The display is a matrix of dots; so is its type. The phone page, the cover and the video use the same face.

### On real glasses

We had no hardware, only the official simulator, so this part rests on other people's measurements. On a G2 one image tile takes about 150 to 500 ms to arrive, depending on how detailed it is ([g2-engine notes](https://github.com/Jadoking/g2-engine/blob/main/docs/g2-platform.md), [even-g2-notes](https://github.com/nickustinov/even-g2-notes/blob/main/docs/performance.md); the official [glasses-ui skill](https://github.com/even-realities/everything-evenhub) says 0.5 to 2 s per frame), while a text update takes 60 to 80 ms. In the simulator a picture arrives in about 10 ms.

So the app times its own sends (it logs `[overheard:link]` with the figure). When a picture takes longer than 170 ms it switches to a lean mode by itself:

* captions move to the glasses' own text container and font, the fastest thing the link carries;
* a word card stays inside one tile and arrives in two frames (flash, then the word) instead of forming out of dots;
* the voice square and the meter ask for fewer pictures, in proportion to what a picture costs.

`?captions=matrix` or `?captions=system` pins one of the two caption types. `?linkdelay=300` makes every picture take 300 ms longer in the simulator or the browser, which is how the lean mode was tested. It has not run on real glasses.

## How it works

```
 G2 mic (PCM 16 kHz) ──► Even App WebView (this app, on the phone)
                           │
                           ├─ Vosk speech recognizer, WebAssembly, offline
                           │     partial results ──► words light up within a second
                           │     a half-second pause closes the sentence ──► captions, meter
                           │
                           ├─ Vocabulary index: every saved word expanded into its
                           │  surface forms (French conjugations, elisions, plurals,
                           │  English irregular verbs, separable phrasal verbs)
                           │
                           └─ HUD renderer and scheduler (see above)
```

* **Offline and private.** Speech is recognized on the phone with [Vosk](https://alphacephei.com/vosk/) compiled to WebAssembly ([vosk-browser](https://github.com/ccoreilly/vosk-browser)). No audio leaves the device, no API key is needed. The model (about 45 MB per language) is downloaded once and kept in the WebView's IndexedDB.
* **Matching real speech, not dictionary forms.** `prévoir` matches `prévois`, `se débrouiller` matches `on va se débrouiller`, `pull off` matches `pull it off`, `get back to sb` matches `got back to me`, `d'ailleurs` matches across the elision. See [`src/vocab/forms.ts`](src/vocab/forms.ts) and the tests.
* **Calm by design.** Each occurrence lights up once, a word lights up again only after 45 seconds, everyday words stay quiet unless they are due, and the queue never falls behind the conversation.
* **Catching the right word.** People tap right after the word that lost them, so the newest words come first. Function words, very common words, words already saved and words the recognizer was unsure about are skipped.
* **Written messages too.** A Telegram message is highlighted in its original spelling and punctuation, and counts towards the same meter and reviews as speech.
* **Where your words live.** The notebook is a word list kept on the phone, next to the app. You fill it from Telegram (send `word = meaning` to your bot; `/words` shows what the glasses are listening for) or by pasting a list on the phone page. A word you catch on the glasses is added to it with the sentence you heard, and, when your bot is connected, arrives in your chat with a Remove button. Nothing is stored on a server, because there is none.

## Run it

Requirements: Node 20.17+ or 22.13+.

```bash
git clone https://github.com/denisturbin478/overheard.git
cd overheard
npm install
npm run models          # downloads the French and English speech models (about 90 MB)
npm run dev             # serves the app on http://localhost:5173
npx evenhub-simulator http://localhost:5173     # official simulator
```

In the simulator, press **Play demo** on the phone page, or speak French or English into your computer microphone. Useful URL options: `?lang=en`, `?mode=focus`, `?demo=1` (plays the demo clip on start), `?vocab=mine` (your own word list), `?captions=system` (captions in the glasses' own font), `?linkdelay=300` (a slow link, as on real glasses), `?reset=1`.

In a plain browser (`http://localhost:5173`) the app notices there is no Even App around it and draws the glasses display on the page, takes the device microphone, and offers Tap / Swipe / Double tap buttons. `npm run build:site` builds that version into `site/`, together with the demo video and the cover; `npm run publish:site` pushes it as the root of the `gh-pages` branch, which is what GitHub Pages serves.

On real glasses: `npx evenhub qr --url http://<your-ip>:5173` and scan the code in the Even App (developer mode). To build a package: `npm run pack` (creates `overheard.ehpk`).

Your own words: write them as JSON (`[{"word", "meaning", "example", "due", "known"}]`) and either paste them in the phone page (Notebook, Import) or put them in `public/words/fr.json` and `public/words/en.json` (git-ignored).

Tests: `npm test`.

## How the demo material is made

Everything in the video and the screenshots comes out of the running app.

* `scripts/make-clips.mjs` voices the two demo conversations with [Kokoro](https://github.com/hexgrad/kokoro), an open neural text-to-speech model, sentence by sentence with natural pauses. The French lines are worded so that the small offline speech model writes them down as they are said. In free speech it mixes up words that sound alike (*sois* and *soit*, *manquer* and *manqué*); your words still light up, because matching works on forms, but the caption shows the slip.
* `scripts/capture.mjs` plays a clip into the simulator's microphone, taps and swipes at scripted moments through the simulator's automation API, and saves every distinct display frame with its time and the app's events (`demo/raw`).
* `scripts/mock-telegram.mjs` stands in for the Telegram Bot API, so the Telegram scene is captured the same way.
* `scripts/phone-shot.mjs` screenshots the phone page; `scripts/cover.mjs` renders the cover.
* `video/` composes the demo video from those captures (Remotion; `npm run video`). Narration uses the same neural voices; the conversation audio is the audio the app heard.

## Project layout

```
src/vocab/     tokenizer, French and English inflections, vocabulary index, catch picker
src/speech/    Vosk engine, voice spectrum, WAV clip streaming, transcript replay fallback
src/app/       session (what lights up, coverage, recap), storage, word list import and export
src/glasses/   the HUD: tile renderer, animations, link scheduler
src/telegram/  Bot API client, the bot (linking, partners, words, replies), voice note decoding
src/phone/     companion page in the Even App WebView
src/data/      demo notebooks and conversations (French weekend plan, English stand-up)
scripts/       model download, voices, simulator capture, screenshots, cover
video/         demo video project
```

## Security notes

* The bot token, your words and what you catch stay in the WebView's storage on the phone. The page talks to two hosts only: the Telegram Bot API and the public host of the speech models.
* Everything that arrives from outside (Telegram messages and names, imported word lists, recognized speech) is written to the page as text, never as markup, and is escaped again before it goes into a Telegram message.
* Options that point the bot at another server or wipe saved data (`tgapi`, `tgtoken`, `reset`) work only when the page is served from localhost. A link cannot redirect someone's caught sentences or erase their words.
* The review was done by hand. An automated scan (HawkScan) was not run: it needs a StackHawk account and its scanner, and neither was available. There is no Content-Security-Policy yet; it has to be tried inside the Even App WebView first.

## Hackathon notes

* **Event:** Heads Up, Even Realities Hackathon on DoraHacks (November 23 to 29, 2026).
* **What existed before November 23:** nothing. Everything here was written during the build week, starting November 27. The work was done in a private repository and moved to this one for the submission.
* **Hardware:** built and tested on the official Even Hub simulator only. Timing and brightness on real glasses may differ.
* **Third-party code and data:** Even Hub SDK, CLI and simulator (MIT); vosk-browser (Apache 2.0); Vosk small English model (Apache 2.0); Vosk small French model by Paul Guyot, as published with vosk-browser (check its licence before commercial use; `vosk-model-small-fr-0.22` is the Apache 2.0 alternative); the Doto font (OFL); Kokoro voices for the demo clips and narration (Apache 2.0); event handling follows the official `evenhub-templates` (MIT). The demo conversations and notebooks were written for this project; no personal data is included.
* **Built with Claude** (Claude Code) as the pair programmer.

## What's next

* The companion page as a Telegram Mini App, opened from the bot's menu button.
* Sync with the vocabulary apps people already use (read the words due in the morning, push encounters back as reviews).
* Speaker awareness: the SDK marks audio frames as self or other speech; light up only what others say.
* Spanish, German and Italian (Vosk has models for them).
* Optional AI drafting for caught words without a dictionary entry (meaning, gender, a cleaner example).

## License

MIT, see [LICENSE](LICENSE). Third-party parts keep their own licences (listed in Hackathon notes).
