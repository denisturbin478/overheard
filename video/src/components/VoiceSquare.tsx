import { useCallback } from 'react'
import { DotCanvas } from './DotCanvas'
import { clamp, noise } from '../util'

export interface Bands {
  fps: number
  bands: number[][]
}

/**
 * The voice as a square of dots: sound starts in the centre and spreads
 * outwards, low frequencies in the middle, each ring a moment later than
 * the one inside it. The big sibling of the 7x7 square in the glasses header,
 * driven by the real spectrum of the clip audio.
 */
export const VoiceSquare: React.FC<{
  data: Bands | null
  /** Clip time in seconds; null draws the quiet, breathing centre. */
  time: number | null
  frame: number
  /** Dots per side (odd). */
  n?: number
  pitch?: number
  dot?: number
  x: number
  y: number
  presence?: number
  glow?: number
  /** Extra reach for small squares, where the plain level lights only the centre. */
  gain?: number
  /** Brightness of the dots that are off. */
  unlit?: number
}> = ({ data, time, frame, n = 21, pitch = 18, dot = 10, x, y, presence = 1, glow = 16, gain = 1, unlit = 0.15 }) => {
  const size = n * pitch
  const draw = useCallback(
    (ctx: CanvasRenderingContext2D) => {
      const c = (n - 1) / 2
      for (let j = 0; j < n; j++) {
        for (let i = 0; i < n; i++) {
          const q = Math.hypot(i - c, j - c) / c
          let v: number
          if (data && time !== null) {
            const k = clamp(Math.round((time - q * 0.16) * data.fps), 0, data.bands.length - 1)
            const row = data.bands[k]
            const overall = row.reduce((a, b) => a + b, 0) / row.length / 99
            const band = row[Math.min(row.length - 1, Math.floor(q * (row.length - 1) * 0.8))] / 99
            v = Math.min(1, Math.pow(0.5 * overall + 0.5 * band, 0.8) * 1.2 * gain)
          } else {
            v = 0.17 + 0.08 * Math.sin(frame / 13)
          }
          const threshold = 0.06 + 0.62 * q + (noise(i, j, Math.floor(frame / 3)) - 0.5) * 0.07
          let a = unlit
          let r = dot * 0.27
          if (v > threshold) {
            a = 1
            r = dot / 2
          } else if (v > threshold - 0.1) {
            a = 0.5
            r = dot * 0.38
          }
          ctx.fillStyle = a > 0.45 ? `rgba(60,250,68,${a * presence})` : `rgba(120,190,130,${a * presence})`
          ctx.beginPath()
          ctx.arc(i * pitch + pitch / 2, j * pitch + pitch / 2, r, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    },
    [data, time, frame, n, pitch, dot, presence, gain, unlit],
  )
  return (
    <DotCanvas
      width={size}
      height={size}
      draw={draw}
      tick={frame}
      style={{ left: x - size / 2, top: y - size / 2, filter: glow ? `drop-shadow(0 0 ${glow}px rgba(60,250,68,${0.45 * presence}))` : undefined }}
    />
  )
}
