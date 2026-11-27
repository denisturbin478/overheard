import { Type } from './Type'
import { C, GLOW, dot } from '../theme'

/** One typed line under the display that says what is happening. Frames are relative to the current sequence. */
export const Callout: React.FC<{ from: number; to: number; text: string; top?: number; size?: number }> = ({ from, to, text, top = 800, size = 54 }) => (
  <Type
    text={text}
    at={from}
    out={to}
    cps={38}
    cursorColor={C.ink}
    style={{
      position: 'absolute',
      left: 0,
      right: 0,
      top,
      textAlign: 'center',
      ...dot(size),
      lineHeight: 1.15,
      letterSpacing: '0.01em',
      color: C.ink,
      textShadow: GLOW.ink,
    }}
  />
)
