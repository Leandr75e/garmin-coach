/**
 * Niveaux, XP, quêtes et trophées : tout est calculé à partir de tes vraies données.
 * Les badges (raretés, collections, éditions limitées) sont dans lib/badges.ts, les petits compteurs dans lib/compteurs.ts :
 * tout reste importable depuis ce fichier, comme avant.
 */
import { aujourdhui, decaler, lundi } from './dates'
import { etatObjectif, OBJECTIFS } from './objectifs'
import { PLANNING } from './programme'
import { recupsDuJeu } from './recup'
import type { Donnees } from './types'
import { parDonnees } from './memo'
import { statsVie } from './vie'
import { badges, collections, RARETES } from './badges'
import { plusLongueSerieQcm, records, seanceFaiteLe, tempsSousTension } from './compteurs'

export * from './badges'
export { plusLongueSerieQcm } from './compteurs'

export const XP = { seance: 50, seanceMontre: 30, qcm: 10, km: 2, record: 100, palier: 250 }

const TITRES = [
  [1, 'Débutant motivé'], [3, 'Apprenti du levier'], [5, 'Athlète du sol'], [8, 'Maître de l\'équilibre'],
  [12, 'Bête de gainage'], [16, 'Défieur de gravité'], [20, 'Légende calisthénique'],
] as const


export const profil = parDonnees(function profil(d: Donnees) {
  const joursSeances = new Set(d.seances.map((s) => s.jour))
  const seancesMontre = d.activites.filter((a) => a.type === 'strength_training' && !joursSeances.has(a.jour)).length
  const km = d.activites.filter((a) => a.type === 'running').reduce((t, a) => t + (a.distance_km ?? 0), 0)
  const nbRecords = records(d)
  const paliers = OBJECTIFS.reduce((t, o) => t + etatObjectif(d, o).gagnes, 0)
  const vie = statsVie(d)
  const xpTrophees = trophees(d).reduce((s, tr) => s + XP_TROPHEE.slice(0, niveauTrophee(tr)).reduce((a, b) => a + b, 0), 0)
  const listeBadges = badges(d)
  const xpBadges = listeBadges.filter((b) => b.ok).reduce((t, b) => t + RARETES[b.rarete].xp, 0)
  const xpCollections = collections(listeBadges).filter((c) => c.complete).reduce((t, c) => t + c.xp, 0)
  const xpSport = Math.round(d.seances.length * XP.seance + seancesMontre * XP.seanceMontre + d.journal.length * XP.qcm
    + km * XP.km + nbRecords * XP.record + paliers * XP.palier)
  const xp = xpSport + vie.xp + xpTrophees + xpBadges + xpCollections
  // Niveau n atteint à 60 × (n-1)² XP : chaque niveau demande un peu plus que le précédent
  // (XP négatif après une longue absence : on reste niveau 1 au lieu de planter)
  const niveau = Math.floor(Math.sqrt(Math.max(0, xp) / 60)) + 1
  const debutNiveau = 60 * (niveau - 1) ** 2, finNiveau = 60 * niveau ** 2
  const titre = [...TITRES].reverse().find(([n]) => niveau >= n)![1]
  return { xp, niveau, titre, part: (xp - debutNiveau) / (finNiveau - debutNiveau), reste: finNiveau - xp,
    seances: d.seances.length + seancesMontre, km, records: nbRecords, paliers, xpSport, xpVie: vie.xp, xpTrophees, xpBadges, xpCollections,
    badgesObtenus: listeBadges.filter((b) => b.ok).length, badgesTotal: listeBadges.length }
})

export interface Quete { emoji: string; nom: string; fait: number; but: number; xp: number }

