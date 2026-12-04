/**
 * Ton programme d'entraînement (cycle Full Planche + OAH).
 * Pour modifier une séance, un exercice ou le planning : c'est ici, tout est en clair.
 */
import type { Couleur } from './types.js'

export type Unite = 's' | 'reps' | 'essais'
export interface Exercice {
  id: string
  nom: string
  series: number
  cible: [number, number]      // ex. [2, 3] reps, ou [4, 6] secondes
  unite: Unite
  repos: number                // en secondes
  parBras?: boolean            // une série = bras gauche puis bras droit
  lourd?: boolean              // charge maximale sur poignets/coudes/épaules (retiré si douleur)
  consigne: string
  carnet?: string              // nom dans le carnet de progression (meilleur résultat noté tout seul)
}
export interface Seance { cle: string; nom: string; emoji: string; objectif: string; duree: number; exercices: Exercice[] }

export const SEANCES: Record<string, Seance> = {
  planche1: {
    cle: 'planche1', nom: 'Planche 1 · Force max & leviers', emoji: '🔥', duree: 90,
    objectif: 'Habituer deltoïdes, grand dentelé et tendons à la charge exacte de la Full Planche.',
    exercices: [
      { id: 'toe-taps', nom: 'Full planche toe-taps au mur', series: 4, cible: [2, 3], unite: 'reps', repos: 240, lourd: true,
        consigne: 'Pointes de pieds contre le mur, protraction max, décolle de 2 cm pendant 2-3 s, repose, réajuste la rétroversion.' },
      { id: 'half-lay', nom: 'Half-lay planche (genoux à 90°)', series: 4, cible: [4, 6], unite: 's', repos: 210, lourd: true, carnet: 'Half-lay planche',
        consigne: 'Cuisses alignées avec le buste, genoux fléchis à 90° vers l\'arrière, pieds joints.' },
      { id: 'negatives', nom: 'Négatives handstand → full planche', series: 3, cible: [2, 2], unite: 'reps', repos: 210, lourd: true,
        consigne: 'Depuis le handstand, avance les épaules et descends corps gainé en 4-5 s, freine fort à l\'horizontale.' },
      { id: 'hspu', nom: 'HSPU freestanding', series: 3, cible: [6, 8], unite: 'reps', repos: 150, carnet: "HSPU d'affilée",
        consigne: 'Volume volontairement réduit : garde de la fraîcheur nerveuse pour la suite de la semaine.' },
    ],
  },
  planche2: {
    cle: 'planche2', nom: 'Planche 2 · Transitions & volume', emoji: '🔁', duree: 90,
    objectif: 'Créer le passage fluide straddle → full et renforcer l\'angle spécifique au sol.',
    exercices: [
      { id: 'transitions', nom: 'Transitions straddle → full', series: 4, cible: [2, 2], unite: 'reps', repos: 240, lourd: true,
        consigne: 'Straddle propre 1-2 s, resserre lentement, bloque la full 1-2 s, réouvre avant de poser.' },
      { id: 'straddle-max', nom: 'Straddle planche max hold', series: 3, cible: [4, 8], unite: 's', repos: 210, lourd: true, carnet: 'Straddle planche',
        consigne: 'Stoppe dès que le bas du dos se creuse ou que la protraction se perd.' },
      { id: 'leans', nom: 'Planche leans isométriques', series: 3, cible: [3, 3], unite: 'reps', repos: 150,
        consigne: 'Mains à 45°, bras verrouillés, dos rond. 5 s à l\'extrême, recule de 10 cm, repars (3 × 5 s).' },
      { id: 'pppu', nom: 'Pseudo planche push-ups', series: 3, cible: [8, 10], unite: 'reps', repos: 120,
        consigne: 'Inclinaison max en haut et en bas, pause stricte d\'1 s poitrine à 2 cm du sol.' },
    ],
  },
  oah1: {
    cle: 'oah1', nom: 'OAH 1 · Technique & candlestick', emoji: '🎯', duree: 40,
    objectif: 'Accumuler du temps d\'équilibre pur, sans aucune fatigue musculaire.',
    exercices: [
      { id: 'oah-fermeture', nom: 'OAH straddle → candlestick', series: 5, cible: [2, 2], unite: 'essais', repos: 90, parBras: true,
        consigne: 'Straddle stable 2-3 s, ferme une jambe après l\'autre. Vrille du bassin ? Réouvre en straddle au lieu de tomber.' },
      { id: 'oah-mur', nom: 'OAH candlestick au mur', series: 4, cible: [12, 15], unite: 's', repos: 90, parBras: true,
        consigne: 'Jambes serrées, bassin neutre, pied qui effleure le mur. Corrige avec la paume et les doigts, pousse le sol.' },
    ],
  },
  oah2: {
    cle: 'oah2', nom: 'OAH 2 · Consolidation & épaules', emoji: '🧱', duree: 75,
    objectif: 'Renforcer la ceinture scapulaire et la poigne au sol en fin de semaine.',
    exercices: [
      { id: 'oah-candle-max', nom: 'OAH candlestick max hold', series: 3, cible: [5, 12], unite: 's', repos: 120, parBras: true, carnet: 'OAH candlestick',
        consigne: 'Cherche ton record de temps en candlestick.' },
      { id: 'oah-straddle-max', nom: 'OAH straddle max hold', series: 2, cible: [8, 15], unite: 's', repos: 120, parBras: true, carnet: 'OAH straddle',
        consigne: 'En straddle pour ancrer la confiance.' },
      { id: 'shrugs', nom: 'Scapular shrugs en handstand', series: 3, cible: [10, 10], unite: 'reps', repos: 120,
        consigne: 'Bras verrouillés, épaules vers les oreilles puis repousse le sol au maximum.' },
      { id: 'doigts', nom: 'Tuck planche sur les doigts', series: 3, cible: [8, 10], unite: 's', repos: 120,
        consigne: 'Blinde les fléchisseurs des doigts, ton levier de contrôle en OAH (ou finger push-ups).' },
    ],
  },
  recup: {
    cle: 'recup', nom: 'Récup active · mobilité', emoji: '🧘', duree: 20,
    objectif: 'Faire circuler le sang et entretenir poignets et épaules sans fatigue.',
    exercices: [
      { id: 'poignets', nom: 'Mobilité poignets (cercles, appuis doux)', series: 2, cible: [60, 60], unite: 's', repos: 30, consigne: 'Doux, sans douleur.' },
      { id: 'epaules', nom: 'Rotations d\'épaules & ouverture thoracique', series: 2, cible: [10, 10], unite: 'reps', repos: 30, consigne: 'Amplitude progressive.' },
      { id: 'hollow', nom: 'Hollow body léger', series: 2, cible: [20, 30], unite: 's', repos: 45, consigne: 'Bas du dos plaqué, sans forcer.' },
      { id: 'etirements', nom: 'Étirements & respiration', series: 1, cible: [300, 300], unite: 's', repos: 0, consigne: 'Respiration lente, 4 s inspire / 6 s expire.' },
    ],
  },
}

