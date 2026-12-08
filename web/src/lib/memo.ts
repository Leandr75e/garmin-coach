/**
 * ⚡ Mémoire des calculs lourds.
 * Les données (Donnees) ne sont jamais modifiées sur place : chaque changement crée un nouvel objet.
 * Le même objet donne donc toujours le même résultat (le même jour) : on le calcule une fois, puis on le réutilise
 * partout (Profil, Arsenal, Bilan…) au lieu de le recalculer à chaque affichage.
 */
import { aujourdhui } from './dates.js'
import type { Donnees, SuiviVie } from './types.js'

/** Enveloppe un calcul « d → résultat » : gardé en mémoire tant que les données et le jour ne changent pas */
export function parDonnees<R>(calcul: (d: Donnees) => R): (d: Donnees) => R {
  const cache = new WeakMap<Donnees, { jour: string; r: R }>()
  return (d) => {
    const jour = aujourdhui(), c = cache.get(d)
    if (c && c.jour === jour) return c.r
    const r = calcul(d)
    cache.set(d, { jour, r })
    return r
  }
}

/** Index des lignes de suivi par identifiant (au lieu de parcourir toute la liste à chaque recherche) */
const index = new WeakMap<SuiviVie[], { parId: Map<string, SuiviVie>; pouvoirs: Map<string, number> }>()
function indexDe(l: SuiviVie[]) {
  let x = index.get(l)
  if (!x) {
    const parId = new Map<string, SuiviVie>(), pouvoirs = new Map<string, number>()
    for (const s of l) {
      if (!parId.has(s.id)) parId.set(s.id, s)
      // pv_<jour>_<pouvoir>_<k> → compté sous « pv_<jour>_<pouvoir>_ »
      if (s.id.startsWith('pv_')) { const cle = s.id.slice(0, s.id.lastIndexOf('_') + 1); pouvoirs.set(cle, (pouvoirs.get(cle) ?? 0) + 1) }
    }
    x = { parId, pouvoirs }
    index.set(l, x)
  }
  return x
}
/** La ligne de suivi qui porte cet identifiant (la première, comme un find) */
export const ligneSuivi = (d: Donnees, id: string) => indexDe(d.vie_suivi).parId.get(id)
/** Combien de lignes « pv_<jour>_<pouvoir>_k » : les usages d'un pouvoir ce jour-là */
export const nbUsages = (d: Donnees, prefixe: string) => indexDe(d.vie_suivi).pouvoirs.get(prefixe) ?? 0
