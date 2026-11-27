import type { CaptionPiece, CaughtWord, SessionStats } from '../app/session'
import type { CatchCandidate } from '../vocab/catch'
import type { Lang } from '../vocab/types'

export type StatusKind = 'loading' | 'ready' | 'listening' | 'demo' | 'paused' | 'error'

export interface HeardWord {
  word: string
  meaning: string
  count: number
  status: 'due' | 'learning' | 'known'
}

export interface PhoneView {
  status: { kind: StatusKind; text: string }
  lang: Lang
  mode: 'captions' | 'focus'
  vocabSource: 'demo' | 'mine'
  hasGlasses: boolean
  /** Opened in a plain browser: the glasses display is drawn on the page. */
  preview: boolean
  modelReady: boolean
  listening: boolean
  demoPlaying: boolean
  demoProgress: number
  loadProgress: number | null
  pieces: CaptionPiece[]
  stats: SessionStats
  heard: HeardWord[]
  caught: CaughtWord[]
  catchList: CatchCandidate[] | null
  notebook: { total: number; due: number; learning: number; known: number; name: string }
  mineCount: number
  lastPopWord: string | null
  telegram: {
    status: 'off' | 'connecting' | 'waiting' | 'online' | 'error'
    error: string | null
    username?: string
    linkUrl: string | null
    owner?: string
    partners: { name: string; status: string }[]
    last: string | null
  }
}

export interface PhoneActions {
  gesture(kind: 'click' | 'double' | 'up' | 'down'): void
  connectTelegram(token: string): void
  disconnectTelegram(): void
  /** Live voice bands (0..1) for the visualizer. */
  bands(): Float32Array
  setLang(lang: Lang): void
  setMode(mode: 'captions' | 'focus'): void
  setVocabSource(src: 'demo' | 'mine'): void
  listen(): void
  playDemo(): void
  stop(): void
  catchWord(): void
  saveCandidate(index: number): void
  dismissCatch(): void
  copyCaught(): Promise<string>
  downloadCaught(): void
  clearCaught(): void
  importWords(json: string): string
  recap(): void
}

const esc = (s: string) => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)

