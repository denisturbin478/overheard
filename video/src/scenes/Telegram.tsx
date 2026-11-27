import type { ReactNode } from 'react'
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from 'remotion'
import { Callout } from '../components/Callout'
import { Hud } from '../components/Hud'
import { Stage } from '../components/Stage'
import { VoiceSquare } from '../components/VoiceSquare'
import voiceBands from '../data/bands-tg-voice.json'
import hud from '../data/hud-tg.json'
import chatLog from '../data/tg-chat.json'
import { C, F, GLOW, f, dot } from '../theme'
import { T } from '../timeline'
import { clamp, prog, window } from '../util'

/*
 * The capture runs 26 seconds; the quiet stretches (reading the message,
 * waiting for the voice note) are played faster. Pairs of [scene seconds,
 * capture seconds], linear in between. The voice note itself is real time.
 */
const MAP: [number, number][] = [
  [0, 0.5],
  [3.2, 0.5],
  [5.4, 4.0],
  [8.4, 7.0],
  [9.2, 10.0],
  [11.6, 12.4],
  [12.1, 14.3],
  [23.3, 25.5],
  [23.6, 25.8],
]

function lerpMap(x: number, from: 0 | 1): number {
  const to = from === 0 ? 1 : 0
  if (x <= MAP[0][from]) return MAP[0][to]
  for (let i = 1; i < MAP.length; i++) {
    const a = MAP[i - 1]
    const b = MAP[i]
    if (x <= b[from]) {
      if (b[from] === a[from]) return b[to]
      return a[to] + ((x - a[from]) / (b[from] - a[from])) * (b[to] - a[to])
    }
  }
  return MAP[MAP.length - 1][to]
}
/** Capture seconds shown at scene second `v`. */
export const tgCapture = (v: number) => lerpMap(v, 0)
/** Scene second at which capture second `c` is shown (first time it is reached). */
export const tgScene = (c: number) => {
  for (let i = 1; i < MAP.length; i++) {
    const a = MAP[i - 1]
    const b = MAP[i]
    if (c <= b[1] && b[1] !== a[1]) return a[0] + ((c - a[1]) / (b[1] - a[1])) * (b[0] - a[0])
  }
  return MAP[MAP.length - 1][0]
}

interface Msg {
  t: number
  by: 'user' | 'bot'
  from?: string
  chat: number
  text?: string | null
  html?: string | null
  voice?: string | null
}
const LOG = chatLog as Msg[]
const OWNER_CHAT = 5
const ev = (type: string, text?: string) => hud.events.find(e => e.type === type && (text === undefined || e.text.startsWith(text)))
const VOICE_AT = (ev('voice-start')?.t ?? 14540) / 1000
const VOICE_LEN = (voiceBands.bands.length - 1) / voiceBands.fps
const ADDED_POP = (hud.events.filter(e => e.type === 'pop').slice(-1)[0]?.t ?? 23390) / 1000
const CLICKS = hud.events.filter(e => e.type === 'input').map(e => e.t / 1000)

/** Telegram HTML to spans: bold is a lit word, underlined bold is an inverted block. */
function rich(html: string): ReactNode[] {
  const out: ReactNode[] = []
  const stack: string[] = []
  let key = 0
  for (const part of html.replace(/^🎧\s*/u, '').split(/(<\/?(?:b|u|i|s|code)>|\n)/)) {
    if (!part) continue
    if (part === '\n') out.push(<br key={key++} />)
    else if (/^<\/(b|u|i|s|code)>$/.test(part)) stack.pop()
    else if (/^<(b|u|i|s|code)>$/.test(part)) stack.push(part.slice(1, -1))
    else {
      const bold = stack.includes('b')
      const mark = bold && stack.includes('u')
      out.push(
        <span key={key++} style={mark ? { background: C.green, color: '#000', padding: '0 4px' } : bold ? { color: C.green, textShadow: GLOW.green } : undefined}>
          {part}
        </span>,
      )
    }
  }
  return out
}

