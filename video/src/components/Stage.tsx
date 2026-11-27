import { AbsoluteFill } from 'remotion'
import type { ReactNode } from 'react'
import { C } from '../theme'

/** The board everything is shown on: flat black with a faint grid of unlit dots. */
export const Stage: React.FC<{ grid?: number; children?: ReactNode }> = ({ grid = 1, children }) => (
  <AbsoluteFill style={{ background: C.bg, overflow: 'hidden' }}>
    <AbsoluteFill
      style={{
        opacity: grid,
        backgroundImage: `radial-gradient(circle, ${C.unlit} 1.5px, transparent 2.1px)`,
        backgroundSize: '24px 24px',
        backgroundPosition: '12px 12px',
      }}
    />
    {children}
  </AbsoluteFill>
)
