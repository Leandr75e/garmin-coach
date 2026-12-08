/**
 * Tes 3 grands objectifs, découpés en paliers.
 * Pour changer un palier ou un seuil : modifie la liste ci-dessous.
 */
import { aujourdhui, decaler } from './dates'
import type { Donnees } from './types'

export type Metrique =
  | { type: 'carnet'; noms: string[]; combiner?: 'min' }   // 'min' = ton bras le plus faible
  | { type: 'course' }                                     // ta plus longue sortie (km)

export interface Palier { id: string; nom: string; metrique: Metrique; seuil: number; unite: string; acquis?: boolean }   // acquis : déjà maîtrisé avant le suivi
const ACQUIS: Metrique = { type: 'carnet', noms: [] }
export interface Objectif { id: string; nom: string; emoji: string; couleur: string; semainesParPalier: number; paliers: Palier[]; conseil: string }

const carnet = (...noms: string[]): Metrique => ({ type: 'carnet', noms })
const deuxBras = (nom: string): Metrique => ({ type: 'carnet', noms: [`${nom} bras gauche`, `${nom} bras droit`], combiner: 'min' })
const course: Metrique = { type: 'course' }

export const OBJECTIFS: Objectif[] = [
  {
    id: 'planche', nom: 'Full planche', emoji: '🦅', couleur: '#3ddc97', semainesParPalier: 4,
    conseil: 'Les tendons progressent plus lentement que les muscles : la régularité bat l\'intensité.',
    paliers: [
      // Ce que tu maîtrises déjà : le chemin ne part pas de zéro
      { id: 'tuck', nom: 'Tuck planche', metrique: ACQUIS, seuil: 1, unite: 's', acquis: true },
      { id: 'advtuck', nom: 'Adv. tuck planche', metrique: ACQUIS, seuil: 1, unite: 's', acquis: true },
      { id: 'straddle3', nom: 'Straddle 3 s', metrique: carnet('Straddle planche'), seuil: 3, unite: 's' },
      // Recalé en décembre 2026 sur ton vrai niveau (straddle 3 s, half-lay presque là) : un palier toutes les petites marches
      { id: 'straddle4', nom: 'Straddle 4 s', metrique: carnet('Straddle planche'), seuil: 4, unite: 's' },
      { id: 'straddle6', nom: 'Straddle 6 s', metrique: carnet('Straddle planche'), seuil: 6, unite: 's' },
      { id: 'halflay2', nom: 'Half-lay 2 s', metrique: carnet('Half-lay planche'), seuil: 2, unite: 's' },
      { id: 'straddle8', nom: 'Straddle 8 s', metrique: carnet('Straddle planche'), seuil: 8, unite: 's' },
      { id: 'halflay', nom: 'Half-lay 5 s', metrique: carnet('Half-lay planche'), seuil: 5, unite: 's' },
      { id: 'full1', nom: 'Première full planche', metrique: carnet('Full planche'), seuil: 1, unite: 's' },
      { id: 'full3', nom: 'Full planche 3 s', metrique: carnet('Full planche'), seuil: 3, unite: 's' },
      { id: 'full5', nom: 'Full planche 5 s', metrique: carnet('Full planche'), seuil: 5, unite: 's' },
    ],
  },
  {
    id: 'oah', nom: 'Candlestick one arm', emoji: '🕯️', couleur: '#e6c178', semainesParPalier: 4,
    conseil: 'L\'équilibre se gagne en volume : beaucoup d\'essais courts et frais valent mieux que peu d\'essais longs.',
    paliers: [
      // Ce que tu maîtrises déjà
      { id: 'handstand', nom: 'Équilibre libre sur les mains', metrique: ACQUIS, seuil: 1, unite: 's', acquis: true },
      { id: 'oah-mur', nom: 'OAH contre le mur', metrique: ACQUIS, seuil: 1, unite: 's', acquis: true },
      { id: 'oah-straddle5', nom: 'OAH straddle 5 s', metrique: deuxBras('OAH straddle'), seuil: 5, unite: 's' },
      { id: 'candle3', nom: 'Candlestick 3 s', metrique: deuxBras('OAH candlestick'), seuil: 3, unite: 's' },
      // Recalé en décembre 2026 : OAH straddle 5-7 s, candlestick 3 s sur chaque bras
      { id: 'oah-straddle8', nom: 'OAH straddle 8 s', metrique: deuxBras('OAH straddle'), seuil: 8, unite: 's' },
      { id: 'candle4', nom: 'Candlestick 4 s', metrique: deuxBras('OAH candlestick'), seuil: 4, unite: 's' },
      { id: 'oah-straddle10', nom: 'OAH straddle 10 s', metrique: deuxBras('OAH straddle'), seuil: 10, unite: 's' },
      { id: 'candle6', nom: 'Candlestick 6 s', metrique: deuxBras('OAH candlestick'), seuil: 6, unite: 's' },
      { id: 'candle8', nom: 'Candlestick 8 s', metrique: deuxBras('OAH candlestick'), seuil: 8, unite: 's' },
      { id: 'candle10', nom: 'Candlestick 10 s', metrique: deuxBras('OAH candlestick'), seuil: 10, unite: 's' },
      { id: 'candle15', nom: 'Candlestick 15 s', metrique: deuxBras('OAH candlestick'), seuil: 15, unite: 's' },
    ],
  },
  {
    id: 'marathon', nom: 'Marathon', emoji: '🏃', couleur: '#5aa9f0', semainesParPalier: 4,
    conseil: 'Allonge ta sortie longue de 10 % maximum par semaine, et une semaine plus légère toutes les 3-4 semaines.',
    paliers: [
      { id: 'km10', nom: '10 km', metrique: course, seuil: 10, unite: 'km' },
      { id: 'km15', nom: '15 km', metrique: course, seuil: 15, unite: 'km' },
      { id: 'semi', nom: 'Semi-marathon', metrique: course, seuil: 21.1, unite: 'km' },
      { id: 'km25', nom: '25 km', metrique: course, seuil: 25, unite: 'km' },
      { id: 'km30', nom: '30 km', metrique: course, seuil: 30, unite: 'km' },
      { id: 'km35', nom: '35 km', metrique: course, seuil: 35, unite: 'km' },
      { id: 'marathon', nom: 'Marathon 42,2 km', metrique: course, seuil: 42.2, unite: 'km' },
    ],
  },
]