/** A message: a pixel outline on flat black. `age` is frames since it arrived. */
const Bubble: React.FC<{ mine: boolean; age: number; glow?: number; children: ReactNode }> = ({ mine, age, glow = 0, children }) => {
  if (age < 0) return null
  const lit = Math.max(glow, age < 4 ? 1 : 0)
  return (
    <div style={{ display: 'flex', justifyContent: mine ? 'flex-end' : 'flex-start', flex: 'none', opacity: age < 2 ? 0.5 : 1 }}>
      <div
        style={{
          maxWidth: 770,
          padding: '12px 20px 14px',
          background: C.bg,
          border: `2.5px solid ${lit > 0.05 ? C.green : mine ? C.greenLine : 'rgba(242,242,236,0.34)'}`,
          boxShadow: lit > 0.05 ? `0 0 ${36 * lit}px rgba(60,250,68,${0.5 * lit})` : undefined,
          ...dot(33),
          lineHeight: 1.25,
          color: C.ink,
        }}
      >
        {children}
      </div>
    </div>
  )
}

const Tab: React.FC<{ title: string; active: boolean }> = ({ title, active }) => (
  <div
    style={{
      flex: 1,
      padding: '8px 18px 10px',
      ...dot(36),
      background: active ? C.green : C.bg,
      color: active ? '#000' : C.greenDim,
      border: `2.5px solid ${active ? C.green : C.greenLine}`,
    }}
  >
    {title}
  </div>
)

