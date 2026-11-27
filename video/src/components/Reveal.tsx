import type { ReactNode } from 'react'
import { C } from '../theme'

/** Lights a block up column by column behind a scan bar, the way the word forms on the glasses. */
export const Reveal: React.FC<{ progress: number; width: number; height: number; step?: number; left?: number; top?: number; children: ReactNode }> = ({ progress, width, height, step = 12, left = 0, top = 0, children }) => {
  const shown = Math.min(width, Math.floor((progress * (width + step)) / step) * step)
  return (
    <div style={{ position: 'absolute', left, top, width, height }}>
      <div style={{ position: 'absolute', inset: 0, clipPath: `inset(-40px ${width - shown}px -40px -40px)` }}>{children}</div>
      {progress > 0 && progress < 1 && (
        <div style={{ position: 'absolute', left: shown, top: 0, width: Math.max(4, step / 2), height, background: C.green, boxShadow: `0 0 26px ${C.green}` }} />
      )}
    </div>
  )
}
