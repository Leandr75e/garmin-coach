/**
 * Toi vs le reste du monde : où tu te situes par rapport aux autres, avec des repères SOURCÉS.
 *
 * Règle d'honnêteté : chaque comparaison dit à QUI tu es comparé (tous les hommes de ton âge,
 * ou seulement les coureurs qui finissent une course…), d'où vient le chiffre, et si c'est une
 * estimation. Les pourcentages sont interpolés entre les repères publiés : ce sont des ordres
 * de grandeur, pas des classements officiels.
 */
import { aujourdhui, decaler } from './dates.js'
import { previsionCourse, TYPES_COURSE } from './previsions.js'
import type { Donnees } from './types.js'

export interface Source { nom: string; url: string }
export interface Comparaison {
  id: string; emoji: string; titre: string
  toi: string                 // ta valeur, en texte
  repere: string              // la référence, en texte (« moyenne française : 6h42 »)
  percentile: number | null   // 0-100 : tu fais mieux que X % du groupe (null si on ne peut pas le chiffrer)
  rang: string                // « Top 3 % », « Au-dessus de la moyenne »…
  verdict: string             // une phrase motivante (et vraie)
  groupe: string              // à qui tu es comparé
  estime?: boolean            // ta valeur est une estimation (ex. chrono prédit)
  source: Source
}

