import { useCurrentFrame, useVideoConfig } from 'remotion'
import { Callout } from '../components/Callout'
import { GlassesView, zoomAt } from '../components/GlassesView'
import { Subtitles, type Lines } from '../components/Subtitles'
import { Type } from '../components/Type'
import hud from '../data/hud-en.json'
import lines from '../data/lines-en-standup.json'
import { moments } from '../events'
import { C, F, GLOW, f, dot } from '../theme'
import { T } from '../timeline'
import { inOut, prog } from '../util'

const e = T.english
const at = (clip: number) => f(e.clipAt - e.start + (clip - e.from))

const m = moments(hud, e.from)
const catchAt = m.catchAt ?? 20.5
const saved = m.saved ?? catchAt + 1.6
const lastDue = m.lastDue ?? 25.8

export const English: React.FC = () => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const clip = e.from + (frame / fps - (e.clipAt - e.start))
  const zoom = zoomAt(clip, [[lastDue - 0.1, lastDue + 1.7]], inOut)
  const playing = clip >= e.from
  return (
    <GlassesView scene="en" data={hud} ms={Math.max(e.from, clip) * 1000} zoom={zoom} enter={prog(frame, f(e.clipAt - e.start - 0.05), f(e.clipAt - e.start + 0.4))}>
      <Type
        text="It works in English, too."
        at={f(e.n5 - e.start)}
        out={f(e.clipAt - e.start - 0.4)}
        cursorColor={C.ink}
        style={{ position: 'absolute', left: 0, right: 0, top: 452, textAlign: 'center', ...dot(84, 900), color: C.ink, textShadow: GLOW.ink }}
      />
      <Callout from={at(e.from + 0.7)} to={at(catchAt - 0.25)} text="Same glasses. Same notebook. Another language." />
      <Callout from={at(catchAt + 0.1)} to={at(saved + 1.5)} text={`One tap catches “${m.savedWord || 'dashboard'}”.`} />
      <Callout from={at(lastDue + 0.1)} to={at(lastDue + 1.65)} text="Said “pull it off”. Matched “pull off”." />
      {playing && <Subtitles data={lines as Lines} time={clip} />}
    </GlassesView>
  )
}
