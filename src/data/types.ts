import type { Lang, LexiconEntry, VocabEntry } from '../vocab/types'

export interface DemoClip {
  id: string
  title: string
  lang: Lang
  /** What is said in the clip, used for the replay fallback and tests. */
  text: string
  /** The same, sentence by sentence, with an English gloss for subtitles. */
  /** `at`: the second of the clip at which the line starts, when it is pinned. */
  lines: { text: string; en?: string; at?: number }[]
  /** Path under public/, played through the real speech recognizer. */
  audio: string
}

export interface DemoPack {
  lang: Lang
  collection: string
  clip: DemoClip
  vocab: VocabEntry[]
  lexicon: LexiconEntry[]
}
