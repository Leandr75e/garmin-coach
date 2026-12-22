/**
 * Ta fiche de personnage : 6 caractéristiques notées sur 100, calculées sur tes 28 derniers jours
 * (comme un jeu de rôle). Le même calcul 28 jours plus tôt donne la forme du mois dernier, pour voir d'où tu viens.
 * Chaque note mélange 2 ou 3 mesures, avec une cible « très bon niveau » à 100 (au-delà, ça plafonne).
 */
import { recupsDuJeu } from './recup'
import { aujourdhui, decaler, lundi } from './dates'
import { NIVEAUX_TROPHEE } from './gamification'
import type { Donnees } from './types'
import { compteHebdo, etapesFaitesPerso, historiqueJours, missionsDeLaSemaine } from './vie'

export const FENETRE = 28

export type IdCarac = 'force' | 'endurance' | 'recup' | 'discipline' | 'ambition' | 'vitalite'
export interface Carac { id: IdCarac; emoji: string; nom: string; couleur: string; valeur: number; detail: string; explication: string }
const SANS_MONTRE = 'pas encore de données de la montre'

const part = (x: number, cible: number) => Math.max(0, Math.min(1, cible ? x / cible : 0))
const moyenne = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0)
/** Moyenne pondérée sur 100. Une mesure sans données (null) ne compte pas : le poids passe aux autres. */
const note = (...l: [number | null, number][]) => {
  const ok = l.filter((x): x is [number, number] => x[0] != null)
  const poids = ok.reduce((t, [, w]) => t + w, 0)
  return poids ? Math.round((ok.reduce((t, [p, w]) => t + p * w, 0) / poids) * 100) : 0
}
const pluriel = (n: number, mot: string) => `${n} ${mot}${n > 1 ? 's' : ''}`

/** Les jours où tu as battu un record, entre debut et fin (un par exercice et par jour) */
function recordsEntre(d: Donnees, debut: string, fin: string) {
  const meilleur: Record<string, number> = {}, vus = new Set<string>()
  let n = 0
  for (const p of [...d.progression].sort((a, b) => a.jour.localeCompare(b.jour))) {
    const cle = `${p.exercice}|${p.jour}`
    if (meilleur[p.exercice] != null && p.valeur > meilleur[p.exercice] && !vus.has(cle) && p.jour > debut && p.jour <= fin) { n++; vus.add(cle) }
    meilleur[p.exercice] = Math.max(meilleur[p.exercice] ?? 0, p.valeur)
  }
  return n
}

