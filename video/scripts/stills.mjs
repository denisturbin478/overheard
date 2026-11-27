// Renders a contact sheet of stills for review:  node scripts/stills.mjs 1.5 4.2 12 ... (seconds)
import { bundle } from '@remotion/bundler'
import { renderStill, selectComposition, openBrowser } from '@remotion/renderer'
import { mkdirSync } from 'node:fs'
import path from 'node:path'

const times = process.argv.slice(2).filter(a => !a.startsWith('--')).map(Number)
const scale = Number((process.argv.find(a => a.startsWith('--scale=')) ?? '--scale=0.5').split('=')[1])
const prefix = (process.argv.find(a => a.startsWith('--out=')) ?? '--out=out/s').split('=')[1]
const browserExecutable = process.env.CHROME ?? '/opt/pw-browsers/chromium_headless_shell'
mkdirSync('out', { recursive: true })
const serveUrl = await bundle({ entryPoint: path.resolve('src/index.ts'), outDir: path.resolve('out/bundle') })
const browser = await openBrowser('chrome', { browserExecutable })
const composition = await selectComposition({ serveUrl, id: 'Demo', puppeteerInstance: browser, browserExecutable })
for (const [i, t] of times.entries()) {
  const output = `${prefix}-${String(i).padStart(2, '0')}.jpeg`
  await renderStill({ composition, serveUrl, output, frame: Math.round(t * 30), imageFormat: 'jpeg', jpegQuality: 88, scale, puppeteerInstance: browser, browserExecutable })
  console.log(t, output)
}
await browser.close({ silent: true })
