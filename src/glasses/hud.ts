import {
  CreateStartUpPageContainer,
  ImageContainerProperty,
  ImageRawDataUpdate,
  MenuContainerProperty,
  MenuItemProperty,
  RebuildPageContainer,
  TextContainerProperty,
  TextContainerUpgrade,
  type EvenAppBridge,
} from '@evenrealities/even_hub_sdk'
import '@fontsource/doto/700.css'
import '@fontsource/doto/900.css'
import type { Spectrum } from '../speech/spectrum'

/*
 * The G2 display, drawn by hand.
 *
 * The canvas is 576x288, 4-bit green. Firmware text has one font and one
 * size, so everything on the display, captions included, is rendered here
 * into four image tiles (the maximum per page). The one text container stays
 * empty; it is what receives taps and swipes:
 *
 *   ┌ hl ─ voice square · language ───────────┬ hr ─ ★ + counters · understood ─┐  0..144
 *   │      live captions, in dots             │                                 │
 *   ├ cap ─ empty text container (takes the touch events) ──────────────────────┤ 144..172
 *   │ bl ─ the word that was just heard       │ br ─ and what does not fit left │ 172..288
 *   └─────────────────────────────────────────┴─────────────────────────────────┘
 *
 * With captions: 'system' the top tiles are 44 px tall and the text container
 * between them and the word shows the captions in the glasses' own font.
 *
 * The app paces itself to one call per 100 ms. In the simulator a picture
 * arrives in about 10 ms; on real glasses, by other people's measurements, in
 * 150 to 500 ms depending on its detail, while text takes 60 to 80 ms. So the
 * sends are timed, and on a slow link the display goes lean on its own: see
 * goLean() below.
 */

export const MENU = { pause: 1, mode: 2, language: 3, demo: 4, recap: 5 } as const

export type Screen = 'live' | 'catch' | 'recap'
export type LiveState = 'live' | 'demo' | 'voice' | 'paused' | 'loading' | 'idle'
export type ListKind = 'catch' | 'reply'
export type PopKind = 'learning' | 'due' | 'saved'

export interface PopData {
  word: string
  meaning: string
  kind: PopKind
  count: number
  note?: string
}

export interface CatchItem {
  lemma: string
  meaning: string
}

export interface RecapData {
  time: string
  understood: number
  words: number
  reviews: number
  caught: number
}

const W = 576
const HEAD_H = 44
const CAP_Y = 46
const CAP_H = 124
/** Top tiles when the captions are drawn by the app: header and captions in one picture. */
const TOP_H = 144
const CAP_X = 12
const CAP_W = 552
const CAP_FIRST = 68
const CAP_PITCH = 24
const CAP_LINES = 4
/** Lines of live speech on a page; one line less than fits, so the page breathes. */
const SPEECH_LINES = 3
const BOT_Y = 172
const BOT_H = 116
const TILE_W = 288

/** The host holds back image updates that come less than 100 ms apart, so never ask for more. */
const MIN_GAP_MS = 100
/**
 * A picture that takes longer than this to send means a real BLE link. In the
 * simulator a send returns in a few tens of milliseconds; on glasses the
 * reported cost is 150 to 500 ms per tile, more for detailed pictures.
 */
const SLOW_LINK_MS = 170
const POP_REVEAL_MS = 540
/** How long the inverted flash is held once the word has formed. */
const FLASH_MS = 160
const POP_OUT_MS = 280

export type TileKey = 'hl' | 'hr' | 'bl' | 'br'
export interface Tile {
  id: number
  name: TileKey
  x: number
  y: number
  h: number
  panel: 'head' | 'bot'
  /** Target interval between sends while this tile is animating. */
  every: number
}
/**
 * Who draws the captions. 'matrix': the app, in the same dot-matrix type as
 * everything else, inside the two top tiles. 'system': the glasses' own text
 * container and font, the cheapest thing the link can carry. 'auto' starts
 * with dots and hands the captions to the system font if the link proves slow.
 */
export type CaptionType = 'auto' | 'matrix' | 'system'
const makeTiles = (topH: number): Record<TileKey, Tile> => ({
  hl: { id: 2, name: 'hl', x: 0, y: 0, h: topH, panel: 'head', every: 150 },
  hr: { id: 3, name: 'hr', x: TILE_W, y: 0, h: topH, panel: 'head', every: 170 },
  bl: { id: 4, name: 'bl', x: 0, y: BOT_Y, h: BOT_H, panel: 'bot', every: 100 },
  br: { id: 5, name: 'br', x: TILE_W, y: BOT_Y, h: BOT_H, panel: 'bot', every: 190 },
})
const CAP = { id: 1, name: 'cap' }

/**
 * Where the picture goes: the glasses (through the Even App bridge), or a
 * canvas on the page when the app is opened in a plain browser.
 */
export interface HudSink {
  create(caption: { y: number; height: number }, tiles: Tile[], menu: [number, string][]): Promise<unknown>
  /** The same page with other container sizes (a change of layout while running). */
  rebuild(caption: { y: number; height: number }, tiles: Tile[], menu: [number, string][]): Promise<unknown>
  caption(text: string): Promise<unknown>
  tile(tile: Tile, canvas: HTMLCanvasElement): Promise<unknown>
  exit(): Promise<unknown>
}

export const HUD_WIDTH = 576
export const HUD_HEIGHT = 288
export const TILE_WIDTH = 288