const SOURCES = {
  cooper: { nom: 'Cooper Institute (tables VO2max reprises par Garmin)', url: 'https://www8.garmin.com/manuals/webhelp/GUID-025D75CF-3445-49E1-8D81-1AA74AB4E00F/EN-US/GUID-1FBCCD9E-19E1-4E4C-BD60-1793B5B97EB3.html' },
  runrepeat: { nom: 'RunRepeat, 35 millions de résultats de course', url: 'https://runrepeat.com/how-do-you-masure-up-the-runners-percentile-calculator' },
  spf: { nom: 'Santé publique France, Baromètre 2017 (BEH 2019)', url: 'https://www.santepubliquefrance.fr/sommeil/donnees' },
  stanford: { nom: 'Stanford / Nature 2017, podomètres de 717 000 smartphones', url: 'https://med.stanford.edu/news/all-news/2017/07/counting-steps-via-smartphones-leads-to-clues-about-obesity.html' },
  scripps: { nom: 'Scripps, 92 457 adultes avec montre (PLOS ONE 2020)', url: 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7001906' },
  hrv: { nom: 'Ultrahuman, ~510 000 utilisateurs (VFC de nuit)', url: 'https://www.ultrahuman.com/blog/hrv-by-age-and-gender-whats-normal-for-men-vs-women/' },
  strength: { nom: 'Strength Level, standards des HSPU (hommes)', url: 'https://strengthlevel.com/strength-standards/handstand-push-ups' },
  spfActivite: { nom: 'Santé publique France, Baromètre 2021 (BEH 2024)', url: 'https://beh.santepubliquefrance.fr/beh/2024/12/2024_12_1.html' },
  injep: { nom: 'INJEP, Baromètre national des pratiques sportives 2022', url: 'https://www.banquedesterritoires.fr/la-pratique-sportive-se-democratise-en-france' },
  spfAlcool: { nom: 'Santé publique France, Baromètre 2024 (alcool)', url: 'https://www.santepubliquefrance.fr/determinants-de-sante/alcool/documents/rapport-synthese/consommation-d-alcool-depassement-des-reperes-a-moindre-risque.-barometre-de-sante-publique-france-resultats-de-l-edition-2024' },
  sleepfoundation: { nom: 'Sleep Foundation, le sommeil profond', url: 'https://www.sleepfoundation.org/stages-of-sleep/deep-sleep' },
} satisfies Record<string, Source>

// --- VO2max : seuils Cooper par sexe et âge (percentile 40 / 60 / 80 / 95)
export const COOPER: Record<'homme' | 'femme', [number, number[]][]> = {
  homme: [[29, [41.7, 45.4, 51.1, 55.4]], [39, [40.5, 44.0, 48.3, 54.0]], [49, [38.5, 42.4, 46.4, 52.5]], [59, [35.6, 39.2, 43.4, 48.9]], [69, [32.3, 35.5, 39.5, 45.7]], [200, [29.4, 32.3, 36.7, 42.1]]],
  femme: [[29, [36.1, 39.5, 43.9, 49.6]], [39, [34.4, 37.8, 42.4, 47.4]], [49, [33.0, 36.3, 39.7, 45.3]], [59, [30.1, 33.0, 36.7, 41.1]], [69, [27.5, 30.0, 33.0, 37.8]], [200, [25.9, 28.1, 30.9, 36.7]]],
}

// --- Courses (hommes, finishers) : temps en minutes à certains percentiles « plus rapide que X % »
const COURSES_HOMMES: Record<string, { km: number; nom: string; reperes: [number, number][] }> = {
  '5k': { km: 5, nom: '5 km', reperes: [[50, 31 + 28 / 60], [90, 23]] },
  '10k': { km: 10, nom: '10 km', reperes: [[50, 57 + 15 / 60], [90, 45 + 11 / 60]] },
  semi: { km: 21.0975, nom: 'semi-marathon', reperes: [[50, 119 + 48 / 60], [90, 100 + 35 / 60], [99, 78 + 37 / 60]] },
}
const MOYENNES_FEMMES: Record<string, number> = { '10k': 66 + 54 / 60, semi: 130 }

/** Interpole un percentile entre des repères (valeur ↔ percentile), extrapolation douce aux bords */
function interpoler(reperes: [number, number][], valeur: number, plusGrandMieux: boolean): number {
  const pts = [...reperes].sort((a, b) => a[0] - b[0])            // par percentile croissant
  const mieux = (a: number, b: number) => (plusGrandMieux ? a >= b : a <= b)
  if (!mieux(valeur, pts[0][1])) {                                 // sous le premier repère
    const [p0, v0] = pts[0], [p1, v1] = pts[1]
    return Math.max(2, p0 - ((v0 - valeur) / (v1 - v0)) * (p1 - p0))
  }
  for (let i = pts.length - 1; i >= 0; i--) {
    if (mieux(valeur, pts[i][1])) {
      // Au-delà du dernier repère publié, on sait seulement que tu es DANS ce top (pas de combien) : on n'invente pas
      if (i === pts.length - 1) return pts[i][0] + 0.1
      const [pa, va] = pts[i], [pb, vb] = pts[i + 1]
      return pa + ((valeur - va) / (vb - va)) * (pb - pa)
    }
  }
  return 50
}
export const rangTexte = (p: number) => (p >= 99 ? 'Top 1 %' : p >= 50 ? `Top ${Math.max(1, Math.round(100 - p))} %` : p >= 35 ? 'Dans la moyenne' : 'Marge de progression')
const chrono = (min: number) => { const t = Math.round(min * 60), h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60
  return h ? `${h}h${String(m).padStart(2, '0')}'${String(s).padStart(2, '0')}` : `${m}'${String(s).padStart(2, '0')}` }
const hm = (min: number) => `${Math.floor(min / 60)}h${String(Math.round(min % 60)).padStart(2, '0')}`
const moy = (l: (number | null | undefined)[]) => { const v = l.filter((x): x is number => x != null); return v.length ? v.reduce((a, b) => a + b, 0) / v.length : null }

export function profilDe(d: Donnees) {
  const p = Object.fromEntries((d.profil ?? []).map((x) => [x.cle, x.valeur]))
  const sexe: 'homme' | 'femme' | null = p.sexe === 'homme' || p.sexe === 'femme' ? p.sexe : null
  const age = p.annee_naissance ? new Date().getFullYear() - +p.annee_naissance : null
  return { sexe, age }
}

/** Toutes les comparaisons possibles avec tes données actuelles */
export function comparaisons(d: Donnees): Comparaison[] {
  const { sexe, age } = profilDe(d)
  const res: Comparaison[] = []
  const il7 = decaler(aujourdhui(), -7)

  // 🫁 VO2max (dernière valeur connue)
  const vo2 = [...(d.forme ?? [])].filter((f) => f.vo2max).sort((a, b) => a.jour.localeCompare(b.jour)).at(-1)
  if (vo2?.vo2max && sexe && age) {
    const seuils = COOPER[sexe].find(([max]) => age <= max)![1]
    const p = interpoler([[40, seuils[0]], [60, seuils[1]], [80, seuils[2]], [95, seuils[3]]], vo2.vo2max, true)
    const cat = vo2.vo2max >= seuils[3] ? 'Supérieure' : vo2.vo2max >= seuils[2] ? 'Excellente' : vo2.vo2max >= seuils[1] ? 'Bonne' : vo2.vo2max >= seuils[0] ? 'Correcte' : 'À travailler'
    res.push({ id: 'vo2max', emoji: '🫁', titre: 'VO2max', toi: `${vo2.vo2max.toFixed(1).replace('.', ',')}`, percentile: p, rang: rangTexte(p),
      repere: `top 5 % des ${sexe}s de ton âge dès ${String(seuils[3]).replace('.', ',')} · moyenne ≈ ${String(((seuils[0] + seuils[1]) / 2).toFixed(0))}`,
      verdict: p >= 95 ? `Catégorie « ${cat} » : ton moteur fait partie des 5 % les plus puissants de ta tranche d'âge. Moteur de compétiteur.`
        : `Catégorie « ${cat} » : tu fais mieux qu'environ ${Math.round(p)} % des ${sexe}s de ton âge.`,
      groupe: `${sexe === 'homme' ? 'Hommes' : 'Femmes'} de ${Math.floor(age / 10) * 10}-${Math.floor(age / 10) * 10 + 9} ans`, source: SOURCES.cooper })
  }

  // 🏃 Courses : meilleur chrono réel sur la distance (sur 1 an), sinon chrono estimé (Riegel)
  const prev = previsionCourse(d)
  for (const [id, c] of Object.entries(COURSES_HOMMES)) {
    const reels = d.activites.filter((a) => TYPES_COURSE.includes(a.type) && (a.distance_km ?? 0) >= c.km - 0.05 && a.duree_min && a.jour >= decaler(aujourdhui(), -365))
      .map((a) => a.duree_min! * (c.km / a.distance_km!))     // allure tenue sur au moins la distance
    const reel = reels.length ? Math.min(...reels) : null
    const estime = prev?.distances.find((x) => Math.abs(x.km - c.km) < 0.2)?.minutes ?? null
    const t = reel ?? estime
    if (t == null || !sexe) continue
    if (sexe === 'homme') {
      const p = interpoler(c.reperes, t, false)
      res.push({ id: `course-${id}`, emoji: '🏃', titre: c.nom, toi: chrono(t), estime: reel == null, percentile: p, rang: rangTexte(p),
        repere: `moyenne ${chrono(c.reperes[0][1])} · top 10 % sous ${chrono(c.reperes[1][1])}`,
        verdict: p >= 90 ? `Plus rapide qu'environ ${Math.round(p)} % des hommes qui terminent un ${c.nom}. Et eux, ils se sont entraînés pour.`
          : `Plus rapide qu'environ ${Math.round(p)} % des hommes qui terminent un ${c.nom}.`,
        groupe: reel == null ? 'Coureurs finishers (ton chrono est estimé d\'après ta meilleure sortie)' : `Coureurs finishers (ta meilleure allure tenue sur au moins ${id === 'semi' ? '21,1 km' : c.nom})`, source: SOURCES.runrepeat })
    } else if (MOYENNES_FEMMES[id]) {
      const m = MOYENNES_FEMMES[id]
      res.push({ id: `course-${id}`, emoji: '🏃', titre: c.nom, toi: chrono(t), estime: reel == null, percentile: null, rang: t < m ? 'Au-dessus de la moyenne' : 'Sous la moyenne',
        repere: `moyenne des femmes finishers ${chrono(m)}`, verdict: t < m ? `${chrono(m - t)} de mieux que la moyenne des finishers.` : `À ${chrono(t - m)} de la moyenne des finishers.`,
        groupe: 'Femmes finishers', source: SOURCES.runrepeat })
    }
  }

  // 🌙 Sommeil (7 dernières nuits) vs Français
  const nuit = moy(d.sommeil.filter((s) => s.jour > il7).map((s) => s.duree_totale_min))
  if (nuit != null) {
    const ecart = nuit - 402
    res.push({ id: 'sommeil', emoji: '🌙', titre: 'Sommeil', toi: hm(nuit), percentile: null, rang: ecart >= 30 ? 'Bien au-dessus' : ecart >= 0 ? 'Au-dessus de la moyenne' : 'Sous la moyenne',
      repere: 'moyenne des Français : 6h42 par nuit', groupe: 'Adultes français (18-75 ans), 7 dernières nuits',
      verdict: ecart >= 0 ? `${Math.round(ecart)} min de plus que le Français moyen chaque nuit. Ta récup te dit merci.` : `${Math.round(-ecart)} min de moins que le Français moyen. Même eux dorment plus que toi 😬`,
      source: SOURCES.spf })
  }

  // 👟 Pas (7 derniers jours) vs Français
  const pas = moy((d.activite_jour ?? []).filter((a) => a.jour > il7 && a.jour < aujourdhui()).map((a) => a.pas))
  if (pas != null) {
    const x = pas / 5141
    res.push({ id: 'pas', emoji: '👟', titre: 'Pas par jour', toi: Math.round(pas).toLocaleString('fr-FR'), percentile: null, rang: x >= 1.5 ? `×${x.toFixed(1).replace('.', ',')} la France` : x >= 1 ? 'Au-dessus de la moyenne' : 'Sous la moyenne',
      repere: 'moyenne française ≈ 5 100 pas/jour', groupe: 'Utilisateurs de smartphone en France, moyenne des 7 derniers jours',
      verdict: x >= 1 ? `Tu marches ${x.toFixed(1).replace('.', ',')} fois plus que le Français moyen.` : 'Moins que le Français moyen cette semaine : une marche de 30 min et c\'est réglé.',
      source: SOURCES.stanford })
  }

  // ❤️ FC au repos (7 jours)
  const fc = moy(d.recup.filter((r) => r.jour > il7).map((r) => r.fc_repos_bpm))
  if (fc != null) {
    res.push({ id: 'fc', emoji: '❤️', titre: 'FC au repos', toi: `${Math.round(fc)} bpm`, percentile: null,
      rang: fc < 50 ? 'Cœur d\'athlète' : fc <= 60 ? 'Très bonne' : fc <= 80 ? 'Normale' : 'Élevée',
      repere: `la plupart des ${sexe === 'femme' ? 'femmes entre 53 et 82' : 'hommes entre 50 et 80'} bpm`, groupe: 'Adultes avec montre connectée (moyenne de tes 7 derniers jours)',
      verdict: fc < 50 ? 'Sous la fourchette habituelle : un cœur d\'endurant, qui bat moins pour faire le même travail.' : fc <= 60 ? 'Dans le bas de la fourchette : signe d\'une bonne forme cardio.' : 'Dans la fourchette habituelle.',
      source: SOURCES.scripps })
  }

  // 💓 VFC (7 nuits) — repère publié seulement pour les hommes de 20-29 ans
  const vfc = moy(d.recup.filter((r) => r.jour > il7).map((r) => r.vfc_ms))
  if (vfc != null && sexe === 'homme' && age != null && age >= 18 && age <= 32) {
    // Médiane 52 ms, écart interquartile 42-63 ms → loi normale approchée (écart-type ≈ 15,6 ms)
    const z = (vfc - 52) / 15.6
    // Plafonné à 95 : la loi normale est peu fiable dans les extrêmes, on n'affirme pas mieux que « top 5 % »
    const p = Math.min(95.1, Math.max(1, 50 * (1 + erf(z / Math.SQRT2))))
    res.push({ id: 'vfc', emoji: '💓', titre: 'VFC (nuit)', toi: `${Math.round(vfc)} ms`, percentile: p, rang: rangTexte(p),
      repere: 'médiane des hommes de 20-29 ans : 52 ms', groupe: 'Hommes de 20-29 ans portant une bague connectée',
      verdict: p >= 95 ? 'Au-delà du top 5 % des hommes de ton âge : ton système nerveux récupère comme celui d\'un athlète d\'endurance.'
        : p >= 50 ? `Ton système nerveux récupère mieux qu'environ ${Math.round(p)} % des hommes de ton âge.` : 'Sous la médiane de ton âge : le sommeil et la régularité la font monter.',
      source: SOURCES.hrv })
  }
  // 🙃 HSPU d'affilée vs pratiquants (Strength Level : débutant 1, novice 2, intermédiaire 10, avancé 21, élite 33 reps)
  const hspu = Math.max(0, ...d.progression.filter((p) => p.exercice === "HSPU d'affilée").map((p) => p.valeur))
  if (hspu > 0 && sexe === 'homme') {
    const p = interpoler([[5, 1], [20, 2], [50, 10], [80, 21], [95, 33]], hspu, true)
    const niveau = hspu >= 33 ? 'Élite' : hspu >= 21 ? 'Avancé' : hspu >= 10 ? 'Intermédiaire' : hspu >= 2 ? 'Novice' : 'Débutant'
    res.push({ id: 'hspu', emoji: '🙃', titre: 'HSPU d\'affilée', toi: `${hspu} reps`, percentile: p, rang: rangTexte(p),
      repere: 'intermédiaire dès 10 reps · avancé 21 · élite 33', groupe: 'Hommes qui enregistrent leurs HSPU sur Strength Level (des pratiquants, pas le grand public)',
      verdict: `Niveau « ${niveau} » : plus fort qu'environ ${Math.round(p)} % des pratiquants qui s'y mesurent. ${hspu < 21 ? `Plus que ${21 - hspu} reps pour le niveau avancé.` : 'Rare, même chez ceux qui s\'entraînent.'}`,
      source: SOURCES.strength })
  }

  // ⚡ Minutes intensives (7 derniers jours ; une minute intense compte double, comme chez Garmin et l'OMS)
  const semaine = (d.activite_jour ?? []).filter((a) => a.jour > il7 && a.jour < aujourdhui())
  if (semaine.length >= 4) {
    const minutes = semaine.reduce((t, a) => t + (a.minutes_moderees ?? 0) + 2 * (a.minutes_intenses ?? 0), 0)
    const x = minutes / 150
    res.push({ id: 'intensite', emoji: '⚡', titre: 'Minutes intensives', toi: `${minutes} min`, percentile: null,
      rang: x >= 2 ? `×${x.toFixed(1).replace('.', ',')} l'objectif OMS` : x >= 1 ? 'Objectif OMS atteint' : 'Sous l\'objectif OMS',
      repere: `OMS : 150 min par semaine · en France, ${sexe === 'femme' ? '59 % des femmes' : '73 % des hommes'} l'atteignent`,
      groupe: 'Adultes français de 18 à 79 ans · toi : tes 7 derniers jours',
      verdict: x >= 1 ? `${Math.round(x * 100)} % de la recommandation de l'OMS : tu es dans la bonne partie du pays.` : `Encore ${150 - minutes} min cette semaine pour rejoindre ceux qui suivent la recommandation.`,
      source: SOURCES.spfActivite })
  }

  // 📅 Jours d'entraînement par semaine (4 dernières semaines) vs pratique sportive des Français
  const il28 = decaler(aujourdhui(), -28)
  const joursSport = new Set([...d.seances.filter((s) => s.jour > il28).map((s) => s.jour),
    ...d.activites.filter((a) => a.jour > il28 && !['meditation', 'breathwork', 'walking', 'casual_walking'].includes(a.type)).map((a) => a.jour)])
  if (joursSport.size) {
    const parSemaine = joursSport.size / 4
    res.push({ id: 'regularite', emoji: '📅', titre: 'Régularité', toi: `${parSemaine.toFixed(1).replace('.', ',')} j/sem.`, percentile: null,
      rang: parSemaine >= 4 ? 'Très au-dessus' : parSemaine >= 1 ? 'Dans les sportifs réguliers' : 'Sous la moyenne',
      repere: '60 % des Français de 15 ans et plus font du sport au moins 1 fois par semaine', groupe: 'Français de 15 ans et plus · toi : tes 4 dernières semaines',
      verdict: parSemaine >= 1 ? `Tu t'entraînes ${parSemaine.toFixed(1).replace('.', ',')} jours par semaine : 4 Français sur 10 n'en font même pas un.` : 'Moins d\'une fois par semaine ces 4 dernières semaines : une séance et tu rejoins la majorité.',
      source: SOURCES.injep })
  }

  // 🍷 Alcool (7 derniers QCM, chacun parle de la veille) vs repères à moindre risque
  const qcm = d.journal.filter((q) => q.jour > il7 && q.jour <= aujourdhui())
  if (qcm.length >= 4) {
    const verres = qcm.map((q) => q.alcool_verres ?? 0)
    const total = verres.reduce((a, b) => a + b, 0), max = Math.max(...verres), sansAlcool = verres.filter((v) => !v).length
    const ok = total <= 10 && max <= 2 && sansAlcool >= 1
    res.push({ id: 'alcool', emoji: '🍷', titre: 'Alcool', toi: `${total} verre${total > 1 ? 's' : ''}/sem.`, percentile: null,
      rang: total === 0 ? 'Zéro cette semaine' : ok ? 'Dans les repères' : 'Au-dessus des repères',
      repere: 'repères : 10 verres/sem. max, 2 par jour max, des jours sans · 30 % des hommes les dépassent', groupe: `Adultes français de 18 à 79 ans · toi : tes ${qcm.length} derniers QCM`,
      verdict: total === 0 ? 'Aucun verre : ton sommeil et ta VFC en profitent directement.' : ok ? `Dans les repères, avec ${sansAlcool} jour${sansAlcool > 1 ? 's' : ''} sans alcool.` : `Au-dessus des repères (${max > 2 ? `jusqu'à ${max} verres un jour` : `${total} verres`}) : comme 22 % des adultes, mais ta récup le sent.`,
      source: SOURCES.spfAlcool })
  }

  // 🌌 Sommeil profond (7 dernières nuits, estimé par ta montre)
  const nuits = d.sommeil.filter((s) => s.jour > il7 && s.profond_min != null && (s.duree_totale_min ?? 0) > 0)
  if (nuits.length >= 3) {
    const part = (nuits.reduce((t, s) => t + s.profond_min!, 0) / nuits.reduce((t, s) => t + s.duree_totale_min!, 0)) * 100
    res.push({ id: 'profond', emoji: '🌌', titre: 'Sommeil profond', toi: `${Math.round(part)} %`, percentile: null,
      rang: part > 20 ? 'Au-dessus de la fourchette' : part >= 10 ? 'Dans la norme' : 'Sous la norme',
      repere: 'un adulte passe en général 10 à 20 % de sa nuit en sommeil profond', groupe: 'Adultes en bonne santé · toi : tes 7 dernières nuits (estimation de la montre)',
      verdict: part > 20 ? 'Plus de sommeil profond que la plupart des adultes : c\'est là que tes muscles et tes tendons se réparent.' : part >= 10 ? 'Dans la norme : la phase où le corps répare muscles et tendons.' : 'Un peu bas : régularité du coucher, pas d\'alcool ni d\'écran tard aident à le remonter.',
      source: SOURCES.sleepfoundation })
  }
  return res.sort((a, b) => (b.percentile ?? 0) - (a.percentile ?? 0))
}

/** Fonction d'erreur (approximation d'Abramowitz et Stegun, précise à 1e-7) */
function erf(x: number) {
  const s = Math.sign(x), a = Math.abs(x), t = 1 / (1 + 0.3275911 * a)
  return s * (1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-a * a))
}
