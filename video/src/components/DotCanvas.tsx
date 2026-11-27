import { useLayoutEffect, useRef } from 'react'
import type { CSSProperties } from 'react'

/** A canvas redrawn synchronously for every frame, so renders are deterministic. */
export const DotCanvas: React.FC<{
  width: number
  height: number
  draw: (ctx: CanvasRenderingContext2D) => void
  style?: CSSProperties
  /** Anything that should trigger a redraw (usually the frame number). */
  tick: number | string
}> = ({ width, height, draw, style, tick }) => {
  const ref = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    const ctx = ref.current?.getContext('2d')
    if (!ctx) return
    ctx.clearRect(0, 0, width, height)
    draw(ctx)
  }, [tick, width, height, draw])
  return <canvas ref={ref} width={width} height={height} style={{ position: 'absolute', ...style }} />
}