export const Telegram: React.FC = () => {
  const frame = useCurrentFrame()
  const { fps } = useVideoConfig()
  const v = frame / fps
  const c = tgCapture(v)
  /** Frames since something that happened at capture second `t`. */
  const age = (t: number) => frame - f(tgScene(t))
  /** A glow that flares at capture second `t` and fades. */
  const flare = (t: number, hold = 1.3) => window(frame, f(tgScene(t)), f(tgScene(t) + hold), 9)

  const owner = LOG.filter(m => m.chat === OWNER_CHAT && m.t / 1000 < 25.8)
  const friend = LOG.filter(m => m.chat !== OWNER_CHAT && m.t / 1000 < 25.8)
  const voicePos = clamp((c - VOICE_AT) / VOICE_LEN)
  const voicePlaying = c >= VOICE_AT && c <= VOICE_AT + VOICE_LEN
  const tapAge = CLICKS.map(t => age(t)).filter(a => a >= 0 && a < 16)[0]

  // Which chat is open: yours while you add the word and when the transcript lands, Léa's in between.
  const firstFriend = (friend[0]?.t ?? 4200) / 1000
  const transcriptAt = (owner.find(m => m.by === 'bot' && m.t / 1000 > VOICE_AT)?.t ?? 23100) / 1000
  const friendOpen = age(firstFriend - 0.2) >= 0 && age(transcriptAt - 0.15) < 0
  const on = frame < 3 ? 0 : frame < 6 ? 0.4 : 1

  return (
    <Stage>
      <AbsoluteFill style={{ opacity: on }}>
        {/* The glasses */}
        <div style={{ position: 'absolute', left: 48, top: 168 }}>
          <Hud scene="tg" data={hud} ms={c * 1000} scale={1.6} />
          {tapAge !== undefined && (
            <div
              style={{
                position: 'absolute',
                right: -16 - tapAge * 2,
                top: 200 - tapAge * 2,
                width: 44 + tapAge * 4,
                height: 44 + tapAge * 4,
                border: `3px solid ${C.green}`,
                opacity: 1 - tapAge / 16,
                boxShadow: '0 0 22px rgba(60,250,68,0.6)',
              }}
            />
          )}
        </div>

        {/* The chats */}
        <div style={{ position: 'absolute', left: 1006, top: 44, width: 866, height: 800, background: C.bg, border: `3px solid ${C.greenLine}`, display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '16px 22px 12px', flex: 'none' }}>
            <svg width="34" height="34" viewBox="0 0 24 24">
              <path d="M21.5 3.2 2.9 10.6c-.8.3-.8 1.4.1 1.6l4.7 1.4 1.8 5.6c.2.7 1.1.9 1.6.3l2.6-2.7 4.6 3.4c.6.4 1.4.1 1.6-.6L22.9 4.4c.2-.8-.6-1.5-1.4-1.2Zm-3.3 4-8 7.1-.3 3-1.3-4.2 9.6-5.9Z" fill={C.green} />
            </svg>
            <span style={{ ...dot(42, 900), color: C.ink, textShadow: GLOW.ink }}>Telegram</span>
          </div>
          <div style={{ display: 'flex', gap: 10, padding: '0 18px 14px', flex: 'none' }}>
            <Tab title="You" active={!friendOpen} />
            <Tab title="Léa" active={friendOpen} />
          </div>
          <div style={{ position: 'relative', flex: 1, minHeight: 0, borderTop: `2.5px solid ${C.greenLine}`, display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 14, padding: '18px 18px 20px', overflow: 'hidden' }}>
            {!friendOpen &&
              owner.map((m, i) => {
                const t = m.t / 1000 + (m.by === 'bot' && i === 1 ? 0.35 : 0)
                const isTranscript = m.by === 'bot' && m.t / 1000 > VOICE_AT
                const isWord = m.by === 'user' && i === 0
                return (
                  <Bubble key={i} mine={m.by === 'user'} age={age(t)} glow={isWord ? Math.max(flare(m.t / 1000, 1.0), flare(ADDED_POP, 2.3)) : isTranscript ? flare(t, 1.2) : 0}>
                    {m.html ? rich(m.html) : m.text}
                  </Bubble>
                )
              })}
            {friendOpen &&
              friend.map((m, i) => {
                const t = m.t / 1000
                if (m.voice) {
                  return (
                    <Bubble key={i} mine={false} age={age(t)} glow={flare(t, 1.0)}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 20, height: 72 }}>
                        <svg width="30" height="34" viewBox="0 0 14 16">
                          <path d="M1 1v14l12-7z" fill={C.green} />
                        </svg>
                        <div style={{ position: 'relative', width: 70, height: 70, flex: 'none' }}>
                          <VoiceSquare data={voiceBands} time={voicePlaying ? c - VOICE_AT : null} frame={frame} n={7} pitch={10} dot={7} x={35} y={35} glow={6} gain={1.9} unlit={0.32} presence={voicePlaying ? 1 : 0.75} />
                        </div>
                        <span style={{ color: voicePlaying ? C.green : C.inkDim }}>{c >= VOICE_AT ? `0:0${Math.min(7, Math.floor(voicePos * VOICE_LEN))} / 0:07` : '0:07'}</span>
                      </div>
                    </Bubble>
                  )
                }
                return (
                  <Bubble key={i} mine={m.by === 'bot'} age={age(t)} glow={flare(t, 1.2)}>
                    {m.html ? rich(m.html) : m.text}
                  </Bubble>
                )
              })}
          </div>
        </div>
      </AbsoluteFill>

      <Callout from={f(0.35)} to={f(3.0)} text="Your own bot. Your phone talks to Telegram directly." top={880} />
      <Callout from={f(tgScene(0.8) + 0.2)} to={f(5.5)} text="Add a word in the chat. The glasses listen for it." top={880} />
      <Callout from={f(5.85)} to={f(8.7)} text="A friend writes. Your words light up." top={880} />
      <Callout from={f(tgScene(CLICKS[0] ?? 10.2) + 0.05)} to={f(11.7)} text="Answer with one tap." top={880} />
      <Callout from={f(tgScene(VOICE_AT) + 0.25)} to={f(tgScene(VOICE_AT + VOICE_LEN) + 0.1)} text="A voice note plays. The glasses listen along." top={880} />
      <Callout from={f(tgScene(ADDED_POP) + 0.1)} to={f(T.telegram.end - T.telegram.start - 0.1)} text="“correspondance”, added a moment ago, lights up." top={880} />
    </Stage>
  )
}
