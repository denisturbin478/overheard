import { createModel, type KaldiRecognizer, type Model } from 'vosk-browser'
import type { Lang } from '../vocab/types'

export interface WordTiming {
  word: string
  start: number
  end: number
  conf: number
}

export interface SpeechHandlers {
  onPartial(text: string): void
  onFinal(text: string, words: WordTiming[]): void
}

export const SAMPLE_RATE = 16000

const MODEL_FILES: Record<Lang, string> = {
  fr: 'vosk-model-small-fr-pguyot-0.3.tar.gz',
  en: 'vosk-model-small-en-us-0.15.tar.gz',
}
// Same files, published by the vosk-browser project. Used when the app is not
// served together with its models (for example from an .ehpk package).
const REMOTE_BASE = 'https://raw.githubusercontent.com/ccoreilly/vosk-browser/gh-pages/models/'

/**
 * Picks a stable URL for the model archive. vosk-browser keeps the unpacked
 * model in IndexedDB keyed by this URL, so later launches start offline and
 * fast. The URL must stay the same between launches (no blob: URLs).
 */
async function resolveModelUrl(lang: Lang): Promise<string> {
  const file = MODEL_FILES[lang]
  const local = new URL(`models/${file}`, document.baseURI).href
  try {
    const res = await fetch(local, { method: 'HEAD' })
    const size = Number(res.headers.get('content-length')) || 0
    if (res.ok && (size === 0 || size > 1_000_000)) return local
  } catch {
    // Not served locally.
  }
  return REMOTE_BASE + file
}

/** Offline speech recognition in the WebView: Vosk (Kaldi) compiled to WebAssembly. */
export class VoskEngine {
  lang: Lang | null = null
  private model: Model | null = null
  private rec: KaldiRecognizer | null = null
  private handlers: SpeechHandlers

  constructor(handlers: SpeechHandlers) {
    this.handlers = handlers
  }

  get ready(): boolean {
    return this.rec !== null
  }

  async load(lang: Lang, onProgress: (p: number) => void): Promise<void> {
    if (this.lang === lang && this.rec) return
    this.dispose()
    const url = await resolveModelUrl(lang)
    // The worker downloads and unpacks the model without progress events:
    // show a slow, honest-looking ramp until it is ready.
    let p = 0
    const ramp = window.setInterval(() => onProgress((p = Math.min(0.95, p + (0.95 - p) * 0.08))), 300)
    let model: Model
    try {
      model = await createModel(url)
    } finally {
      window.clearInterval(ramp)
    }
    onProgress(1)
    const rec = new model.KaldiRecognizer(SAMPLE_RATE)
    rec.setWords(true)
    rec.on('partialresult', msg => {
      if (msg.event === 'partialresult') this.handlers.onPartial(msg.result.partial ?? '')
    })
    rec.on('result', msg => {
      if (msg.event !== 'result') return
      const text = msg.result.text ?? ''
      if (text.trim()) this.handlers.onFinal(text, msg.result.result ?? [])
    })
    this.model = model
    this.rec = rec
    this.lang = lang
  }

  /** Glasses mic frames: PCM signed 16-bit little-endian, 16 kHz, mono. */
  feedPcm16(bytes: Uint8Array): void {
    if (!this.rec) return
    const samples = Math.floor(bytes.byteLength / 2)
    const view = new DataView(bytes.buffer, bytes.byteOffset, samples * 2)
    const f32 = new Float32Array(samples)
    for (let i = 0; i < samples; i++) f32[i] = view.getInt16(i * 2, true) / 32768
    this.rec.acceptWaveformFloat(f32, SAMPLE_RATE)
  }

  feedFloat(samples: Float32Array, sampleRate = SAMPLE_RATE): void {
    this.rec?.acceptWaveformFloat(samples, sampleRate)
  }

  /** Ask for the final result of the current utterance (end of a clip). */
  flush(): void {
    this.rec?.retrieveFinalResult()
  }

  dispose(): void {
    try {
      this.rec?.remove()
      this.model?.terminate()
    } catch {
      // Already gone.
    }
    this.rec = null
    this.model = null
    this.lang = null
  }
}

/** Loudness of one mic frame, 0..1, for the level meter. */
export function pcmLevel(bytes: Uint8Array): number {
  const samples = Math.floor(bytes.byteLength / 2)
  if (!samples) return 0
  const view = new DataView(bytes.buffer, bytes.byteOffset, samples * 2)
  let sum = 0
  for (let i = 0; i < samples; i++) {
    const s = view.getInt16(i * 2, true) / 32768
    sum += s * s
  }
  return Math.min(1, Math.sqrt(sum / samples) * 4)
}
