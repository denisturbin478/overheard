import { SAMPLE_RATE } from './vosk'

/** Reads a 16-bit PCM WAV into 16 kHz mono 16-bit little-endian bytes (what the glasses mic sends). */
export function wavToPcm16(buf: ArrayBuffer): Uint8Array {
  const view = new DataView(buf)
  if (view.getUint32(0, false) !== 0x52494646) throw new Error('Not a WAV file')
  let offset = 12
  let channels = 1
  let rate = SAMPLE_RATE
  let bits = 16
  while (offset + 8 <= view.byteLength) {
    const id = view.getUint32(offset, false)
    const size = view.getUint32(offset + 4, true)
    if (id === 0x666d7420) {
      channels = view.getUint16(offset + 10, true)
      rate = view.getUint32(offset + 12, true)
      bits = view.getUint16(offset + 22, true)
    } else if (id === 0x64617461) {
      if (bits !== 16 || channels !== 1 || rate !== SAMPLE_RATE) {
        throw new Error(`Clip must be 16 kHz mono 16-bit (got ${rate} Hz, ${channels} ch, ${bits} bit)`)
      }
      return new Uint8Array(buf, offset + 8, Math.min(size, view.byteLength - offset - 8))
    }
    offset += 8 + size + (size % 2)
  }
  throw new Error('WAV has no data chunk')
}

export interface ClipPlayback {
  stop(): void
  done: Promise<void>
}

/**
 * Streams a clip in real time, in 100 ms frames, exactly like the glasses mic
 * does. Every frame goes through the same path as live audio.
 */
export function streamClip(
  pcm: Uint8Array,
  onFrame: (frame: Uint8Array) => void,
  onProgress: (fraction: number) => void,
): ClipPlayback {
  const frameBytes = (SAMPLE_RATE / 10) * 2
  let pos = 0
  let timer: number | undefined
  let resolveDone!: () => void
  const done = new Promise<void>(r => (resolveDone = r))
  const started = performance.now()
  const tick = () => {
    // Catch up on time drift so a slow WebView still plays at real speed.
    const due = Math.floor((performance.now() - started) / 100) + 1
    while (pos < pcm.byteLength && pos / frameBytes < due) {
      onFrame(pcm.subarray(pos, Math.min(pos + frameBytes, pcm.byteLength)))
      pos += frameBytes
    }
    onProgress(Math.min(1, pos / pcm.byteLength))
    if (pos >= pcm.byteLength) {
      window.clearInterval(timer)
      resolveDone()
    }
  }
  timer = window.setInterval(tick, 50)
  return {
    stop() {
      window.clearInterval(timer)
      resolveDone()
    },
    done,
  }
}
