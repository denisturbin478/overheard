// Captures the glasses display from the official Even Hub simulator while a
// demo clip plays through the real recognizer. Output per scene:
//   demo/raw/<scene>/frames/*.png   every distinct display frame (RGBA, alpha = brightness)
//   demo/raw/<scene>/meta.json      frame times and app events, relative to the clip start
//
//   npm run dev            # in another terminal
//   node scripts/capture.mjs [scene...]
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const SIM =
  process.env.SIM ??
  require.resolve(`@evenrealities/sim-${process.platform}-${process.arch}/bin/evenhub-simulator${process.platform === 'win32' ? '.exe' : ''}`)
const APP = process.env.APP_URL ?? 'http://localhost:5173/'
const PORT = 9898
const API = `http://127.0.0.1:${PORT}`

// Scripted touches, in ms after the clip starts.
const SCENES = {
  fr: {
    query: 'lang=fr&mode=captions&demo=1&mic=0&reset=1&mine=0',
    actions: [
      [22300, 'click'], // catch, right after "une grève des contrôleurs"
      [23700, 'down'], // pick the second word
      [24800, 'click'], // save
      [33500, 'double_click'], // recap
    ],
    duration: 38500,
  },
  en: {
    query: 'lang=en&mode=captions&demo=1&mic=0&reset=1&mine=0',
    actions: [
      [20500, 'click'], // catch, right after "the analytics dashboard"
      [22100, 'click'], // save the first word
      [30500, 'double_click'], // recap
    ],
    duration: 35500,
  },
  focus: {
    query: 'lang=fr&mode=focus&demo=1&mic=0&reset=1&mine=0',
    actions: [],
    duration: 15000,
  },
}
// Telegram: the bot talks to a local stand-in for the Bot API (scripts/mock-telegram.mjs).
// Léa writes, the wearer answers with one tap, a word is added from the chat,
// and a voice note plays with the wearer's words lighting up.
const TG = 'http://localhost:8787'
SCENES.tg = {
  query: `lang=fr&mode=captions&reset=1&mine=0&tgtoken=TEST&tgapi=${TG}&tgcode=demo`,
  mic: null,
  telegram: true,
  actions: [
    [800, { say: { chat: 5, name: 'Alex', text: 'la correspondance = connection' } }],
    [4200, { say: { chat: 9, name: 'Léa', text: 'Tu viens samedi ? On se retrouve au guichet à neuf heures !' } }],
    [10200, 'click'], // reply
    [11700, 'click'], // send the first quick reply
    [14500, { say: { chat: 9, name: 'Léa', voice: 'public/clips/tg-voice.wav', duration: 7 } }],
    [26500, { say: { chat: 5, name: 'Alex', text: '/recap' } }],
  ],
  duration: 29500,
}
// "<scene>-live": the same scene, but the clip is played into the simulator's
// microphone (a PulseAudio null sink named "vmic"), so the audio takes the
// real glasses-mic path and the display shows LIVE. Needs paplay.
const LIVE_AUDIO = { fr: 'demo/audio/fr-weekend.wav', en: 'demo/audio/en-standup.wav' }
for (const id of ['fr', 'en']) {
  SCENES[`${id}-live`] = { ...SCENES[id], query: SCENES[id].query.replace('demo=1&mic=0&', ''), mic: LIVE_AUDIO[id] }
}

const sleep = ms => new Promise(r => setTimeout(r, ms))
const post = action => fetch(`${API}/api/input`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action }) })

