import { useCurrentFrame, useVideoConfig } from 'remotion'
import { Callout } from '../components/Callout'
import { GlassesView, zoomAt } from '../components/GlassesView'
import { Subtitles, type Lines } from '../components/Subtitles'
import { Type } from '../components/Type'
import hud from '../data/hud-fr.json'
import lines from '../data/lines-fr-weekend.json'
import { moments } from '../events'
import { C, F, GLOW, f, dot } from '../theme'
import { T } from '../timeline'
import { inOut, prog } from '../util'

const g = T.glasses
/** Frame (in this scene) of a capture time in seconds. */
const at = (clip: number) => f(g.clip0 - g.start + clip)

const m = moments(hud)
const learning = m.learning ?? 5
const due = m.due ?? 13
const catchAt = m.catchAt ?? 22.3
const swipe = m.swipe ?? catchAt + 1.4
const saved = m.saved ?? catchAt + 2.5
const lastPop = m.lastPop ?? 30

export const Glasses: React.FC = () => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const clip = frame / fps - (g.clip0 - g.start)
  // Push in on the card for the first word, the first review, and the whole catch.
  const zoom = zoomAt(
    clip,
    [
      [learning - 0.1, learning + 2.65],
      [due - 0.1, due + 2.85],
      [catchAt - 0.1, m.dueAfterSaved ? m.dueAfterSaved + 1.35 : saved + 2.1],
    ],
    inOut,
  )
  return (
    <GlassesView scene="fr" data={hud} ms={Math.max(-900, clip * 1000)} zoom={zoom} enter={prog(frame, f(0.15), f(0.6))}>
      <Type
        text="Now, a live conversation. Just listen."
        at={f(g.n4 - g.start)}
        out={at(0.3)}
        cursorColor={C.ink}
        style={{ position: 'absolute', left: 0, right: 0, top: 830, textAlign: 'center', ...dot(60, 900), color: C.ink, textShadow: GLOW.ink }}
      />
      <Callout from={at(0.75)} to={at(learning - 0.55)} text="It listens with you and writes what it hears." />
      <Callout from={at(learning + 0.3)} to={at(Math.min(learning + 4.3, due - 0.5))} text="A word you're learning lights up as it is said." />
      <Callout from={at(due + 0.3)} to={at(due + 4.3)} text="It was due today. Hearing it counts as the review." />
      <Callout from={at(catchAt + 0.05)} to={at(swipe - 0.15)} text="Missed a word? Tap the temple." />
      <Callout from={at(swipe + 0.04)} to={at(saved - 0.1)} text="Swipe to pick." />
      <Callout from={at(saved + 0.15)} to={at(saved + 3.8)} text="Saved, with the sentence you heard." />
      <Callout from={at(saved + 4.2)} to={at(Math.max(saved + 6.6, lastPop + 1.9))} text="And a live meter of how much you follow." />
      <Subtitles data={lines as Lines} time={clip} />
    </GlassesView>
  )
}
