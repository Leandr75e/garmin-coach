/**
 * La partie "Vie" : c'est l'APP qui choisit tes missions, tu ne choisis pas.
 *  - 6 missions par jour, renouvelées à minuit. Depuis le 15 décembre 2026 : le plan d'entraînement,
 *    2 missions « corps », 2 missions « tête » et la roulette (avant : QCM, plan et to-do étaient fixes)
 *  - 4 missions par semaine (lundi → dimanche)
 *  - 1 défi du mois (4 étapes)
 *  - 1 quête de la saison (3 mois, 6 étapes)
 * Depuis le 9 décembre 2026, tout est relié à TA to-do et à TES objectifs (voir lib/todo.ts) :
 *  - une mission du jour fixe « cocher une tâche de ta to-do » (jusqu'au 14 décembre 2026)
 *  - une mission de la semaine fixe « avancer sur tes objectifs » (tâches liées + étapes)
 *  - moyen et long terme = le défi/la quête générés + tes propres objectifs (ou des idées adoptées)
 * Les tirages sont fixes pour une date donnée (même résultat sur tous tes appareils)
 * et font le tour de toute la liste avant de répéter une mission.
 * Une mission ratée fait perdre des points : c'est voulu.
 */
import { aujourdhui, decaler, lundi } from './dates.js'
import type { Donnees, ObjectifVie, SuiviVie } from './types.js'
import { ligneSuivi, nbUsages, parDonnees } from './memo.js'
import { AUTO, DEBUT, DEBUT_HEBDO_PROFIL, DEBUT_PROFIL, DEBUT_SAISON_V2, HEBDO, HEBDO_FIXE, HEBDO_PROFIL, MISSION_OBJECTIFS, MISSION_TODO, MOIS_PROJETS, NIVEAUX, QUOTIDIEN, QUOTIDIEN_FIXE, QUOTIDIEN_PROFIL, QUOTIDIEN_ROULETTE, QUOTIDIEN_V3, DEBUT_VARIETE, SAISON_PROJETS, SAISON_PROJETS_V2, niveauDe, parMontre, type Mission, type MissionHebdo, type Niveau, type Projet } from './missions.js'

export * from './missions.js'
import { DEFIS, PRECISIONS } from './defis.js'

