import { AbsoluteFill, Easing, useCurrentFrame } from 'remotion'
import { Reveal } from '../components/Reveal'
import { Stage } from '../components/Stage'
import { Type } from '../components/Type'
import { C, F, GLOW, f, dot } from '../theme'
import { T } from '../timeline'
import { prog } from '../util'

const SIZE = 200
const WIDTH = Math.round(9 * SIZE * 0.6)

export const Outro: React.FC = () => {
  const frame = useCurrentFrame()
  const len = T.outro.end - T.outro.start
  const sweep = prog(frame, f(0.1), f(1.0), Easing.inOut(Easing.quad))
  // The board switches off in three steps at the very end.
  const left = f(len) - frame
  const power = left > 9 ? 1 : left > 6 ? 0.6 : left > 3 ? 0.25 : 0
  const line = { position: 'absolute' as const, left: 0, right: 0, textAlign: 'center' as const }
  return (
    <Stage>
      <AbsoluteFill style={{ opacity: power }}>
        <Reveal progress={sweep} width={WIDTH + 40} height={250} left={(1920 - WIDTH) / 2 - 20} top={196} step={SIZE / 10}>
          <div style={{ position: 'absolute', left: 20, top: 0, whiteSpace: 'pre', ...dot(SIZE, 900), lineHeight: '250px', color: C.green, textShadow: '0 0 30px rgba(60,250,68,0.6)' }}>Overheard</div>
        </Reveal>
        <Type text="Learn from the world around you." at={f(1.6)} cps={30} cursorColor={C.ink} style={{ ...line, top: 492, ...dot(62, 900), color: C.ink, textShadow: GLOW.ink }} />
        <Type text="French and English · offline speech · Worden · Telegram bot" at={f(2.9)} cps={60} cursorColor={C.inkDim} style={{ ...line, top: 632, ...dot(40, 900), color: 'rgba(242,242,236,0.72)' }} />
        <Type text="github.com/denisturbin478/overheard" at={f(3.7)} cps={60} style={{ ...line, top: 742, ...dot(46, 900), color: C.green, textShadow: GLOW.green }} />
        <Type text="Heads Up · Even Realities Hackathon 2026" at={f(4.3)} cps={60} cursorColor={C.inkDim} style={{ ...line, top: 836, ...dot(38, 900), color: 'rgba(242,242,236,0.72)' }} />
      </AbsoluteFill>
    </Stage>
  )
}
