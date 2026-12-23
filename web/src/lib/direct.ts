/**
 * Estimations "en direct" : entre deux synchros, l'app part des dernières vraies mesures
 * de la montre et prolonge jusqu'à maintenant avec TES habitudes (calculées sur tes derniers jours).
 *  - Énergie (type Body Battery) : dernière valeur Garmin − ce que tu dépenses d'habitude par heure éveillée
 *  - Effort : effort mesuré + ton activité habituelle par heure + les séances notées dans l'app
 *  - Sommeil : besoin de cette nuit = ton besoin personnel + ta dette + l'effort du jour
 */
import { aujourdhui, decaler } from './dates.js'
import { besoinSommeil } from './sommeil.js'
import type { Donnees } from './types.js'

const date = (s: string) => new Date(s.replace(' ', 'T'))
const heures = (de: Date, a: Date) => Math.max(0, (a.getTime() - de.getTime()) / 3600000)
const mediane = (l: number[]) => { if (!l.length) return null; const s = [...l].sort((a, b) => a - b); return s[Math.floor(s.length / 2)] }
export const versEffort21 = (points: number) => Math.round(21 * (1 - Math.exp(-points / 175)) * 10) / 10
export const heureCourte = (d: Date) => `${d.getHours()}h${String(d.getMinutes()).padStart(2, '0')}`

/** Ce que tu dépenses d'habitude en Body Battery par heure éveillée (tes 14 derniers jours) */
export function drainParHeure(d: Donnees) {
  const auj = aujourdhui()
  const taux = d.energie.filter((e) => e.jour < auj && e.jour >= decaler(auj, -14) && e.bb_drain && e.bb_heure).map((e) => {
    const lever = d.sommeil.find((s) => s.jour === e.jour)?.lever
    const h = lever ? heures(date(lever), date(e.bb_heure!)) : 15
    return h > 4 ? e.bb_drain! / h : null
  }).filter((x): x is number => x != null)
  return Math.min(7, Math.max(2, mediane(taux) ?? 4))
}

/** Ton activité "de fond" habituelle (hors séances), en points d'effort par heure éveillée */
export function effortParHeure(d: Donnees) {
  const auj = aujourdhui()
  const l = d.effort.filter((e) => e.jour < auj && e.jour >= decaler(auj, -14) && e.points_reste_journee != null).map((e) => e.points_reste_journee! / 16)
  return mediane(l) ?? 2.5
}

/** Points des séances faites avec l'app après un instant donné (pas encore vues par la montre) */
function pointsSeancesApres(d: Donnees, depuis: Date) {
  return d.seances.filter((s) => s.jour === aujourdhui() && new Date(s.debut) > depuis)
    .reduce((t, s) => t + (s.duree_min ?? 0) * (s.rpe ?? 6) * 0.5, 0)
}

export interface Estimation { valeur: number; estime: boolean; depuis: Date | null; source: string }

/** Énergie maintenant (0-100), façon Body Battery */
export function energieMaintenant(d: Donnees, maintenant = new Date()): Estimation | null {
  const auj = aujourdhui()
  const e = d.energie.find((x) => x.jour === auj)
  const nuit = d.sommeil.find((s) => s.jour === auj)
  const corps = d.corps.find((c) => c.jour === auj)
  const recup = d.recup.find((r) => r.jour === auj)
  let base: number, depuis: Date, source: string
  if (e?.bb_actuel != null && e.bb_heure) { base = e.bb_actuel; depuis = date(e.bb_heure); source = 'Body Battery Garmin' }
  else if (corps?.bb_reveil != null && nuit?.lever) { base = corps.bb_reveil; depuis = date(nuit.lever); source = 'Body Battery au réveil' }
  else if (recup) { base = recup.score; depuis = nuit?.lever ? date(nuit.lever) : date(`${auj} 08:00`); source = 'récupération du matin' }
  else return null
  const h = heures(depuis, maintenant)
  const depense = h * drainParHeure(d) + pointsSeancesApres(d, depuis) * 0.1
  return { valeur: Math.round(Math.min(100, Math.max(3, base - depense))), estime: h > 0.33, depuis, source }
}

/** Effort du jour maintenant (0-21) */
export function effortMaintenant(d: Donnees, maintenant = new Date()): Estimation & { points: number } {
  const auj = aujourdhui()
  const e = d.effort.find((x) => x.jour === auj)
  const lever = d.sommeil.find((s) => s.jour === auj)?.lever
  const depuis = e?.mesure_jusqua ? date(e.mesure_jusqua) : lever ? date(lever) : date(`${auj} 07:00`)
  // On ne compte l'activité de fond qu'entre 7h et minuit
  const debutJournee = date(`${auj} 07:00`)
  const h = heures(depuis > debutJournee ? depuis : debutJournee, maintenant)
  const points = (e?.points_total ?? 0) + h * effortParHeure(d) + pointsSeancesApres(d, depuis)
  return { valeur: versEffort21(points), points, estime: h > 0.33 || !e, depuis: e?.mesure_jusqua ? depuis : null, source: e ? 'montre + estimation' : 'estimation' }
}

/** Dette de sommeil (minutes) sur une liste de nuits, par rapport à un besoin donné */
export const detteSommeil = (nuits: { duree_totale_min: number | null }[], besoin: number) =>
  nuits.reduce((t, s) => t + Math.max(0, besoin - (s.duree_totale_min ?? besoin)), 0)

/** Sommeil nécessaire cette nuit (minutes) : ton besoin personnel + un peu de ta dette + l'effort du jour */
export function besoinCetteNuit(d: Donnees, effort21: number) {
  const auj = aujourdhui()
  const base = besoinSommeil(d)
  const dette = detteSommeil(d.sommeil.filter((s) => s.jour > decaler(auj, -7)), base.minutes)
  const rattrapage = Math.min(60, Math.round(dette / 7))
  const effort = Math.max(0, Math.round((effort21 - 10) * 4))
  return { total: base.minutes + rattrapage + effort, base, rattrapage, effort }
}

export const couleurEnergie = (v: number) => (v >= 60 ? '#3ddc97' : v >= 30 ? '#e6c178' : '#f0697a')