// --- Tirages : une permutation par "cycle" pour faire le tour de la liste sans répétition
function aleatoire(graine: number) {
  return () => { graine |= 0; graine = (graine + 0x6d2b79f5) | 0; let t = Math.imul(graine ^ (graine >>> 15), 1 | graine)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
function melanger<T>(liste: T[], graine: number): T[] {
  const r = aleatoire(graine), l = [...liste]
  for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [l[i], l[j]] = [l[j], l[i]] }
  return l
}
function tirage<T>(liste: T[], index: number, combien: number, sel: number): T[] {
  const parCycle = Math.floor(liste.length / combien)
  const cycle = Math.floor(index / parCycle), pos = index % parCycle
  return melanger(liste, cycle * 7919 + sel).slice(pos * combien, pos * combien + combien)
}
/** Comme tirage, mais sans reprendre au changement de cycle une mission tombée les 3 derniers jours :
 *  celles-là sont échangées avec des missions du milieu du cycle (pareil pour tout le cycle, chaque mission y tombe une fois) */
function tirageSuivi<T>(liste: T[], index: number, combien: number, sel: number, ecart = 3): T[] {
  const parCycle = Math.floor(liste.length / combien)
  const cycle = Math.floor(index / parCycle), pos = index % parCycle
  const l = melanger(liste, cycle * 7919 + sel)
  if (cycle > 0) {
    const recentes = new Set(melanger(liste, (cycle - 1) * 7919 + sel).slice((parCycle - ecart) * combien, parCycle * combien))
    let k = ecart * combien
    for (let i = 0; i < ecart * combien; i++) {
      if (!recentes.has(l[i])) continue
      while (recentes.has(l[k])) k++
      ;[l[i], l[k]] = [l[k], l[i]]
      k++
    }
  }
  return l.slice(pos * combien, pos * combien + combien)
}
const indexJour = (j: string) => Math.round(new Date(j + 'T12:00').getTime() / 86400000)
export const clePeriodeMois = (j: string) => j.slice(0, 7)
export const clePeriodeSaison = (j: string) => `${j.slice(0, 4)}-T${Math.floor((+j.slice(5, 7) - 1) / 3) + 1}`
export const finMois = (j: string) => { const d = new Date(+j.slice(0, 4), +j.slice(5, 7), 0); return `${j.slice(0, 7)}-${String(d.getDate()).padStart(2, '0')}` }
export const finSaison = (j: string) => { const m = Math.floor((+j.slice(5, 7) - 1) / 3) * 3 + 3; return finMois(`${j.slice(0, 4)}-${String(m).padStart(2, '0')}-01`) }

// Depuis le 3 décembre 2026 : 4 missions qui tournent au lieu de 3. Les jours d'avant gardent leur tirage
// d'origine (sinon tes missions cochées dans le passé changeraient, et tes XP avec).
export const DEBUT_4_MISSIONS = '2026-12-03'
export const DEBUT_ROULETTE = '2026-12-09'
const MISSION_PLAN = QUOTIDIEN_FIXE.find((m) => m.id === 'plan')!
export const MISSION_ROULETTE: Mission = { id: 'roulette', titre: 'Tourner la roulette et choisir ta mission', emoji: '🎰', categorie: 'Perso', auto: 'roulette', detail: 'ouvre l\'app pour la lancer' }
// Depuis le 12 décembre 2026 : 1 mission « corps » + 1 mission « tête », chacune faisant le tour de sa liste
const CORPS = ['Sport', 'Santé', 'Sommeil', 'Nutrition']
const POOL_V3 = [...QUOTIDIEN, ...QUOTIDIEN_PROFIL, ...QUOTIDIEN_V3]
const POOL_CORPS = POOL_V3.filter((m) => CORPS.includes(m.categorie)), POOL_TETE = POOL_V3.filter((m) => !CORPS.includes(m.categorie))
// Depuis le 15 décembre 2026 : plus de missions « remplir le QCM » ni « cocher une tâche de ta to-do »
// (tu les fais de toute façon). À la place, 2 « corps » + 2 « tête » : toujours 6 missions par jour.
export const DEBUT_SANS_ROUTINE = '2026-12-15'
const tiresDuJour = (j: string) => j >= DEBUT_SANS_ROUTINE
  ? [...tirageSuivi(POOL_CORPS, indexJour(j), 2, 59), ...tirageSuivi(POOL_TETE, indexJour(j), 2, 67)]
  : j >= DEBUT_VARIETE
  ? [...tirage(POOL_CORPS, indexJour(j), 1, 47), ...tirage(POOL_TETE, indexJour(j), 1, 53)]
  : tirage([...QUOTIDIEN, ...QUOTIDIEN_PROFIL], indexJour(j), 2, 43)
const ROULETTE_V2 = [...QUOTIDIEN, ...QUOTIDIEN_PROFIL, ...QUOTIDIEN_ROULETTE].filter((m) => !m.auto)
const ROULETTE_V3 = [...ROULETTE_V2, ...QUOTIDIEN_V3.filter((m) => !m.auto)]
/** Les missions que la roulette peut proposer ce jour-là */
const poolRoulette = (j: string) => (j >= DEBUT_VARIETE ? ROULETTE_V3 : ROULETTE_V2)
// --- Pouvoirs et talents (achetés ou gagnés dans l'Arsenal, voir lib/arsenal.ts) : ce qu'ils changent aux missions.
// Un pouvoir utilisé = une ligne pv_<jour>_<pouvoir>_<n> ; un talent = une ligne talent_<id> (valeur = rang).
export const idPouvoir = (j: string, p: string, k: number) => `pv_${j}_${p}_${k}`
export const usagesPouvoir = (d: Donnees, j: string, p: string) => nbUsages(d, `pv_${j}_${p}_`)
export const pouvoirActif = (d: Donnees, j: string, p: string) => usagesPouvoir(d, j, p) > 0
/** Rang d'un talent. Avec un jour : 0 avant le jour où tu l'as appris (un talent n'agit jamais sur le passé, sinon l'XP gonflerait d'un coup) */
export const rangTalent = (d: Donnees, t: string, j?: string) => {
  const s = ligneSuivi(d, `talent_${t}`)
  return !s || (j && j < s.jour) ? 0 : s.valeur
}
const jourSemaine = (j: string) => new Date(j + 'T12:00').getDay()
/** Pas de perte d'XP ce jour-là (🛡️ bouclier, ou talent Inébranlable le dimanche) */
export const protegeLe = (d: Donnees, j: string) => pouvoirActif(d, j, 'bouclier') || (rangTalent(d, 'roc', j) > 0 && jourSemaine(j) === 0)
/** 3 cartes, ou 4 (🃏 carte bonus, talent Main pleine le week-end, talent Grand joueur tous les jours) */
export const nbCartes = (d: Donnees, j: string) => 3 + (pouvoirActif(d, j, 'carte') || rangTalent(d, 'grandjeu', j) > 0 || (rangTalent(d, 'main', j) > 0 && [0, 6].includes(jourSemaine(j))) ? 1 : 0)
/** Chances (en %) de chaque rareté : Normale, Rare, Épique, Légendaire (talents Œil du joueur et Étoile filante) */
export function chancesRoulette(d?: Donnees, j?: string) {
  const o = d ? rangTalent(d, 'oeil', j) : 0, e = d ? rangTalent(d, 'etoile', j) : 0
  return [40 - 4 * o - 3 * e, 30, 20 + 2 * o, 10 + 2 * o + 3 * e]
}

// --- Missions concrètes : une mission vague devient une action précise, qui change à chaque fois (voir lib/defis.ts)
export const DEBUT_CONCRET = '2026-12-23'
/** Une mission tombe une fois par tour de sa liste : le défi suit le numéro du tour, donc il change à chaque fois */
const tourDe = (m: Mission, j: string) => Math.floor(indexJour(j) / Math.floor((CORPS.includes(m.categorie) ? POOL_CORPS : POOL_TETE).length / 2))
function concrete<T extends Mission>(m: T, j: string, tour = tourDe(m, j)): T {
  if (j < DEBUT_CONCRET) return m
  const l = DEFIS[m.id]
  if (l) { const [titre, detail] = l[tour % l.length]; return { ...m, titre, detail } }
  return PRECISIONS[m.id] ? { ...m, detail: PRECISIONS[m.id] } : m
}

/** Les cartes de la roulette ce jour-là : la rareté de chaque carte est tirée au sort (mêmes cartes sur tous tes appareils).
 *  Chaque 🔄 relance tire une nouvelle main. Sans tes données (d) : la main de base, à 3 cartes. */
export function optionsRoulette(j: string, d?: Donnees): Mission[] {
  const pris = new Set(tiresDuJour(j).map((m) => m.id))
  const idx = indexJour(j), relances = d ? usagesPouvoir(d, j, 'relance') : 0
  const hasard = aleatoire(idx * 7919 + relances * 104729 + 61)
  const chances = chancesRoulette(d, j), total = chances.reduce((a, b) => a + b, 0)
  return Array.from({ length: d ? nbCartes(d, j) : 3 }, (_, c) => {
    let x = hasard() * total, n = 1
    while (n < 4 && x >= chances[n - 1]) { x -= chances[n - 1]; n++ }
    // Dans sa rareté, chaque carte fait le tour de la liste avant de répéter une mission
    const pool = poolRoulette(j).filter((m) => niveauDe(m) === n)
    const l = melanger(pool, Math.floor(idx / pool.length) * 7919 + 61 + n)
    const depart = idx + c * 5 + relances * 3
    const m = Array.from({ length: l.length }, (_, k) => l[(depart + k) % l.length]).find((y) => !pris.has(y.id)) ?? l[depart % l.length]
    pris.add(m.id)
    return { ...concrete(m, j), niveau: n as Niveau }
  })
}
export const idRoulette = (j: string) => `roulette_${j}`
/** La mission choisie à la roulette ce jour-là (null si pas encore tournée). Sa rareté est gardée avec le choix (valeur). */
export function choixRoulette(d: Donnees, j: string): Mission | null {
  const s = ligneSuivi(d, idRoulette(j))
  const m = s ? TOUTES_MISSIONS.find((x) => x.id === s.objectif_id) : undefined
  return m ? { ...concrete(m, j), niveau: (s!.valeur >= 1 && s!.valeur <= 4 ? s!.valeur : niveauDe(m)) as Niveau, roulette: true } : null
}
/** Les missions du jour. Sans tes données (d), la mission de la roulette reste « à tourner » */
export const missionsDuJour = (j: string, d?: Donnees): Mission[] =>
  j >= DEBUT_SANS_ROUTINE ? [MISSION_PLAN, ...tiresDuJour(j).map((m) => concrete(m, j)), (d && choixRoulette(d, j)) || MISSION_ROULETTE]
  : j >= DEBUT_ROULETTE ? [...QUOTIDIEN_FIXE, MISSION_TODO, ...tiresDuJour(j), (d && choixRoulette(d, j)) || MISSION_ROULETTE]
  : [...QUOTIDIEN_FIXE, ...(j >= DEBUT_PROFIL ? tirage([...QUOTIDIEN, ...QUOTIDIEN_PROFIL], indexJour(j), 4, 17)
    : j >= DEBUT_4_MISSIONS ? tirage(QUOTIDIEN, indexJour(j), 4, 13) : tirage(QUOTIDIEN, indexJour(j), 3, 11))]
export const missionsDeLaSemaine = (l: string): MissionHebdo[] =>
  [HEBDO_FIXE[Math.floor(indexJour(l) / 7) % 2], ...(l >= DEBUT_HEBDO_PROFIL
    ? [MISSION_OBJECTIFS, ...tirage(HEBDO_PROFIL, Math.floor(indexJour(l) / 7), 1, 31), ...tirage(HEBDO, Math.floor(indexJour(l) / 7), 1, 37)]
    : tirage(HEBDO, Math.floor(indexJour(l) / 7), 3, 23))].map((m) => concrete(m, l, Math.floor(indexJour(l) / 7 / HEBDO.length)))
/** Toutes les missions qui peuvent tomber (pour retrouver une mission par son id) */
export const TOUTES_MISSIONS: Mission[] = [...QUOTIDIEN_FIXE, MISSION_TODO, MISSION_ROULETTE, ...QUOTIDIEN, ...QUOTIDIEN_PROFIL, ...QUOTIDIEN_ROULETTE, ...QUOTIDIEN_V3]
/** Une mission qu'on peut cocher ce jour-là (y compris toutes celles que la roulette peut donner, relances comprises) */
export const missionCochable = (j: string, id: string) => [...missionsDuJour(j), ...(j >= DEBUT_ROULETTE ? poolRoulette(j) : [])].find((m) => m.id === id && !m.auto)
export const defiDuMois = (j: string): Projet => tirage(MOIS_PROJETS, +j.slice(0, 4) * 12 + +j.slice(5, 7), 1, 37)[0]
export const queteDeSaison = (j: string): Projet => clePeriodeSaison(j) >= DEBUT_SAISON_V2
  ? tirage(SAISON_PROJETS_V2, +j.slice(0, 4) * 4 + Math.floor((+j.slice(5, 7) - 1) / 3), 1, 59)[0]
  : tirage(SAISON_PROJETS, +j.slice(0, 4) * 4 + Math.floor((+j.slice(5, 7) - 1) / 3), 1, 53)[0]

// --- État des missions
export const idJour = (m: string, j: string) => `m_${m}_${j}`
export const idHebdo = (m: string, j: string) => `h_${m}_${j}`
export const idEtape = (cle: string, i: number) => `e_${cle}_${i}`

export function faite(d: Donnees, m: Mission, j: string): boolean | null {
  if (m.auto) return AUTO[m.auto](d, j)
  if (parMontre(d, m, j)) return true                 // validée par ta montre
  const s = ligneSuivi(d, idJour(m.id, j))
  return s ? s.valeur > 0 : j === aujourdhui() ? null : false
}
export function compteHebdo(d: Donnees, m: MissionHebdo, l: string) {
  if (m.autoCompte) return m.autoCompte(d, l)
  const coche = d.vie_suivi.filter((s) => s.objectif_id === m.id && s.jour >= l && s.jour < decaler(l, 7)).reduce((t, s) => t + s.valeur, 0)
  // Ce que ta montre a vu compte aussi (sans additionner deux fois : on garde le plus grand)
  return m.montreCompte ? Math.max(coche, m.montreCompte(d, l)) : coche
}
export function etapesFaites(d: Donnees, cle: string, n: number): (string | null)[] {
  return Array.from({ length: n }, (_, i) => { const s = ligneSuivi(d, idEtape(cle, i)); return s && s.valeur > 0 ? s.jour : null })
}
export const suivi = (id: string, objectif_id: string, jour: string, valeur: number): SuiviVie => ({ id, objectif_id, jour, valeur, note: null })

// --- Tes propres objectifs (moyen / long terme), rangés dans « vie_objectifs »
export const cleObjectif = (o: ObjectifVie) => `obj_${o.id}`
/** Les étapes d'un objectif perso (JSON : liste de textes, ou ancien format { titre, fait, le }) */
export function etapesDe(o: ObjectifVie): { titre: string; ancienne: string | null }[] {
  try {
    const l = JSON.parse(o.etapes || '[]') as (string | { titre: string; fait?: boolean; le?: string | null })[]
    return l.map((e) => (typeof e === 'string' ? { titre: e, ancienne: null } : { titre: e.titre, ancienne: e.fait ? e.le ?? o.cree_le : null }))
  } catch { return [] }
}
export const objectifsPerso = (d: Donnees) =>
  (d.vie_objectifs ?? []).filter((o) => (o.type === 'moyen' || o.type === 'long') && !o.archive).sort((a, b) => a.ordre - b.ordre || a.cree_le.localeCompare(b.cree_le))
const objectifsPersoTous = (d: Donnees) => (d.vie_objectifs ?? []).filter((o) => o.type === 'moyen' || o.type === 'long')

/** XP de la to-do : 5 par tâche, 6 tâches payées par jour au maximum */
export function xpTaches(lignes: SuiviVie[]) {
  const parJour = new Map<string, number>()
  for (const s of lignes) parJour.set(s.jour, (parJour.get(s.jour) ?? 0) + 1)
  let xp = 0
  for (const n of parJour.values()) xp += Math.min(n, PLAFOND_TACHES) * XP_VIE.tache
  return xp
}
/** Tâches encore payées aujourd'hui (au-delà du plafond, cocher reste utile mais ne rapporte plus d'XP) */
export const tachesPayeesRestantes = (d: Donnees, j: string) =>
  Math.max(0, PLAFOND_TACHES - d.vie_suivi.filter((s) => s.id.startsWith('t_') && s.valeur > 0 && s.jour === j).length)

/**
 * Ce que rapporte un objectif perso : un budget fixe réparti sur ses étapes (jamais plus que le défi du mois par étape),
 * et le bonus de fin entier seulement si l'objectif a vécu assez longtemps (sinon la moitié).
 */
export function xpObjectifPerso(o: ObjectifVie) {
  const long = o.type === 'long'
  const [xpE, xpF] = long ? [XP_VIE.etapeSaison, XP_VIE.saison] : [XP_VIE.etapeMois, XP_VIE.mois]
  const mini = DUREE_MINI[long ? 'long' : 'moyen']
  const n = Math.max(1, etapesDe(o).length)
  const etape = Math.max(5, Math.min(xpE, Math.round(BUDGET_ETAPES[long ? 'long' : 'moyen'] / n / 5) * 5))
  const bonus = (faites: (string | null)[]) => {
    const fin = faites.reduce<string>((m, x) => (x && x > m ? x : m), '')
    const jours = Math.round((new Date(fin + 'T12:00').getTime() - new Date(o.cree_le.slice(0, 10) + 'T12:00').getTime()) / 86400000)
    return jours >= mini ? xpF : Math.round(xpF / 2)
  }
  return { etape, fin: xpF, mini, bonus }
}

/** Étapes faites d'un objectif perso (date, ou null) */
export function etapesFaitesPerso(d: Donnees, o: ObjectifVie) {
  const e = etapesDe(o)
  return etapesFaites(d, cleObjectif(o), e.length).map((x, i) => x ?? e[i].ancienne)
}

/** XP d'une mission réussie (la mission de la roulette vaut selon sa rareté, ⚡ double XP et talent L'élu compris) */
export function xpMission(m: Mission, d?: Donnees, j?: string) {
  if (!m.roulette) return XP_VIE.mission
  let xp = NIVEAUX[niveauDe(m)].xp
  if (d && j) { if (rangTalent(d, 'elu', j)) xp = Math.round(xp * 1.25); if (pouvoirActif(d, j, 'double')) xp *= 2 }
  return xp
}
/** XP perdus si la mission est ratée (🛡️ bouclier et talent Peau dure compris) */
export function rateMission(m: Mission, d?: Donnees, j?: string) {
  const base = m.roulette ? -NIVEAUX[niveauDe(m)].rate : -XP_VIE.rateJour
  if (!d || !j) return base
  if (protegeLe(d, j)) return 0
  const perte = Math.round(base * (1 - 0.15 * rangTalent(d, 'peau', j)))
  return rangTalent(d, 'increvable', j) ? Math.min(perte, 5) : perte
}
/** XP perdus par mission de la semaine ratée (talent Second souffle compris, s'il est appris avant la fin de la semaine) */
const rateHebdo = (d: Donnees, l: string) => Math.round(-XP_VIE.rateHebdo * (1 - 0.25 * rangTalent(d, 'souffle', decaler(l, 6))))
/** 🧊 La série tient ce jour-là malgré une journée ratée (pouvoir Gel) */
export const geleLe = (d: Donnees, j: string) => pouvoirActif(d, j, 'gel')

/** Part des missions du jour faites */

export function scoreJour(d: Donnees, j: string): number {
  const ms = missionsDuJour(j, d)
  return ms.filter((m) => faite(d, m, j)).length / ms.length
}

/**
 * Équilibrage de l'économie (appliqué à tout l'historique, pour remettre les soldes d'aplomb) :
 *  - to-do : 5 XP par tâche, 6 tâches payées par jour au maximum
 *  - objectifs perso : un budget d'XP fixe réparti sur les étapes (le nombre d'étapes ne change pas le total),
 *    et le bonus de fin complet seulement si l'objectif a vécu au moins 7 jours (moyen terme) ou 30 jours (long terme)
 *  - records : un seul record payé par exercice et par jour
 *  - talents : ils agissent à partir du jour où tu les apprends, jamais sur le passé
 */
export const PLAFOND_TACHES = 6
export const BUDGET_ETAPES = { moyen: 120, long: 240 }
export const DUREE_MINI = { moyen: 7, long: 30 }

export const XP_VIE = { tache: 5, mission: 10, journeeParfaite: 25, rateJour: -5, hebdo: 40, semaineParfaite: 100, rateHebdo: -20, etapeMois: 30, mois: 200, etapeSaison: 40, saison: 500 }

/** Tout le bilan "vie" depuis le lancement : points gagnés, perdus, séries… */
export const statsVie = parDonnees(function statsVie(d: Donnees) {
  const auj = aujourdhui()
  let gagne = 0, perdu = 0, faites = 0, ratees = 0, parfaites = 0, serie = 0, meilleure = 0, hebdos = 0, semainesParfaites = 0
  const moisSauves = new Set<string>()
  for (let j = DEBUT; j <= auj; j = decaler(j, 1)) {
    const ms = missionsDuJour(j, d)
    const etats = ms.map((m) => faite(d, m, j))
    const n = etats.filter(Boolean).length
    faites += n; gagne += ms.reduce((t, m, i) => t + (etats[i] ? xpMission(m, d, j) : 0), 0)
    const passe = j < auj
    const manquees = passe ? etats.filter((e) => e === false).length : 0
    ratees += manquees; perdu += passe ? ms.reduce((t, m, i) => t + (etats[i] === false ? rateMission(m, d, j) : 0), 0) : 0
    if (n === ms.length) { parfaites++; gagne += XP_VIE.journeeParfaite; serie++ }
    else if (passe) {
      // 🧊 Gel, ou talent Sang-froid (une journée ratée par mois) : la série tient. Talent Rebond : elle repart à la moitié.
      if (geleLe(d, j)) { /* gelée */ } else if (rangTalent(d, 'gelnat', j) > 0 && serie > 0 && !moisSauves.has(j.slice(0, 7))) moisSauves.add(j.slice(0, 7))
      else serie = rangTalent(d, 'rebond', j) > 0 ? Math.floor(serie / 2) : 0
    }
    meilleure = Math.max(meilleure, serie)
  }
  for (let l = lundi(DEBUT); l <= lundi(auj); l = decaler(l, 7)) {
    const ms = missionsDeLaSemaine(l)
    const ok = ms.filter((m) => compteHebdo(d, m, l) >= m.cible).length
    hebdos += ok; gagne += ok * XP_VIE.hebdo
    if (ok === ms.length) { semainesParfaites++; gagne += XP_VIE.semaineParfaite }
    if (l < lundi(auj)) perdu += (ms.length - ok) * rateHebdo(d, l)
  }
  let etapes = 0, projets = 0
  const vus = new Set<string>()
  for (let j = DEBUT; j <= auj; j = decaler(j, 1)) {
    for (const [cle, p, xpE, xpF] of [
      [`mois_${clePeriodeMois(j)}`, defiDuMois(j), XP_VIE.etapeMois, XP_VIE.mois],
      [`saison_${clePeriodeSaison(j)}`, queteDeSaison(j), XP_VIE.etapeSaison, XP_VIE.saison],
    ] as const) {
      if (vus.has(cle)) continue
      vus.add(cle)
      const f = etapesFaites(d, cle, p.etapes.length).filter(Boolean).length
      etapes += f; gagne += f * xpE
      if (f === p.etapes.length) { projets++; gagne += xpF }
    }
  }
  // Tes propres objectifs (archivés compris : l'XP gagnée ne disparaît pas quand tu ranges un objectif)
  for (const o of objectifsPersoTous(d)) {
    const faites = etapesFaitesPerso(d, o), f = faites.filter(Boolean).length, n = faites.length
    const x = xpObjectifPerso(o)
    etapes += f; gagne += f * x.etape
    if (n && f === n) { projets++; gagne += x.bonus(faites) }
  }
  // To-do : chaque tâche cochée rapporte (rien n'est perdu si elle traîne), avec un plafond par jour
  const lignesTaches = d.vie_suivi.filter((s) => s.id.startsWith('t_') && s.valeur > 0 && s.jour >= DEBUT)
  const taches = lignesTaches.length
  gagne += xpTaches(lignesTaches)
  // Série en cours : on ne la casse pas pour aujourd'hui (la journée n'est pas finie)
  return { gagne, perdu, xp: gagne - perdu, faites, ratees, parfaites, serie, meilleure, hebdos, semainesParfaites, etapes, projets, taches }
})

/** Historique jour par jour depuis le lancement (pour les graphiques) */
export const historiqueJours = parDonnees(function historiqueJours(d: Donnees) {
  const auj = aujourdhui(), res: { jour: string; score: number; gain: number; perte: number }[] = []
  for (let j = DEBUT; j <= auj; j = decaler(j, 1)) {
    const ms = missionsDuJour(j, d), etats = ms.map((m) => faite(d, m, j))
    const n = etats.filter(Boolean).length
    const perte = j < auj ? ms.reduce((t, m, i) => t + (etats[i] === false ? rateMission(m, d, j) : 0), 0) : 0
    res.push({ jour: j, score: n / ms.length, gain: ms.reduce((t, m, i) => t + (etats[i] ? xpMission(m, d, j) : 0), 0) + (n === ms.length ? XP_VIE.journeeParfaite : 0), perte })
  }
  return res
})

/** XP gagnés et perdus semaine par semaine (missions du jour + de la semaine + étapes) */
export const historiqueSemaines = parDonnees(function historiqueSemaines(d: Donnees) {
  const jours = historiqueJours(d), auj = aujourdhui(), res: { jour: string; gain: number; perte: number }[] = []
  for (let l = lundi(DEBUT); l <= lundi(auj); l = decaler(l, 7)) {
    const fin = decaler(l, 7)
    const sem = jours.filter((x) => x.jour >= l && x.jour < fin)
    let gain = sem.reduce((t, x) => t + x.gain, 0), perte = sem.reduce((t, x) => t + x.perte, 0)
    const ms = missionsDeLaSemaine(l), ok = ms.filter((m) => compteHebdo(d, m, l) >= m.cible).length
    gain += ok * XP_VIE.hebdo + (ok === ms.length ? XP_VIE.semaineParfaite : 0)
    if (l < lundi(auj)) perte += (ms.length - ok) * rateHebdo(d, l)
    gain += d.vie_suivi.filter((s) => s.id.startsWith('e_') && s.valeur > 0 && s.jour >= l && s.jour < fin)
      .reduce((t, s) => t + (s.objectif_id.startsWith('saison_') ? XP_VIE.etapeSaison : XP_VIE.etapeMois), 0)
    gain += xpTaches(d.vie_suivi.filter((s) => s.id.startsWith('t_') && s.valeur > 0 && s.jour >= l && s.jour < fin))
    res.push({ jour: l, gain, perte: -perte })
  }
  return res
})