export interface Point { jour: string; valeur: number }

/** Ton meilleur résultat jour par jour (brut) pour une métrique */
export function mesures(d: Donnees, m: Metrique): Point[] {
  if (m.type === 'course') {
    const parJour = new Map<string, number>()
    d.activites.filter((a) => a.type === 'running' && a.distance_km)
      .forEach((a) => parJour.set(a.jour, Math.max(parJour.get(a.jour) ?? 0, a.distance_km!)))
    return [...parJour].map(([jour, valeur]) => ({ jour, valeur })).sort((a, b) => a.jour.localeCompare(b.jour))
  }
  const jours = [...new Set(d.progression.filter((p) => m.noms.includes(p.exercice)).map((p) => p.jour))].sort()
  if (m.combiner !== 'min') {
    return jours.map((jour) => ({ jour, valeur: Math.max(...d.progression.filter((p) => p.jour === jour && m.noms.includes(p.exercice)).map((p) => p.valeur)) }))
  }
  // Deux bras : on suit le plus faible des deux meilleurs (le vrai niveau "des deux côtés")
  const meilleur: Record<string, number> = {}
  const res: Point[] = []
  for (const jour of jours) {
    d.progression.filter((p) => p.jour === jour && m.noms.includes(p.exercice))
      .forEach((p) => (meilleur[p.exercice] = Math.max(meilleur[p.exercice] ?? 0, p.valeur)))
    if (m.noms.every((n) => meilleur[n] != null)) res.push({ jour, valeur: Math.min(...m.noms.map((n) => meilleur[n])) })
  }
  return res
}

/** Meilleur résultat cumulé (la courbe ne redescend jamais) */
export const record = (pts: Point[]) => {
  let max = 0
  return pts.map((p) => ({ jour: p.jour, valeur: (max = Math.max(max, p.valeur)) }))
}

const JOUR_MS = 86400000
const t = (jour: string) => new Date(jour + 'T12:00').getTime()

/** Pente (unités par jour) des 90 derniers jours, si assez de mesures */
function pente(pts: Point[]): number | null {
  const recents = pts.filter((p) => p.jour >= decaler(aujourdhui(), -90))
  if (recents.length < 3 || t(recents.at(-1)!.jour) - t(recents[0].jour) < 10 * JOUR_MS) return null
  const xs = recents.map((p) => (t(p.jour) - t(recents[0].jour)) / JOUR_MS), ys = recents.map((p) => p.valeur)
  const mx = xs.reduce((a, b) => a + b) / xs.length, my = ys.reduce((a, b) => a + b) / ys.length
  const num = xs.reduce((s, x, i) => s + (x - mx) * (ys[i] - my), 0), den = xs.reduce((s, x) => s + (x - mx) ** 2, 0)
  return den && num > 0 ? num / den : null
}

