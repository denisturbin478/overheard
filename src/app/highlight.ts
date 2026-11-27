import type { VocabIndex } from '../vocab/index'
import { tokenSpans } from '../vocab/normalize'
import type { WordStatus } from '../vocab/types'

export interface Segment {
  text: string
  kind: 'plain' | WordStatus
  /** Headword of the saved entry, for highlighted segments. */
  word?: string
}

/** Splits a written text into plain parts and saved words, keeping the original spelling. */
export function highlightSegments(text: string, index: VocabIndex): Segment[] {
  const source = text.normalize('NFC')
  const spans = tokenSpans(source, index.lang)
  const hits = index.match(spans.map(s => s.token))
  const out: Segment[] = []
  let pos = 0
  for (const h of hits) {
    const from = spans[h.start].start
    const to = spans[h.end - 1].end
    if (from < pos) continue
    if (from > pos) out.push({ text: source.slice(pos, from), kind: 'plain' })
    const entry = index.entries.get(h.entryId)!
    out.push({ text: source.slice(from, to), kind: entry.status, word: entry.word })
    pos = to
  }
  if (pos < source.length) out.push({ text: source.slice(pos), kind: 'plain' })
  return out
}

export const escapeHtml = (s: string) => s.replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!)

/** For Telegram (HTML parse mode): words being learned in bold, words due today bold and underlined. */
export function highlightForTelegram(text: string, index: VocabIndex): string {
  return highlightSegments(text, index)
    .map(s => {
      const t = escapeHtml(s.text)
      return s.kind === 'due' ? `<u><b>${t}</b></u>` : s.kind === 'learning' ? `<b>${t}</b>` : t
    })
    .join('')
}
