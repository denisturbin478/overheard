import type { LexiconEntry, VocabEntry } from '../vocab/types'
import type { DemoPack } from './types'

// A team lead wrapping up a stand-up. Written for this project; the audio in
// public/clips is synthesized from this text.
const LINES = [
  { text: 'Okay everyone, quick update before we wrap up.' },
  { text: 'The launch is still on track, but the deadline is tight.' },
  { text: 'We ran into a couple of hiccups with the payment provider.' },
  { text: 'So I had to reach out to their support team.' },
  { text: 'Bottom line: we put the analytics dashboard on hold.' },
  { text: "It's a stretch, but I think we can pull it off." },
  { text: "Let's touch base on Thursday." },
]
const CLIP_TEXT = LINES.map(l => l.text).join(' ')

const C = 'English · Work talk'
let n = 0
const v = (word: string, meaning: string, status: VocabEntry['status'], example?: string, forms?: string[]): VocabEntry => ({
  id: `en-${++n}`,
  word,
  meaning,
  lang: 'en',
  status,
  example,
  collection: C,
  forms,
})

const vocab: VocabEntry[] = [
  v('reach out to', 'to contact someone', 'due', 'Feel free to reach out if you need help.'),
  v('get back to sb', 'to reply to someone later', 'due', "I'll get back to you tomorrow."),
  v('pull off', 'to succeed at something hard', 'due', 'Nobody thought we could pull it off.'),
  v('overlook', 'to fail to notice', 'due', 'It is easy to overlook small details.'),
  v('wrap up', 'to finish', 'learning'),
  v('on track', 'going as planned', 'learning'),
  v('hiccup', 'a small problem', 'learning'),
  v('bottom line', 'the main point', 'learning'),
  v('on hold', 'paused for now', 'learning'),
  v('a stretch', 'hard to achieve', 'learning'),
  v('scope', 'range of the work', 'learning'),
  v('touch base', 'to briefly check in', 'learning'),
  v('run into', 'to meet (a problem) by chance', 'learning'),
  v('deadline', 'last date to finish', 'known'),
  v('launch', 'release of a product', 'known'),
  v('tight', 'hard to meet, close', 'known'),
  v('support', 'help service', 'known'),
  v('honestly', 'frankly', 'known'),
  v('quick', 'fast, short', 'known'),
  v('update', 'news about progress', 'known'),
  v('question', 'question', 'known'),
  v('twice', 'two times', 'known'),
  v('finally', 'at last', 'known'),
  v('team', 'team', 'known'),
  v('morning', 'morning', 'known'),
  v('need', 'to need', 'known'),
  v('think', 'to think', 'known'),
  v('keep', 'to keep', 'known'),
  v('everyone', 'all people', 'known'),
  v('great', 'very good', 'known'),
  v('fix', 'a repair, solution', 'known'),
  v('follow up', 'to check back later', 'learning'),
  v('heads-up', 'early warning', 'learning'),
  v('bandwidth', 'capacity to do work', 'learning'),
  v('loop in', 'to include someone', 'due'),
  v('circle back', 'to return to a topic', 'learning'),
  v('ballpark', 'rough estimate', 'learning'),
  v('push back', 'to resist, delay', 'learning'),
]

const lexicon: LexiconEntry[] = [
  { lemma: 'prioritize', meaning: 'to treat as most important' },
  { lemma: 'checkout', meaning: 'payment step of an order' },
  { lemma: 'dashboard', meaning: 'screen with key data' },
  { lemma: 'narrow', meaning: 'limited, small' },
  { lemma: 'onboarding', meaning: 'getting new users started' },
  { lemma: 'provider', meaning: 'company giving a service' },
  { lemma: 'analytics', meaning: 'analysis of data' },
  { lemma: 'payment', meaning: 'money paid' },
  { lemma: 'email', meaning: 'email' },
  { lemma: 'matter', meaning: 'to be important' },
  { lemma: 'couple', meaning: 'two, a few' },
  { lemma: 'thursday', meaning: 'Thursday' },
  { lemma: 'know', meaning: 'to know' },
]

export const demoEn: DemoPack = {
  lang: 'en',
  collection: C,
  clip: { id: 'en-standup', title: 'Stand-up: launch update', lang: 'en', text: CLIP_TEXT, lines: LINES, audio: 'clips/en-standup.wav' },
  vocab,
  lexicon,
}
