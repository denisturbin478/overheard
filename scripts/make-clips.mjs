// Synthesizes the demo clips with Kokoro, an open neural text-to-speech model
// (Apache 2.0), through kokoro-onnx. Each sentence is spoken separately and
// joined with natural pauses. Writes:
//   public/clips/<id>.wav   16 kHz mono, what the glasses mic delivers (used by the app)
//   demo/audio/<id>.wav     24 kHz, for the demo video
//   demo/audio/<id>.json    sentence timings, for subtitles
// and the voice note of the Telegram demo (public/clips/tg-voice.wav, demo/audio/tg-voice.wav).
// A line with "at" starts at that second of the clip, so timings survive a rewording.
//
//   KOKORO_DIR=/path node --experimental-strip-types scripts/make-clips.mjs
//
// KOKORO_DIR must hold kokoro-v1.0.onnx, voices-v1.0.bin and a venv with
// kokoro-onnx and soundfile installed (see README).
import { execFileSync } from 'node:child_process'
import { mkdirSync, writeFileSync } from 'node:fs'
import { demoEn } from '../src/data/demo-en.ts'
import { TG_VOICE_LINES, demoFr } from '../src/data/demo-fr.ts'

const dir = process.env.KOKORO_DIR
if (!dir) throw new Error('Set KOKORO_DIR (see README)')
const py = `${dir}/venv/bin/python`
const say = `
import sys, json, numpy as np, soundfile as sf
from kokoro_onnx import Kokoro
job = json.loads(sys.argv[2])
k = Kokoro(sys.argv[1] + "/kokoro-v1.0.onnx", sys.argv[1] + "/voices-v1.0.bin")
sr = 24000
out = [np.zeros(int(sr * job["lead"]), dtype=np.float32)]
t = job["lead"]
timings = []
lines = job["lines"]
for i, line in enumerate(lines):
    at = line.get("at")
    if at is not None and at > t:
        out.append(np.zeros(int(round(sr * (at - t))), dtype=np.float32)); t = at
    samples, sr = k.create(line["text"], voice=job["voice"], speed=job["speed"], lang=job["lang"])
    samples = np.asarray(samples, dtype=np.float32)
    # Trim the silence the model leaves around a sentence, then add our own pause.
    loud = np.where(np.abs(samples) > 0.01)[0]
    if len(loud): samples = samples[max(0, loud[0] - 600): loud[-1] + 2400]
    timings.append({"text": line["text"], "en": line.get("en"), "start": round(t, 3), "end": round(t + len(samples) / sr, 3)})
    out.append(samples); t += len(samples) / sr
    pinned = i + 1 < len(lines) and lines[i + 1].get("at") is not None
    if pinned and lines[i + 1]["at"] - t < 0.6:
        raise SystemExit("line %d runs into the next one: %.2f s left before %.2f" % (i + 1, lines[i + 1]["at"] - t, lines[i + 1]["at"]))
    if not pinned:
        gap = job["gaps"][i % len(job["gaps"])]
        out.append(np.zeros(int(sr * gap), dtype=np.float32)); t += gap
if job.get("total") and job["total"] > t:
    out.append(np.zeros(int(round(sr * (job["total"] - t))), dtype=np.float32))
audio = np.concatenate(out)
audio = audio / max(1e-6, np.max(np.abs(audio))) * 0.89
sf.write(job["out"], audio, sr)
if job.get("timings"): json.dump({"duration": round(len(audio) / sr, 3), "lines": timings}, open(job["timings"], "w"), ensure_ascii=False, indent=1)
`
writeFileSync('/tmp/overheard-say.py', say)
mkdirSync('public/clips', { recursive: true })
mkdirSync('demo/audio', { recursive: true })

const jobs = [
  { pack: demoFr, voice: 'ff_siwis', lang: 'fr-fr', speed: 0.94 },
  { pack: demoEn, voice: 'am_michael', lang: 'en-us', speed: 0.97 },
]
for (const { pack, voice, lang, speed } of jobs) {
  const hq = `demo/audio/${pack.clip.id}.wav`
  const job = { voice, lang, speed, lines: pack.clip.lines, lead: 0.5, gaps: [0.75, 0.9, 0.8, 0.85], out: hq, timings: `demo/audio/${pack.clip.id}.json` }
  execFileSync(py, ['/tmp/overheard-say.py', dir, JSON.stringify(job)], { stdio: 'inherit' })
  execFileSync('sox', [hq, '-r', '16000', '-c', '1', '-b', '16', `public/${pack.clip.audio}`])
  console.log('wrote', hq, `public/${pack.clip.audio}`)
}

// The voice note Léa sends in the Telegram demo.
{
  const hq = 'demo/audio/tg-voice.wav'
  const job = { voice: 'ff_siwis', lang: 'fr-fr', speed: 0.94, lines: TG_VOICE_LINES, lead: 0.4, gaps: [1.0], total: 7.35, out: hq }
  execFileSync(py, ['/tmp/overheard-say.py', dir, JSON.stringify(job)], { stdio: 'inherit' })
  execFileSync('sox', [hq, '-r', '16000', '-c', '1', '-b', '16', 'public/clips/tg-voice.wav'])
  console.log('wrote', hq, 'public/clips/tg-voice.wav')
}