export function mountPhone(root: HTMLElement, actions: PhoneActions) {
  root.innerHTML = `
    <header>
      <h1>Overheard</h1>
      <span id="status" class="chip"><span class="dot"></span><span id="status-text">Starting…</span></span>
    </header>
    <p class="tagline">Your vocabulary, caught in real speech.</p>

    <div class="card hidden" id="preview-card">
      <h2><span>On the glasses</span></h2>
      <canvas id="preview"></canvas>
      <div class="row gestures">
        <button class="btn small grow" data-g="click">Tap</button>
        <button class="btn small grow" data-g="down">Swipe</button>
        <button class="btn small grow" data-g="double">Double tap</button>
      </div>
    </div>

    <div class="card">
      <canvas id="viz" width="126" height="126"></canvas>
      <div id="live"></div>
      <div class="progress hidden" id="progress"><i></i></div>
    </div>

    <div class="stats">
      <div class="stat" id="t-pct"><b><i id="s-pct" style="font-style:normal">0</i><small>%</small></b><div class="meter" id="meter">${'<i></i>'.repeat(16)}</div><span>understood</span></div>
      <div class="stat" id="t-words"><b id="s-words">0</b><span>words</span></div>
      <div class="stat" id="t-reviews"><b id="s-reviews">0</b><span>reviews</span></div>
      <div class="stat" id="t-caught"><b id="s-caught">0</b><span>caught</span></div>
    </div>

    <div class="card controls">
      <div class="row segs">
        <div class="seg" id="seg-lang"><button data-v="fr">Français</button><button data-v="en">English</button></div>
        <div class="seg" id="seg-mode"><button data-v="captions">Captions</button><button data-v="focus">Focus</button></div>
      </div>
      <div class="row">
        <button class="btn primary grow" id="btn-listen">Listen</button>
        <button class="btn grow" id="btn-demo">Play demo</button>
      </div>
      <div class="row">
        <button class="btn grow" id="btn-catch">Catch</button>
        <button class="btn grow" id="btn-stop">Stop</button>
        <button class="btn grow" id="btn-recap">Recap</button>
      </div>
    </div>

    <div class="card hidden" id="catch-card">
      <h2><span>Catch: pick the word</span><button class="btn small" id="btn-dismiss">Not now</button></h2>
      <div class="list" id="catch-list"></div>
    </div>

    <div class="card">
      <h2><span>Heard</span></h2>
      <div class="chips" id="heard"></div>
    </div>

    <div class="card">
      <h2><span>Caught</span><span class="row">
        <button class="btn small" id="btn-copy">Copy</button>
        <button class="btn small" id="btn-download">JSON</button>
        <button class="btn small" id="btn-clear">Clear</button>
      </span></h2>
      <div class="list" id="caught"></div>
      <p class="muted" id="copy-note"></p>
    </div>

    <div class="card" id="tg-card">
      <h2><span>Telegram</span><span class="chip" id="tg-chip"><span class="dot"></span><span id="tg-status">Not connected</span></span></h2>
      <div id="tg-setup">
        <p class="muted">Connect your own bot: the words you catch land in your chat, and messages or voice notes sent to the bot show on your glasses with your words highlighted.</p>
        <ol class="steps">
          <li>In Telegram, open <b>@BotFather</b> and send <code>/newbot</code>.</li>
          <li>Paste the token it gives you:</li>
        </ol>
        <div class="row"><input id="tg-token" type="password" placeholder="123456789:AAH…" autocomplete="off" spellcheck="false" /><button class="btn primary" id="tg-connect">Connect</button></div>
        <p class="muted">The token stays on this phone. The app talks to Telegram directly, with no server in between.</p>
      </div>
      <div id="tg-wait" class="hidden">
        <p>Bot <b id="tg-name"></b> is ready. One more tap links it to you:</p>
        <a class="btn primary linkbtn" id="tg-link" target="_blank" rel="noopener">Open the bot and press Start</a>
      </div>
      <div id="tg-on" class="hidden">
        <p><b id="tg-name2"></b> is linked to <b id="tg-owner"></b>. Try sending it <code>le quai = platform</code>.</p>
        <div class="chips" id="tg-partners"></div>
        <p class="muted" id="tg-last"></p>
      </div>
      <p class="muted" id="tg-error"></p>
      <button class="btn small hidden" id="tg-disconnect">Disconnect</button>
    </div>

    <div class="card">
      <h2><span>Notebook</span><div class="seg" id="seg-src"><button data-v="demo">Demo words</button><button data-v="mine">My words</button></div></h2>
      <p class="muted" id="notebook"></p>
      <details>
        <summary class="muted">Import a word list (JSON)</summary>
        <p class="muted">Paste a list of words: an array of {word, meaning, example, due}. They stay on this phone.</p>
        <textarea id="import-text" placeholder='[{"word": "le quai", "meaning": "platform", "due": true}]'></textarea>
        <div class="row"><input type="file" id="import-file" accept="application/json,.json" /><button class="btn small" id="btn-import">Import</button></div>
        <p class="muted" id="import-note"></p>
      </details>
    </div>

    <footer>
      Speech is recognized on this phone with an offline model (Vosk). No audio leaves the device.
      Tap the temple or ring to catch a word, swipe to switch captions and focus, double tap for the recap.
    </footer>
  `
  const $ = <T extends HTMLElement = HTMLElement>(id: string) => root.querySelector<T>(`#${id}`)!

  const seg = (id: string, fn: (v: string) => void) =>
    $(id).addEventListener('click', e => {
      const v = (e.target as HTMLElement).dataset.v
      if (v) fn(v)
    })
  seg('seg-lang', v => actions.setLang(v as Lang))
  seg('seg-mode', v => actions.setMode(v as 'captions' | 'focus'))
  seg('seg-src', v => actions.setVocabSource(v as 'demo' | 'mine'))
  root.querySelector('.gestures')!.addEventListener('click', e => {
    const g = (e.target as HTMLElement).dataset.g
    if (g) actions.gesture(g as 'click' | 'double' | 'up' | 'down')
  })
  $('btn-listen').onclick = () => actions.listen()
  $('btn-demo').onclick = () => actions.playDemo()
  $('btn-stop').onclick = () => actions.stop()
  $('btn-catch').onclick = () => actions.catchWord()
  $('btn-recap').onclick = () => actions.recap()
  $('btn-dismiss').onclick = () => actions.dismissCatch()
  $('catch-list').addEventListener('click', e => {
    const i = (e.target as HTMLElement).closest<HTMLElement>('[data-i]')?.dataset.i
    if (i !== undefined) actions.saveCandidate(Number(i))
  })
  $('btn-copy').onclick = async () => {
    $('copy-note').textContent = await actions.copyCaught()
  }
  $('btn-download').onclick = () => actions.downloadCaught()
  $('btn-clear').onclick = () => actions.clearCaught()
  $('tg-connect').onclick = () => {
    const token = $<HTMLInputElement>('tg-token').value.trim()
    if (token) actions.connectTelegram(token)
  }
  $('tg-disconnect').onclick = () => actions.disconnectTelegram()
  $('btn-import').onclick = async () => {
    const file = $<HTMLInputElement>('import-file').files?.[0]
    const text = file ? await file.text() : $<HTMLTextAreaElement>('import-text').value
    $('import-note').textContent = actions.importWords(text)
  }

  let lastLiveKey = ''

  // Numbers count to their new value; a tile flashes when its number goes up.
  const shown: Record<string, number> = { 's-pct': 0, 's-words': 0, 's-reviews': 0, 's-caught': 0 }
  const target: Record<string, number> = { ...shown }
  const setNumber = (id: string, value: number, tile: string) => {
    if (value > target[id] && id !== 's-pct') {
      const el = $(tile)
      el.classList.add('bump')
      window.setTimeout(() => el.classList.remove('bump'), 120)
    }
    target[id] = value
  }

  // The same dot-matrix voice picture as on the glasses.
  const viz = $<HTMLCanvasElement>('viz')
  const vctx = viz.getContext('2d')!
  let live = false
  const frame = (now: number) => {
    for (const id of Object.keys(shown)) {
      if (shown[id] === target[id]) continue
      const next = shown[id] + (target[id] - shown[id]) * 0.18
      shown[id] = Math.abs(target[id] - next) < 0.5 ? target[id] : next
      $(id).textContent = String(Math.round(shown[id]))
      if (id === 's-pct') {
        const on = Math.round((shown[id] / 100) * 16)
        $('meter').querySelectorAll('i').forEach((el, i) => el.classList.toggle('on', i < on))
      }
    }
    // The same square of dots as on the glasses: sound spreads from the centre.
    const bands = actions.bands()
    let energy = 0
    for (const b of bands) energy += b
    energy = Math.min(1, (energy / bands.length) * 1.5)
    const N = 7
    const pitch = viz.width / N
    vctx.clearRect(0, 0, viz.width, viz.height)
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const dx = c - 3
        const dy = r - 3
        const d = Math.hypot(dx, dy)
        let lit = 0.13
        if (live) {
          const band = bands[Math.min(bands.length - 1, Math.round(d * 2.6))]
          let reach = energy * 1.2 + band * 2.5 + 0.25 * Math.sin(now / 150 + dx * 1.3 + dy * 0.7)
          if (energy < 0.03) reach = 0.75 + 0.45 * Math.sin(now / 520)
          if (d <= reach - 0.7) lit = 1
          else if (d <= reach) lit = 0.55
          if (d === 0 && lit < 0.55) lit = 0.55
        } else if (d === 0) lit = 0.5
        vctx.fillStyle = lit >= 0.5 ? `rgba(254,249,145,${lit})` : `rgba(255,255,255,${lit})`
        vctx.beginPath()
        vctx.arc(c * pitch + pitch / 2, r * pitch + pitch / 2, pitch * 0.3, 0, Math.PI * 2)
        vctx.fill()
      }
    }
    requestAnimationFrame(frame)
  }
  requestAnimationFrame(frame)

  return function render(v: PhoneView) {
    const st = $('status')
    st.className = `chip ${v.status.kind}`
    $('status-text').textContent = v.status.text

    for (const [id, val] of [['seg-lang', v.lang], ['seg-mode', v.mode], ['seg-src', v.vocabSource]] as const) {
      $(id).querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === val))
    }
    $('preview-card').classList.toggle('hidden', !v.preview)
    $<HTMLButtonElement>('btn-listen').disabled = v.listening
    $<HTMLButtonElement>('btn-demo').disabled = v.demoPlaying
    $<HTMLButtonElement>('btn-stop').disabled = !v.listening && !v.demoPlaying

    // Live transcript; the newest saved word gets a pop animation.
    const key = JSON.stringify(v.pieces)
    if (key !== lastLiveKey) {
      lastLiveKey = key
      if (!v.pieces.length) {
        $('live').innerHTML = `<span class="empty">${
          v.modelReady ? 'Listening for your words. Play the demo clip or talk near the glasses.' : 'Loading the offline speech model…'
        }</span>`
      } else {
        let lastSaved = -1
        v.pieces.forEach((p, i) => {
          if (p.kind === 'learning' || p.kind === 'due') lastSaved = i
        })
        $('live').innerHTML = v.pieces
          .map((p, i) => {
            if (p.text === '/') return '<span class="sep"> · </span>'
            const anim = i === lastSaved ? ' pop-in' : ''
            return `<span class="w-${esc(p.kind)}${anim}">${esc(p.text)}</span>`
          })
          .join(' ')
      }
    }
    const prog = v.loadProgress !== null ? v.loadProgress : v.demoPlaying ? v.demoProgress : null
    $('progress').classList.toggle('hidden', prog === null)
    $<HTMLElement>('progress').querySelector('i')!.style.width = `${Math.round((prog ?? 0) * 100)}%`

    live = v.listening || v.demoPlaying
    setNumber('s-pct', v.stats.understoodPct, 't-pct')
    setNumber('s-words', v.stats.wordsHeard, 't-words')
    setNumber('s-reviews', v.stats.reviews, 't-reviews')
    setNumber('s-caught', v.caught.length, 't-caught')

    $('catch-card').classList.toggle('hidden', !v.catchList)
    $('catch-list').innerHTML = (v.catchList ?? [])
      .map(
        (c, i) => `<div class="item"><div class="t"><b>${esc(c.lemma)}</b> <span class="m">${esc(c.meaning ?? 'meaning added on sync')}</span>
        <div class="s">“${esc(c.sentence)}”</div></div><button class="btn small primary" data-i="${i}">Save</button></div>`,
      )
      .join('') || '<p class="muted">Nothing new in the last few seconds.</p>'

    $('heard').innerHTML =
      v.heard
        .map(h => `<span class="wchip ${esc(h.status)}">${esc(h.word)}<b>${h.status === 'due' ? '◆ ' : ''}×${h.count}</b></span>`)
        .join('') || '<span class="muted">Your saved words will appear here when you hear them.</span>'

    $('caught').innerHTML =
      v.caught
        .slice()
        .reverse()
        .map(
          c => `<div class="item"><div class="t"><b>${esc(c.lemma)}</b> <span class="m">${esc(c.meaning ?? 'meaning added on sync')}</span>
          <div class="s">“${esc(c.sentence)}”</div></div><span class="tag">${v.telegram.status === 'online' ? '→ Telegram' : 'saved'}</span></div>`,
        )
        .join('') || '<span class="muted">Tap the temple when you hear a word you do not know.</span>'

    const tg = v.telegram
    const tgLabel = { off: 'Not connected', connecting: 'Connecting', waiting: 'Waiting for Start', online: 'Connected', error: 'Problem' }[tg.status]
    $('tg-chip').className = `chip ${tg.status === 'online' ? 'listening' : tg.status === 'error' ? 'error' : tg.status === 'off' ? '' : 'loading'}`
    $('tg-status').textContent = tgLabel
    $('tg-setup').classList.toggle('hidden', tg.status !== 'off' && !(tg.status === 'error' && !tg.username))
    $('tg-wait').classList.toggle('hidden', tg.status !== 'waiting')
    $('tg-on').classList.toggle('hidden', tg.status !== 'online')
    $('tg-disconnect').classList.toggle('hidden', tg.status === 'off')
    $('tg-name').textContent = tg.username ? `@${tg.username}` : ''
    $('tg-name2').textContent = tg.username ? `@${tg.username}` : ''
    $('tg-owner').textContent = tg.owner ?? ''
    if (tg.linkUrl) $<HTMLAnchorElement>('tg-link').href = tg.linkUrl
    $('tg-error').textContent = tg.error ?? ''
    $('tg-partners').innerHTML = tg.partners.map(p => `<span class="wchip ${p.status === 'allowed' ? 'due' : 'known'}">${esc(p.name)}<b>${esc(p.status)}</b></span>`).join('')
    $('tg-last').textContent = tg.last ? `Last on your glasses: ${tg.last}` : ''

    const nb = v.notebook
    $('notebook').textContent = `${nb.name}: ${nb.total} words · ${nb.due} due today · ${nb.learning} learning · ${nb.known} known${
      v.vocabSource === 'demo' && v.mineCount ? ` · ${v.mineCount} of your own words available` : ''
    }`
  }
}
