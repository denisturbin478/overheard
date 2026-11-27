// Finishes the browser build in site/ (the GitHub Pages site): drops what must not
// be published, and adds the demo video and the cover so they have a public address.
import { copyFileSync, existsSync, rmSync, writeFileSync } from 'node:fs'

const out = 'site'
// Speech models are fetched from their public host at run time; personal word lists never leave the machine.
for (const dir of ['models', 'worden']) rmSync(`${out}/${dir}`, { recursive: true, force: true })
// Serve files as they are (no Jekyll pass).
writeFileSync(`${out}/.nojekyll`, '')
for (const [from, to] of [
  ['demo/overheard-demo.mp4', 'overheard-demo.mp4'],
  ['demo/cover.png', 'cover.png'],
]) {
  if (existsSync(from)) copyFileSync(from, `${out}/${to}`)
}
console.log('site ready in', out)