/** The real thing: one text container and four image containers on the G2. */
export class BridgeSink implements HudSink {
  constructor(private bridge: EvenAppBridge) {}

  private page(caption: { y: number; height: number }, tiles: Tile[], menu: [number, string][]) {
    return {
      containerTotalNum: 1 + tiles.length,
      textObject: [
        new TextContainerProperty({
          xPosition: 0,
          yPosition: caption.y,
          width: HUD_WIDTH,
          height: caption.height,
          containerID: CAP.id,
          containerName: CAP.name,
          content: ' ',
          borderWidth: 0,
          borderColor: 0,
          paddingLength: caption.height < 60 ? 0 : 8,
          isEventCapture: 1,
        }),
      ],
      imageObject: tiles.map(
        t => new ImageContainerProperty({ xPosition: t.x, yPosition: t.y, width: TILE_WIDTH, height: t.h, containerID: t.id, containerName: t.name }),
      ),
      menuObject: new MenuContainerProperty({ menuItems: menu.map(([itemID, itemName]) => new MenuItemProperty({ itemID, itemName })) }),
    }
  }

  create(caption: { y: number; height: number }, tiles: Tile[], menu: [number, string][]) {
    return this.bridge.createStartUpPageContainer(new CreateStartUpPageContainer(this.page(caption, tiles, menu)))
  }

  rebuild(caption: { y: number; height: number }, tiles: Tile[], menu: [number, string][]) {
    return this.bridge.rebuildPageContainer(new RebuildPageContainer(this.page(caption, tiles, menu)))
  }

  caption(text: string) {
    return this.bridge.textContainerUpgrade(new TextContainerUpgrade({ containerID: CAP.id, containerName: CAP.name, content: text }))
  }

  async tile(tile: Tile, canvas: HTMLCanvasElement) {
    const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/png'))
    if (!blob) return
    const bytes = new Uint8Array(await blob.arrayBuffer())
    return this.bridge.updateImageRawData(new ImageRawDataUpdate({ containerID: tile.id, containerName: tile.name, imageData: bytes }))
  }

  exit() {
    return this.bridge.shutDownPageContainer(1)
  }
}

/**
 * Stands in for a real BLE link when testing in the simulator or a browser:
 * every picture takes this much longer to arrive, text a quarter of that.
 */
export class SlowSink implements HudSink {
  constructor(
    private inner: HudSink,
    private ms: number,
  ) {}
  private wait = (ms: number) => new Promise(r => setTimeout(r, ms))
  create: HudSink['create'] = (...a) => this.inner.create(...a)
  rebuild: HudSink['rebuild'] = async (...a) => (await this.wait(this.ms), this.inner.rebuild(...a))
  caption: HudSink['caption'] = async t => (await this.wait(this.ms / 4), this.inner.caption(t))
  tile: HudSink['tile'] = async (t, c) => (await this.wait(this.ms), this.inner.tile(t, c))
  exit: HudSink['exit'] = () => this.inner.exit()
}

// One typeface for everything drawn here: Doto, a dot-matrix face. The display is a matrix of dots; so is its type.
const DISPLAY = 'Doto, monospace'
const MONO = DISPLAY
const CAP_FONT = `700 20px ${DISPLAY}`
const CAP_LEVEL = 12

/*
 * Brightness. The display has 16 levels, but they are not linear: measured in
 * the simulator, level 1 already shows at 38% and everything from level 9 up
 * is full brightness. This table maps an even 0..15 design scale onto the raw
 * levels, so "dim" in the code is dim on the lens.
 */
const RAW_LEVEL = [0, 0, 1, 1, 1, 1, 1, 2, 2, 3, 4, 5, 6, 7, 8, 15]
const g = (level: number) => {
  const v = RAW_LEVEL[Math.max(0, Math.min(15, Math.round(level)))] * 17
  return `rgb(${v},${v},${v})`
}

/** Stable pseudo-random value in 0..1 for a grid cell (drives the dot dissolves). */
function cellNoise(x: number, y: number, seed: number): number {
  let h = (x * 374761393 + y * 668265263 + seed * 2147483647) | 0
  h = (h ^ (h >>> 13)) * 1274126177
  h ^= h >>> 16
  return ((h >>> 0) % 1000) / 1000
}

const easeOut = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3)

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas')
  c.width = w
  c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  return [c, ctx]
}

/** Picks the largest of the given sizes at which the text fits. Sizes are multiples of 10 so the dots land on whole pixels. */
function fitDots(ctx: CanvasRenderingContext2D, text: string, weight: number, sizes: number[], width: number): number {
  let size = sizes[sizes.length - 1]
  for (const candidate of sizes) {
    ctx.font = `${weight} ${candidate}px ${DISPLAY}`
    if (ctx.measureText(text).width <= width) {
      size = candidate
      break
    }
  }
  ctx.font = `${weight} ${size}px ${DISPLAY}`
  return size
}

function clip(ctx: CanvasRenderingContext2D, text: string, width: number): string {
  if (ctx.measureText(text).width <= width) return text
  let out = text
  while (out.length > 1 && ctx.measureText(out + '…').width > width) out = out.slice(0, -1)
  return out.trimEnd() + '…'
}

function star(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const rad = i % 2 === 0 ? r : r * 0.45
    const a = -Math.PI / 2 + (i * Math.PI) / 5
    ctx.lineTo(cx + Math.cos(a) * rad, cy + Math.sin(a) * rad)
  }
  ctx.closePath()
  ctx.fill()
}

