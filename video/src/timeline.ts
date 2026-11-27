import { f } from './theme'

/*
 * The whole video, in seconds. Each scene has a length and offsets inside
 * it; starts are added up below. Narration lines (n1..n8) sit between the
 * clips, never over them.
 */
const hook = { len: 8.5, lineAt: 0.9, n1: 3.7, n2: 6.05 }
const title = { len: 5.4, n3: 0.7 }
/** French voice message: a short lead-in, then the clip from its start. */
const glasses = { lead: 3.0, clipLen: 32.0, n4: 0.35 }
/** English stand-up: joined at clip time `from`, left at `to`. */
const english = { lead: 2.1, from: 15.6, to: 27.55, n5: 0.4 }
/** Telegram: see scenes/Telegram.tsx for how capture time maps onto these seconds. */
const telegram = { len: 23.6, t1: 0.2, t2: 5.8, t3: 9.5, t4: 20.05 }
const recap = { len: 7.0, capAt: 0.25, n6: 0.95 }
const how = { len: 9.6, n7a: 0.7, n7b: 3.5, n7c: 6.0 }
const outro = { len: 7.2, n8: 0.9 }

let t = 0
const span = (len: number) => {
  const start = t
  t += len
  return { start, end: t }
}

const sHook = span(hook.len)
const sTitle = span(title.len)
// Telegram comes first: it is the service this app is built on (track 01), so it is shown before the live speech.
const sTelegram = span(telegram.len)
const sGlasses = span(glasses.lead + glasses.clipLen)
const sEnglish = span(english.lead + (english.to - english.from))
const sRecap = span(recap.len)
const sHow = span(how.len)
const sOutro = span(outro.len)

export const T = {
  /** The French line of the hook is clip time 22.25 to 24.45 ("Bon, on va se débrouiller quand même."). */
  hook: { ...sHook, lineAt: hook.lineAt, lineFrom: 22.25, lineTo: 24.45, n1: sHook.start + hook.n1, n2: sHook.start + hook.n2 },
  title: { ...sTitle, n3: sTitle.start + title.n3 },
  /** Clip time 0 lands at `clip0`. */
  glasses: { ...sGlasses, n4: sGlasses.start + glasses.n4, clip0: sGlasses.start + glasses.lead },
  /** Clip time `from` lands at `clipAt`. */
  english: { ...sEnglish, n5: sEnglish.start + english.n5, clipAt: sEnglish.start + english.lead, from: english.from },
  telegram: { ...sTelegram, t1: sTelegram.start + telegram.t1, t2: sTelegram.start + telegram.t2, t3: sTelegram.start + telegram.t3, t4: sTelegram.start + telegram.t4 },
  /** The recap is joined half a second before the double tap, at `capAt`. */
  recap: { ...sRecap, n6: sRecap.start + recap.n6, capAt: sRecap.start + recap.capAt },
  how: { ...sHow, n7a: sHow.start + how.n7a, n7b: sHow.start + how.n7b, n7c: sHow.start + how.n7c },
  outro: { ...sOutro, n8: sOutro.start + outro.n8 },
}

export const TOTAL = f(T.outro.end)
