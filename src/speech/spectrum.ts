/**
 * Turns microphone frames into a handful of smoothed frequency bands for the
 * voice visualizer. Small radix-2 FFT, log-spaced bands, automatic gain.
 */
const N = 512
const RATE = 16000
const EDGES = [90, 170, 260, 360, 480, 640, 850, 1150, 1550, 2100, 2900, 4000, 5600]

const cosT = new Float32Array(N / 2)
const sinT = new Float32Array(N / 2)
const hann = new Float32Array(N)
const rev = new Uint16Array(N)
for (let i = 0; i < N / 2; i++) {
  cosT[i] = Math.cos((2 * Math.PI * i) / N)
  sinT[i] = Math.sin((2 * Math.PI * i) / N)
}
for (let i = 0; i < N; i++) {
  hann[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1))
  let r = 0
  for (let b = 0; b < 9; b++) r |= ((i >> b) & 1) << (8 - b)
  rev[i] = r
}

export const BAND_COUNT = EDGES.length - 1

export class Spectrum {
  /** Smoothed band levels, 0..1, low frequencies first. */
  readonly bands = new Float32Array(BAND_COUNT)
  /** Overall loudness, 0..1. */
  level = 0
  private re = new Float32Array(N)
  private im = new Float32Array(N)
  private gain = 0.9
  private bandGain = new Float32Array(BAND_COUNT)
  private lastPush = 0

  /** One mic frame: PCM signed 16-bit little-endian, 16 kHz, mono. */
  push(pcm: Uint8Array): void {
    const samples = Math.floor(pcm.byteLength / 2)
    if (samples < N) return
    const view = new DataView(pcm.buffer, pcm.byteOffset, samples * 2)
    const start = samples - N
    const { re, im } = this
    for (let i = 0; i < N; i++) {
      re[rev[i]] = (view.getInt16((start + i) * 2, true) / 32768) * hann[i]
      im[i] = 0
    }
    for (let size = 2; size <= N; size <<= 1) {
      const half = size >> 1
      const step = N / size
      for (let i = 0; i < N; i += size) {
        for (let j = 0, k = 0; j < half; j++, k += step) {
          const tr = re[i + j + half] * cosT[k] + im[i + j + half] * sinT[k]
          const ti = im[i + j + half] * cosT[k] - re[i + j + half] * sinT[k]
          re[i + j + half] = re[i + j] - tr
          im[i + j + half] = im[i + j] - ti
          re[i + j] += tr
          im[i + j] += ti
        }
      }
    }
    let peak = 0
    const raw = new Float32Array(BAND_COUNT)
    for (let b = 0; b < BAND_COUNT; b++) {
      const lo = Math.max(1, Math.round((EDGES[b] * N) / RATE))
      const hi = Math.max(lo + 1, Math.round((EDGES[b + 1] * N) / RATE))
      let sum = 0
      for (let k = lo; k < hi; k++) sum += Math.hypot(re[k], im[k])
      // Square root compresses the range.
      raw[b] = Math.sqrt(sum / (hi - lo))
      if (raw[b] > peak) peak = raw[b]
    }
    // Automatic gain, overall and per band: speech has far more energy in the
    // low bands, and every band should still use the full height of the matrix.
    this.gain = Math.max(0.9, this.gain * 0.99, peak)
    const gate = peak / this.gain < 0.12 ? 0 : 1
    let total = 0
    for (let b = 0; b < BAND_COUNT; b++) {
      this.bandGain[b] = Math.max(this.gain * 0.18, this.bandGain[b] * 0.985, raw[b])
      const v = gate * Math.pow(Math.min(1, raw[b] / this.bandGain[b]), 1.4)
      const prev = this.bands[b]
      this.bands[b] = v > prev ? prev + (v - prev) * 0.8 : prev + (v - prev) * 0.4
      total += this.bands[b]
    }
    this.level = Math.min(1, (total / BAND_COUNT) * 1.5)
    this.lastPush = performance.now()
  }

  /** Lets the bars fall when audio stops arriving. Call before drawing. */
  settle(): void {
    if (performance.now() - this.lastPush < 180) return
    for (let b = 0; b < BAND_COUNT; b++) this.bands[b] *= 0.6
    this.level *= 0.6
  }
}