async function capture(id) {
  const scene = SCENES[id]
  const dir = `demo/raw/${id}${process.env.OUT_SUFFIX ?? ''}`
  rmSync(dir, { recursive: true, force: true })
  mkdirSync(`${dir}/frames`, { recursive: true })
  const simArgs = [`${APP}?${scene.query}`, '--automation-port', String(PORT), '--no-glow']
  if (scene.mic || scene.telegram) simArgs.push('--aid', 'alsa:pulse')
  const chat = []
  let mock = null
  const say = async message => {
    chat.push({ at: Date.now(), from: message.name, chat: message.chat, text: message.text ?? null, voice: message.voice ?? null })
    await fetch(`${TG}/_say`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(message) })
  }
  if (scene.telegram) {
    mock = spawn(process.execPath, ['scripts/mock-telegram.mjs'], { stdio: 'ignore' })
    await sleep(600)
  }
  const sim = spawn(SIM, simArgs, { stdio: 'ignore' })
  for (let i = 0; ; i++) {
    try {
      if ((await fetch(`${API}/api/ping`)).ok) break
    } catch {}
    if (i > 80) throw new Error('simulator did not start')
    await sleep(250)
  }

  const frames = []
  const events = []
  let clipStart = null
  let running = true
  let lastHash = ''
  let sinceId = -1
  const pending = [...scene.actions]
  let player = null
  let setupDone = false
  let setupCount = 0

  const grab = async () => {
    while (running) {
      const at = Date.now()
      try {
        const buf = Buffer.from(await (await fetch(`${API}/api/screenshot/glasses`)).arrayBuffer())
        const hash = createHash('md5').update(buf).digest('hex')
        if (buf.length > 100 && hash !== lastHash) {
          lastHash = hash
          const file = `${String(frames.length).padStart(5, '0')}.png`
          writeFileSync(`${dir}/frames/${file}`, buf)
          frames.push({ file, at })
        }
      } catch {}
      await sleep(Math.max(0, 40 - (Date.now() - at)))
    }
  }
  const grabbing = grab()

  while (true) {
    const res = await fetch(sinceId < 0 ? `${API}/api/console` : `${API}/api/console?since_id=${sinceId}`)
      .then(r => r.json())
      .catch(() => ({ entries: [] }))
    for (const e of res.entries ?? []) {
      sinceId = Math.max(sinceId, e.id)
      const m = /\[overheard:([a-z-]+)\]\s?(.*)/.exec(String(e.message))
      // Link diagnostics are not part of the story the video tells.
      if (m && (m[1] === 'link' || m[1] === 'lean')) continue
      if (!m) continue
      if (m[1] === 'clip-start') clipStart = e.ts
      if (m[1] === 'listening' && scene.telegram && clipStart === null && !setupDone) {
        // Before the take: link the owner's chat and let Léa in.
        setupDone = true
        await sleep(800)
        await say({ chat: 5, name: 'Alex', text: '/start demo' })
        await sleep(1200)
        await say({ chat: 9, name: 'Léa', text: 'Salut !' })
        await sleep(1200)
        await fetch(`${TG}/_press`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ chat: 5, name: 'Alex', data: 'allow:9' }) })
        await sleep(2500)
        chat.length = 0
        setupCount = (await (await fetch(`${TG}/_sent`)).json()).length
        clipStart = Date.now()
        events.push({ at: clipStart, type: 'clip-start', text: 'telegram' })
      }
      if (m[1] === 'listening' && scene.mic && clipStart === null && !player) {
        // The app is listening through the mic: start talking a moment later.
        await sleep(1500)
        player = spawn('paplay', ['-d', 'vmic', scene.mic], { stdio: 'ignore' })
        clipStart = Date.now() + 60 // paplay start-up
        events.push({ at: clipStart, type: 'clip-start', text: scene.mic })
      }
      events.push({ at: e.ts, type: m[1], text: m[2] })
    }
    if (clipStart !== null) {
      const t = Date.now() - clipStart
      while (pending.length && t >= pending[0][0]) {
        const [, action] = pending.shift()
        if (typeof action === 'string') {
          events.push({ at: Date.now(), type: 'input', text: action })
          await post(action)
        } else {
          await say(action.say)
        }
      }
      if (t > scene.duration) break
    }
    await sleep(40)
  }
  running = false
  await grabbing
  player?.kill()
  sim.kill()
  await sleep(700)
  const rel = list => list.map(({ at, ...rest }) => ({ t: at - clipStart, ...rest }))
  if (scene.telegram) {
    // The conversation as Telegram saw it: what people sent, and what the bot sent.
    const sent = (await (await fetch(`${TG}/_sent`)).json()).slice(setupCount).filter(s => s.method !== 'answerCallbackQuery')
    const log = [...chat.map(c => ({ ...c, by: 'user' })), ...sent.map(s => ({ at: s.at, by: 'bot', chat: s.chat, html: s.html, buttons: s.buttons, edit: s.method === 'editMessageText' }))].sort((a, b) => a.at - b.at)
    writeFileSync(`${dir}/chat.json`, JSON.stringify(rel(log), null, 1))
    mock.kill()
  }
  writeFileSync(`${dir}/meta.json`, JSON.stringify({ scene: id, duration: scene.duration, frames: rel(frames), events: rel(events) }, null, 1))
  console.log(`${id}: ${frames.length} frames, ${events.length} events`)
}

const wanted = process.argv.slice(2)
for (const id of wanted.length ? wanted : Object.keys(SCENES)) await capture(id)
