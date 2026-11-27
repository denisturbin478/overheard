import type { HudData } from './components/Hud'

/** Moments of a capture, in seconds of clip time, read from its event log. */
export function moments(data: HudData, from = 0) {
  const ev = data.events.filter(e => e.t / 1000 >= from)
  const sec = (e?: { t: number }) => (e ? e.t / 1000 : null)
  const pops = ev.filter(e => e.type === 'pop')
  const first = (kind: string) => sec(pops.find(e => e.text.startsWith(kind)))
  const last = (kind: string) => sec([...pops].reverse().find(e => e.text.startsWith(kind)))
  const catchAt = sec(ev.find(e => e.type === 'catch'))
  return {
    learning: first('learning'),
    due: first('due'),
    lastDue: last('due'),
    saved: first('saved'),
    catchAt,
    swipe: sec(ev.find(e => e.type === 'input' && e.text === 'down')),
    recap: sec(ev.find(e => e.type === 'recap')),
    /** First word due today that pops after the catch was saved. */
    dueAfterSaved: sec(pops.find(e => e.text.startsWith('due') && e.t > (pops.find(p => p.text.startsWith('saved'))?.t ?? Infinity))),
    lastPop: sec(pops[pops.length - 1]),
    /** The word of a pop event, e.g. "saved grève" gives "grève". */
    savedWord: pops.find(e => e.text.startsWith('saved'))?.text.replace(/^saved\s+/, '') ?? '',
    lastDueWord: [...pops].reverse().find(e => e.text.startsWith('due'))?.text.replace(/^due\s+/, '') ?? '',
  }
}