/** Le planning de la semaine (0 = dimanche … 6 = samedi). null = repos. */
export const PLANNING: Record<'A' | 'B', (string | null)[]> = {
  A: ['planche2', null, 'oah1', null, 'planche1', 'oah2', null],
  B: ['planche2', null, 'oah1', null, 'planche1', 'oah2', null],
}
export const HORAIRES = ['17h30', '', '19h15', '', '17h45', '17h45', '']
export const NOTE_JOUR: Record<'A' | 'B', string[]> = {
  A: ['', 'Repos complet (récupération du travail)', '', 'Repos complet (jus nerveux pour jeudi)', '', '', 'Libre / soirée, repos complet'],
  B: ['Planche 2 allégée si tu es frais, sinon repos', 'Repos complet', '', 'Repos complet', '', '', 'Soirée + run nocturne (10-12 km max)'],
}

export type Niveau = 'complete' | 'allegee' | 'remplacee'
export interface Adaptation { seance: Seance; niveau: Niveau; raisons: string[] }

/** Adapte la séance prévue à ta forme du jour */
export function adapter(prevue: Seance, ctx: { couleur: Couleur | null; effortMax: number; douleurCali: boolean; planBDimanche: boolean }): Adaptation {
  const raisons: string[] = []
  if (ctx.couleur === '🔴' || ctx.effortMax <= 8) {
    raisons.push(ctx.couleur === '🔴' ? 'récupération dans le rouge' : 'ta forme du jour impose du repos')
    return { seance: SEANCES.recup, niveau: 'remplacee', raisons }
  }
  let exercices = prevue.exercices
  let niveau: Niveau = 'complete'
  if (ctx.douleurCali) {
    const avant = exercices.length
    exercices = exercices.filter((e) => !e.lourd)
    if (exercices.length < avant) { raisons.push('gêne aux poignets/coudes/épaules : exercices en charge max retirés'); niveau = 'allegee' }
    if (!exercices.length) return { seance: SEANCES.recup, niveau: 'remplacee', raisons }
  }
  const alleger = ctx.couleur === '🟡' || ctx.effortMax <= 12 || ctx.planBDimanche
  if (alleger && prevue.cle !== 'oah1') {
    exercices = exercices.map((e) => ({ ...e, series: Math.max(2, e.series - 1) }))
    raisons.push(ctx.planBDimanche ? 'plan B : lendemain de soirée' : ctx.couleur === '🟡' ? 'récupération moyenne : une série de moins par exercice' : 'effort conseillé plafonné')
    niveau = 'allegee'
  }
  if (niveau === 'complete') raisons.push('tu es prêt : séance complète')
  return { seance: { ...prevue, exercices }, niveau, raisons }
}

/** Une "étape" du mode séance = une série (d'un bras, si par bras) */
export interface Etape { exo: Exercice; serie: number; bras: 'gauche' | 'droit' | null }
export const etapes = (s: Seance): Etape[] =>
  s.exercices.flatMap((exo) =>
    Array.from({ length: exo.series }, (_, i) =>
      (exo.parBras ? (['gauche', 'droit'] as const) : [null]).map((bras) => ({ exo, serie: i + 1, bras }))).flat())

export const texteCible = (e: Exercice) =>
  `${e.cible[0] === e.cible[1] ? e.cible[0] : `${e.cible[0]}–${e.cible[1]}`} ${e.unite === 's' ? 's' : e.unite}`
export const minSec = (s: number) => (s >= 60 ? `${Math.floor(s / 60)} min${s % 60 ? ` ${String(s % 60).padStart(2, '0')}` : ''}` : `${s} s`)
