/**
 * Ton besoin de sommeil, appris sur TES nuits (au lieu d'un 8 h pour tout le monde).
 *
 * Méthode : sur tes 90 derniers jours, on garde les nuits suivies de tes meilleures récupérations
 * (le tiers le plus haut), et on prend la durée de sommeil typique (médiane) de ces nuits-là.
 * Autrement dit : « voilà combien tu dors quand tu te réveilles vraiment en forme ».
 *
 * Garde-fous : il faut au moins 14 nuits avec un score de récup, et le résultat reste entre 7 h et 9 h 30
 * (arrondi au quart d'heure). Sinon, on garde la valeur par défaut de reglages.ts.
 */
import { aujourdhui, decaler } from './dates.js'
import { BESOIN_SOMMEIL_MIN } from './reglages.js'
import type { Donnees } from './types.js'

const JOURS = 90
const NUITS_MIN = 14
const MINI = 7 * 60, MAXI = 9.5 * 60

export interface BesoinSommeil {
  minutes: number          // ton besoin de base par nuit
  personnalise: boolean    // false = pas encore assez de nuits, valeur par défaut
  nuits: number            // nombre de nuits analysées
  bonnesNuits: number      // nombre de nuits « en forme » qui ont servi au calcul
}

const mediane = (l: number[]) => { const s = [...l].sort((a, b) => a - b); const m = Math.floor(s.length / 2); return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }

// Petit cache : le calcul est appelé à chaque rendu (toutes les minutes) et par plusieurs écrans
let cache: { cle: unknown; jour: string; res: BesoinSommeil } | null = null

/** Besoin de sommeil de base, calculé avec les nuits d'avant `jour` (non inclus) */
export function besoinSommeil(d: Donnees, jour = aujourdhui()): BesoinSommeil {
  if (cache && cache.cle === d.sommeil && cache.jour === jour) return cache.res
  const debut = decaler(jour, -JOURS)
  // Les chiffres au repos seuls : la Body Battery monte déjà mécaniquement avec la durée de la nuit
  const score = new Map(d.recup.map((r) => [r.jour, r.score_repos ?? r.score]))
  const nuits = d.sommeil
    .filter((s) => s.jour >= debut && s.jour < jour && s.duree_totale_min != null && s.duree_totale_min >= 180 && score.has(s.jour))
    .map((s) => ({ duree: s.duree_totale_min!, recup: score.get(s.jour)! }))

  let res: BesoinSommeil = { minutes: BESOIN_SOMMEIL_MIN, personnalise: false, nuits: nuits.length, bonnesNuits: 0 }
  if (nuits.length >= NUITS_MIN) {
    const bonnes = [...nuits].sort((a, b) => b.recup - a.recup).slice(0, Math.ceil(nuits.length / 3))
    const brut = mediane(bonnes.map((n) => n.duree))
    res = { minutes: Math.min(MAXI, Math.max(MINI, Math.round(brut / 15) * 15)), personnalise: true, nuits: nuits.length, bonnesNuits: bonnes.length }
  }
  cache = { cle: d.sommeil, jour, res }
  return res
}

/** Phrase courte pour expliquer d'où vient le chiffre */
export const origineBesoin = (b: BesoinSommeil) => b.personnalise
  ? `calculé sur tes ${b.bonnesNuits} nuits les plus réparatrices (${b.nuits} analysées)`
  : `valeur par défaut, personnalisée dès ${NUITS_MIN} nuits avec récup (${b.nuits} pour l'instant)`