/** Les 6 caractéristiques sur les 28 jours qui finissent le jour « fin » (gardées en mémoire pour ces données et ce jour) */
const memoCaracs = new WeakMap<Donnees, Map<string, Carac[]>>()
export function caracteristiques(d: Donnees, fin = aujourdhui(), jours?: ReturnType<typeof historiqueJours>): Carac[] {
  let m = memoCaracs.get(d)
  if (!m) memoCaracs.set(d, (m = new Map()))
  const cle = `${aujourdhui()}|${fin}`
  let r = m.get(cle)
  if (!r) m.set(cle, (r = calculer(d, fin, jours ?? historiqueJours(d))))
  return r
}
function calculer(d: Donnees, fin: string, jours: ReturnType<typeof historiqueJours>): Carac[] {
  const debut = decaler(fin, -FENETRE)
  const dans = (j: string) => j > debut && j <= fin
  const semaines = FENETRE / 7

  // 💪 Force : séances de calisthénie (cible 4 par semaine) et records battus (cible 4 sur 28 jours)
  const joursCali = new Set([...d.seances.filter((s) => dans(s.jour)).map((s) => s.jour),
    ...d.activites.filter((a) => a.type === 'strength_training' && dans(a.jour)).map((a) => a.jour)]).size
  const records = recordsEntre(d, debut, fin)

  // 🏃 Endurance : km courus (cible 60 km sur 28 jours) et VO2max (35 → 0, 60 → 100)
  const km = d.activites.filter((a) => a.type === 'running' && dans(a.jour)).reduce((t, a) => t + (a.distance_km ?? 0), 0)
  const vo2 = [...(d.forme ?? [])].filter((f) => f.jour <= fin && f.vo2max).sort((a, b) => b.jour.localeCompare(a.jour))[0]?.vo2max ?? null

  // 🌙 Récup : score de récupération moyen et heures de sommeil (cible 8 h)
  const recups = recupsDuJeu(d).filter((r) => dans(r.jour) && r.score != null).map((r) => r.score)
  const nuits = d.sommeil.filter((s) => dans(s.jour) && s.duree_totale_min).map((s) => s.duree_totale_min! / 60)

  // 🔥 Discipline : part des missions du jour faites, et QCM rempli chaque jour
  const auj = aujourdhui()   // la journée en cours n'est pas finie : elle ne compte pas encore
  const scores = jours.filter((x) => dans(x.jour) && x.jour < auj).map((x) => x.score)
  const qcm = new Set(d.journal.filter((q) => dans(q.jour)).map((q) => q.jour)).size

  // 🎯 Ambition : étapes d'objectifs franchies (cible 6), missions de la semaine réussies, tâches de ta to-do (cible 20)
  const etapes = d.vie_suivi.filter((s) => s.id.startsWith('e_') && s.valeur > 0 && dans(s.jour) && !s.objectif_id.startsWith('obj_')).length
    + (d.vie_objectifs ?? []).filter((o) => o.type === 'moyen' || o.type === 'long').reduce((t, o) => t + etapesFaitesPerso(d, o).filter((x) => x && dans(x.slice(0, 10))).length, 0)
  const taches = d.vie_suivi.filter((s) => s.id.startsWith('t_') && s.valeur > 0 && dans(s.jour)).length
  // Semaines dont le lundi tombe dans la fenêtre ; la semaine en cours ne compte que ce qui est déjà réussi
  let hebdoOk = 0, hebdoTotal = 0
  for (let l = lundi(decaler(debut, 1)); l <= lundi(fin); l = decaler(l, 7)) {
    if (l <= debut) continue
    const ms = missionsDeLaSemaine(l), ok = ms.filter((m) => compteHebdo(d, m, l) >= m.cible).length
    hebdoOk += ok; hebdoTotal += l === lundi(auj) ? ok : ms.length
  }

  // ⚡ Vitalité : pas par jour (cible 10 000) et minutes actives par semaine (cible 150, la reco de l'OMS)
  const aj = d.activite_jour.filter((a) => dans(a.jour))
  const pas = moyenne(aj.filter((a) => a.pas != null).map((a) => a.pas!))
  const minutes = aj.reduce((t, a) => t + (a.minutes_moderees ?? 0) + 2 * (a.minutes_intenses ?? 0), 0) / semaines

  const recupMoy = moyenne(recups), sommeilMoy = moyenne(nuits), discipline = moyenne(scores)
  return [
    { id: 'force', emoji: '💪', nom: 'Force', couleur: '#f0697a',
      valeur: note([part(joursCali, 4 * semaines), 0.7], [part(records, 4), 0.3]),
      detail: `${pluriel(joursCali, 'séance')} · ${pluriel(records, 'record')}`,
      explication: 'Tes séances de calisthénie (4 par semaine = parfait) et les records que tu bats.' },
    { id: 'endurance', emoji: '🏃', nom: 'Endurance', couleur: '#5aa9f0',
      valeur: note([part(km, 60), 0.7], [vo2 ? part(vo2 - 35, 25) : null, 0.3]),
      detail: `${Math.round(km)} km${vo2 ? ` · VO2max ${Math.round(vo2)}` : ''}`,
      explication: 'Les kilomètres courus (60 km en 4 semaines = parfait) et ta VO2max.' },
    { id: 'recup', emoji: '🌙', nom: 'Récup', couleur: '#9888f0',
      valeur: note([recups.length ? recupMoy / 100 : null, 0.6], [nuits.length ? part(sommeilMoy, 8) : null, 0.4]),
      detail: !recups.length && !nuits.length ? SANS_MONTRE
        : `${recups.length ? `${Math.round(recupMoy)} % de récup` : 'récup –'} · ${nuits.length ? `${Math.floor(sommeilMoy)} h ${String(Math.round((sommeilMoy % 1) * 60)).padStart(2, '0')}` : '–'} de sommeil`,
      explication: 'Ton score de récupération moyen et tes heures de sommeil (8 h = parfait).' },
    { id: 'discipline', emoji: '🔥', nom: 'Discipline', couleur: '#f0a35e',
      valeur: note([scores.length ? discipline : null, 0.7], [part(qcm, FENETRE), 0.3]),
      detail: `${Math.round(discipline * 100)} % des missions · QCM ${qcm}/${FENETRE} j`,
      explication: 'La part de tes missions du jour faites, et le QCM rempli chaque matin.' },
    { id: 'ambition', emoji: '🎯', nom: 'Ambition', couleur: '#e6c178',
      valeur: note([part(etapes, 6), 0.4], [hebdoTotal ? hebdoOk / hebdoTotal : null, 0.35], [part(taches, 20), 0.25]),
      detail: `${pluriel(etapes, 'étape')} · ${hebdoOk}/${hebdoTotal} missions de la semaine · ${pluriel(taches, 'tâche')}`,
      explication: 'Les étapes de tes objectifs franchies (6 en 4 semaines = parfait, défi du mois et quête de saison compris), la part de tes missions de la semaine réussies, et les tâches de ta to-do faites (20).' },
    { id: 'vitalite', emoji: '⚡', nom: 'Vitalité', couleur: '#3ddc97',
      valeur: note([aj.length ? part(pas, 10000) : null, 0.6], [aj.length ? part(minutes, 150) : null, 0.4]),
      detail: aj.length ? `${Math.round(pas).toLocaleString('fr-FR')} pas/j · ${Math.round(minutes)} min actives/sem` : SANS_MONTRE,
      explication: 'Tes pas par jour (10 000 = parfait) et tes minutes actives par semaine (150, la recommandation de l\'OMS ; une minute intense compte double).' },
  ]
}

