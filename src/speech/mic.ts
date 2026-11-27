import { SAMPLE_RATE } from './vosk'

/**
 * The device microphone, for when the app runs in a plain browser. Delivers
 * the same frames as the glasses: PCM signed 16-bit, 16 kHz, mono, 100 ms each.
 */
export async function startBrowserMic(onFrame: (pcm: Uint8Array) => void): Promise<() => void> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: false, noiseSuppression: true } })
  const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }
  const Ctx = (w.AudioContext ?? w.webkitAudioContext)!
  let ctx: AudioContext
  try {
    ctx = new Ctx({ sampleRate: SAMPLE_RATE })
  } catch {
    ctx = new Ctx()
  }
  const source = ctx.createMediaStreamSource(stream)
  const node = ctx.createScriptProcessor(4096, 1, 1)
  const ratio = ctx.sampleRate / SAMPLE_RATE
  const FRAME = SAMPLE_RATE / 10
  let frame = new Int16Array(FRAME)
  let filled = 0
  let position = 0
  node.onaudioprocess = e => {
    const input = e.inputBuffer.getChannelData(0)
    // Resample by picking the nearest input sample (the context usually runs at 16 kHz already).
    for (; position < input.length; position += ratio) {
      frame[filled++] = Math.max(-1, Math.min(1, input[Math.floor(position)])) * 32767
      if (filled === FRAME) {
        onFrame(new Uint8Array(frame.buffer.slice(0)))
        frame = new Int16Array(FRAME)
        filled = 0
      }
    }
    position -= input.length
  }
  const mute = ctx.createGain()
  mute.gain.value = 0
  source.connect(node)
  node.connect(mute)
  mute.connect(ctx.destination)
  return () => {
    node.disconnect()
    source.disconnect()
    stream.getTracks().forEach(t => t.stop())
    void ctx.close()
  }
}
