/**
 * Corrélations automatiques : qu'est-ce qui marche (ou pas) POUR TOI ?
 *
 * Pour chaque « facteur » (alcool, coucher tard, grosse séance la veille…), on compare tes jours
 * « avec » et « sans » sur tes résultats (VFC, récupération, FC au repos, sommeil…).
 * Pour quelques mesures continues (durée de sommeil, heure de coucher, effort de la veille),
 * on calcule une tendance (« chaque heure de sommeil en plus = +X ms de VFC »).
 *
 * Statistiques simples et prudentes : on n'affiche un résultat que s'il y a assez de jours
 * des deux côtés et une différence nette. Ce sont des corrélations, pas des preuves.
 */
import { aujourdhui, decaler } from './dates'
import type { Donnees } from './types'
import { DEBUT as DEBUT_VIE, scoreJour } from './vie'

// --- Les résultats mesurés le jour J (la nuit qui précède + le matin)
export interface Resultat { id: string; nom: string; unite: string; mieux: 'haut' | 'bas'; decimales: number; valeur: (d: Donnees, j: string) => number | null }
export const RESULTATS: Resultat[] = [
  { id: 'vfc', nom: 'ta VFC', unite: 'ms', mieux: 'haut', decimales: 0, valeur: (d, j) => d.recup.find((r) => r.jour === j)?.vfc_ms ?? null },
  { id: 'recup', nom: 'ta récupération', unite: 'pts', mieux: 'haut', decimales: 0, valeur: (d, j) => d.recup.find((r) => r.jour === j)?.score ?? null },
  { id: 'fc', nom: 'ta FC au repos', unite: 'bpm', mieux: 'bas', decimales: 1, valeur: (d, j) => d.recup.find((r) => r.jour === j)?.fc_repos_bpm ?? null },
  { id: 'sommeil', nom: 'ton sommeil', unite: 'min', mieux: 'haut', decimales: 0, valeur: (d, j) => d.sommeil.find((s) => s.jour === j)?.duree_totale_min ?? null },
  { id: 'score-sommeil', nom: 'ton score de sommeil', unite: 'pts', mieux: 'haut', decimales: 0, valeur: (d, j) => d.sommeil.find((s) => s.jour === j)?.score ?? null },
  { id: 'bb', nom: 'ta Body Battery au réveil', unite: 'pts', mieux: 'haut', decimales: 0, valeur: (d, j) => d.corps.find((c) => c.jour === j)?.bb_reveil ?? null },
]

// --- Les facteurs : vrai / faux / inconnu pour le jour J (ce qui s'est passé avant la nuit de J)
const qcm = (d: Donnees, j: string) => d.journal.find((q) => q.jour === j)   // le QCM du jour J parle de la veille au soir
const minutesCoucher = (d: Donnees, j: string) => {
  const h = d.sommeil.find((s) => s.jour === j)?.coucher
  if (!h) return null
  const m = +h.slice(11, 13) * 60 + +h.slice(14, 16)
  return m < 12 * 60 ? m + 1440 : m   // minuit = 1440, 1h = 1500…
}
const entrainementLe = (d: Donnees, j: string) =>
  d.seances.some((s) => s.jour === j) || d.activites.some((a) => a.jour === j && a.type === 'strength_training')

