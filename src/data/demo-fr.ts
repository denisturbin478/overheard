import type { LexiconEntry, VocabEntry } from '../vocab/types'
import type { DemoPack } from './types'

// A voice message from a friend planning a weekend trip. Written for this
// project; the audio in public/clips is synthesized from this text.
// The lines are worded so that the small offline speech model writes them down as they are
// said (it cannot tell "sois" from "soit" or "manquer" from "manqué"; these sentences leave
// it no such choice). Each line starts at a fixed second of the clip ("at"), so the capture
// script and the demo video keep their timing when a line is reworded.
const LINES = [
  { text: 'Salut ! Alors, voilà le plan pour samedi.', en: "Hi! So, here's the plan for Saturday.", at: 0.5 },
  { text: "On se retrouve à neuf heures devant la gare, d'accord ?", en: 'We meet up at nine in front of the station, okay?', at: 3.74 },
  { text: "Achète le billet avant, parce qu'il y a toujours la queue au guichet.", en: "Buy the ticket beforehand, there's always a line at the counter.", at: 7.22 },
  { text: 'Le train partira du quai numéro sept.', en: 'The train will leave from platform seven.', at: 11.37 },
  { text: 'Il ne faut surtout pas manquer la correspondance.', en: 'We really must not miss the connection.', at: 15.0 },
  { text: "D'ailleurs, on annonce une grève des contrôleurs.", en: "By the way, a ticket inspectors' strike has been announced.", at: 18.63 },
  { text: 'Bon, on va se débrouiller quand même.', en: "Well, we'll manage anyway.", at: 22.31 },
  { text: 'Ça vaut le coup, vraiment ! À samedi !', en: "It's worth it, really! See you Saturday!", at: 25.01 },
]
const CLIP_TEXT = LINES.map(l => l.text).join(' ')

const C = 'French · Weekend trip'
let n = 0
const v = (word: string, meaning: string, status: VocabEntry['status'], example?: string, forms?: string[]): VocabEntry => ({
  id: `fr-${++n}`,
  word,
  meaning,
  lang: 'fr',
  status,
  example,
  collection: C,
  forms,
})

const vocab: VocabEntry[] = [
  // Due today: hearing them counts as a review.
  v('manquer', 'to miss (a train, a person)', 'due', 'Dépêche-toi, on va manquer le bus.'),
  v('le quai', 'platform (station)', 'due', 'Le train arrive sur le quai trois.'),
  v('se débrouiller', 'to manage, get by', 'due', 'Ne t’inquiète pas, je me débrouille.'),
  v('prévoir', 'to plan ahead, expect', 'due', 'Il faut prévoir un parapluie.'),
  // Learning: they pop.
  v("d'ailleurs", 'besides, by the way', 'learning'),
  v('quand même', 'still, anyway', 'learning'),
  v('carrément', 'totally, downright', 'learning'),
  v('ça vaut le coup', "it's worth it", 'learning', undefined, ['ça valait le coup', 'ça vaudra le coup']),
  v('le guichet', 'ticket counter', 'learning'),
  v('se dépêcher', 'to hurry', 'learning'),
  v('au fait', 'by the way', 'learning'),
  v('le coin', 'the area, around here', 'learning'),
  v('attraper', 'to catch', 'learning'),
  v('profiter', 'to make the most of', 'learning'),
  v('se retrouver', 'to meet up', 'learning'),
  // Known: counted, no pop.
  v('en retard', 'late', 'known'),
  v('la gare', 'train station', 'known'),
  v('le billet', 'ticket', 'known'),
  v('bref', 'in short', 'known'),
  v('génial', 'great', 'known'),
  v('pas cher', 'cheap', 'known'),
  v('le train', 'train', 'known'),
  v('samedi', 'Saturday', 'known'),
  v('le plan', 'plan', 'known'),
  v("l'hôtel", 'hotel', 'known'),
  v('acheter', 'to buy', 'known'),
  v('expliquer', 'to explain', 'known'),
  v('penser', 'to think', 'known'),
  v('vraiment', 'really', 'known'),
  v('petit', 'small', 'known'),
  v('toujours', 'always, still', 'known'),
  v('avant', 'before', 'known'),
  v('heure', 'hour, o’clock', 'known'),
  v('partir', 'to leave', 'known'),
  v("d'accord", 'OK, agreed', 'known'),
  v('salut', 'hi, bye', 'known'),
  // Saved words that are not in the clip, so the notebook looks real.
  v('la valise', 'suitcase', 'learning'),
  v('le trajet', 'journey, trip', 'learning'),
  v('louer', 'to rent', 'known'),
  v('le séjour', 'stay', 'learning'),
  v('réserver', 'to book', 'known'),
  v('un aller-retour', 'return ticket', 'learning'),
  v('il vaut mieux', "it's better to", 'due'),
  v('avoir hâte', 'to look forward to', 'learning'),
  v('la plage', 'beach', 'known'),
]

// Words a learner may catch from the clip, with their dictionary form.
const lexicon: LexiconEntry[] = [
  { lemma: 'grève', meaning: 'strike (walkout)' },
  { lemma: 'contrôleur', meaning: 'ticket inspector' },
  { lemma: 'correspondance', meaning: 'connection (transfer)' },
  { lemma: 'queue', meaning: 'line, queue' },
  { lemma: 'énorme', meaning: 'huge' },
  { lemma: 'attention', meaning: 'watch out' },
  { lemma: 'numéro', meaning: 'number' },
  { lemma: 'sinon', meaning: 'otherwise' },
  { lemma: 'peut-être', meaning: 'maybe' },
  { lemma: 'week-end', meaning: 'weekend' },
  { lemma: 'neuf', meaning: 'nine; new' },
  { lemma: 'sept', meaning: 'seven' },
  { lemma: 'lyon', meaning: 'Lyon (city)' },
  { lemma: 'dijon', meaning: 'Dijon (city)' },
  { lemma: 'retrouver', meaning: 'to meet again, find' },
  { lemma: 'annoncer', meaning: 'to announce' },
  { lemma: 'surtout', meaning: 'above all, especially' },
]

/** The voice note of the Telegram demo: two of the lines above, with a pause between them. */
export const TG_VOICE_LINES = [
  { ...LINES[3], at: 0.4 },
  { ...LINES[4], at: 3.69 },
]

export const demoFr: DemoPack = {
  lang: 'fr',
  collection: C,
  clip: { id: 'fr-weekend', title: 'Voice message: the weekend plan', lang: 'fr', text: CLIP_TEXT, lines: LINES, audio: 'clips/fr-weekend.wav' },
  vocab,
  lexicon,
}
