// Renders the cover image for the post (demo/cover.png, 4000x2250).
//   node scripts/cover.mjs
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 2000, height: 1125 }, deviceScaleFactor: 2 })
await page.goto(new URL('../demo/cover/cover.html', import.meta.url).href)
await page.evaluate(() => document.fonts.ready)
await page.waitForTimeout(400)
await page.screenshot({ path: fileURLToPath(new URL('../demo/cover.png', import.meta.url)) })
await browser.close()
console.log('wrote demo/cover.png')