/** Les défis de la semaine en cours (lundi → dimanche) */
export const quetes = parDonnees(function quetes(d: Donnees): Quete[] {
  const l = lundi(aujourdhui()), jours = Array.from({ length: 7 }, (_, i) => decaler(l, i))
  const prevues = jours.filter((j) => PLANNING.A[new Date(j + 'T12:00').getDay()]).length
  return [
    { emoji: '💪', nom: 'Faire toutes les séances prévues', fait: jours.filter((j) => PLANNING.A[new Date(j + 'T12:00').getDay()] && seanceFaiteLe(d, j)).length, but: prevues, xp: 150 },
    { emoji: '📝', nom: 'Remplir le QCM chaque jour', fait: d.journal.filter((q) => jours.includes(q.jour)).length, but: 7, xp: 70 },
    { emoji: '🌙', nom: 'Dormir 7h30 ou plus, 5 nuits', fait: d.sommeil.filter((s) => jours.includes(s.jour) && (s.duree_totale_min ?? 0) >= 450).length, but: 5, xp: 100 },
    { emoji: '📒', nom: 'Noter 3 résultats dans le carnet', fait: d.progression.filter((p) => jours.includes(p.jour)).length, but: 3, xp: 60 },
  ]
})

// --- Trophées à paliers : Fer (facile, juste au-dessus de ton niveau), Bronze, Argent, Or, Platine, Diamant, Mythique
export const NIVEAUX_TROPHEE = [
  { cle: 'fer', nom: 'Fer', couleur: '#9c8578' }, { cle: 'bronze', nom: 'Bronze', couleur: '#cd7f32' }, { cle: 'argent', nom: 'Argent', couleur: '#c0c7d1' },
  { cle: 'or', nom: 'Or', couleur: '#e6c178' }, { cle: 'platine', nom: 'Platine', couleur: '#7fe7ff' }, { cle: 'diamant', nom: 'Diamant', couleur: '#ff7ad9' },
  { cle: 'mythique', nom: 'Mythique', couleur: '#ff4d6d' },
]
export const XP_TROPHEE = [25, 50, 100, 200, 400, 800, 1600]
export type Seuils = [number, number, number, number, number, number, number]
export interface Trophee { id: string; emoji: string; nom: string; desc: string; unite: string; valeur: number; seuils: Seuils; domaine: 'sport' | 'vie' }
export const niveauTrophee = (tr: Trophee) => tr.seuils.filter((s) => tr.valeur >= s).length

