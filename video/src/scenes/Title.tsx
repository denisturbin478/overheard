import { Easing, useCurrentFrame } from 'remotion'
import { Reveal } from '../components/Reveal'
import { Stage } from '../components/Stage'
import { Type } from '../components/Type'
import { C, F, GLOW, f, dot } from '../theme'
import { prog } from '../util'

const SIZE = 250
const WIDTH = Math.round(9 * SIZE * 0.6)

export const Title: React.FC = () => {
  const frame = useCurrentFrame()
  const sweep = prog(frame, f(0.1), f(1.25), Easing.inOut(Easing.quad))
  return (
    <Stage>
      <Reveal progress={sweep} width={WIDTH + 40} height={300} left={(1920 - WIDTH) / 2 - 20} top={250} step={Math.round(SIZE / 10)}>
        <div style={{ position: 'absolute', left: 20, top: 0, whiteSpace: 'pre', ...dot(SIZE, 900), lineHeight: '300px', color: C.green, textShadow: '0 0 34px rgba(60,250,68,0.6)' }}>Overheard</div>
      </Reveal>
      <Type
        text="Your vocabulary, caught in real speech."
        at={f(2.05)}
        cps={30}
        cursorColor={C.ink}
        style={{ position: 'absolute', left: 0, right: 0, top: 618, textAlign: 'center', ...dot(58, 900), color: C.ink, textShadow: GLOW.ink }}
      />
      <Type
        text="for Even Realities G2"
        at={f(3.75)}
        cps={30}
        cursorColor={C.inkDim}
        style={{ position: 'absolute', left: 0, right: 0, top: 740, textAlign: 'center', ...dot(44, 900), color: 'rgba(242,242,236,0.72)' }}
      />
    </Stage>
  )
}
