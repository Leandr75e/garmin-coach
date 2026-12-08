/**
 * Mémoire des déblocages (badges et paliers de trophées) : la date où tu les as obtenus,
 * et ce qui est nouveau depuis ta dernière visite du Profil (pour le fêter).
 * Rangé sur le téléphone ET en ligne (tableau « deblocages ») : en changeant de téléphone, tu gardes
 * tes dates et rien n'est fêté une deuxième fois. À la toute première ouverture (rien nulle part),
 * tout ce qui est déjà acquis est noté sans fête.
 */
import { aujourdhui } from './dates'
import { cosmetique } from './arsenal'
import { NIVEAUX_TROPHEE, niveauTrophee, ORDRE_RARETES, type Badge, type EtatCollection, type Trophee } from './gamification'

const CLE = 'garmin-coach-deblocages'
export type Deblocages = Record<string, string>   // id -> date (AAAA-MM-JJ), ou '' si acquis avant le suivi

const lireLocal = (): Deblocages | null => {
  try { return JSON.parse(localStorage.getItem(CLE) || 'null') } catch { return null }
}
/** Avant le palier Fer, les paliers de trophées étaient numérotés : 1 = bronze … 5 = diamant */
const ANCIENS_PALIERS = ['bronze', 'argent', 'or', 'platine', 'diamant']
/** Les anciens « succès cachés » (s:…) sont devenus des badges secrets (b:…) : on garde leur date */
const migrer = (id: string) => id.replace(/^(t:.+):([1-5])$/, (_, t: string, k: string) => `${t}:${ANCIENS_PALIERS[+k - 1]}`).replace(/^s:/, 'b:')
/** Dates connues : celles du téléphone + celles en ligne (une vraie date l'emporte sur « avant le suivi ») */
export function lireDeblocages(enLigne: { id: string; jour: string }[] = []): Deblocages | null {
  const local = lireLocal()
  if (!local && !enLigne.length) return null
  const tout: Deblocages = {}
  for (const [id, jour] of Object.entries(local ?? {})) { const m = migrer(id); if (!(m in tout) || (!tout[m] && jour)) tout[m] = jour }
  for (const { id: brut, jour } of enLigne) { const id = migrer(brut); if (!(id in tout) || (!tout[id] && jour)) tout[id] = jour ?? '' }
  return tout
}

/** « · +80 🪙 · thème « Aube » débloqué » : le bonus d'un badge, pour la fête */
export function texteBonus(b: Badge) {
  const c = b.bonus?.style ? cosmetique(b.bonus.style) : undefined
  return `${b.bonus?.pieces ? ` · +${b.bonus.pieces} 🪙` : ''}${c ? ` · ${c.slot === 'theme' ? 'thème' : c.slot === 'cadre' ? 'cadre' : 'titre'} « ${c.nom} » débloqué` : ''}`
}

export interface Nouveaute { id: string; emoji: string; titre: string; sous: string; couleur: string; rang: number }   // rang : plus haut = plus prestigieux

/** Enregistre les nouveaux déblocages et renvoie ce qui est nouveau (vide la toute première fois) */
export function noterDeblocages(badges: Badge[], trophees: Trophee[], couleurBadge: (b: Badge) => string, enLigne: { id: string; jour: string }[] = [], cols: EtatCollection[] = [],
  autres: { cle: string; n: Nouveaute }[] = []):
  { dates: Deblocages; nouveautes: Nouveaute[]; aEnvoyer: { id: string; jour: string }[] } {
  const avant = lireDeblocages(enLigne)
  const dates: Deblocages = { ...(avant ?? {}) }
  const nouveautes: Nouveaute[] = []
  const ajouter = (id: string, n: Nouveaute) => {
    if (id in dates) return
    dates[id] = avant ? aujourdhui() : ''
    if (avant) nouveautes.push(n)
  }
  for (const b of badges.filter((x) => x.ok))
    ajouter(`b:${b.id}`, { id: b.id, emoji: b.emoji, titre: b.nom, sous: `Badge ${b.secret ? 'secret ' : ''}débloqué${texteBonus(b)}`, couleur: couleurBadge(b), rang: ORDRE_RARETES.indexOf(b.rarete) + 1 + (b.bonus?.style ? 2 : 0) })
  for (const tr of trophees) {
    for (let k = 1; k <= niveauTrophee(tr); k++) {
      const nv = NIVEAUX_TROPHEE[k - 1]
      ajouter(`t:${tr.id}:${nv.cle}`, { id: `${tr.id}:${nv.cle}`, emoji: tr.emoji, titre: `${tr.nom} ${nv.nom}`, sous: 'Trophée amélioré', couleur: nv.couleur, rang: k + 0.5 })
    }
  }
  for (const c of cols.filter((x) => x.complete))
    ajouter(`c:${c.id}`, { id: `col-${c.id}`, emoji: c.emoji, titre: `Collection ${c.nom}`, sous: `Complète · titre « ${c.titre} » débloqué · +${c.xp} XP`, couleur: c.couleur, rang: 8 })
  // Le reste : styles débloqués par le niveau ou une collection (u:…)
  for (const x of autres) ajouter(x.cle, x.n)
  try { localStorage.setItem(CLE, JSON.stringify(dates)) } catch { /* plein */ }
  // Si un trophée a pris plusieurs paliers d'un coup, on ne fête que le plus haut
  const parTrophee = new Map<string, Nouveaute>()
  for (const n of nouveautes) parTrophee.set(n.sous === 'Trophée amélioré' ? n.id.replace(/:[a-z]+$/, '') : n.id, n)
  // Ce qui n'est pas encore en ligne (nouveautés, ou dates d'avant la sauvegarde en ligne)
  const deja = new Map(enLigne.map((x) => [x.id, x.jour]))
  const aEnvoyer = Object.entries(dates).filter(([id, jour]) => !deja.has(id) || (!deja.get(id) && jour)).map(([id, jour]) => ({ id, jour }))
  return { dates, nouveautes: [...parTrophee.values()].sort((a, b) => b.rang - a.rang), aEnvoyer }
}
