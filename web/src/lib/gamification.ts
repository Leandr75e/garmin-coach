/** Niveaux, XP, badges et quêtes : tout est calculé à partir de tes vraies données */
import { aujourdhui, decaler, lundi } from './dates'
import { etatObjectif, OBJECTIFS } from './objectifs'
import { PLANNING } from './programme'
import type { Donnees, SerieFaite } from './types'

export const XP = { seance: 50, seanceMontre: 30, qcm: 10, km: 2, record: 100, palier: 250 }

const TITRES = [
  [1, 'Débutant motivé'], [3, 'Apprenti du levier'], [5, 'Athlète du sol'], [8, 'Maître de l\'équilibre'],
  [12, 'Bête de gainage'], [16, 'Défieur de gravité'], [20, 'Légende calisthénique'],
] as const

/** Nombre de records battus (une valeur qui dépasse ton meilleur précédent sur le même exercice) */
function records(d: Donnees) {
  const meilleur: Record<string, number> = {}
  let n = 0
  for (const p of [...d.progression].sort((a, b) => a.jour.localeCompare(b.jour))) {
    if (meilleur[p.exercice] != null && p.valeur > meilleur[p.exercice]) n++
    meilleur[p.exercice] = Math.max(meilleur[p.exercice] ?? 0, p.valeur)
  }
  return n
}

const seriesFaites = (d: Donnees) =>
  d.seances.reduce((t, s) => { try { return t + (JSON.parse(s.details) as SerieFaite[]).length } catch { return t } }, 0)

export function plusLongueSerieQcm(d: Donnees) {
  const jours = [...new Set(d.journal.map((j) => j.jour))].sort()
  let best = 0, cur = 0
  jours.forEach((j, i) => { cur = i && decaler(jours[i - 1], 1) === j ? cur + 1 : 1; best = Math.max(best, cur) })
  return best
}

const seanceFaiteLe = (d: Donnees, jour: string) =>
  d.seances.some((s) => s.jour === jour) || d.activites.some((a) => a.jour === jour && a.type === 'strength_training')

export function profil(d: Donnees) {
  const joursSeances = new Set(d.seances.map((s) => s.jour))
  const seancesMontre = d.activites.filter((a) => a.type === 'strength_training' && !joursSeances.has(a.jour)).length
  const km = d.activites.filter((a) => a.type === 'running').reduce((t, a) => t + (a.distance_km ?? 0), 0)
  const nbRecords = records(d)
  const paliers = OBJECTIFS.reduce((t, o) => t + etatObjectif(d, o).atteints, 0)
  const xp = Math.round(d.seances.length * XP.seance + seancesMontre * XP.seanceMontre + d.journal.length * XP.qcm
    + km * XP.km + nbRecords * XP.record + paliers * XP.palier)
  // Niveau n atteint à 60 × (n-1)² XP : chaque niveau demande un peu plus que le précédent
  const niveau = Math.floor(Math.sqrt(xp / 60)) + 1
  const debutNiveau = 60 * (niveau - 1) ** 2, finNiveau = 60 * niveau ** 2
  const titre = [...TITRES].reverse().find(([n]) => niveau >= n)![1]
  return { xp, niveau, titre, part: (xp - debutNiveau) / (finNiveau - debutNiveau), reste: finNiveau - xp,
    seances: d.seances.length + seancesMontre, km, records: nbRecords, paliers }
}

export interface Badge { id: string; emoji: string; nom: string; desc: string; ok: boolean; avance?: string }

