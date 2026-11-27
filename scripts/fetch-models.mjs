// Downloads the offline speech models (Vosk small, French and English) into
// public/models so the dev server and the simulator load them locally.
// Run: npm run models
import { mkdirSync, existsSync, writeFileSync } from 'node:fs'

const BASE = 'https://raw.githubusercontent.com/ccoreilly/vosk-browser/gh-pages/models/'
const FILES = ['vosk-model-small-fr-pguyot-0.3.tar.gz', 'vosk-model-small-en-us-0.15.tar.gz']

mkdirSync('public/models', { recursive: true })
for (const file of FILES) {
  const out = `public/models/${file}`
  if (existsSync(out)) {
    console.log('have', out)
    continue
  }
  process.stdout.write(`downloading ${file}… `)
  const res = await fetch(BASE + file)
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${file}`)
  writeFileSync(out, Buffer.from(await res.arrayBuffer()))
  console.log('done')
}