function diamond(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(cx, cy - r)
  ctx.lineTo(cx + r, cy)
  ctx.lineTo(cx, cy + r)
  ctx.lineTo(cx - r, cy)
  ctx.closePath()
  ctx.fill()
}

function plus(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number, t = 3) {
  ctx.fillRect(cx - r, cy - t / 2, r * 2, t)
  ctx.fillRect(cx - t / 2, cy - r, t, r * 2)
}

/** A paper plane, 24 px wide at scale 1: a message. */
function plane(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number) {
  ctx.beginPath()
  ctx.moveTo(x, y + 8 * scale)
  ctx.lineTo(x + 22 * scale, y)
  ctx.lineTo(x + 14 * scale, y + 19 * scale)
  ctx.lineTo(x + 10 * scale, y + 11 * scale)
  ctx.closePath()
  ctx.fill()
}

export class Hud {
  screen: Screen = 'live'
  private chain: Promise<unknown> = Promise.resolve()
  private running = false
  private lastCallAt = 0
  /** True when the captions are drawn here, in dots, and not by the glasses' own font. */
  matrix = true
  /**
   * True once sending pictures has proved slow, which is what real glasses do
   * (see the README): captions go to the system font, a word card stays inside
   * one tile and appears in two frames, and animations ask for fewer pictures.
   */
  lean = false
  /** Called after the layout changed on its own, so the app can send its captions again. */
  onLayoutChange: (() => void) | null = null
  private topH = TOP_H
  private tiles = makeTiles(TOP_H)
  private head = makeCanvas(W, TOP_H)
  private bot = makeCanvas(W, BOT_H)
  private layer = makeCanvas(W, BOT_H)
  private tileCanvas!: Record<TileKey, [HTMLCanvasElement, CanvasRenderingContext2D]>
  private menu: [number, string][] = []
  private sendMs: number[] = []
  private linkMs = 0
  private pace = 1
  private leanPending = false
  private linkLogged = false
  private sentHash: Record<TileKey, number> = { hl: -1, hr: -1, bl: -1, br: -1 }
  private sentAt: Record<TileKey, number> = { hl: 0, hr: 0, bl: 0, br: 0 }
  private dirty: Record<TileKey, boolean> = { hl: true, hr: true, bl: true, br: true }

  // What the display shows.
  private lang = 'FR'
  private state: LiveState = 'idle'
  private loadPct: number | null = null
  private understood = 0
  private shownUnderstood = 0
  private stars = 0
  private starsAt = -1e9
  private caughtN = 0
  private caughtAt = -1e9
  private caption = ' '
  private sentCaption = ''
  private captionAt = 0
  private capLines: string[] = []
  /** A caption change that has not reached this top tile yet. */
  private capPending = { hl: false, hr: false }
  private pop: { data: PopData; start: number; end: number | null; seed: number; flashAt: number | null } | null = null
  private catchItems: CatchItem[] = []
  private catchSel = 0
  private listKind: ListKind = 'catch'
  private replyHint: { name: string; until: number } | null = null
  private popWide = false
  private recap: { data: RecapData; start: number } | null = null
  private note: { text: string; until: number; plane?: 'sent' | 'failed' } | null = null

  constructor(
    private sink: HudSink,
    private spectrum: Spectrum,
    private captions: CaptionType = 'auto',
  ) {
    this.setLayout(captions !== 'system')
  }

  private setLayout(matrix: boolean) {
    this.matrix = matrix
    this.topH = matrix ? TOP_H : HEAD_H
    this.tiles = makeTiles(this.topH)
    this.head = makeCanvas(W, this.topH)
    this.tileCanvas = {
      hl: makeCanvas(TILE_W, this.topH),
      hr: makeCanvas(TILE_W, this.topH),
      bl: makeCanvas(TILE_W, BOT_H),
      br: makeCanvas(TILE_W, BOT_H),
    }
  }

  /** The text container always exists: it is what receives taps and swipes. With matrix captions it stays empty, in the gap between the top and bottom tiles. */
  private textArea() {
    return this.matrix ? { y: TOP_H, height: BOT_Y - TOP_H } : { y: CAP_Y, height: CAP_H }
  }

  // ---------- lifecycle ----------

  async start(): Promise<void> {
    await Promise.all(
      ['700 20px Doto', '900 20px Doto'].map(f => document.fonts.load(f, 'Aaéœ 0123').catch(() => [])),
    )
    this.menu = [
      [MENU.pause, 'Pause / resume'],
      [MENU.mode, 'Captions / focus'],
      [MENU.language, 'Français / English'],
      [MENU.demo, 'Play demo clip'],
      [MENU.recap, 'Session recap'],
    ]
    await this.call(() => this.sink.create(this.textArea(), Object.values(this.tiles) as Tile[], this.menu))
    this.running = true
    void this.loop()
  }

  stop() {
    this.running = false
  }

  async exit() {
    await this.call(() => this.sink.exit())
  }

  // ---------- state setters ----------

  setStatus(lang: string, state: LiveState, loadPct: number | null) {
    if (lang !== this.lang || state !== this.state || loadPct !== this.loadPct) {
      this.lang = lang
      this.state = state
      this.loadPct = loadPct
      this.dirty.hl = true
      this.dirty.hr = true
    }
  }

  setStats(understood: number, stars: number, caught: number) {
    const now = performance.now()
    if (understood !== this.understood) this.understood = understood
    if (stars !== this.stars) {
      if (stars > this.stars) this.starsAt = now
      this.stars = stars
    }
    if (caught !== this.caughtN) {
      if (caught > this.caughtN) this.caughtAt = now
      this.caughtN = caught
    }
    this.dirty.hr = true
  }