export interface Facteur { id: string; emoji: string; avec: string; sans: string; exclus?: string[]; valeur: (d: Donnees, j: string) => boolean | null }
export const FACTEURS: Facteur[] = [
  { id: 'alcool', emoji: '🍸', avec: 'Après une soirée avec alcool', sans: 'sans alcool', valeur: (d, j) => { const q = qcm(d, j); return q ? (q.alcool_verres ?? 0) > 0 : null } },
  { id: 'energisante', emoji: '🥤', avec: 'Après une boisson énergisante', sans: 'sans', valeur: (d, j) => { const q = qcm(d, j); return q ? !!q.boisson_energisante : null } },
  { id: 'nuit-blanche', emoji: '🌃', avec: 'Après une nuit blanche', sans: 'sans', valeur: (d, j) => { const q = qcm(d, j); return q ? !!q.nuit_blanche : null } },
  { id: 'cafe', emoji: '☕', avec: 'Après un café après 16h', sans: 'sans', valeur: (d, j) => { const q = qcm(d, j); return q ? !!q.cafeine_tard : null } },
  { id: 'ecran', emoji: '📱', avec: 'Après des écrans au lit', sans: 'sans', valeur: (d, j) => { const q = qcm(d, j); return q ? !!q.ecran_tard : null } },
  { id: 'repas', emoji: '🍔', avec: 'Après un repas tard ou lourd', sans: 'sans', valeur: (d, j) => { const q = qcm(d, j); return q ? !!q.repas_tard : null } },
  // Jeûne de la veille (depuis le 11/12/2026 ; avant, le QCM ne demandait qu'un seul nombre d'heures)
  { id: 'jeune', emoji: '⏳', avec: 'Après un jeûne de 16 h ou plus', sans: 'sans', valeur: (d, j) => { const q = qcm(d, j); return q ? (q.jeune_hier ?? q.jeune_heures ?? 0) >= 16 : null } },
  { id: 'stress', emoji: '😰', avec: 'Après une journée très stressante', sans: 'sans', valeur: (d, j) => { const q = qcm(d, j); return q?.stress_hier == null ? null : q.stress_hier >= 4 } },
  { id: 'coucher', emoji: '🛏️', avec: 'Quand tu te couches après 1h', sans: 'avant minuit', exclus: ['sommeil'],
    valeur: (d, j) => { const m = minutesCoucher(d, j); return m == null ? null : m >= 1500 ? true : m <= 1440 ? false : null } },
  { id: 'nuit-courte', emoji: '⏰', avec: 'Après une nuit de moins de 6h30', sans: '7h30 ou plus', exclus: ['sommeil', 'score-sommeil'],
    valeur: (d, j) => { const n = d.sommeil.find((s) => s.jour === j)?.duree_totale_min; return n == null ? null : n < 390 ? true : n >= 450 ? false : null } },
  { id: 'grosse-journee', emoji: '🔥', avec: 'Après une grosse journée d\'effort (14+)', sans: 'journée légère (moins de 10)',
    valeur: (d, j) => { const e = d.effort.find((x) => x.jour === decaler(j, -1))?.score; return e == null ? null : e >= 14 ? true : e < 10 ? false : null } },
  { id: 'seance', emoji: '🤸', avec: 'Le lendemain d\'une séance de calisthénie', sans: 'd\'un jour sans séance',
    valeur: (d, j) => (d.recup.some((r) => r.jour === decaler(j, -1)) ? entrainementLe(d, decaler(j, -1)) : null) },
  { id: 'course', emoji: '🏃', avec: 'Le lendemain d\'une course', sans: 'd\'un jour sans course',
    valeur: (d, j) => (d.recup.some((r) => r.jour === decaler(j, -1)) ? d.activites.some((a) => a.jour === decaler(j, -1) && a.type === 'running') : null) },
  { id: 'missions', emoji: '🌱', avec: 'Après une journée où tu as fait 80 % de tes missions', sans: 'moins de 40 %',
    valeur: (d, j) => { const v = decaler(j, -1); if (v < DEBUT_VIE || v >= aujourdhui()) return null; const s = scoreJour(d, v); return s >= 0.8 ? true : s <= 0.4 ? false : null } },
]

// --- Statistiques
const moyenne = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length
const variance = (l: number[]) => { const m = moyenne(l); return l.reduce((a, b) => a + (b - m) ** 2, 0) / Math.max(1, l.length - 1) }

export type Confiance = 'forte' | 'probable' | 'à confirmer'
export interface Effet {
  resultat: Resultat; avec: number; sans: number; ecart: number; pourcent: number
  nAvec: number; nSans: number; force: number; confiance: Confiance; bon: boolean
}
export interface Decouverte { facteur: Facteur; effets: Effet[]; score: number; nAvec: number; nSans: number }

const JOURS_MIN = 3   // au moins 3 jours « avec » et 3 « sans »

export function decouvertes(d: Donnees, jours = 120): { liste: Decouverte[]; enAttente: { facteur: Facteur; nAvec: number; nSans: number }[] } {
  const fin = decaler(aujourdhui(), 0), debut = decaler(fin, -jours)
  const tousLesJours: string[] = []
  for (let j = debut; j <= fin; j = decaler(j, 1)) tousLesJours.push(j)
  const liste: Decouverte[] = [], enAttente: { facteur: Facteur; nAvec: number; nSans: number }[] = []

  for (const f of FACTEURS) {
    const etats = tousLesJours.map((j) => ({ j, v: f.valeur(d, j) })).filter((x) => x.v != null)
    const nAvec = etats.filter((x) => x.v).length, nSans = etats.length - nAvec
    if (nAvec < JOURS_MIN || nSans < JOURS_MIN) { enAttente.push({ facteur: f, nAvec, nSans }); continue }
    const effets: Effet[] = []
    for (const r of RESULTATS) {
      if (f.exclus?.includes(r.id)) continue
      const a = etats.filter((x) => x.v).map((x) => r.valeur(d, x.j)).filter((v): v is number => v != null)
      const s = etats.filter((x) => !x.v).map((x) => r.valeur(d, x.j)).filter((v): v is number => v != null)
      if (a.length < JOURS_MIN || s.length < JOURS_MIN) continue
      const ma = moyenne(a), ms = moyenne(s), ecart = ma - ms
      const sdPool = Math.sqrt((variance(a) + variance(s)) / 2) || 1
      const force = ecart / sdPool                                        // taille d'effet (d de Cohen)
      const t = Math.abs(ecart) / Math.sqrt(variance(a) / a.length + variance(s) / s.length || 1)   // test de Welch
      if (Math.abs(force) < 0.35) continue                                // différence trop faible : on n'en parle pas
      const confiance: Confiance = t >= 2.5 && a.length >= 5 ? 'forte' : t >= 1.7 ? 'probable' : 'à confirmer'
      effets.push({ resultat: r, avec: ma, sans: ms, ecart, pourcent: ms ? (ecart / ms) * 100 : 0, nAvec: a.length, nSans: s.length,
        force, confiance, bon: r.mieux === 'haut' ? ecart > 0 : ecart < 0 })
    }
    if (!effets.length) continue
    effets.sort((x, y) => Math.abs(y.force) - Math.abs(x.force))
    const poids = { forte: 3, probable: 2, 'à confirmer': 1 } as const
    liste.push({ facteur: f, effets, nAvec, nSans, score: Math.max(...effets.map((e) => Math.abs(e.force) * poids[e.confiance])) })
  }
  liste.sort((a, b) => b.score - a.score)
  return { liste, enAttente }
}

