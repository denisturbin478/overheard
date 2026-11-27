import type { CSSProperties, ReactNode } from 'react'
import { useCurrentFrame, useVideoConfig } from 'remotion'
import { C } from '../theme'

/**
 * A line as a matrix display shows it: `n` characters are lit, the next cell
 * is a block cursor, the rest are dark but keep their place, so centred text
 * never shifts while it is being written.
 */
export const Chars: React.FC<{
  text: string
  n: number
  cursor?: boolean
  /** How many of the newest characters burn brighter. */
  hot?: number
  hotColor?: string
  cursorColor?: string
  accent?: (index: number, ch: string) => CSSProperties | undefined
}> = ({ text, n, cursor = false, hot = 0, hotColor = '#FFFFFF', cursorColor = C.green, accent }) => {
  const out: ReactNode[] = []
  let i = 0
  for (const ch of text) {
    const index = i++
    if (ch === '\n') {
      out.push(<br key={index} />)
      continue
    }
    if (index < n) {
      const fresh = hot > 0 && index >= n - hot
      out.push(
        <span key={index} style={{ ...accent?.(index, ch), ...(fresh ? { color: hotColor } : null) }}>
          {ch}
        </span>,
      )
    } else if (index === n && cursor) {
      out.push(
        <span key={index} style={{ background: cursorColor, color: 'transparent', boxShadow: `0 0 16px ${cursorColor}` }}>
          {ch === ' ' ? ' ' : ch}
        </span>,
      )
    } else {
      out.push(
        <span key={index} style={{ visibility: 'hidden' }}>
          {ch}
        </span>,
      )
    }
  }
  return <>{out}</>
}

/** Typed text: characters light up one by one behind a block cursor, and are wiped the same way at `out`. */
export const Type: React.FC<{
  text: string
  /** Frame (in the current sequence) the first character appears. */
  at: number
  /** Characters per second. */
  cps?: number
  /** Frame the line starts to be wiped. */
  out?: number
  style?: CSSProperties
  accent?: (index: number, ch: string) => CSSProperties | undefined
  cursorColor?: string
}> = ({ text, at, cps = 34, out, style, accent, cursorColor }) => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const total = [...text].length
  let n = Math.max(0, Math.min(total, Math.floor(((frame - at) * cps) / fps)))
  let wiping = false
  if (out !== undefined && frame >= out) {
    n = Math.max(0, n - Math.floor(((frame - out) * 220) / fps))
    wiping = true
  }
  if (frame < at || (wiping && n === 0)) return null
  const typing = n < total
  return (
    <div style={{ whiteSpace: 'pre-wrap', ...style }}>
      <Chars text={text} n={n} cursor={typing} hot={typing && !wiping ? 2 : 0} accent={accent} cursorColor={cursorColor} />
    </div>
  )
}