/** Ton indice global (moyenne des 6) et le rang qui va avec, de Fer à Mythique */
export function rangGlobal(l: Carac[]) {
  const indice = Math.round(moyenne(l.map((c) => c.valeur)))
  const seuils = [0, 20, 35, 50, 65, 80, 92]
  const i = seuils.filter((s) => indice >= s).length - 1
  const prochain = seuils[i + 1] ?? null
  return { indice, rang: NIVEAUX_TROPHEE[i], prochain, suivant: NIVEAUX_TROPHEE[i + 1] ?? null }
}

/* =========================================================================== */
/**
 * 🎯 Objectifs proposés d'après ton radar : pour tes caractéristiques les plus faibles, un objectif
 * d'un mois taillé sur tes chiffres actuels (assez dur pour faire monter la note, pas impossible).
 * « cle » : un bout du titre qui ne change pas, pour savoir si tu l'as déjà adopté.
 */
export interface ObjectifRadar { carac: Carac; cle: string; titre: string; emoji: string; categorie: string; etapes: string[]; pourquoi: string }
type Modele = Omit<ObjectifRadar, 'carac' | 'pourquoi'>

const arrondir5 = (x: number) => Math.max(5, Math.round(x / 5) * 5)
const paliers = (cible: number, n: number, unite: string) =>
  Array.from({ length: n }, (_, i) => `${Math.round((cible * (i + 1)) / n)} ${unite}${i === n - 1 ? ' : objectif atteint' : ''}`)