  setCaption(text: string) {
    const next = text || ' '
    if (next === this.caption) return
    this.caption = next
    if (this.matrix) {
      const lines = this.wrapLines(next)
      if (lines.length > CAP_LINES) {
        lines.length = CAP_LINES
        const ctx = this.head[1]
        ctx.font = CAP_FONT
        lines[CAP_LINES - 1] = clip(ctx, lines[CAP_LINES - 1] + ' …', CAP_W)
      }
      this.capLines = lines
      this.dirty.hl = this.dirty.hr = true
      this.capPending.hl = this.capPending.hr = true
    }
  }

  /** Would this text fit on one page of captions? Live speech is paged by this answer. */
  captionFits(text: string, lines = SPEECH_LINES): boolean {
    return this.wrapLines(text).length <= lines
  }

  /** Breaks text into lines of the caption area, at spaces; a line break in the text is kept. */
  private wrapLines(text: string): string[] {
    const ctx = this.head[1]
    ctx.font = CAP_FONT
    const fits = (t: string) => ctx.measureText(t).width <= CAP_W
    const lines: string[] = []
    for (const paragraph of text.split('\n')) {
      let line = ''
      for (let word of paragraph.split(' ')) {
        if (!word) continue
        // A word wider than a line is broken where it has to be.
        while (!fits(word)) {
          let n = word.length - 1
          while (n > 1 && !fits(word.slice(0, n))) n--
          if (line) lines.push(line)
          lines.push(word.slice(0, n))
          line = ''
          word = word.slice(n)
        }
        const next = line ? `${line} ${word}` : word
        if (line && !fits(next)) {
          lines.push(line)
          line = word
        } else line = next
      }
      lines.push(line)
    }
    return lines
  }

  showPop(data: PopData) {
    this.pop = { data, start: performance.now(), end: null, seed: (Math.random() * 1000) | 0, flashAt: null }
    this.popWide = this.isWide(data)
    this.note = null
    this.dirty.bl = this.dirty.br = true
  }

  dismissPop() {
    if (this.pop && this.pop.end === null) {
      this.pop.end = performance.now()
      this.dirty.bl = this.dirty.br = true
    }
  }

  /** Does this card run past the left tile? Then it is one picture cut in two. */
  private isWide(d: PopData): boolean {
    if (this.lean) return false
    const ctx = this.layer[1]
    fitDots(ctx, d.word, 900, [60, 50, 40, 30], 552)
    if (12 + ctx.measureText(d.word).width > TILE_W - 4) return true
    const x = d.kind === 'learning' ? 13 : 35
    fitDots(ctx, d.meaning, 700, [30, 20], 564 - x)
    return x + ctx.measureText(clip(ctx, d.meaning, 564 - x)).width > TILE_W - 4
  }

  get popVisible(): boolean {
    return this.pop !== null
  }

  showNote(text: string, ms: number, plane?: 'sent' | 'failed') {
    this.pop = null
    this.note = { text, until: performance.now() + ms, plane }
    this.dirty.bl = this.dirty.br = true
  }

  showLive() {
    this.screen = 'live'
    this.recap = null
    this.catchItems = []
    this.dirty.hl = this.dirty.hr = this.dirty.bl = this.dirty.br = true
  }

  /** A line under the captions: someone wrote, a tap answers them. */
  showReplyHint(name: string, ms: number) {
    this.replyHint = { name, until: performance.now() + ms }
    this.dirty.bl = this.dirty.br = true
  }

  clearReplyHint() {
    if (this.replyHint) {
      this.replyHint = null
      this.dirty.bl = this.dirty.br = true
    }
  }

  /** A list to pick from: words to catch, or quick replies to send. */
  showCatch(items: CatchItem[], kind: ListKind = 'catch') {
    this.screen = 'catch'
    this.pop = null
    this.listKind = kind
    this.catchItems = items
    this.catchSel = 0
    this.dirty.hl = this.dirty.bl = this.dirty.br = true
  }

  moveCatch(delta: number): number {
    const n = this.catchItems.length + 1
    this.catchSel = (this.catchSel + delta + n) % n
    this.dirty.bl = this.dirty.br = true
    return this.catchSel
  }

  get catchSelection(): number {
    return this.catchSel
  }

  showRecap(data: RecapData) {
    this.screen = 'recap'
    this.pop = null
    this.recap = { data, start: performance.now() }
    this.dirty.hl = this.dirty.hr = this.dirty.bl = this.dirty.br = true
  }

  // ---------- scheduler ----------

  private call<T>(fn: () => Promise<T>, timeoutMs = 4000): Promise<T | undefined> {
    const next = this.chain.then(async () => {
      const wait = MIN_GAP_MS - (performance.now() - this.lastCallAt)
      if (wait > 0) await new Promise(r => setTimeout(r, wait))
      this.lastCallAt = performance.now()
      return Promise.race([fn(), new Promise<undefined>(r => setTimeout(() => r(undefined), timeoutMs))]).catch(err => {
        console.warn('[hud] call failed', err)
        return undefined
      })
    })
    this.chain = next
    return next
  }

