import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion'
import bands from '../data/bands-fr-weekend.json'
import { Reveal } from '../components/Reveal'
import { Stage } from '../components/Stage'
import { Chars, Type } from '../components/Type'
import { VoiceSquare } from '../components/VoiceSquare'
import { C, F, GLOW, f, dot } from '../theme'
import { T } from '../timeline'
import { clamp, prog } from '../util'

// "Bon, on va se débrouiller quand même." as it is spoken in the clip (seconds of clip time).
const LINE = 'Bon, on va se débrouiller quand même.'
const LINE_START = 22.309
const LINE_END = 24.213
const KEY_FROM = LINE.indexOf('se débrouiller')
const KEY_TO = KEY_FROM + 'se débrouiller'.length

export const Hook: React.FC = () => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const t = frame / fps
  const h = T.hook
  const speaking = t >= h.lineAt && t <= h.lineAt + (h.lineTo - h.lineFrom)
  const clip = h.lineFrom + (t - h.lineAt)
  const total = [...LINE].length
  const n = Math.floor(clamp((clip - LINE_START) / (LINE_END - LINE_START - 0.1)) * total)
  const lit = frame >= f(3.05)
  const cardIn = prog(frame, f(h.n1 - 0.3), f(h.n1 + 0.25))
  const heard = frame >= f(h.n2 + 0.3)
  const flash = heard && frame < f(h.n2 + 0.3) + 5

  return (
    <Stage>
      <AbsoluteFill>
        <VoiceSquare data={bands} time={speaking ? clip : null} frame={frame} x={960} y={252} pitch={20} dot={11} presence={speaking ? 1 : 0.8} />

        <div style={{ position: 'absolute', left: 0, right: 0, top: 506, textAlign: 'center', whiteSpace: 'pre', ...dot(74, 900), color: C.ink, textShadow: GLOW.ink, letterSpacing: '0.01em' }}>
          <Chars
            text={LINE}
            n={n}
            cursor={t >= h.lineAt && n < total}
            hot={n < total ? 1 : 0}
            accent={i => (lit && i >= KEY_FROM && i < KEY_TO ? { color: C.green, textShadow: '0 0 22px rgba(60,250,68,0.75)' } : undefined)}
          />
        </div>

        {/* The notebook entry this word has been sitting in. */}
        <Reveal progress={cardIn} width={1180} height={176} left={370} top={656} step={14}>
          <div style={{ position: 'absolute', inset: 0, background: C.bg, border: `3px solid ${heard ? C.green : C.greenLine}`, boxShadow: flash ? `0 0 60px ${C.green}` : heard ? '0 0 28px rgba(60,250,68,0.35)' : undefined }}>
            <div style={{ position: 'absolute', left: 32, top: 18, whiteSpace: 'pre', ...dot(56), color: C.green, textShadow: GLOW.green }}>se débrouiller</div>
            <div style={{ position: 'absolute', left: 540, top: 34, whiteSpace: 'pre', ...dot(40), color: C.ink }}>to manage, get by</div>
            <div style={{ position: 'absolute', left: 34, top: 106, whiteSpace: 'pre', ...dot(40), color: heard ? C.green : 'rgba(242,242,236,0.72)', textShadow: heard ? GLOW.green : undefined }}>
              {heard ? 'Heard just now. Counted as a review.' : 'Saved three weeks ago. Due today.'}
            </div>
          </div>
        </Reveal>

        <Type
          text="You saved this word three weeks ago."
          at={f(h.n1)}
          out={f(h.n2 - 0.3)}
          cursorColor={C.ink}
          style={{ position: 'absolute', left: 0, right: 0, top: 890, textAlign: 'center', ...dot(56, 900), color: C.ink, textShadow: GLOW.ink }}
        />
        <Type
          text="Today, someone finally said it."
          at={f(h.n2)}
          cursorColor={C.ink}
          style={{ position: 'absolute', left: 0, right: 0, top: 890, textAlign: 'center', ...dot(56, 900), color: C.ink, textShadow: GLOW.ink }}
        />
      </AbsoluteFill>
    </Stage>
  )
}
