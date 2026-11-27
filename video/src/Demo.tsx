import { AbsoluteFill, Audio, Sequence, interpolate, staticFile } from 'remotion'
import { DotWipe } from './components/DotWipe'
import hudEn from './data/hud-en.json'
import hudFr from './data/hud-fr.json'
import hudTg from './data/hud-tg.json'
import { useFonts } from './fonts'
import { English } from './scenes/English'
import { Glasses } from './scenes/Glasses'
import { Hook } from './scenes/Hook'
import { How } from './scenes/How'
import { Outro } from './scenes/Outro'
import { Recap } from './scenes/Recap'
import { Telegram, tgScene } from './scenes/Telegram'
import { Title } from './scenes/Title'
import { C, f } from './theme'
import { T, TOTAL } from './timeline'

const FR_VOL = 0.9
const EN_VOL = 1
const VOICE_VOL = 0.95

const Voice: React.FC<{ id: string; at: number }> = ({ id, at }) => (
  <Sequence from={f(at)} layout="none">
    <Audio src={staticFile(`audio/${id}.wav`)} volume={VOICE_VOL} />
  </Sequence>
)

/** Soft UI sounds on the moments the display reacts. */
const Ticks: React.FC<{ events: { t: number; type: string; text: string }[]; clip0: number; from: number; to: number }> = ({ events, clip0, from, to }) => (
  <>
    {events
      .filter(e => (e.type === 'pop' || e.type === 'input') && e.t / 1000 >= from && e.t / 1000 <= to)
      .map((e, i) => {
        const saved = e.type === 'pop' && e.text.startsWith('saved')
        const file = saved ? 'chime' : e.type === 'input' ? 'tick-low' : 'tick'
        return (
          <Sequence key={i} from={f(clip0 + e.t / 1000)} layout="none">
            <Audio src={staticFile(`audio/${file}.wav`)} volume={saved ? 0.3 : e.type === 'input' ? 0.26 : 0.32} />
          </Sequence>
        )
      })}
  </>
)

export const Demo: React.FC = () => {
  const ready = useFonts()
  if (!ready) return <AbsoluteFill style={{ background: C.bg }} />
  const scenes: [keyof typeof T, React.FC][] = [
    ['hook', Hook],
    ['title', Title],
    ['telegram', Telegram],
    ['glasses', Glasses],
    ['english', English],
    ['recap', Recap],
    ['how', How],
    ['outro', Outro],
  ]
  const enClip0 = T.english.clipAt - T.english.from
  const voiceAt = (hudTg.events.find(e => e.type === 'voice-start')?.t ?? 14540) / 1000
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      {scenes.map(([key, Scene]) => (
        <Sequence key={key} from={f(T[key].start)} durationInFrames={f(T[key].end) - f(T[key].start)}>
          <Scene />
        </Sequence>
      ))}
      {scenes.slice(1).map(([key]) => (
        <DotWipe key={key} at={f(T[key].start)} />
      ))}

      {/* Ambient bed: far below the voices, slow fades. */}
      <Audio
        src={staticFile('audio/pad.wav')}
        volume={frame => 0.2 * interpolate(frame, [0, f(2.5), TOTAL - f(3), TOTAL - 4], [0, 1, 1, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })}
      />

      {/* The French line of the hook. */}
      <Sequence from={f(T.hook.lineAt)} durationInFrames={f(T.hook.lineTo - T.hook.lineFrom)} layout="none">
        <Audio src={staticFile('audio/fr-weekend.wav')} startFrom={f(T.hook.lineFrom)} volume={FR_VOL} />
      </Sequence>
      <Sequence from={f(T.hook.lineAt + 2.15)} layout="none">
        <Audio src={staticFile('audio/tick.wav')} volume={0.3} />
      </Sequence>
      <Sequence from={f(T.hook.n2 + 0.25)} layout="none">
        <Audio src={staticFile('audio/chime.wav')} volume={0.28} />
      </Sequence>
      <Sequence from={f(T.title.start + 1.15)} layout="none">
        <Audio src={staticFile('audio/chime.wav')} volume={0.24} />
      </Sequence>

      {/* The French voice message, in sync with the capture. */}
      <Sequence from={f(T.glasses.clip0)} layout="none">
        <Audio src={staticFile('audio/fr-weekend.wav')} volume={FR_VOL} />
      </Sequence>
      <Ticks events={hudFr.events} clip0={T.glasses.clip0} from={0} to={T.glasses.end - T.glasses.clip0 - 0.6} />

      {/* The English stand-up, joined mid-meeting. */}
      <Sequence from={f(T.english.clipAt)} layout="none">
        <Audio src={staticFile('audio/en-standup.wav')} startFrom={f(T.english.from)} volume={EN_VOL} />
      </Sequence>
      <Ticks events={hudEn.events} clip0={enClip0} from={T.english.from + 0.2} to={T.english.end - enClip0 - 0.6} />

      {/* Telegram: the voice note plays in real time; pops and taps tick. */}
      <Sequence from={f(T.telegram.start + tgScene(voiceAt))} layout="none">
        <Audio src={staticFile('audio/tg-voice.wav')} volume={FR_VOL} />
      </Sequence>
      {hudTg.events
        .filter(e => (e.type === 'pop' || e.type === 'input' || e.type === 'reply') && e.t / 1000 > 0.5 && e.t / 1000 < 25.6)
        .map((e, i) => (
          <Sequence key={`tg${i}`} from={f(T.telegram.start + tgScene(e.t / 1000))} layout="none">
            <Audio src={staticFile(`audio/${e.type === 'reply' ? 'chime' : e.type === 'input' ? 'tick-low' : 'tick'}.wav`)} volume={e.type === 'reply' ? 0.28 : e.type === 'input' ? 0.26 : 0.32} />
          </Sequence>
        ))}

      <Sequence from={f(T.recap.capAt + 0.5)} layout="none">
        <Audio src={staticFile('audio/tick-low.wav')} volume={0.26} />
      </Sequence>
      <Sequence from={f(T.outro.start + 0.95)} layout="none">
        <Audio src={staticFile('audio/chime.wav')} volume={0.24} />
      </Sequence>

      <Voice id="n1" at={T.hook.n1} />
      <Voice id="n2" at={T.hook.n2} />
      <Voice id="n3" at={T.title.n3} />
      <Voice id="n4" at={T.glasses.n4} />
      <Voice id="n5" at={T.english.n5} />
      <Voice id="t1" at={T.telegram.t1} />
      <Voice id="t2" at={T.telegram.t2} />
      <Voice id="t3" at={T.telegram.t3} />
      <Voice id="t4" at={T.telegram.t4} />
      <Voice id="n6" at={T.recap.n6} />
      <Voice id="n7a" at={T.how.n7a} />
      <Voice id="n7b" at={T.how.n7b} />
      <Voice id="n7c" at={T.how.n7c} />
      <Voice id="n8" at={T.outro.n8} />
    </AbsoluteFill>
  )
}
