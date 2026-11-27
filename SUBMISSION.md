# DoraHacks submission pack

Everything to paste into the BUIDL form for **Heads Up: Even Realities Hackathon** (deadline November 29, 23:59 Dubai time, 19:59 UTC).

## Before you press Submit

1. **The code lives in its own public repository**, `denisturbin478/overheard`: the project at the root, the site on the `gh-pages` branch.
2. **Turn on GitHub Pages** if it is not on yet: Settings, Pages, "Deploy from a branch", branch `gh-pages`, folder `/ (root)`. The address is `https://denisturbin478.github.io/overheard/`, which redirects to your domain.
3. **Video link.** The form wants a link. Upload `demo/overheard-demo.mp4` to YouTube (unlisted is fine) and paste that link. Once Pages is on, the same file is also at `https://denisturbin478.github.io/overheard/overheard-demo.mp4`.
4. Fill in the team line at the bottom, and in "How did you hear about this hackathon?" name the community that sent you, if any (it counts for their award).

## Form fields

**Project name:** Overheard

**Tagline:** Your vocabulary, caught in real speech. The words you are learning light up on your G2 the moment someone says them.

**Track:** 01 · Messaging & News

Why this one: the rules say "build your core integration on the apps listed in your track", and tracks are defined by their apps. Telegram is in track 01. Track 04 is Claude, ChatGPT, OpenRouter, Notion and Google Workspace, and Overheard uses none of them, so do not tick it.

**Special prize:** Best Telegram Integration

**Logo:** `demo/logo.png` (1024 x 1024)

**Cover:** `demo/cover-1920.jpg` (1920 x 1080; the full-size original is `demo/cover.png`)

**Demo video:** `demo/overheard-demo.mp4` (1 min 50 s, recorded in the official simulator; the limit is 3 minutes)

**Links**
* Code: https://github.com/denisturbin478/overheard
* Live demo in the browser, no glasses needed: https://denisturbin478.github.io/overheard/
* Package for the glasses (optional): `demo/overheard.ehpk`

## Short description

**The problem.** People who learn a language save hundreds of words, then meet them where they cannot stop to look anything up: in a chat with a friend who writes in that language, in a voice note, in a conversation across the table. The moment passes and the word is not learned.

**Who it is for.** Language learners who wear G2 and practise with real people: a tutor or a language partner on Telegram, colleagues at work, anyone they talk to while travelling. They build their word list right in the chat: one line to the bot adds a word.

**How it works.** You connect your own Telegram bot (a token from BotFather, kept on the phone; there is no server). From then on:

* A message from a friend or tutor shows on the glasses as it was written, and the words you are learning light up one by one, each with its meaning. You answer with one tap: three ready replies in the language you are learning, chosen by whether the message was a question.
* A voice note plays to the speech recognizer on the phone. You get live captions, your words light up, and the transcript comes back to your chat with your words in bold.
* The same happens with live speech around you. The G2 microphone listens, speech is recognized on the phone, offline, and a word from your notebook forms on the display out of dots the moment it is said. If it was due for review today, hearing it counts as the review.
* Hear a word you do not know? Tap the temple. The last few uncommon words appear with their meanings; swipe to pick, tap to save. The word lands in your Telegram chat and your notebook with the sentence you just heard as its example. Nothing is typed or dictated.
* Send `word = meaning` to the bot and the glasses start listening for it. `/recap`, or a double tap on the glasses, ends the session with what you understood, heard, reviewed and caught.

Only people you allow can reach your glasses: your own chat is linked with a one-time code, and anyone else who writes to the bot waits until you press Allow.

**Track.** 01 · Messaging & News, built on Telegram bots. Also entered for Best Telegram integration.

## How it meets the judging criteria

* **Usefulness on G2.** It solves one everyday moment that only glasses can: the word appears where you are already looking, for two seconds, during a live conversation. Hands-free by default, since listening needs no input at all.
* **Read and write.** Reading: a word, its meaning, a meter of how much you follow. Writing: one tap catches a word together with its meaning and the real sentence; one tap sends a ready Telegram reply. Smart defaults instead of dictation: the newest uncommon word comes first, replies are chosen by whether the message was a question.
* **Technical execution.** Works end to end in the official simulator through the real microphone path: speech recognition in the WebView (Vosk compiled to WebAssembly, no API key, no audio leaves the phone), a vocabulary index that matches real forms ("pull it off", "got back to me", French conjugations and elisions), a display scheduler, a Telegram bot that runs inside the page. 17 unit tests, a scripted capture of every demo scene, a mock Bot API for end-to-end runs. The Telegram client was also run from a browser against the real servers.
* **UX for display and voice.** Everything on the 576 x 288 display is drawn by the app in one dot-matrix face: no status labels, no frames; state is shown by what moves. The app times its own image sends and, on a slow link, moves captions to the fast system text and trims animations by itself.
* **Business potential and safety.** Language learning has a large paying audience and a clear path: sync with the vocabulary apps people already use. Careful with data: audio never leaves the phone, the bot token stays on the phone, strangers need your explicit Allow, and nothing the app receives from outside is ever written to the page as markup.

## Feature requests (optional field: what the APIs we used were missing)

1. **Even Hub: an update that covers several image containers at once.** A picture wider than 288 px has to be cut into tiles that are sent one after another, so its halves show different moments. One call that swaps two or four containers together would remove the tearing.
2. **Even Hub: a choice of font, or a bitmap font, for text containers.** Text updates are fast and image updates are slow, but text has one face and one size, so an app that wants its own look has to send pictures. Even two or three faces would let apps look different at text speed.
3. **Even Hub: timing in the result of `updateImageRawData`,** or a documented promise that it resolves when the glasses have the picture, so apps can adapt to the link. A simulator option that imitates BLE timing would help as much: today a picture takes 10 ms there and several hundred on glasses.
4. **Telegram Bot API: answer the CORS preflight.** `OPTIONS` returns 501, so a page can only send simple form requests. JSON bodies and file uploads from a WebView (for example sending a recorded voice reply) are not possible without a server in between.
5. **Telegram Bot API: a transcript for voice notes sent to bots.** Telegram already transcribes voice messages for people; bots only get the audio file.

## What existed before November 23

Nothing. All of `overheard/` was written during the build week, starting November 27. Third-party parts: Even Hub SDK, CLI and simulator (MIT), vosk-browser (Apache 2.0), Vosk small English and French models, the Doto font (OFL), Kokoro neural voices for the demo conversations and narration (Apache 2.0). Built with Claude Code as the pair programmer.

## Honest limits

* Built and tested on the official simulator only; we had no glasses. Image updates on real G2 are several times slower than in the simulator (other developers measured 150 to 500 ms per tile). The app detects this and switches to a lean mode, which was tested with a simulated slow link, not on hardware.
* Telegram: reachability, cross-origin access and error handling were checked against the real servers from a browser. The full conversation flow ran against a local stand-in for the Bot API, because creating a bot needs a personal Telegram account.
* Speech recognition uses small offline models. They are fast and private, and they do mix up words that sound alike.

**Team:** `<your name / handle>`
