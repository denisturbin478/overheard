import type { SpeechHandlers } from './vosk'

/**
 * Fallback when no speech model can be loaded: replays the clip transcript
 * word by word at speaking pace, through the same partial/final events.
 */
export function replayTranscript(text: string, durationSec: number, handlers: SpeechHandlers): { stop(): void; done: Promise<void> } {
  const sentences = text.match(/[^.!?]+[.!?]*/g) ?? [text]
  const words = sentences.map(s => s.replace(/[.!?,:;«»"]/g, ' ').toLowerCase().split(/\s+/).filter(Boolean))
  const total = words.reduce((n, w) => n + w.length, 0)
  const msPerWord = (durationSec * 1000) / Math.max(1, total)
  let s = 0
  let w = 0
  let timer: number | undefined
  let resolveDone!: () => void
  const done = new Promise<void>(r => (resolveDone = r))
  const step = () => {
    if (s >= words.length) {
      resolveDone()
      return
    }
    w++
    const current = words[s].slice(0, w).join(' ')
    if (w >= words[s].length) {
      handlers.onFinal(current, [])
      s++
      w = 0
      timer = window.setTimeout(step, msPerWord * 2)
    } else {
      handlers.onPartial(current)
      timer = window.setTimeout(step, msPerWord)
    }
  }
  timer = window.setTimeout(step, 400)
  return {
    stop() {
      window.clearTimeout(timer)
      resolveDone()
    },
    done,
  }
}
