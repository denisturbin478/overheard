// Takes high-resolution screenshots of the phone companion page after the
// French demo clip has played (demo/raw/phone.png and phone-2.png).
//   npm run dev   # in another terminal
//   node scripts/phone-shot.mjs
import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
const require = createRequire(import.meta.url)
const { chromium } = require('playwright')

mkdirSync('demo/raw', { recursive: true })
const browser = await chromium.launch()
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 })
// preview=0: the page as it looks inside the Even App, without the browser-only glasses preview
await page.goto('http://localhost:5173/?lang=fr&demo=1&mine=0&reset=1&preview=0')
await page.waitForFunction(() => document.querySelector('#status')?.className.includes('demo'), null, { timeout: 60000 })
await page.waitForTimeout(22400)
await page.click('#btn-catch')
await page.waitForTimeout(700)
await page.click('#catch-list .item:nth-child(2) button')
await page.evaluate(() => window.scrollTo(0, 0))
await page.waitForFunction(() => document.querySelector('#status-text')?.textContent?.includes('finished'), null, { timeout: 30000 })
await page.waitForTimeout(7000)
await page.screenshot({ path: 'demo/raw/phone.png' })
await page.evaluate(() => document.querySelector('#heard')?.closest('.card')?.scrollIntoView({ block: 'start' }))
await page.evaluate(() => window.scrollBy(0, -16))
await page.waitForTimeout(400)
await page.screenshot({ path: 'demo/raw/phone-2.png' })
// Where the second screenshot sits on the page, and where the caught word is in it (the video points at it).
const info = await page.evaluate(() => {
  const r = document.querySelector('#caught .item')?.getBoundingClientRect()
  return { width: innerWidth, height: innerHeight, scroll: scrollY, caught: r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null }
})
writeFileSync('demo/raw/phone.json', JSON.stringify(info))
await browser.close()
console.log('wrote demo/raw/phone.png, phone-2.png, phone.json')