/** Une phrase lisible pour un effet */
export function phrase(e: Effet) {
  const r = e.resultat
  const v = Math.abs(e.ecart)
  const valeur = r.unite === 'min' ? (v >= 60 ? `${Math.floor(v / 60)}h${String(Math.round(v % 60)).padStart(2, '0')}` : `${Math.round(v)} min`)
    : `${v.toFixed(r.decimales).replace('.', ',')} ${r.unite}`
  const sens = e.ecart > 0 ? (r.unite === 'min' ? 'est plus long de' : 'monte de') : (r.unite === 'min' ? 'est plus court de' : 'baisse de')
  return `${r.nom} ${sens} ${valeur}${r.unite !== 'pts' && Math.abs(e.pourcent) >= 1 ? ` (${e.pourcent > 0 ? '+' : '−'}${Math.round(Math.abs(e.pourcent))} %)` : ''}`
}

// --- Tendances continues : « chaque heure de sommeil en plus = … »
export interface Tendance { id: string; emoji: string; texte: string; r: number; n: number; bon: boolean }
function regression(points: [number, number][]) {
  const n = points.length, mx = moyenne(points.map((p) => p[0])), my = moyenne(points.map((p) => p[1]))
  const sxy = points.reduce((s, [x, y]) => s + (x - mx) * (y - my), 0)
  const sxx = points.reduce((s, [x]) => s + (x - mx) ** 2, 0), syy = points.reduce((s, [, y]) => s + (y - my) ** 2, 0)
  return { pente: sxx ? sxy / sxx : 0, r: sxx && syy ? sxy / Math.sqrt(sxx * syy) : 0, n }
}

export function tendances(d: Donnees, jours = 120): Tendance[] {
  const debut = decaler(aujourdhui(), -jours)
  const jrs = d.recup.filter((r) => r.jour >= debut).map((r) => r.jour)
  const res: Tendance[] = []
  const ajouter = (id: string, emoji: string, points: [number, number][], texte: (pente: number) => string, mieuxSiPositif: boolean) => {
    if (points.length < 10) return
    const { pente, r, n } = regression(points)
    if (Math.abs(r) < 0.3) return
    res.push({ id, emoji, texte: texte(pente), r, n, bon: mieuxSiPositif ? pente > 0 : pente < 0 })
  }
  const sommeilH = (j: string) => { const m = d.sommeil.find((s) => s.jour === j)?.duree_totale_min; return m == null ? null : m / 60 }
  const vfc = (j: string) => d.recup.find((r) => r.jour === j)?.vfc_ms ?? null
  const recup = (j: string) => d.recup.find((r) => r.jour === j)?.score ?? null
  const pts = (fx: (j: string) => number | null, fy: (j: string) => number | null) =>
    jrs.map((j) => [fx(j), fy(j)] as const).filter((p): p is [number, number] => p[0] != null && p[1] != null)
  const signe = (v: number, dec = 0) => `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(dec).replace('.', ',')}`

  ajouter('sommeil-vfc', '😴', pts(sommeilH, vfc), (p) => `Chaque heure de sommeil en plus : ${signe(p, 1)} ms de VFC`, true)
  ajouter('sommeil-recup', '😴', pts(sommeilH, recup), (p) => `Chaque heure de sommeil en plus : ${signe(p)} points de récupération`, true)
  ajouter('coucher-recup', '🛏️', pts((j) => { const m = minutesCoucher(d, j); return m == null ? null : m / 60 }, recup),
    (p) => `Chaque heure de coucher plus tard : ${signe(p)} points de récupération`, false)
  ajouter('effort-recup', '🔥', pts((j) => d.effort.find((e) => e.jour === decaler(j, -1))?.score ?? null, recup),
    (p) => `Chaque point d'effort la veille : ${signe(p, 1)} point de récupération le lendemain`, false)
  ajouter('effort-vfc', '🔥', pts((j) => d.effort.find((e) => e.jour === decaler(j, -1))?.score ?? null, vfc),
    (p) => `Chaque point d'effort la veille : ${signe(p, 1)} ms de VFC le lendemain`, false)
  return res.sort((a, b) => Math.abs(b.r) - Math.abs(a.r))
}
