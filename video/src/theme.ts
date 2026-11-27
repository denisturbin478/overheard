/*
 * One vocabulary for the whole video: an LED board. Flat black, green dots,
 * one off-white for the commentary, and a single dot-matrix typeface (Doto)
 * in three weights. Nothing is set in an ordinary typeface.
 */
export const C = {
  bg: '#040504',
  ink: '#F2F2EC',
  inkDim: 'rgba(242,242,236,0.6)',
  green: '#3CFA44',
  greenDim: '#27A82F',
  greenLine: '#1B6A22',
  unlit: 'rgba(120,170,128,0.11)',
}

export const F = {
  dot: 'Doto, monospace',
}

/**
 * Dot-matrix type at a size. A hairline stroke in the text colour fattens the
 * dots, so small lines stay readable on a phone and big ones look like lamps.
 */
export const dot = (size: number, weight: 500 | 700 | 900 = 900) => ({
  fontFamily: F.dot,
  fontWeight: weight,
  fontSize: size,
  WebkitTextStroke: `${(size * 0.026).toFixed(2)}px currentColor`,
})

export const GLOW = {
  green: '0 0 14px rgba(60,250,68,0.55)',
  ink: '0 0 12px rgba(242,242,236,0.22)',
}

export const FPS = 30
export const W = 1920
export const H = 1080

/** Seconds to frames. */
export const f = (seconds: number) => Math.round(seconds * FPS)
