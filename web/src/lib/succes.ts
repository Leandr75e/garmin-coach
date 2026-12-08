/**
 * 🕵️ Les succès cachés : invisibles tant que tu ne tombes pas dessus (juste une énigme pour indice).
 * Chacun rapporte des pièces, et certains débloquent un style introuvable ailleurs (thème, cadre, titre).
 * Une fois découvert, un succès reste à toi pour toujours (sa date est gardée dans « deblocages »),
 * même si la condition n'est plus vraie ensuite (ex. ton indice redescend).
 * Pas d'XP : ça laisse le niveau indépendant de l'Arsenal (pas de boucle de calcul).
 */
import { caracteristiques, rangGlobal } from './caracteristiques'
import { decaler } from './dates'
import { RARETES, type Rarete } from './gamification'
import { BRANCHES } from './arsenal'
import type { Donnees } from './types'
import { rangTalent } from './vie'

export interface Succes {
  id: string; emoji: string; nom: string; indice: string; desc: string; rarete: Rarete
  recompense?: string            // id d'un cosmétique débloqué
  ok: boolean; pieces: number
}
type Modele = Omit<Succes, 'ok' | 'pieces'> & { test: (d: Donnees, c: Contexte) => boolean }

/** Pièces gagnées en découvrant un succès, selon sa rareté */
export const PIECES_SUCCES: Record<Rarete, number> = { fer: 20, commun: 40, rare: 80, epique: 150, legendaire: 250, mythique: 400 }

const REPOS = ['meditation', 'breathwork', 'walking', 'casual_walking']
const COURSE = ['running', 'treadmill_running', 'trail_running', 'track_running']

/** Ce que plusieurs succès réutilisent (calculé une fois) */
function contexte(d: Donnees) {
  const joursSport = [...new Set([...d.seances.map((s) => s.jour), ...d.activites.filter((a) => !REPOS.includes(a.type)).map((a) => a.jour)])].sort()
  let caracs: ReturnType<typeof caracteristiques> | null = null
  return { joursSport, caracs: () => (caracs ??= caracteristiques(d)) }
}
type Contexte = ReturnType<typeof contexte>

/** Pleine lune ce jour-là (à un jour près) : cycle de 29,53 jours depuis la pleine lune du 21/01/2000 */
const pleineLune = (j: string) => {
  const age = (((new Date(j + 'T20:00Z').getTime() - Date.UTC(2000, 0, 21, 4, 41)) / 86400000) % 29.530588853 + 29.530588853) % 29.530588853
  return age < 1.1 || age > 28.43
}
const plusLongueSuite = (jours: string[]) => {
  let best = 0, cur = 0
  jours.forEach((j, i) => { cur = i && decaler(jours[i - 1], 1) === j ? cur + 1 : 1; best = Math.max(best, cur) })
  return best
}
const themesAchetesOuGagnes = (d: Donnees) => {
  const ids = new Set<string>()
  for (const s of d.vie_suivi) {
    if (s.id.startsWith('achat_') && s.objectif_id.startsWith('co:theme-')) ids.add(s.objectif_id.slice(3))
    if (s.id.startsWith('coffre_')) { try { const c = JSON.parse(s.note ?? '').cosmetique as string | undefined; if (c?.startsWith('theme-')) ids.add(c) } catch { /* rien */ } }
  }
  return ids.size
}

