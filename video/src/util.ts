import { Easing, interpolate } from 'remotion'

export const clamp = (v: number, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v))

/** 0..1 progress of `frame` between two frames, eased. */
export function prog(frame: number, from: number, to: number, easing: (t: number) => number = Easing.bezier(0.16, 1, 0.3, 1)): number {
  return interpolate(frame, [from, to], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing })
}

export const inOut = Easing.bezier(0.65, 0, 0.35, 1)
export const outExpo = Easing.bezier(0.16, 1, 0.3, 1)

/** Fades in over `fade` frames after `from`, out over `fade` frames before `to`. */
export function window(frame: number, from: number, to: number, fade = 10): number {
  return Math.min(prog(frame, from, from + fade, Easing.out(Easing.quad)), 1 - prog(frame, to - fade, to, Easing.in(Easing.quad)))
}

/** Stable pseudo-random 0..1 for a grid cell. */
export function noise(x: number, y: number, seed = 0): number {
  let h = (x * 374761393 + y * 668265263 + seed * 1442695041) | 0
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  h ^= h >>> 16
  return ((h >>> 0) % 10000) / 10000
}