export function badges(d: Donnees): Badge[] {
  const runMax = Math.max(0, ...d.activites.filter((a) => a.type === 'running').map((a) => a.distance_km ?? 0))
  const best = (nom: string) => Math.max(0, ...d.progression.filter((p) => p.exercice === nom).map((p) => p.valeur))
  const candle = Math.min(best('OAH candlestick bras gauche'), best('OAH candlestick bras droit'))
  const serieQcm = plusLongueSerieQcm(d)
  const series = seriesFaites(d)
  // Semaine parfaite : toutes les séances du plan A faites du lundi au dimanche
  const semaines = [...new Set([...d.seances.map((s) => s.jour), ...d.activites.map((a) => a.jour)].map(lundi))]
  const parfaite = semaines.filter((l) => l < lundi(aujourdhui())).some((l) => [0, 1, 2, 3, 4, 5, 6].every((i) => {
    const j = decaler(l, i)
    return !PLANNING.A[new Date(j + 'T12:00').getDay()] || seanceFaiteLe(d, j)
  }))
  const nuits = [...d.sommeil].sort((a, b) => a.jour.localeCompare(b.jour))
  let nuitsOk = 0, nuitsMax = 0
  nuits.forEach((n) => { nuitsOk = (n.duree_totale_min ?? 0) >= 450 ? nuitsOk + 1 : 0; nuitsMax = Math.max(nuitsMax, nuitsOk) })
  const recupMax = Math.max(0, ...d.recup.map((r) => r.score))

  return [
    { id: 'premiere', emoji: '🥇', nom: 'Première séance', desc: 'Terminer une séance avec le mode séance', ok: d.seances.length >= 1 },
    { id: 'qcm7', emoji: '🔥', nom: 'Série de 7', desc: 'QCM rempli 7 jours d\'affilée', ok: serieQcm >= 7, avance: `${Math.min(serieQcm, 7)}/7` },
    { id: 'parfaite', emoji: '📅', nom: 'Semaine parfaite', desc: 'Toutes les séances du plan faites dans la semaine', ok: parfaite },
    { id: 'series100', emoji: '💯', nom: '100 séries', desc: '100 séries validées en mode séance', ok: series >= 100, avance: `${Math.min(series, 100)}/100` },
    { id: 'straddle10', emoji: '🤸', nom: 'Straddle 10 s', desc: '10 secondes de straddle planche', ok: best('Straddle planche') >= 10, avance: `${best('Straddle planche')}/10 s` },
    { id: 'full', emoji: '🦅', nom: 'Envol', desc: 'Première full planche tenue', ok: best('Full planche') >= 1 },
    { id: 'candle5', emoji: '🕯️', nom: 'Bougie stable', desc: 'Candlestick 5 s sur chaque bras', ok: candle >= 5, avance: `${candle}/5 s` },
    { id: 'semi', emoji: '🏃', nom: 'Semi', desc: 'Courir 21,1 km', ok: runMax >= 21.1, avance: `${runMax.toFixed(1).replace('.', ',')}/21,1 km` },
    { id: 'km30', emoji: '🛣️', nom: 'Mur des 30', desc: 'Courir 30 km', ok: runMax >= 30, avance: `${runMax.toFixed(0)}/30 km` },
    { id: 'marathon', emoji: '🏅', nom: 'Marathonien', desc: 'Courir 42,2 km', ok: runMax >= 42.2 },
    { id: 'dormeur', emoji: '🌙', nom: 'Dormeur pro', desc: '7 nuits d\'affilée de 7h30 ou plus', ok: nuitsMax >= 7, avance: `${Math.min(nuitsMax, 7)}/7` },
    { id: 'recup90', emoji: '💚', nom: 'Batterie pleine', desc: 'Une récupération de 90 % ou plus', ok: recupMax >= 90, avance: `max ${recupMax} %` },
    { id: 'records10', emoji: '🏆', nom: 'Chasseur de records', desc: '10 records battus', ok: records(d) >= 10, avance: `${Math.min(records(d), 10)}/10` },
  ]
}

export interface Quete { emoji: string; nom: string; fait: number; but: number; xp: number }

/** Les défis de la semaine en cours (lundi → dimanche) */
export function quetes(d: Donnees): Quete[] {
  const l = lundi(aujourdhui()), jours = Array.from({ length: 7 }, (_, i) => decaler(l, i))
  const prevues = jours.filter((j) => PLANNING.A[new Date(j + 'T12:00').getDay()]).length
  return [
    { emoji: '💪', nom: 'Faire toutes les séances prévues', fait: jours.filter((j) => PLANNING.A[new Date(j + 'T12:00').getDay()] && seanceFaiteLe(d, j)).length, but: prevues, xp: 150 },
    { emoji: '📝', nom: 'Remplir le QCM chaque jour', fait: d.journal.filter((q) => jours.includes(q.jour)).length, but: 7, xp: 70 },
    { emoji: '🌙', nom: 'Dormir 7h30 ou plus, 5 nuits', fait: d.sommeil.filter((s) => jours.includes(s.jour) && (s.duree_totale_min ?? 0) >= 450).length, but: 5, xp: 100 },
    { emoji: '📒', nom: 'Noter 3 résultats dans le carnet', fait: d.progression.filter((p) => jours.includes(p.jour)).length, but: 3, xp: 60 },
  ]
}