const MODELES: Modele[] = [
  { id: 'loup-garou', emoji: '🐺', nom: 'Loup-garou', rarete: 'rare', recompense: 'titre-loup-garou',
    indice: 'Certains soirs, la lune est parfaitement ronde…', desc: 'T\'entraîner un jour de pleine lune.',
    test: (_, c) => c.joursSport.some(pleineLune) },
  { id: 'vendredi13', emoji: '🐈‍⬛', nom: 'Pas superstitieux', rarete: 'rare', recompense: 'cadre-obsidienne',
    indice: 'Ce jour-là, certains préfèrent rester couchés.', desc: 'T\'entraîner un vendredi 13.',
    test: (_, c) => c.joursSport.some((j) => j.endsWith('-13') && new Date(j + 'T12:00').getDay() === 5) },
  { id: 'noel', emoji: '🎄', nom: 'Lutin musclé', rarete: 'rare',
    indice: 'Même le Père Noël garde la forme.', desc: 'T\'entraîner le 24 ou le 25 décembre.',
    test: (_, c) => c.joursSport.some((j) => j.endsWith('-12-24') || j.endsWith('-12-25')) },
  { id: 'reveillon', emoji: '🎆', nom: 'Bonne résolution', rarete: 'commun',
    indice: 'Finir l\'année comme on la commence.', desc: 'T\'entraîner le 31 décembre ou le 1er janvier.',
    test: (_, c) => c.joursSport.some((j) => j.endsWith('-12-31') || j.endsWith('-01-01')) },
  { id: 'pi', emoji: '🥧', nom: 'Irrationnel', rarete: 'epique', recompense: 'titre-irrationnel',
    indice: 'Une course qui ne tombe jamais juste.', desc: 'Courir 3,14 km (à 40 m près).',
    test: (d) => d.activites.some((a) => COURSE.includes(a.type) && a.distance_km != null && Math.abs(a.distance_km - 3.14) <= 0.04) },
  { id: 'horloger', emoji: '⏰', nom: 'Horloger', rarete: 'commun',
    indice: 'Ni une minute de plus, ni une de moins.', desc: 'Une séance ou une activité d\'exactement 60 minutes.',
    test: (d) => d.seances.some((s) => Math.round(s.duree_min) === 60) || d.activites.some((a) => a.duree_min != null && Math.round(a.duree_min) === 60) },
  { id: 'aube', emoji: '🌄', nom: 'Avant le soleil', rarete: 'rare', recompense: 'theme-aube',
    indice: 'Le ciel est encore noir quand tu commences.', desc: 'Commencer une activité avant 6 h du matin.',
    test: (d) => d.activites.some((a) => !REPOS.includes(a.type) && a.debut.slice(11, 13) < '06' && a.debut.slice(11, 13) >= '03') },
  { id: 'semaine-verte', emoji: '🍀', nom: 'Trèfle à quatre feuilles', rarete: 'epique', recompense: 'cadre-trefle',
    indice: 'Sept fois d\'affilée, la même couleur.', desc: '7 récupérations dans le vert d\'affilée.',
    test: (d) => plusLongueSuite(d.recup.filter((r) => r.score >= 67).map((r) => r.jour).sort()) >= 7 },
  { id: 'perfection', emoji: '💯', nom: 'Corps parfait', rarete: 'legendaire',
    indice: 'Plus haut, c\'est presque impossible.', desc: 'Une récupération de 95 % ou plus.',
    test: (d) => d.recup.some((r) => r.score >= 95) },
  { id: 'rattrapage', emoji: '😴', nom: 'Le grand rattrapage', rarete: 'rare',
    indice: 'Après la tempête, le grand calme.', desc: 'Une nuit de moins de 5 h, puis une de 9 h ou plus juste après.',
    test: (d) => {
      const nuit = new Map(d.sommeil.map((s) => [s.jour, s.duree_totale_min ?? 0]))
      return d.sommeil.some((s) => (s.duree_totale_min ?? 999) > 0 && (s.duree_totale_min ?? 999) < 300 && (nuit.get(decaler(s.jour, 1)) ?? 0) >= 540)
    } },
  { id: 'sans-repos', emoji: '📅', nom: 'Sept jours sur sept', rarete: 'epique', recompense: 'titre-sans-repos',
    indice: 'Le dimanche ? Connais pas.', desc: 'T\'entraîner 7 jours d\'affilée.',
    test: (_, c) => plusLongueSuite(c.joursSport) >= 7 },
  { id: 'bonne-etoile', emoji: '🌟', nom: 'Bonne étoile', rarete: 'epique', recompense: 'titre-bonne-etoile',
    indice: 'La chance sourit trois fois.', desc: 'Tomber 3 fois sur une mission Légendaire à la roulette.',
    test: (d) => d.vie_suivi.filter((s) => s.id.startsWith('roulette_') && s.valeur === 4).length >= 3 },
  { id: 'coffre-mythique', emoji: '💎', nom: 'Le trésor des trésors', rarete: 'legendaire', recompense: 'cadre-neant',
    indice: 'Au fond d\'un coffre, la plus rare des lueurs.', desc: 'Ouvrir un coffre Mythique.',
    test: (d) => d.vie_suivi.some((s) => s.id.startsWith('coffre_') && (s.note ?? '').includes('"r":"mythique"')) },
  { id: 'cameleon', emoji: '🦎', nom: 'Caméléon', rarete: 'legendaire', recompense: 'theme-neon',
    indice: 'Change de peau, encore et encore.', desc: 'Posséder 5 thèmes achetés ou gagnés dans les coffres.',
    test: (d) => themesAchetesOuGagnes(d) >= 5 },
  { id: 'specialiste', emoji: '🌳', nom: 'Grand maître', rarete: 'legendaire', recompense: 'titre-grand-maitre',
    indice: 'Toute une branche, jusqu\'au bout.', desc: 'Apprendre tous les rangs d\'une branche de talents.',
    test: (d) => BRANCHES.some((b) => b.talents.every((t) => rangTalent(d, t.id) >= t.max)) },
  { id: 'rang-or', emoji: '🥇', nom: 'Fiche dorée', rarete: 'legendaire',
    indice: 'Un indice qui brille.', desc: 'Atteindre un indice global de 65 (rang Or) sur ta fiche de personnage.',
    test: (_, c) => rangGlobal(c.caracs()).indice >= 65 },
  { id: 'renaissance', emoji: '🎨', nom: 'Homme de la Renaissance', rarete: 'mythique', recompense: 'theme-eclipse',
    indice: 'Bon en tout, en même temps.', desc: 'Les 6 caractéristiques de ta fiche à 50 ou plus en même temps.',
    test: (_, c) => c.caracs().every((x) => x.valeur >= 50) },
]
export const NB_SUCCES = MODELES.length

const cache = new WeakMap<Donnees, Succes[]>()
/** Tous les succès cachés, découverts ou non (calcul gardé en mémoire pour ces données) */
export function succes(d: Donnees): Succes[] {
  const deja = cache.get(d)
  if (deja) return deja
  const c = contexte(d)
  const acquis = new Set((d.deblocages ?? []).filter((x) => x.id.startsWith('s:')).map((x) => x.id.slice(2)))
  const res = MODELES.map(({ test, ...m }) => {
    let ok = acquis.has(m.id)
    if (!ok) { try { ok = test(d, c) } catch { ok = false } }
    return { ...m, ok, pieces: PIECES_SUCCES[m.rarete] }
  })
  cache.set(d, res)
  return res
}
export const couleurSucces = (s: Succes) => RARETES[s.rarete].couleur