export const trophees = parDonnees(function trophees(d: Donnees): Trophee[] {
  const best = (...noms: string[]) => Math.max(0, ...d.progression.filter((p) => noms.includes(p.exercice)).map((p) => p.valeur))
  const candle = Math.min(best('OAH candlestick bras gauche'), best('OAH candlestick bras droit'))
  const runs = d.activites.filter((a) => a.type === 'running')
  const joursSeances = new Set(d.seances.map((s) => s.jour))
  const nbSeances = d.seances.length + d.activites.filter((a) => a.type === 'strength_training' && !joursSeances.has(a.jour)).length
  const semaines = [...new Set([...d.seances.map((s) => s.jour), ...d.activites.map((a) => a.jour)].map(lundi))].filter((l) => l < lundi(aujourdhui()))
  const parfaites = semaines.filter((l) => [0, 1, 2, 3, 4, 5, 6].every((i) => {
    const j = decaler(l, i)
    return !PLANNING.A[new Date(j + 'T12:00').getDay()] || seanceFaiteLe(d, j)
  })).length
  const vie = statsVie(d)
  const T = (id: string, emoji: string, nom: string, desc: string, unite: string, valeur: number, seuils: Seuils, domaine: 'sport' | 'vie' = 'sport'): Trophee =>
    ({ id, emoji, nom, desc, unite, valeur, seuils, domaine })
  return [
    T('assidu', '💪', 'Assidu', 'Séances de calisthénie', 'séances', nbSeances, [5, 10, 50, 150, 300, 500, 1000]),
    T('bitume', '🏃', 'Bitume', 'Kilomètres courus au total', 'km', Math.round(runs.reduce((t, a) => t + (a.distance_km ?? 0), 0)), [20, 50, 200, 500, 1000, 2000, 4000]),
    T('longue', '🛣️', 'Sortie longue', 'Ta plus longue course', 'km', Math.round(Math.max(0, ...runs.map((a) => a.distance_km ?? 0)) * 10) / 10, [5, 10, 21.1, 30, 42.2, 50, 80]),
    T('straddle', '🤸', 'Straddle', 'Straddle planche tenue', 's', best('Straddle planche'), [4, 5, 7, 10, 15, 20, 30]),
    T('full', '🦅', 'Full planche', 'Full planche tenue', 's', best('Full planche'), [1, 2, 3, 5, 8, 12, 20]),
    T('candle', '🕯️', 'Candlestick', 'OAH candlestick (bras le plus faible)', 's', candle, [4, 5, 7, 10, 15, 20, 30]),
    T('halflay', '🦵', 'Half-lay', 'Half-lay planche tenue', 's', best('Half-lay planche'), [1, 2, 4, 6, 10, 15, 20]),
    T('oah-straddle', '🎯', 'OAH straddle', 'OAH straddle (bras le plus faible)', 's', Math.min(best('OAH straddle bras gauche'), best('OAH straddle bras droit')), [6, 8, 10, 15, 20, 30, 45]),
    T('hspu', '🙃', 'HSPU', 'HSPU d\'affilée', 'reps', best("HSPU d'affilée"), [14, 15, 17, 20, 23, 26, 30]),
    T('tension', '⏱️', 'Sous tension', 'Temps cumulé en maintien (mode séance)', 'min', Math.round(tempsSousTension(d) / 60), [2, 5, 30, 90, 250, 500, 1000]),
    T('records', '🏆', 'Chasseur', 'Records battus', 'records', records(d), [2, 5, 15, 40, 100, 200, 400]),
    T('qcm', '🔥', 'Régulier', 'Plus longue série de QCM', 'jours', plusLongueSerieQcm(d), [3, 7, 30, 90, 180, 365, 730]),
    T('semaines', '📅', 'Plan suivi', 'Semaines parfaites', 'semaines', parfaites, [1, 2, 4, 12, 26, 52, 104]),
    T('nuits', '🌙', 'Dormeur', 'Nuits de 7h30 ou plus', 'nuits', d.sommeil.filter((s) => (s.duree_totale_min ?? 0) >= 450).length, [5, 10, 50, 150, 300, 500, 1000]),
    T('vert', '💚', 'Jours verts', 'Récupérations dans le vert', 'jours', recupsDuJeu(d).filter((r) => r.couleur === '🟢').length, [2, 5, 25, 75, 200, 365, 730]),
    T('coches', '✅', 'Discipline', 'Missions du jour accomplies', 'missions', vie.faites, [10, 25, 150, 600, 1500, 3000, 6000], 'vie'),
    T('chaine', '🔗', 'Chaîne', 'Plus longue série de journées parfaites', 'jours', vie.meilleure, [2, 3, 14, 45, 120, 365, 730], 'vie'),
    T('parfaites', '✨', 'Journées parfaites', 'Journées avec toutes les missions faites', 'jours', vie.parfaites, [1, 3, 10, 50, 150, 365, 730], 'vie'),
    T('hebdos', '📆', 'Missions', 'Missions de la semaine réussies', 'missions', vie.hebdos, [1, 3, 20, 60, 150, 300, 600], 'vie'),
    T('etapes', '🪜', 'Grimpeur', 'Étapes de défis et quêtes validées', 'étapes', vie.etapes, [2, 4, 15, 40, 100, 200, 400], 'vie'),
    T('projets', '🚀', 'Visionnaire', 'Défis du mois et quêtes terminés', 'défis', vie.projets, [1, 2, 4, 10, 20, 40, 80], 'vie'),
  ]
})
