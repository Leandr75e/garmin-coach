/**
 * Les règles de conseils (même logique que conseils.py côté PC).
 * Chaque règle regarde tes chiffres (montre) et ton QCM du jour, et ajoute un conseil si elle s'applique.
 * Conseils de coach, pas un avis médical.
 */
import type { Couleur, Journal, Recup } from './types.js'

export type Niveau = '🛑' | '⚠️' | '💡' | '✅'
export interface Conseil { niveau: Niveau; texte: string }
export interface Historique {
  vfc: number[]; vfcRef: number[]
  rpe: (number | null)[]
  douleurs: string[][]
  sommeilMin: number | null
  charge: number[]
  spo2Min: number | null
  fcRepos?: number[]; fcRef?: number[]
}

const EFFORT_CONSEILLE: Record<Couleur, [number, number]> = { '🟢': [14, 18], '🟡': [10, 14], '🔴': [0, 10] }
const ARTICULATIONS_CALI = new Set(['poignets', 'coudes', 'épaules'])

export const listeDouleurs = (t: string | null | undefined) => (t || '').split(',').filter(Boolean)

/** Charge des 7 derniers jours / moyenne des 28 derniers jours (null si pas assez d'historique) */
export function rapportCharge(charge: number[]): number | null {
  const c = charge.slice(-28).filter((x) => x != null)
  if (c.length < 21) return null
  const chronique = c.reduce((a, b) => a + b, 0) / c.length
  const s7 = c.slice(-7)
  const aigue = s7.reduce((a, b) => a + b, 0) / s7.length
  return chronique ? aigue / chronique : null
}

/**
 * Alerte de surcharge : ta charge monte ET ton corps ne suit pas.
 * Une charge en hausse seule n'est pas un problème (c'est comme ça qu'on progresse).
 * Ce qui compte, c'est quand elle s'accompagne de signes de fatigue :
 *  - VFC des 7 derniers jours sous ton habitude (≥ 5 % plus basse)
 *  - FC au repos des 3 derniers jours au-dessus de ton habitude (≥ 2 bpm)
 *  ⚠️ attention : charge ≥ 1,3× ta moyenne du mois + un signe de fatigue
 *  🛑 alerte    : charge ≥ 1,3× + les deux signes, ou charge ≥ 1,5× + un signe
 */
export interface Surcharge { niveau: '🛑' | '⚠️'; ratio: number; baisseVfc: number | null; hausseFc: number | null; texte: string }
const moy = (l: number[]) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : null)

export function surcharge(h: Pick<Historique, 'charge' | 'vfc' | 'vfcRef' | 'fcRepos' | 'fcRef'>): Surcharge | null {
  const ratio = rapportCharge(h.charge)
  if (ratio == null || ratio < 1.3) return null
  const derniers = <T,>(l: T[] | undefined, n: number) => (l ?? []).slice(-n).filter((x) => x != null) as number[]
  const vfc7 = moy(derniers(h.vfc, 7)), vfcRef = derniers(h.vfcRef, 1)[0]
  const fc3 = moy(derniers(h.fcRepos, 3)), fcRef = derniers(h.fcRef, 1)[0]
  const baisseVfc = vfc7 != null && vfcRef ? (1 - vfc7 / vfcRef) * 100 : null
  const hausseFc = fc3 != null && fcRef ? fc3 - fcRef : null
  const signes = [baisseVfc != null && baisseVfc >= 5, hausseFc != null && hausseFc >= 2].filter(Boolean).length
  if (!signes) return null
  const niveau = signes === 2 || ratio >= 1.5 ? '🛑' : '⚠️'
  const r = ratio.toFixed(1).replace('.', ',')
  const preuves = [
    baisseVfc != null && baisseVfc >= 5 && `ta VFC est ${Math.round(baisseVfc)} % sous ton habitude`,
    hausseFc != null && hausseFc >= 2 && `ta FC au repos a pris ${Math.round(hausseFc)} bpm`,
  ].filter(Boolean).join(' et ')
  const texte = niveau === '🛑'
    ? `Surcharge : ta charge de la semaine est ${r}× ta moyenne du mois, et ${preuves}. Ton corps n'absorbe plus. Prends 2-3 jours légers (mobilité, technique) avant de remettre du volume.`
    : `Début de surcharge : charge ${r}× ta moyenne du mois, et ${preuves}. Garde la séance du jour courte et sans record, et surveille demain matin.`
  return { niveau, ratio, baisseVfc, hausseFc, texte }
}

