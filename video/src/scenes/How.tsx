import { AbsoluteFill, Img, staticFile, useCurrentFrame } from 'remotion'
import assets from '../data/assets.json'
import { Stage } from '../components/Stage'
import { Type } from '../components/Type'
import { C, GLOW, dot, f } from '../theme'
import { T } from '../timeline'
import { inOut, prog } from '../util'

const h = T.how
const ITEMS = [
  { at: h.n7a - h.start - 0.15, text: 'Speech recognition\nruns on your phone.' },
  { at: h.n7b - h.start - 0.15, text: 'No audio\never leaves it.' },
  { at: h.n7c - h.start - 0.15, text: 'Your words stay\non your phone.' },
]
const PHONE_W = 440
const PHONE_H = 952
// The second screenshot is the same page scrolled down; the capture script says by how much
// and where the caught word is in it.
const info = (assets as { phoneInfo?: { width: number; scroll: number; caught: { x: number; y: number; w: number; h: number } | null } | null }).phoneInfo
const K = info ? PHONE_W / info.width : 1
const SCROLL = info ? Math.round(info.scroll * K) : Math.round((1995 * PHONE_W) / 1170)
const RING = info?.caught
  ? { left: Math.round(info.caught.x * K) - 8, top: Math.round(info.caught.y * K) - 8, width: Math.round(info.caught.w * K) + 16, height: Math.round(info.caught.h * K) + 16 }
  : { left: 26, top: 508, width: PHONE_W - 52, height: 112 }

export const How: React.FC = () => {
  const frame = useCurrentFrame()
  // The phone slides up in steps, like a line feed.
  const rise = Math.round((1 - prog(frame, 2, f(0.55))) * 8) * 24
  const scroll = assets.phone2 ? prog(frame, f(ITEMS[2].at - 0.2), f(ITEMS[2].at + 1.3), inOut) : 0
  const ring = frame >= f(ITEMS[2].at + 1.35)
  const left = assets.phone ? 110 : 330
  return (
    <Stage>
      <AbsoluteFill>
        {ITEMS.map((item, i) => {
          const next = ITEMS[i + 1]
          const passed = next && frame >= f(next.at)
          return (
            <Type
              key={i}
              text={item.text}
              at={f(item.at)}
              cps={30}
              cursorColor={C.ink}
              style={{
                position: 'absolute',
                left,
                top: 196 + i * 232,
                ...dot(78),
                lineHeight: 1.12,
                color: passed ? 'rgba(242,242,236,0.5)' : C.ink,
                textShadow: passed ? undefined : GLOW.ink,
              }}
            />
          )
        })}

        {assets.phone && (
          <div style={{ position: 'absolute', left: 1338, top: 54 + rise, width: PHONE_W + 24, height: PHONE_H + 24, background: C.bg, border: `3px solid ${C.greenLine}`, opacity: frame < 2 ? 0 : 1 }}>
            <div style={{ position: 'absolute', left: 9, top: 9, width: PHONE_W, height: PHONE_H, overflow: 'hidden', background: '#0c0d0c' }}>
              <div style={{ position: 'absolute', left: 0, top: 0, transform: `translateY(${-Math.round(scroll * SCROLL)}px)` }}>
                <Img src={staticFile('phone/phone.png')} style={{ position: 'absolute', left: 0, top: 0, width: PHONE_W, height: PHONE_H }} />
                {assets.phone2 && <Img src={staticFile('phone/phone-2.png')} style={{ position: 'absolute', left: 0, top: SCROLL, width: PHONE_W, height: PHONE_H }} />}
              </div>
              {assets.phone2 && ring && (
                <div style={{ position: 'absolute', ...RING, border: `3px solid ${C.green}`, boxShadow: `0 0 ${frame < f(ITEMS[2].at + 1.35) + 5 ? 50 : 22}px rgba(60,250,68,0.6)` }} />
              )}
            </div>
          </div>
        )}
      </AbsoluteFill>
    </Stage>
  )
}