function modeles(c: Carac, d: Donnees, fin: string): Modele[] {
  const debut = decaler(fin, -FENETRE)
  const dans = (j: string) => j > debut && j <= fin
  switch (c.id) {
    case 'force': {
      const seances = new Set(d.seances.filter((s) => dans(s.jour)).map((s) => s.jour)).size
      const cible = Math.min(16, Math.max(8, seances + 4))
      return [
        { cle: 'séances en 4 semaines', emoji: '💪', titre: `${cible} séances en 4 semaines`, categorie: 'Sport', etapes: paliers(cible, 4, 'séances') },
        { cle: 'Battre 3 records', emoji: '🏆', titre: 'Battre 3 records ce mois-ci', categorie: 'Sport',
          etapes: ['Choisir les 3 exercices à attaquer', 'Premier record battu', 'Deuxième record battu', 'Troisième record battu'] },
      ]
    }
    case 'endurance': {
      const km = d.activites.filter((a) => a.type.includes('running') && dans(a.jour)).reduce((t, a) => t + (a.distance_km ?? 0), 0)
      const cible = Math.min(120, Math.max(20, arrondir5(km * 1.3)))
      return [
        { cle: 'km en 4 semaines', emoji: '🏃', titre: `Courir ${cible} km en 4 semaines`, categorie: 'Sport', etapes: paliers(cible, 4, 'km') },
        { cle: 'séances de fractionné', emoji: '🫁', titre: 'Booster ta VO2max : 8 séances de fractionné', categorie: 'Sport', etapes: paliers(8, 4, 'fractionnés') },
      ]
    }
    case 'recup': return [
      { cle: 'nuits de 7 h 30', emoji: '🌙', titre: '20 nuits de 7 h 30 ou plus ce mois-ci', categorie: 'Sommeil', etapes: paliers(20, 4, 'nuits') },
      { cle: 'Coucher à heure fixe', emoji: '🛏️', titre: 'Coucher à heure fixe pendant 3 semaines', categorie: 'Sommeil',
        etapes: ['Choisir ton heure de coucher (et une alarme « au lit »)', '1re semaine tenue', '2e semaine tenue', '3e semaine tenue'] },
    ]
    case 'discipline': return [
      { cle: 'matins de QCM', emoji: '📝', titre: '21 matins de QCM d\'affilée', categorie: 'Mental', etapes: ['7 jours d\'affilée', '14 jours d\'affilée', '21 jours d\'affilée : objectif atteint'] },
      { cle: 'journées parfaites ce mois', emoji: '✅', titre: '10 journées parfaites ce mois-ci', categorie: 'Mental', etapes: paliers(10, 4, 'journées parfaites') },
    ]
    case 'ambition': return [
      { cle: 'Boucler un vrai projet', emoji: '🚀', titre: 'Boucler un vrai projet en 4 semaines', categorie: 'Perso',
        etapes: ['Choisir le projet et l\'écrire en une phrase', 'Le découper en étapes dans ta to-do', 'En faire la moitié', 'Le terminer'] },
      { cle: 'tâches de ta to-do en 4 semaines', emoji: '📋', titre: '20 tâches de ta to-do en 4 semaines', categorie: 'Perso', etapes: paliers(20, 4, 'tâches') },
    ]
    case 'vitalite': return [
      { cle: '10 000 pas par jour', emoji: '👣', titre: '10 000 pas par jour pendant 3 semaines', categorie: 'Santé', etapes: ['1re semaine à 10 000 pas/jour', '2e semaine', '3e semaine : objectif atteint'] },
      { cle: 'min d\'activité par semaine', emoji: '⚡', titre: '150 min d\'activité par semaine, 4 semaines de suite', categorie: 'Santé', etapes: paliers(4, 4, 'semaines à 150 min') },
    ]
  }
}

/** Jusqu'à 3 objectifs pour tes caractéristiques les plus faibles (pas celles déjà à 85 ou plus, ni celles sans données de la montre) */
export function objectifsRadar(d: Donnees, actuel = caracteristiques(d), fin = aujourdhui()): ObjectifRadar[] {
  const pris = (d.vie_objectifs ?? []).filter((o) => (o.type === 'moyen' || o.type === 'long') && !o.archive).map((o) => o.titre)
  return [...actuel].filter((c) => c.valeur < 85 && c.detail !== SANS_MONTRE).sort((a, b) => a.valeur - b.valeur).slice(0, 3).flatMap((c) => {
    const m = modeles(c, d, fin).find((x) => !pris.some((t) => t.includes(x.cle)))
    if (!m) return []
    const vise = Math.min(100, c.valeur + (c.valeur < 40 ? 25 : 15))
    return [{ ...m, carac: c, pourquoi: `${c.emoji} ${c.nom} à ${c.valeur}/100 : de quoi viser ${vise}` }]
  })
}
