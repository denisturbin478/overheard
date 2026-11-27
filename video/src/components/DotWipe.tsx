import { useCallback } from 'react'
import { useCurrentFrame } from 'remotion'
import { DotCanvas } from './DotCanvas'
import { clamp, noise } from '../util'

/**
 * Scene change: the picture dissolves into a field of dots and comes back.
 * `at` is the frame of full cover, relative to the composition.
 */
export const DotWipe: React.FC<{ at: number; before?: number; after?: number }> = ({ at, before = 9, after = 12 }) => {
  const frame = useCurrentFrame()
  const d = frame - at
  const active = d >= -before - 1 && d <= after + 1
  // Dots grow over the old scene, then shrink away from the new one.
  const cover = d < 0 ? clamp(1 + d / before) : clamp(1 - d / after)
  const draw = useCallback(
    (ctx: CanvasRenderingContext2D) => {
      if (cover <= 0) return
      const pitch = 40
      ctx.fillStyle = '#040504'
      for (let y = 0; y <= 1080 / pitch; y++) {
        for (let x = 0; x <= 1920 / pitch; x++) {
          const lag = noise(x, y, 11) * 0.35 + (x / 48) * 0.25
          const r = clamp(cover * 1.6 - lag) * pitch * 0.78
          if (r <= 0.5) continue
          ctx.beginPath()
          ctx.arc(x * pitch, y * pitch, r, 0, Math.PI * 2)
          ctx.fill()
        }
      }
    },
    [cover],
  )
  if (!active) return null
  return <DotCanvas width={1920} height={1080} draw={draw} tick={frame} style={{ left: 0, top: 0 }} />
}
