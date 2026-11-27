import { Chars } from './Type'
import { C, GLOW, dot } from '../theme'
import { clamp } from '../util'

export interface Lines {
  duration: number
  lines: { text: string; en: string | null; start: number; end: number }[]
}

/**
 * What is being said, in English, written out at the pace it is spoken: the
 * gloss for French lines, the sentence itself for English ones.
 */
export const Subtitles: React.FC<{ data: Lines; time: number; top?: number }> = ({ data, time, top = 892 }) => {
  const line = data.lines.find(l => time >= l.start - 0.05 && time <= l.end + 0.5)
  if (!line) return null
  const text = line.en ?? line.text
  const total = [...text].length
  const n = Math.floor(clamp((time - line.start + 0.05) / Math.max(0.4, line.end - line.start - 0.3)) * total)
  // Long lines step down a size instead of running off the board.
  const size = total > 58 ? 42 : 48
  return (
    <div style={{ position: 'absolute', left: 0, right: 0, top, textAlign: 'center', whiteSpace: 'pre', lineHeight: 1.2, ...dot(size), color: C.green, textShadow: GLOW.green }}>
      <Chars text={text} n={n} cursor={n < total} hot={n < total ? 1 : 0} />
    </div>
  )
}