  /** Notes how long a picture took to send, and decides once whether the link is a slow one. */
  private noteSend(ms: number) {
    this.sendMs.push(ms)
    if (this.sendMs.length > 9) this.sendMs.shift()
    if (this.sendMs.length < 6) return
    const sorted = [...this.sendMs].sort((a, b) => a - b)
    this.linkMs = sorted[sorted.length >> 1]
    if (!this.linkLogged) {
      // Once per session, for whoever runs this on real glasses: what a picture costs here.
      this.linkLogged = true
      console.log('[overheard:link]', Math.round(this.linkMs))
    }
    if (!this.lean && this.linkMs > SLOW_LINK_MS) {
      this.lean = true
      this.leanPending = true
    }
  }

  /**
   * The link is slow (real glasses): spend it where it matters. Captions move
   * to the system text container, which costs a fraction of a picture; the
   * rest of the display keeps its look and simply asks for fewer frames.
   */
  private async goLean() {
    this.pace = Math.min(4, Math.max(1.5, this.linkMs / 105))
    console.log('[overheard:lean]', Math.round(this.linkMs))
    if (this.captions !== 'auto' || !this.matrix) return
    this.setLayout(false)
    this.capLines = []
    this.sentCaption = ''
    this.sentHash = { hl: -1, hr: -1, bl: -1, br: -1 }
    this.dirty = { hl: true, hr: true, bl: true, br: true }
    await this.call(() => this.sink.rebuild(this.textArea(), Object.values(this.tiles) as Tile[], this.menu))
    this.onLayoutChange?.()
  }

  /**
   * True while a tile's picture is still changing. The windows run a little
   * past each animation so its final frame is always drawn; a frame that
   * comes out identical to the last one is never sent.
   */
  private animating(key: TileKey, now: number): boolean {
    switch (key) {
      case 'hl':
        return this.state === 'live' || this.state === 'demo' || this.state === 'voice' || this.state === 'loading' || this.spectrum.level > 0.01
      case 'hr':
        return (
          Math.abs(this.understood - this.shownUnderstood) > 0.4 ||
          now - this.starsAt < 1200 ||
          now - this.caughtAt < 1200 ||
          this.state === 'loading'
        )
      case 'bl':
      case 'br': {
        if (this.recap) return now - this.recap.start < 2200
        if (this.note) return now > this.note.until
        if (this.replyHint && now > this.replyHint.until) return true
        const p = this.pop
        if (!p) return false
        if (p.end !== null) return true
        // Until the frame after the flash has gone out.
        return p.flashAt === null || now - p.flashAt < FLASH_MS + 400
      }
    }
  }

  private async loop() {
    while (this.running) {
      if (this.leanPending) {
        this.leanPending = false
        await this.goLean()
      }
      const now = performance.now()
      // Expire one-shot content.
      if (this.pop?.end != null && now - this.pop.end > POP_OUT_MS) {
        this.pop = null
        this.dirty.bl = this.dirty.br = true
      }
      if (this.note && now > this.note.until + 200) {
        this.note = null
        this.dirty.bl = this.dirty.br = true
      }
      if (this.replyHint && now > this.replyHint.until + 200) {
        this.replyHint = null
        this.dirty.bl = this.dirty.br = true
      }

      // Pick what to send: captions when they are waiting, otherwise the most overdue tile.
      // Until the frame after the flash has gone out, the word tile keeps its priority.
      const popIn = this.pop !== null && this.pop.end === null && (this.pop.flashAt === null || now - this.pop.flashAt < FLASH_MS + 200)
      let best: TileKey | null = null
      let bestScore = 1
      for (const key of Object.keys(this.tiles) as TileKey[]) {
        if (!this.dirty[key] && !this.animating(key, now)) continue
        let score = (now - this.sentAt[key]) / (this.tiles[key].every * this.pace)
        // While a word is forming, its tile comes first: that is the moment to get right.
        // A long word or meaning runs into the right tile: then both halves must arrive together.
        if (popIn && (key === 'bl' || (key === 'br' && this.popWide))) score *= 2.5
        // The voice square can wait meanwhile, unless its tile also carries new caption text.
        if (popIn && key === 'hl' && !this.capPending.hl) score *= 0.4
        if (score >= bestScore) {
          best = key
          bestScore = score
        }
      }
      const captionWaiting = !this.matrix && this.caption !== this.sentCaption
      const captionScore = captionWaiting ? (now - this.captionAt) / 230 : 0
      if (captionWaiting && captionScore >= 1 && captionScore >= bestScore * 0.8 && !(popIn && (best === 'bl' || best === 'br'))) {
        this.sentCaption = this.caption
        this.captionAt = now
        const content = this.caption
        await this.call(() => this.sink.caption(content))
        continue
      }
      if (best) {
        // One picture cut in two goes out as one: a wide word card, a new screen, or
        // new caption text. Both halves are drawn at the same instant and sent back
        // to back, so the display never shows two different moments side by side.
        const bottom = best === 'bl' || best === 'br'
        const whole = bottom ? (this.pop !== null && this.popWide) || (this.dirty.bl && this.dirty.br) : this.capPending.hl && this.capPending.hr
        if (whole) {
          await this.sendTile(bottom ? 'bl' : 'hl', now)
          await this.sendTile(bottom ? 'br' : 'hr', now)
        } else await this.sendTile(best, now)
        continue
      }
      await new Promise(r => setTimeout(r, 30))
    }
  }

