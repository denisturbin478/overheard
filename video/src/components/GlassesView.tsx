import { AbsoluteFill, useCurrentFrame } from 'remotion'
import type { ReactNode } from 'react'
import { Hud, type HudData } from './Hud'
import { Stage } from './Stage'

/** Where the display sits at rest: 2.5x, centred, in the upper part of the frame. */
const BASE = 2.5
export const HUD_X = (1920 - 576 * BASE) / 2
export const HUD_Y = 62
const FOCUS_X = 960
/** Centre of the bottom strip of the display (about y 190 to 288), where the heard word appears. */
const FOCUS_Y = HUD_Y + 238 * BASE
const ZOOM = 1.28
const ZOOM_TO_Y = 468

/**
 * The glasses display on the board. `zoom` (0..1) pushes the camera in on the
 * bottom band until the display runs past the edges of the frame.
 */
export const GlassesView: React.FC<{
  scene: 'fr' | 'en'
  data: HudData
  /** Capture time in ms. */
  ms: number
  zoom: number
  /** Optional sideways slide of the zoomed picture. The word card uses the full width, so the default is none. */
  shift?: number
  /** 0..1 entrance of the display. */
  enter?: number
  children?: ReactNode
}> = ({ scene, data, ms, zoom, shift = 0, enter = 1, children }) => {
  const frame = useCurrentFrame()
  const scale = 1 + zoom * (ZOOM - 1)
  const lift = (ZOOM_TO_Y - FOCUS_Y) * zoom
  // The display comes on like a lamp: two dim frames, then full.
  const on = enter <= 0 ? 0 : enter < 0.25 ? 0.35 : enter < 0.5 ? 0.7 : 1
  return (
    <Stage grid={1 - zoom * 0.5}>
      <AbsoluteFill style={{ transformOrigin: `${FOCUS_X}px ${FOCUS_Y}px`, transform: `translate(${shift * zoom}px, ${lift}px) scale(${scale})`, opacity: on }}>
        <div style={{ position: 'absolute', left: HUD_X, top: HUD_Y }}>
          <Hud scene={scene} data={data} ms={ms} scale={BASE} />
        </div>
      </AbsoluteFill>
      {/* A flat band keeps the lines under the display readable when the camera is in. */}
      <AbsoluteFill style={{ top: 770, height: 310, background: '#040504', opacity: zoom > 0.02 ? 1 : 0 }} />
      {children}
      <span style={{ display: 'none' }}>{frame}</span>
    </Stage>
  )
}

/** Camera zoom 0..1 from a list of [in, out] windows, in seconds of capture time. */
export function zoomAt(t: number, windows: [number, number][], ease: (x: number) => number): number {
  let z = 0
  for (const [a, b] of windows) {
    const up = ease(Math.max(0, Math.min(1, (t - a) / 0.75)))
    const down = ease(Math.max(0, Math.min(1, (t - b) / 0.85)))
    z = Math.max(z, up * (1 - down))
  }
  return z
}
