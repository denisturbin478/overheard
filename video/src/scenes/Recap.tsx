import { useCurrentFrame, useVideoConfig } from 'remotion'
import { Callout } from '../components/Callout'
import { GlassesView } from '../components/GlassesView'
import hud from '../data/hud-fr.json'
import { moments } from '../events'
import { f } from '../theme'
import { T } from '../timeline'
import { inOut, prog } from '../util'

const r = T.recap
// Join the capture half a second before the double tap that opens the recap.
const from = (moments(hud).recap ?? 33.6) - 0.5

export const Recap: React.FC = () => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const clip = from + Math.max(0, frame / fps - (r.capAt - r.start))
  const len = r.end - r.start
  const zoom = prog(frame, f(0.7), f(1.75), inOut)
  return (
    <GlassesView scene="fr" data={hud} ms={clip * 1000} zoom={zoom} enter={prog(frame, f(0.1), f(0.5))}>
      <Callout from={f(1.5)} to={f(len - 0.7)} text="Every conversation ends with a recap." />
    </GlassesView>
  )
}