  private async sendTile(key: TileKey, now: number) {
    const tile = this.tiles[key]
    const [panel, pctx] = tile.panel === 'head' ? this.head : this.bot
    if (key === 'hl' || key === 'hr') this.capPending[key] = false
    // The flash is one frame, counted in frames and not by the clock: the first
    // picture of the word tile after the word has formed, however busy the link is.
    const p = this.pop
    if (key === 'bl' && p && p.end === null && p.flashAt === null && now - p.start >= this.revealMs) p.flashAt = now
    if (tile.panel === 'head') this.drawHead(pctx, now)
    else this.drawBottom(pctx, now)
    const [canvas, ctx] = this.tileCanvas[key]
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, TILE_W, tile.h)
    ctx.drawImage(panel, tile.x, 0, TILE_W, tile.h, 0, 0, TILE_W, tile.h)
    this.sentAt[key] = now
    this.dirty[key] = false
    const data = ctx.getImageData(0, 0, TILE_W, tile.h).data
    let hash = 2166136261
    for (let i = 0; i < data.length; i += 4) hash = Math.imul(hash ^ (data[i] >> 4), 16777619)
    if (hash === this.sentHash[key]) {
      // Nothing changed on this tile: give the turn away without spending a call.
      await new Promise(r => setTimeout(r, 12))
      return
    }
    this.sentHash[key] = hash
    await this.call(async () => {
      const t0 = performance.now()
      const result = await this.sink.tile(tile, canvas)
      this.noteSend(performance.now() - t0)
      return result
    })
  }

  /** How long a word takes to form out of dots; on a slow link it arrives formed. */
  private get revealMs(): number {
    return this.lean ? 0 : POP_REVEAL_MS
  }

  // ---------- header ----------

  /*
   * Design rule for everything below: no labels that only decorate. State is
   * shown by what moves (the voice square listens, spins while loading, shows
   * a pause mark when paused); words appear only when they are the content.
   */

  private drawHead(ctx: CanvasRenderingContext2D, now: number) {
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, W, this.topH)
    ctx.textBaseline = 'alphabetic'
    this.spectrum.settle()
    this.drawVoice(ctx, now)
    if (this.matrix) this.drawCaption(ctx)

    // The language being listened for, quietly.
    ctx.fillStyle = g(7)
    ctx.font = `700 20px ${MONO}`
    ctx.textAlign = 'left'
    ctx.fillText(this.lang.toLowerCase(), 54, 29)
    if (this.state === 'voice') {
      ctx.fillStyle = g(13)
      plane(ctx, 82, 14, 0.8)
    }

    // Counters: saved words heard, new words caught. A change flashes inverted.
    const counter = (x: number, value: number, changedAt: number, icon: (cx: number, cy: number) => void) => {
      const age = now - changedAt
      const text = String(value)
      ctx.font = `900 20px ${DISPLAY}`
      ctx.textAlign = 'left'
      const tw = ctx.measureText(text).width
      if (age < 260) {
        ctx.fillStyle = g(15)
        ctx.beginPath()
        ctx.roundRect(x - 5, 8, 26 + tw + 8, 28, 5)
        ctx.fill()
        ctx.fillStyle = '#000'
      } else {
        ctx.fillStyle = g(age < 700 ? 15 : value ? 13 : 6)
      }
      icon(x + 7, 22)
      ctx.fillText(text, x + 21, 29)
    }
    counter(308, this.stars, this.starsAt, (cx, cy) => star(ctx, cx, cy, 7.5))
    counter(366, this.caughtN, this.caughtAt, (cx, cy) => plus(ctx, cx, cy, 6))

    // How much is understood (or, while the speech model loads, how far it is).
    const loading = this.state === 'loading' && this.loadPct !== null
    const target = loading ? Math.round((this.loadPct ?? 0) * 100) : this.understood
    this.shownUnderstood += (target - this.shownUnderstood) * 0.4
    if (Math.abs(target - this.shownUnderstood) < 0.5) this.shownUnderstood = target
    ctx.fillStyle = g(15)
    ctx.font = `900 20px ${DISPLAY}`
    ctx.textAlign = 'right'
    ctx.fillText(`${Math.round(this.shownUnderstood)}%`, W - 4, 29)
    const SEG = 13
    const mx = 410
    const filled = (this.shownUnderstood / 100) * SEG
    const moving = Math.abs(target - this.shownUnderstood) > 0.4
    for (let i = 0; i < SEG; i++) {
      const x = mx + i * 8
      const on = i < Math.floor(filled)
      const edge = !on && i < filled
      ctx.fillStyle = g(on ? (moving && i === Math.floor(filled) - 1 ? 15 : 13) : edge ? 8 : 3)
      ctx.fillRect(x, 16, 6, 12)
      if (!on && !edge) {
        ctx.fillStyle = '#000'
        ctx.fillRect(x + 1, 17, 4, 10)
      }
    }
  }

  /**
   * What is being said, set like a page of a book: plain sentences, no marks,
   * in the same dots as everything else. Quieter than the word card under it.
   */
  private drawCaption(ctx: CanvasRenderingContext2D) {
    ctx.fillStyle = g(CAP_LEVEL)
    ctx.font = CAP_FONT
    ctx.textAlign = 'left'
    this.capLines.forEach((line, i) => {
      if (line) ctx.fillText(line, CAP_X, CAP_FIRST + i * CAP_PITCH)
    })
  }

  /**
   * The voice: a 7x7 square of dots. Sound spreads from the centre, low
   * frequencies in the core and high ones at the rim. The same square spins
   * while the model loads and shows a pause mark when nothing is listening.
   */
  private drawVoice(ctx: CanvasRenderingContext2D, now: number) {
    const N = 7
    const PITCH = 6
    const active = this.state === 'live' || this.state === 'demo' || this.state === 'voice'
    const bands = this.spectrum.bands
    const level = this.spectrum.level
    const arm = now / 260
    for (let r = 0; r < N; r++) {
      for (let c = 0; c < N; c++) {
        const dx = c - 3
        const dy = r - 3
        const d = Math.hypot(dx, dy)
        let lit = 3
        if (active) {
          const band = bands[Math.min(bands.length - 1, Math.round(d * 2.6))]
          let reach = level * 1.2 + band * 2.5 + 0.25 * Math.sin(now / 150 + dx * 1.3 + dy * 0.7)
          if (level < 0.03) reach = 0.75 + 0.45 * Math.sin(now / 520)
          if (d <= reach - 0.7) lit = 15
          else if (d <= reach) lit = 9
          if (d === 0 && lit < 9) lit = 9
        } else if (this.state === 'loading') {
          if (d === 0) lit = 9
          else {
            const a = Math.atan2(dy, dx)
            const behind = (((arm - a) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)
            if (behind < 0.7) lit = 15
            else if (behind < 1.9) lit = 8
          }
        } else if (this.state === 'paused') {
          if ((c === 2 || c === 4) && r >= 1 && r <= 5) lit = 12
        } else if (d === 0) {
          lit = 10
        }
        ctx.fillStyle = g(lit)
        const x = 2 + c * PITCH
        const y = 2 + r * PITCH
        ctx.fillRect(x + 1, y, 2, 4)
        ctx.fillRect(x, y + 1, 4, 2)
      }
    }
  }

  // ---------- bottom panel ----------

  private drawBottom(ctx: CanvasRenderingContext2D, now: number) {
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, W, BOT_H)
    ctx.textBaseline = 'alphabetic'
    if (this.screen === 'recap' && this.recap) return this.drawRecap(ctx, now)
    if (this.screen === 'catch') return this.drawList(ctx)
    if (this.pop) return this.drawPop(ctx, now)
    if (this.note && now < this.note.until) {
      let x = 14
      if (this.note.plane) {
        ctx.fillStyle = g(15)
        plane(ctx, x, 88, 1)
        x += 30
      }
      ctx.fillStyle = g(this.note.plane ? 15 : 8)
      ctx.font = this.note.plane ? `900 20px ${DISPLAY}` : `700 20px ${MONO}`
      ctx.textAlign = 'left'
      ctx.fillText(this.note.text, x, 103)
      if (this.note.plane) {
        // Delivered: a tick. Not delivered: a cross.
        const tx = x + ctx.measureText(this.note.text).width + 12
        ctx.strokeStyle = g(15)
        ctx.lineWidth = 2
        ctx.beginPath()
        if (this.note.plane === 'sent') {
          ctx.moveTo(tx, 97)
          ctx.lineTo(tx + 4, 102)
          ctx.lineTo(tx + 12, 91)
        } else {
          ctx.moveTo(tx, 92)
          ctx.lineTo(tx + 9, 102)
          ctx.moveTo(tx + 9, 92)
          ctx.lineTo(tx, 102)
        }
        ctx.stroke()
      }
      return
    }
    if (this.replyHint && now < this.replyHint.until) {
      // Someone wrote: a paper plane and their name. A tap answers.
      ctx.fillStyle = g(15)
      plane(ctx, 14, 88, 1)
      ctx.font = `900 20px ${DISPLAY}`
      ctx.textAlign = 'left'
      ctx.fillText(clip(ctx, this.replyHint.name, 220), 44, 104)
    }
  }

  private drawPop(ctx: CanvasRenderingContext2D, now: number) {
    const p = this.pop!
    const t = now - p.start
    const d = p.data

    // Left tile: the word, on its own layer so it can be revealed dot by dot.
    const [layer, lctx] = this.layer
    lctx.clearRect(0, 0, W, BOT_H)
    lctx.textBaseline = 'alphabetic'
    lctx.fillStyle = '#fff'
    // On a slow link the card stays inside the left tile: one picture, no seam in time.
    const size = fitDots(lctx, d.word, 900, [60, 50, 40, 30], this.lean ? TILE_W - 18 : 552)
    const meaningEnd = this.lean ? TILE_W - 4 : 564
    lctx.textAlign = 'left'
    const wordW = lctx.measureText(d.word).width
    const baseY = 64 + (size - 60) * 0.25
    lctx.fillText(d.word, 12, baseY)

    const flash = p.flashAt !== null && now - p.flashAt < FLASH_MS
    const reveal = this.revealMs ? Math.min(1, t / this.revealMs) : 1

    if (reveal < 1) {
      // Materialize: the word forms out of dots, left to right, behind a scan line.
      const top = Math.max(0, Math.round(baseY - size - 2))
      const rows = Math.min(BOT_H - top, size + 18)
      const img = lctx.getImageData(0, top, W, rows).data
      const CELL = 4
      for (let cy = 0; cy < Math.floor(rows / CELL); cy++) {
        for (let cx = 0; cx < W / CELL; cx++) {
          let a = 0
          for (let yy = 1; yy < CELL; yy += 2) for (let xx = 1; xx < CELL; xx += 2) a += img[((cy * CELL + yy) * W + cx * CELL + xx) * 4 + 3]
          if (a < 200) continue
          const threshold = cellNoise(cx, cy, p.seed) * 0.55 + ((cx * CELL) / (wordW + 40)) * 0.45
          if (threshold > reveal * 1.15) continue
          ctx.fillStyle = g(threshold > reveal * 0.9 ? 15 : 10)
          ctx.fillRect(cx * CELL + 1, top + cy * CELL + 1, 2, 2)
        }
      }
      ctx.fillStyle = g(15)
      ctx.fillRect(8 + (wordW + 24) * reveal, baseY - size + 4, 2, size + 4)
    } else if (flash) {
      ctx.fillStyle = g(15)
      ctx.beginPath()
      ctx.roundRect(5, baseY - size * 0.92, wordW + 14, size * 1.22, 5)
      ctx.fill()
      ctx.globalCompositeOperation = 'destination-out'
      ctx.drawImage(layer, 0, 0)
      ctx.globalCompositeOperation = 'source-over'
    } else {
      ctx.drawImage(layer, 0, 0)
    }

    // Under the word: its meaning. The only mark is a diamond for a word that
    // was due today (this counted as its review) or a plus for a word just caught.
    if (t > 300 || this.lean) {
      const level = t < this.revealMs ? 7 : 12
      let x = 13
      if (d.kind !== 'learning') {
        ctx.fillStyle = g(t < this.revealMs ? 7 : 15)
        if (d.kind === 'due') diamond(ctx, x + 6, 96, 6)
        else plus(ctx, x + 6, 96, 6)
        x += 22
      }
      ctx.fillStyle = g(level)
      ctx.textAlign = 'left'
      fitDots(ctx, d.meaning, 700, [30, 20], meaningEnd - x)
      ctx.fillText(clip(ctx, d.meaning, meaningEnd - x), x, 106)
    }

    // Leaving: everything dissolves into dots.
    if (p.end !== null) {
      const q = Math.min(1, (now - p.end) / POP_OUT_MS)
      ctx.fillStyle = '#000'
      const CELL = 4
      for (let cy = 0; cy < BOT_H / CELL; cy++) {
        for (let cx = 0; cx < W / CELL; cx++) {
          if (cellNoise(cx, cy, p.seed + 7) < q * 1.1) ctx.fillRect(cx * CELL, cy * CELL, CELL, CELL)
          else if (q > 0.35) {
            ctx.fillRect(cx * CELL, cy * CELL, 1, CELL)
            ctx.fillRect(cx * CELL, cy * CELL, CELL, 1)
          }
        }
      }
    }
  }

  /** Words to catch, or replies to send: the choice is bright with a pointer, the rest dim; the last row leaves without choosing. */
  private drawList(ctx: CanvasRenderingContext2D) {
    const reply = this.listKind === 'reply'
    const rows = [...this.catchItems, null]
    const ROW = 28
    rows.forEach((row, i) => {
      const y = 2 + i * ROW
      const selected = i === this.catchSel
      ctx.textAlign = 'left'
      if (selected) {
        // The pointer: a solid triangle.
        ctx.fillStyle = g(15)
        ctx.beginPath()
        ctx.moveTo(6, y + 6)
        ctx.lineTo(16, y + 13)
        ctx.lineTo(6, y + 20)
        ctx.closePath()
        ctx.fill()
      }
      if (!row) {
        // Leave: a cross.
        ctx.strokeStyle = g(selected ? 15 : 7)
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.moveTo(28, y + 8)
        ctx.lineTo(38, y + 18)
        ctx.moveTo(38, y + 8)
        ctx.lineTo(28, y + 18)
        ctx.stroke()
        return
      }
      ctx.font = `900 20px ${DISPLAY}`
      const label = clip(ctx, row.lemma, reply ? 520 : 228)
      const lw = ctx.measureText(label).width
      ctx.fillStyle = g(selected ? 15 : 8)
      ctx.fillText(label, 26, y + 20)
      if (!reply && row.meaning) {
        ctx.font = `700 20px ${DISPLAY}`
        ctx.fillStyle = g(selected ? 13 : 6)
        const mx = Math.max(268, 26 + lw + 24)
        ctx.fillText(clip(ctx, row.meaning, W - mx - 8), mx, y + 20)
      }
    })
  }

  /** Four numbers that count up: understood, your words heard, reviews done, words caught. */
  private drawRecap(ctx: CanvasRenderingContext2D, now: number) {
    const r = this.recap!
    const cells: [number, (cx: number, cy: number) => void][] = [
      [r.data.understood, () => undefined],
      [r.data.words, (cx, cy) => star(ctx, cx, cy, 10)],
      [r.data.reviews, (cx, cy) => diamond(ctx, cx, cy, 9)],
      [r.data.caught, (cx, cy) => plus(ctx, cx, cy, 8, 4)],
    ]
    cells.forEach(([value, icon], i) => {
      const x0 = i * 144
      const k = easeOut((now - r.start - i * 120) / 900)
      if (k <= 0) return
      const text = String(Math.round(value * k))
      ctx.font = `900 50px ${DISPLAY}`
      ctx.textAlign = 'left'
      let x = x0 + 14
      if (i > 0) {
        ctx.fillStyle = g(11)
        icon(x + 10, 58)
        x += 30
      }
      ctx.fillStyle = g(15)
      ctx.fillText(text, x, 78)
      if (i === 0) {
        const tw = ctx.measureText(text).width
        ctx.font = `700 20px ${MONO}`
        ctx.fillStyle = g(11)
        ctx.fillText('%', x + tw + 4, 78)
      }
    })
  }
}
