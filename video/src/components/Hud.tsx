import { Img, staticFile } from 'remotion'

export interface HudData {
  frames: { file: string; t: number }[]
  events: { t: number; type: string; text: string }[]
}

/** The display frame that was on the glasses at capture time `ms`. */
export function frameAt(data: HudData, ms: number): string {
  const fr = data.frames
  let lo = 0
  let hi = fr.length - 1
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1
    if (fr[mid].t <= ms) lo = mid
    else hi = mid - 1
  }
  return fr[lo].file
}

/**
 * The glasses display, played back from the simulator capture (576x288,
 * brightness in the alpha channel, pre-enlarged 3x with hard pixels). Two
 * blurred copies under the sharp one give the micro-LED its glow.
 */
export const Hud: React.FC<{ scene: 'fr' | 'en' | 'tg'; data: HudData; ms: number; scale?: number; glow?: number }> = ({ scene, data, ms, scale = 2.5, glow = 1 }) => {
  const src = staticFile(`hud3/${scene}/${frameAt(data, ms)}`)
  const w = 576 * scale
  const h = 288 * scale
  const layer = { position: 'absolute' as const, left: 0, top: 0, width: w, height: h }
  return (
    <div style={{ position: 'relative', width: w, height: h }}>
      <Img src={src} style={{ ...layer, filter: `blur(${7 * scale}px)`, opacity: 0.4 * glow }} />
      <Img src={src} style={{ ...layer, filter: `blur(${1.6 * scale}px)`, opacity: 0.5 * glow }} />
      <Img src={src} style={layer} />
    </div>
  )
}
