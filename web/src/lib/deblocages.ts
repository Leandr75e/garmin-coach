/**
 * Mémoire des déblocages (badges et paliers de trophées) : la date où tu les as obtenus,
 * et ce qui est nouveau depuis ta dernière visite du Profil (pour le fêter).
 * Rangé sur le téléphone : à la première ouverture, tout ce qui est déjà acquis est noté sans fête.
 */
import { aujourdhui } from './dates'
import { NIVEAUX_TROPHEE, niveauTrophee, type Badge, type Trophee } from './gamification'

const CLE = 'garmin-coach-deblocages'
export type Deblocages = Record<string, string>   // id -> date (AAAA-MM-JJ), ou '' si acquis avant le suivi

export const lireDeblocages = (): Deblocages | null => {
  try { return JSON.parse(localStorage.getItem(CLE) || 'null') } catch { return null }
}

export interface Nouveaute { id: string; emoji: string; titre: string; sous: string; couleur: string; rang: number }   // rang : plus haut = plus prestigieux

/** Enregistre les nouveaux déblocages et renvoie ce qui est nouveau (vide la toute première fois) */
export function noterDeblocages(badges: Badge[], trophees: Trophee[], couleurBadge: (b: Badge) => string): { dates: Deblocages; nouveautes: Nouveaute[] } {
  const avant = lireDeblocages()
  const dates: Deblocages = { ...(avant ?? {}) }
  const nouveautes: Nouveaute[] = []
  const ajouter = (id: string, n: Nouveaute) => {
    if (id in dates) return
    dates[id] = avant ? aujourdhui() : ''
    if (avant) nouveautes.push(n)
  }
  for (const b of badges.filter((x) => x.ok))
    ajouter(`b:${b.id}`, { id: b.id, emoji: b.emoji, titre: b.nom, sous: `Badge ${b.secret ? 'secret ' : ''}débloqué`, couleur: couleurBadge(b), rang: ['commun', 'rare', 'epique', 'legendaire'].indexOf(b.rarete) + 1 })
  for (const tr of trophees) {
    for (let k = 1; k <= niveauTrophee(tr); k++) {
      const nv = NIVEAUX_TROPHEE[k - 1]
      ajouter(`t:${tr.id}:${k}`, { id: `${tr.id}${k}`, emoji: tr.emoji, titre: `${tr.nom} ${nv.nom}`, sous: 'Trophée amélioré', couleur: nv.couleur, rang: k + 0.5 })
    }
  }
  try { localStorage.setItem(CLE, JSON.stringify(dates)) } catch { /* plein */ }
  // Si un trophée a pris plusieurs paliers d'un coup, on ne fête que le plus haut
  const parTrophee = new Map<string, Nouveaute>()
  for (const n of nouveautes) parTrophee.set(n.sous === 'Trophée amélioré' ? n.id.replace(/\d$/, '') : n.id, n)
  return { dates, nouveautes: [...parTrophee.values()].sort((a, b) => b.rang - a.rang) }
}
