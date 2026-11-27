import type { Lang } from './types'
import { wordForms } from './forms'

// Function words and fillers. They count as understood for the comprehension
// meter and are never offered as a word to catch.
const FR = `
a à ai aie aient aies ait as au aux avec avez avions avons ayant
bah ben bon c' ça car ce ceci cela celle celles celui ces cet cette ceux chaque chez ci comme comment
d' dans de des déjà donc dont du elle elles en encore es est et été êtes étais était étaient étions être eu euh eux
fait faire fais fois hein il ils j' je jamais juste l' la là le les leur leurs lui m' ma mais me même mes moi mon
n' ne ni non nos notre nous o oh ok on ont or ou où oui par parce pas peu peut plus pour pourquoi qu' quand que quel quelle quelles quels qui quoi
s' sa sans se ses si sien soi sois soit sommes son sont sous suis sur t' ta te tes toi ton tous tout toute toutes très tu
un une unes uns va vais vas vers voilà vos votre vous vu y
alors aussi bien beaucoup ici maintenant puis rien tellement trop voici
parce sera serait seront serais aura aurait auront avait avaient fut ait vont font faut peut veut dit
`
const EN = `
a about after again all am an and any are aren't as at be because been before being but by
can can't could did didn't do does doesn't doing don't down for from had has have having he her here hers him his how
i i'd i'll i'm i've if in into is isn't it it's its just let's me more most my no nor not now of off on once only or other our ours out over
she should so some such than that that's the their them then there there's these they they're this those through to too under until up us
very was wasn't we we're were what when where which while who whom why will with won't would you you're your yours
oh okay ok um uh yeah yes well also really like right
`

const sets: Record<Lang, Set<string>> = {
  fr: new Set(FR.split(/\s+/).filter(Boolean)),
  en: new Set(EN.split(/\s+/).filter(Boolean)),
}

export function isStopword(token: string, lang: Lang): boolean {
  return sets[lang].has(token)
}

// Very frequent content words a learner meets in week one. They are never
// offered as a word to catch (a tap means "I lost a word", not "know").
const COMMON_FR = `
an année ami amie appeler apprendre arriver attendre autre avant avoir beau besoin bien bon bonne bonjour bonsoir
cas chose chaque cher chercher chez ciel commencer comprendre connaître content côté croire dernier devenir devoir dire
donner dormir droit eau écouter écrire enfant entendre entre entrer envoyer espérer essayer façon faim femme fille fils
fin finir fois français frère gens grand grande gros heure heureux homme idée jeune jour journée laisser lire livre long
maison mal manger matin meilleur mère mettre moins moment monde mot mourir nouveau nouvelle nuit oublier ouvrir pain
parler partir passer payer pendant penser père personne petit place plein pouvoir premier prendre près prix quelque
question raison regarder rendre rentrer répondre rester retour revenir rue savoir semaine sentir seul soir sortir
souvent suivre tard temps tenir terre tête tomber travail travailler trouver vie venir ville vite voir voiture vouloir vrai
chose bit truc fois aller faire être demain hier aujourd'hui
`
const COMMON_EN = `
about after again ago all always another any anything around ask away back bad big bit book both bring call came can
car change child come could day different do done down each end even ever every face fact family far feel few find
first friend from get give go going good got great group hand happen hard have head hear help here high hold home
house how idea important keep kind know large last late later leave left let life little live long look lot love
made make man many maybe mean might money month much must name never new next nice night nothing now number off
often old one open own part people person place play point pretty problem put question read ready right room run
said same say see seem set should show side small something sometimes soon start still stop story sure take talk tell
than thing think time today together told tomorrow took try turn use want way week went what whole why work world
write wrong year yesterday young
`
// Every inflected form counts: "knows", "knew", "prenons" are as common as their lemma.
const allForms = (list: string, lang: Lang) => new Set(list.split(/\s+/).filter(Boolean).flatMap(w => wordForms(w, lang)))
const common: Record<Lang, Set<string>> = {
  fr: allForms(COMMON_FR, 'fr'),
  en: allForms(COMMON_EN, 'en'),
}

export function isCommon(token: string, lang: Lang): boolean {
  return common[lang].has(token)
}