export function genererConseils(recup: Recup | null, qcm: Journal | null, h: Historique) {
  const conseils: Conseil[] = []
  const couleur: Couleur = recup?.couleur ?? '🟡'
  let [effortMin, effortMax] = EFFORT_CONSEILLE[couleur]
  const plafonner = (maxi: number) => {
    effortMax = Math.min(effortMax, maxi)
    effortMin = Math.min(effortMin, Math.max(0, effortMax - 4))
  }
  const ajouter = (niveau: Niveau, texte: string) => conseils.push({ niveau, texte })

  // Base : la récupération du matin
  if (!recup) ajouter('💡', "Pas encore de score de récupération pour aujourd'hui (synchronise ta montre dans Garmin Connect, puis touche 🔄).")
  else if (couleur === '🟢') ajouter('✅', `Récupération ${recup.score} % : ton corps est prêt. Bonne journée pour une séance exigeante (planche, OAHS, volume).`)
  else if (couleur === '🟡') ajouter('💡', `Récupération ${recup.score} % : séance technique ou volume modéré, garde de la marge.`)
  else ajouter('⚠️', `Récupération ${recup.score} % : privilégie repos, mobilité ou une séance très légère.`)

  const q: Partial<Journal> = qcm ?? {}

  if (q.malade) {
    plafonner(4)
    ajouter('🛑', "Tu te sens malade : repos complet. S'entraîner malade retarde la guérison et peut être risqué pour le cœur (surtout avec de la fièvre).")
  }

  const verres = q.alcool_verres ?? 0
  if (q.nuit_blanche) {
    plafonner(8)
    ajouter('🛑', "Nuit blanche : pas d'effort intense aujourd'hui. Coordination et force sont en baisse, le risque de blessure augmente (chutes en handstand notamment).")
  }
  if (verres >= 3) {
    plafonner(10)
    ajouter('⚠️', `${verres} verres hier : l'alcool fait chuter la VFC pendant 1 à 3 jours chez beaucoup de gens. Hydrate-toi et reste sur du léger.`)
  } else if (verres > 0) {
    ajouter('💡', "Un peu d'alcool hier : surveille ta VFC des prochains jours, l'outil apprendra ton profil.")
  }
  if (q.boisson_energisante && (verres > 0 || q.nuit_blanche))
    ajouter('⚠️', 'Alcool + boisson énergisante : un mélange qui fatigue le cœur et masque la fatigue. Évite tout effort intense tant que tu ne te sens pas parfaitement bien.')

  // Jeûne en cours ce matin (heures depuis le dernier repas), puis jeûne de la journée d'hier
  const jeune = q.jeune_heures ?? 0
  if (jeune >= 16) {
    plafonner(13)
    ajouter('⚠️', `En jeûne depuis ${jeune} h : pas d'effort long ou intense à jeun. Mange au moins 2 h avant une grosse séance.`)
  } else if ((q.jeune_hier ?? 0) >= 16) {
    ajouter('💡', `${q.jeune_hier} h de jeûne hier : recharge bien (protéines et glucides) avant de forcer aujourd'hui.`)
  }

  // Stress de la journée d'hier : il pèse sur la récupération comme une séance (et la montre ne le voit pas toujours)
  const stress = q.stress_hier ?? 0
  if (stress >= 5) {
    plafonner(13)
    ajouter('⚠️', "Journée de stress énorme hier : ton corps l'encaisse comme une grosse séance. Garde de la marge aujourd'hui, et soigne ta nuit.")
  } else if (stress >= 4) {
    ajouter('💡', "Grosse journée de stress hier : si la séance ne vient pas, allège sans culpabiliser. 10 min de marche ou de respiration aident à redescendre.")
  }

  const douleurs = new Set(listeDouleurs(q.douleurs))
  const intensite = q.douleur_intensite ?? 0
  if (douleurs.size && intensite > 0) {
    const zones = [...douleurs].sort().join(', ')
    if (intensite >= 7) {
      plafonner(8)
      ajouter('🛑', `Douleur forte (${intensite}/10 : ${zones}) : ne charge pas cette zone aujourd'hui. Si ça dure plus de quelques jours, consulte un médecin ou un kiné.`)
    } else if (intensite >= 4) {
      const cali = [...douleurs].filter((d) => ARTICULATIONS_CALI.has(d)).sort()
      if (cali.length) ajouter('⚠️', `Gêne aux ${cali.join(', ')} (${intensite}/10) : pas de planche ni de handstand en charge maximale. Fais de la mobilité et du travail léger.`)
      else ajouter('⚠️', `Gêne (${zones}, ${intensite}/10) : adapte ta séance pour ménager cette zone.`)
    }
    for (const zone of douleurs) {
      const jours = h.douleurs.slice(-4).filter((d) => d.includes(zone)).length
      if (jours >= 3) ajouter('🛑', `Douleur aux ${zone} signalée ${jours + 1} jours de suite : ce n'est plus de la simple courbature. Allège nettement et consulte si ça ne passe pas.`)
    }
  }

  if (q.energie != null && q.energie <= 2 && couleur === '🟢')
    ajouter('💡', "La montre dit « vert » mais tu te sens à plat : écoute ton ressenti, commence la séance et arrête-toi si ça ne vient pas.")
  if (q.moral != null && q.moral <= 2)
    ajouter('💡', 'Moral bas ce matin : une séance courte et agréable peut aider, mais ne te force pas sur les records.')

  const rpe = h.rpe.slice(-3).filter((r): r is number => !!r)
  if (rpe.length >= 2 && rpe.slice(-2).every((r) => r >= 8)) {
    plafonner(12)
    ajouter('⚠️', "Deux séances très dures d'affilée (effort ressenti ≥ 8/10) : place une séance légère ou technique aujourd'hui.")
  }

  let sous = 0
  for (let i = h.vfc.length - 1; i >= 0; i--) {
    if (h.vfc[i] == null || h.vfcRef[i] == null || h.vfc[i] >= h.vfcRef[i]) break
    sous++
  }
  if (sous >= 5) ajouter('⚠️', `Ta VFC est sous ton habitude depuis ${sous} jours : fatigue accumulée. Une semaine plus légère t'aiderait à repartir.`)

  const alerte = surcharge(h)
  const ratio = rapportCharge(h.charge)
  if (alerte) {
    plafonner(alerte.niveau === '🛑' ? 10 : 12)
    ajouter(alerte.niveau, alerte.texte)
  } else if (ratio != null) {
    const r = ratio.toFixed(1).replace('.', ',')
    if (ratio >= 1.5) {
      plafonner(12)
      ajouter('⚠️', `Charge de la semaine ${r}× plus élevée que ta moyenne du mois : tu montes trop vite. Allège quelques jours, tes tendons ont besoin de suivre.`)
    } else if (ratio >= 1.3) {
      ajouter('💡', `Charge de la semaine en hausse (${r}× ta moyenne du mois) : ok ponctuellement, mais pas plusieurs semaines de suite.`)
    } else if (ratio <= 0.6) {
      ajouter('💡', `Semaine bien plus légère que d'habitude (${r}×) : parfait pour récupérer, reprends ensuite progressivement.`)
    }
  }

  if (recup?.respiration != null && recup.respiration_reference != null) {
    const hausse = recup.respiration - recup.respiration_reference
    if (hausse >= 1.5) ajouter('⚠️', `Respiration de la nuit plus rapide que d'habitude (+${hausse.toFixed(1).replace('.', ',')}/min) : possible début de maladie ou grosse fatigue. Surveille comment tu te sens et reste léger.`)
  }

  if (h.spo2Min != null && h.spo2Min < 85)
    ajouter('💡', `Ton oxygène est descendu à ${Math.round(h.spo2Min)} % cette nuit. Si ça se répète souvent, parles-en à un médecin (ronflements, apnées...).`)

  if (h.sommeilMin != null && h.sommeilMin < 360) {
    plafonner(12)
    ajouter('⚠️', `Nuit courte (${Math.floor(h.sommeilMin / 60)}h${String(h.sommeilMin % 60).padStart(2, '0')}) : séance raccourcie, et une sieste de 20 min si possible.`)
  }

  if (!qcm) ajouter('💡', 'Remplis le QCM du jour pour des conseils plus précis.')

  const ordre: Record<Niveau, number> = { '🛑': 0, '⚠️': 1, '💡': 2, '✅': 3 }
  conseils.sort((a, b) => ordre[a.niveau] - ordre[b.niveau])
  return { effortMin, effortMax, conseils }
}
