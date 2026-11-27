import { wavToPcm16 } from '../speech/clip'
import { SAMPLE_RATE } from '../speech/vosk'

/**
 * Turns a downloaded voice note (Telegram sends Ogg Opus) into what the
 * recognizer expects: PCM signed 16-bit little-endian, 16 kHz, mono.
 */
export async function decodeToPcm16(file: ArrayBuffer): Promise<Uint8Array> {
  try {
    // Already in the right shape (16 kHz mono WAV): no decoder needed.
    return wavToPcm16(file).slice()
  } catch {
    // Not such a WAV: let the WebView decode it.
  }
  const w = window as unknown as { OfflineAudioContext?: typeof OfflineAudioContext; webkitOfflineAudioContext?: typeof OfflineAudioContext }
  const Ctx = w.OfflineAudioContext ?? w.webkitOfflineAudioContext
  if (!Ctx) throw new Error('This phone cannot decode audio')
  // Decoding inside a 16 kHz context resamples for us.
  const ctx = new Ctx(1, SAMPLE_RATE, SAMPLE_RATE)
  const audio = await ctx.decodeAudioData(file.slice(0))
  const n = audio.length
  const mono = new Float32Array(n)
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const data = audio.getChannelData(c)
    for (let i = 0; i < n; i++) mono[i] += data[i] / audio.numberOfChannels
  }
  const out = new Uint8Array(n * 2)
  const view = new DataView(out.buffer)
  for (let i = 0; i < n; i++) view.setInt16(i * 2, Math.max(-1, Math.min(1, mono[i])) * 32767, true)
  return out
}