export interface EtatPalier { palier: Palier; actuel: number; atteint: boolean; le: string | null; part: number }
export interface EtatObjectif {
  objectif: Objectif; paliers: EtatPalier[]; atteints: number; progression: number
  gagnes: number   // paliers franchis pendant le suivi (sans ceux déjà acquis avant) : ce sont eux qui rapportent de l'XP
  courant: EtatPalier | null; eta: string | null; etaCourant: string | null; fiable: boolean
  serie: Point[]   // historique de la métrique du palier en cours (record cumulé)
}

export function etatObjectif(d: Donnees, o: Objectif): EtatObjectif {
  const etats: EtatPalier[] = o.paliers.map((p) => {
    if (p.acquis) return { palier: p, actuel: p.seuil, atteint: true, le: null, part: 1 }
    const pts = record(mesures(d, p.metrique))
    const actuel = pts.at(-1)?.valeur ?? 0
    return { palier: p, actuel, atteint: actuel >= p.seuil, le: pts.find((x) => x.valeur >= p.seuil)?.jour ?? null, part: Math.min(1, actuel / p.seuil) }
  })
  // Un palier plus difficile atteint = les précédents aussi
  for (let i = etats.length - 2; i >= 0; i--) if (etats[i + 1].atteint) { etats[i].atteint = true; etats[i].part = 1 }
  const atteints = etats.filter((e) => e.atteint).length
  const gagnes = etats.filter((e) => e.atteint && !e.palier.acquis).length
  const courant = etats.find((e) => !e.atteint) ?? null
  const progression = (atteints + (courant?.part ?? 0) * 0.9) / etats.length

  let eta: string | null = null, etaCourant: string | null = null, fiable = false
  let serie: Point[] = []
  if (courant) {
    const pts = mesures(d, courant.palier.metrique)
    serie = record(pts)
    const restants = etats.length - atteints - 1
    let joursCourant: number
    if (o.id === 'marathon') {
      // Sortie longue +10 %/semaine, avec une semaine plus légère sur 4
      const depart = Math.max(courant.actuel, 8)
      joursCourant = Math.max(7, Math.ceil(Math.log(courant.palier.seuil / depart) / Math.log(1.1)) * 7 * 1.3)
      const finale = o.paliers.at(-1)!.seuil
      const joursTotal = Math.max(joursCourant, Math.ceil(Math.log(finale / depart) / Math.log(1.1)) * 7 * 1.3)
      fiable = courant.actuel > 0
      etaCourant = decaler(aujourdhui(), Math.round(joursCourant))
      eta = decaler(aujourdhui(), Math.round(joursTotal))
      return { objectif: o, paliers: etats, atteints, gagnes, progression, courant, eta, etaCourant, fiable, serie }
    }
    const p = pente(pts)
    if (p) { joursCourant = (courant.palier.seuil - courant.actuel) / p; fiable = true }
    else joursCourant = o.semainesParPalier * 7 * (1 - courant.part * 0.8)
    joursCourant = Math.min(365, Math.max(7, joursCourant))
    // Vitesse réelle entre tes paliers déjà datés, sinon la valeur par défaut
    const dates = etats.map((e) => e.le).filter((x): x is string => !!x).sort()
    const parPalier = dates.length >= 3 ? (t(dates.at(-1)!) - t(dates[0])) / JOUR_MS / (dates.length - 1) : o.semainesParPalier * 7
    etaCourant = decaler(aujourdhui(), Math.round(joursCourant))
    eta = decaler(aujourdhui(), Math.round(joursCourant + restants * Math.max(14, parPalier)))
  }
  return { objectif: o, paliers: etats, atteints, gagnes, progression, courant, eta, etaCourant, fiable, serie }
}

/** Temps marathon estimé (formule de Riegel) à partir de ta meilleure sortie de 10 km ou plus */
export function predictionMarathon(d: Donnees): { minutes: number; depuis: string } | null {
  const runs = d.activites.filter((a) => a.type === 'running' && (a.distance_km ?? 0) >= 10 && a.duree_min)
  if (!runs.length) return null
  const meilleure = runs.map((a) => ({ a, m: a.duree_min! * (42.195 / a.distance_km!) ** 1.06 })).sort((x, y) => x.m - y.m)[0]
  return { minutes: meilleure.m, depuis: `${meilleure.a.distance_km!.toFixed(1).replace('.', ',')} km en ${Math.round(meilleure.a.duree_min!)} min` }
}

const MOIS = ['janv.', 'févr.', 'mars', 'avril', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
export const moisAnnee = (jour: string) => `${MOIS[+jour.slice(5, 7) - 1]} ${jour.slice(0, 4)}`
export const dansCombien = (jour: string) => {
  const j = Math.round((t(jour) - t(aujourdhui())) / JOUR_MS)
  return j < 14 ? `${j} jours` : j < 60 ? `${Math.round(j / 7)} semaines` : `${Math.round(j / 30)} mois`
}
