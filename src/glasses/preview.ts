import { HUD_HEIGHT, HUD_WIDTH, TILE_WIDTH, type HudSink, type Tile } from './hud'

/*
 * The glasses display drawn on the page, for when the app is opened in a
 * plain browser (no Even App, no glasses). It receives exactly what the
 * glasses would, at the same pace: four grey image tiles and, when the
 * captions are left to the glasses' own font, the caption text.
 */

// Display brightness for the 16 raw levels, as measured in the Even Hub simulator.
const LEVEL_ALPHA = [0, 96, 131, 157, 179, 197, 214, 230, 244, 255, 255, 255, 255, 255, 255, 255]
const SCALE = 2

export class PreviewSink implements HudSink {
  private ctx: CanvasRenderingContext2D
  private scratch = document.createElement('canvas')
  private captionArea = { y: 46, height: 124 }

  constructor(private canvas: HTMLCanvasElement) {
    canvas.width = HUD_WIDTH * SCALE
    canvas.height = HUD_HEIGHT * SCALE
    this.ctx = canvas.getContext('2d')!
    this.ctx.imageSmoothingEnabled = false
  }

  async create(caption: { y: number; height: number }) {
    this.captionArea = caption
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
  }

  async rebuild(caption: { y: number; height: number }) {
    return this.create(caption)
  }

  async caption(text: string) {
    const { ctx } = this
    const { y, height } = this.captionArea
    ctx.clearRect(0, y * SCALE, this.canvas.width, height * SCALE)
    ctx.save()
    ctx.beginPath()
    ctx.rect(0, y * SCALE, this.canvas.width, height * SCALE)
    ctx.clip()
    ctx.fillStyle = '#42ff73'
    ctx.font = `300 ${21 * SCALE}px Inter, -apple-system, "Segoe UI", system-ui, sans-serif`
    ctx.textBaseline = 'alphabetic'
    const maxWidth = (HUD_WIDTH - 20) * SCALE
    let line = 0
    for (const paragraph of text.split('\n')) {
      let current = ''
      for (const word of paragraph.split(' ')) {
        const next = current ? `${current} ${word}` : word
        if (ctx.measureText(next).width > maxWidth && current) {
          ctx.fillText(current, 10 * SCALE, (y + 30 + line * 27) * SCALE)
          line++
          current = word
        } else current = next
      }
      ctx.fillText(current, 10 * SCALE, (y + 30 + line * 27) * SCALE)
      line++
    }
    ctx.restore()
  }

  async tile(tile: Tile, source: HTMLCanvasElement) {
    // Grey levels become green light, through the display's brightness curve.
    const sctx = source.getContext('2d', { willReadFrequently: true })!
    const img = sctx.getImageData(0, 0, TILE_WIDTH, tile.h)
    const d = img.data
    for (let i = 0; i < d.length; i += 4) {
      const alpha = LEVEL_ALPHA[d[i] >> 4]
      d[i] = 66
      d[i + 1] = 255
      d[i + 2] = 115
      d[i + 3] = alpha
    }
    this.scratch.width = TILE_WIDTH
    this.scratch.height = tile.h
    this.scratch.getContext('2d')!.putImageData(img, 0, 0)
    this.ctx.clearRect(tile.x * SCALE, tile.y * SCALE, TILE_WIDTH * SCALE, tile.h * SCALE)
    this.ctx.drawImage(this.scratch, tile.x * SCALE, tile.y * SCALE, TILE_WIDTH * SCALE, tile.h * SCALE)
  }

  async exit() {
    // Nothing to close in a browser.
  }
}
