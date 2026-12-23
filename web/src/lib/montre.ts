/**
 * Ce que la montre affiche (cadran, appli Garmin Coach, glance), calculé côté serveur
 * avec EXACTEMENT les mêmes règles que l'app : anneaux, séance adaptée à ta forme, missions.
 * La montre reçoit un petit paquet JSON déjà prêt à dessiner (elle a peu de mémoire).
 *
 * ⚠️ Imports avec « .js » : ce fichier est aussi utilisé par le serveur Vercel (api/montre.ts),
 * qui en a besoin pour retrouver les fichiers. Vite et TypeScript comprennent très bien.
 */
import { analyseDuJour } from './jour.js'
import { besoinCetteNuit, effortMaintenant, effortParHeure, energieMaintenant } from './direct.js'
import { besoinSommeil } from './sommeil.js'
import { decaler, iso } from './dates.js'
import { adapter, HORAIRES, PLANNING, SEANCES } from './programme.js'
import { listeDouleurs } from './conseils.js'
import { faite, missionsDuJour, parMontre } from './vie.js'
import { maPierre, titrePierre } from './pierre.js'
import { ENDORMISSEMENT_MIN } from './reglages.js'
import type { Donnees, Progression, SerieFaite } from './types.js'

const COULEUR = { '🟢': 'v', '🟡': 'j', '🔴': 'r' } as const
const JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi']

/** Les polices de la montre n'ont ni emojis ni flèches : on garde du texte simple (accents compris) */
export function texteMontre(t: string | null | undefined, max = 200): string {
  const x = (t ?? '')
    .replace(/→/g, '>').replace(/[·•]/g, '-').replace(/[–—]/g, '-').replace(/[’‘]/g, "'").replace(/[“”«»]/g, '"')
    .replace(/…/g, '...').replace(/×/g, 'x').replace(/œ/g, 'oe').replace(/Œ/g, 'OE')
    .replace(/[^ -ÿ]/g, '')            // emojis et symboles : retirés
    .replace(/\s+/g, ' ').trim()
  return x.length > max ? `${x.slice(0, max - 1).trimEnd()}...` : x
}

const minutesDe = (h: string | null | undefined) => (h ? +h.slice(11, 13) * 60 + +h.slice(14, 16) : null)
const horaireEnMin = (h: string | undefined) => { const m = h?.match(/(\d+)h(\d*)/); return m ? +m[1] * 60 + +(m[2] || 0) : null }

/** Le plan du jour (A ou B) et la séance adaptée, comme l'onglet Séances */
export function seanceDuJour(d: Donnees, jour: string) {
  const a = analyseDuJour(d, jour)
  const jsem = new Date(jour + 'T12:00').getDay()
  const runNocturne = d.activites.some((x) => x.type === 'running' &&
    ((x.jour === decaler(jour, -1) && x.debut.slice(11, 13) >= '20') || (x.jour === jour && x.debut.slice(11, 13) < '07')))
  const plan: 'A' | 'B' = jsem === 0 && (a.qcm?.nuit_blanche || (a.qcm?.alcool_verres ?? 0) > 0 || runNocturne) ? 'B' : 'A'
  const cle = PLANNING[plan][jsem]
  const douleurCali = (a.qcm?.douleur_intensite ?? 0) >= 4 && listeDouleurs(a.qcm?.douleurs).some((z) => ['poignets', 'coudes', 'épaules'].includes(z))
  const adaptation = cle ? adapter(SEANCES[cle], { couleur: a.recup?.couleur ?? null, effortMax: a.effortMax, douleurCali, planBDimanche: plan === 'B' && jsem === 0 }) : null
  return { a, jsem, plan, cle, adaptation }
}

/** Meilleur résultat jamais noté dans le carnet pour un exercice */
const record = (d: Donnees, nom: string) => {
  const l = d.progression.filter((p) => p.exercice === nom).map((p) => p.valeur)
  return l.length ? Math.max(...l) : null
}

/** Les anneaux et le petit résumé (cadran, glance, rappels) */
export function resume(d: Donnees, maintenant = new Date()) {
  const jour = iso(maintenant)
  const { a, jsem, cle, adaptation } = seanceDuJour(d, jour)
  const nuit = a.nuit
  const base = besoinSommeil(d)
  const sommeil = nuit?.duree_totale_min != null ? Math.round(Math.min(100, (nuit.duree_totale_min / base.minutes) * 100)) : null
  const effort = effortMaintenant(d, maintenant)
  const energie = energieMaintenant(d, maintenant)
  const besoin = besoinCetteNuit(d, effort.valeur)
  const pierre = maPierre(d, jour)
  // Heure de coucher conseillée : ton lever moyen (7 dernières nuits) − sommeil nécessaire − endormissement
  const levers = d.sommeil.filter((s) => s.jour > decaler(jour, -7) && s.jour <= jour).map((s) => minutesDe(s.lever)).filter((m): m is number => m != null)
  const coucher = levers.length ? (((Math.round((levers.reduce((x, y) => x + y, 0) / levers.length - besoin.total - ENDORMISSEMENT_MIN) / 5) * 5) % 1440) + 1440) % 1440 : null
  const missions = missionsDuJour(jour, d)
  const seanceFaite = d.seances.some((s) => s.jour === jour) || d.activites.some((x) => x.jour === jour && x.type === 'strength_training')
  return {
    jour,
    recup: a.recup?.score ?? null,
    couleur: a.recup ? COULEUR[a.recup.couleur] : null,
    sommeil,
    sommeilMin: nuit?.duree_totale_min ?? null,
    besoinMin: besoin.total,
    effort: Math.round(effort.valeur * 10) / 10,
    effortMin: a.effortMin,
    effortMax: a.effortMax,
    // Pour faire monter l'effort en direct pendant une séance : les points déjà faits, et ceux gagnés par heure sans sport
    effortPoints: Math.round(effort.points),
    effortRythme: Math.round(effortParHeure(d) * 10) / 10,
    pierre: pierre.stade,
    pierreNom: titrePierre(pierre),
    energie: energie?.valeur ?? null,
    coucher,
    missions: missions.length,
    missionsFaites: missions.filter((m) => faite(d, m, jour)).length,
    seance: adaptation ? texteMontre(adaptation.seance.nom.split(' · ')[0]) : null,
    horaire: cle ? HORAIRES[jsem] || null : null,
    debutSeance: cle ? horaireEnMin(HORAIRES[jsem]) : null,
    seanceFaite,
    qcm: !!a.qcm,
  }
}

/** Tout ce dont l'appli montre a besoin (séance détaillée, missions, QCM) */
export function paquetComplet(d: Donnees, maintenant = new Date()) {
  const r = resume(d, maintenant)
  const jour = r.jour
  const { a, plan, cle, adaptation } = seanceDuJour(d, jour)

  // La séance adaptée, exercice par exercice (avec ton record pour chaque exercice suivi au carnet)
  let seance = null
  if (adaptation) {
    const s = adaptation.seance
    seance = {
      cle: s.cle, nom: texteMontre(s.nom.split(' · ')[0]), sousTitre: texteMontre(s.nom.split(' · ')[1] ?? ''),
      niveau: adaptation.niveau, raison: texteMontre(adaptation.raisons[0] ?? '', 60), plan, duree: s.duree,
      prevue: cle && cle !== s.cle ? texteMontre(SEANCES[cle].nom.split(' · ')[0]) : null,
      exos: s.exercices.map((e) => ({
        id: e.id, nom: texteMontre(e.nom, 48), series: e.series, min: e.cible[0], max: e.cible[1], unite: e.unite,
        repos: e.repos, bras: !!e.parBras, conseil: texteMontre(e.consigne.split(/(?<=[.!?])\s/)[0], 110),
        record: e.carnet && !e.parBras ? record(d, e.carnet) : null,
        recordG: e.carnet && e.parBras ? record(d, `${e.carnet} bras gauche`) : null,
        recordD: e.carnet && e.parBras ? record(d, `${e.carnet} bras droit`) : null,
      })),
    }
  }

  // Jour de repos : la prochaine séance
  let prochaine = null
  if (!adaptation) {
    for (let k = 1; k <= 7; k++) {
      const j = decaler(jour, k), js = new Date(j + 'T12:00').getDay(), c = PLANNING.A[js]
      if (c) { prochaine = { jour: k === 1 ? 'demain' : JOURS[js], nom: texteMontre(SEANCES[c].nom.split(' · ')[0]), horaire: HORAIRES[js] || null }; break }
    }
  }

  const missions = missionsDuJour(jour, d).map((m) => ({
    id: m.id, titre: texteMontre(m.titre, 60), categorie: m.categorie, auto: !!m.auto || parMontre(d, m, jour),
    fait: faite(d, m, jour) === true,
  }))

  // Série de jours avec le QCM rempli, et la séance d'hier (pour pré-remplir le QCM)
  const joursQcm = new Set(d.journal.map((q) => q.jour))
  let serie = 0
  for (let j = joursQcm.has(jour) ? jour : decaler(jour, -1); joursQcm.has(j); j = decaler(j, -1)) serie++
  const hier = decaler(jour, -1)
  const seanceHier = d.seances.filter((s) => s.jour === hier).at(-1)
  const activiteHier = d.activites.find((x) => x.jour === hier && ['strength_training', 'running', 'soccer', 'indoor_cardio'].includes(x.type))
  return {
    ...r, seance, prochaine, missions, serie,
    qcmHier: seanceHier || activiteHier ? {
      type: seanceHier ? (seanceHier.cle.startsWith('planche') ? 'planche' : seanceHier.cle.startsWith('oah') ? 'OAHS / handstand' : 'autre')
        : activiteHier!.type === 'running' ? 'course' : activiteHier!.type === 'soccer' ? 'foot' : 'mixte cali',
      rpe: seanceHier?.rpe ?? 6,
    } : null,
    qcmValeurs: a.qcm ? { energie: a.qcm.energie, moral: a.qcm.moral } : null,
  }
}

// --- Ce que la montre envoie

/** Une série faite au poignet */
export interface SerieMontre { exo: string; serie: number; bras: 'gauche' | 'droit' | null; valeur: number }

const secondes = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(0, Math.min(6 * 3600, Math.round(x))) : 0)
const minSec = (s: number) => (s < 60 ? `${s} s` : `${Math.round(s / 60)} min`)

/**
 * Séance chronométrée au poignet (actif / repos) : c'est la séance prévue ce jour-là si elle n'est pas déjà faite,
 * sinon une séance libre. Chaque période active compte comme une série (unité « actif » : ce n'est pas un maintien,
 * donc elle ne gonfle ni ton carnet ni ton temps sous tension).
 */
export function seanceChrono(d: Donnees, c: { debut: number; dureeMin: number; blocs: unknown[]; repos?: unknown }, id: string) {
  const debut = new Date(c.debut * 1000), jour = iso(debut)
  const { plan, adaptation } = seanceDuJour(d, jour)
  const prevue = adaptation && !d.seances.some((s) => s.jour === jour) ? adaptation.seance : null
  const blocs = c.blocs.slice(0, 200).map(secondes).filter((x) => x > 0)
  const details: SerieFaite[] = blocs.map((valeur, i) => ({ exo: 'chrono', nom: 'Série', serie: i + 1, bras: null, valeur, unite: 'actif' }))
  return {
    id, jour, cle: prevue?.cle ?? 'libre', nom: prevue?.nom ?? 'Séance libre', plan: prevue ? plan : 'A', debut: debut.toISOString(),
    duree_min: Math.max(1, Math.min(300, Math.round(c.dureeMin) || 1)), rpe: null,
    note: `${minSec(blocs.reduce((a, b) => a + b, 0))} actif · ${minSec(secondes(c.repos))} repos · sur la montre`, details: JSON.stringify(details),
  }
}

/** Transforme la séance faite sur la montre en lignes pour la base (séance + carnet), comme le récap de l'app
 *  (ancienne version de l'appli montre, exercice par exercice : gardée tant qu'elle peut être installée) */
export function seanceDepuisMontre(d: Donnees, c: { cle: string; plan?: string; debut: number; dureeMin: number; rpe: number | null; series: SerieMontre[] }, id: string) {
  const s = SEANCES[c.cle]
  if (!s) throw new Error('séance inconnue')
  const debut = new Date(c.debut * 1000)
  const jour = iso(debut)
  const resultats: SerieFaite[] = c.series
    .filter((x) => s.exercices.some((e) => e.id === x.exo) && Number.isFinite(x.valeur) && x.valeur >= 0 && x.valeur < 10000)
    .map((x) => {
      const e = s.exercices.find((y) => y.id === x.exo)!
      return { exo: e.id, nom: e.nom, serie: Math.max(1, Math.round(x.serie)), bras: x.bras === 'gauche' || x.bras === 'droit' ? x.bras : null, valeur: x.valeur, unite: e.unite }
    })
  const carnet: Progression[] = []
  const records: { exercice: string; valeur: number; ancien: number }[] = []
  for (const e of s.exercices.filter((x) => x.carnet)) {
    for (const bras of e.parBras ? (['gauche', 'droit'] as const) : [null]) {
      const l = resultats.filter((r) => r.exo === e.id && r.bras === bras).map((r) => r.valeur)
      if (!l.length || Math.max(...l) <= 0) continue
      const nom = bras ? `${e.carnet} bras ${bras}` : e.carnet!
      const meilleur = Math.max(...l), ancien = record(d, nom)
      carnet.push({ jour, exercice: nom, valeur: meilleur, unite: e.unite === 's' ? 's' : 'reps', note: 'auto (montre)' })
      if (ancien != null && meilleur > ancien) records.push({ exercice: nom, valeur: meilleur, ancien })
    }
  }
  const seance = {
    id, jour, cle: s.cle, nom: s.nom, plan: c.plan === 'B' ? 'B' : 'A', debut: debut.toISOString(),
    duree_min: Math.max(1, Math.min(300, Math.round(c.dureeMin))), rpe: c.rpe != null ? Math.max(1, Math.min(10, Math.round(c.rpe))) : null,
    note: 'faite sur la montre', details: JSON.stringify(resultats),
  }
  return { seance, carnet, records }
}

/** Les réponses du mini-QCM de la montre, ajoutées au QCM du jour (sans écraser ce qui est déjà rempli ailleurs) */
export const ZONES_MONTRE = ['poignets', 'coudes', 'épaules', 'dos', 'jambes', 'autre']
export function qcmDepuisMontre(d: Donnees, jour: string, r: { energie?: number; moral?: number; douleur?: string | null; intensite?: number; alcool?: number; rpe?: number | null }) {
  const existant = d.journal.find((q) => q.jour === jour)
  const borne = (x: unknown, min: number, max: number, defaut: number | null) => (typeof x === 'number' && Number.isFinite(x) ? Math.max(min, Math.min(max, Math.round(x))) : defaut)
  const seanceHier = d.seances.filter((s) => s.jour === decaler(jour, -1)).at(-1)
  const zone = r.douleur && ZONES_MONTRE.includes(r.douleur) ? r.douleur : null
  return {
    jour,
    energie: borne(r.energie, 1, 5, existant?.energie ?? 3),
    moral: borne(r.moral, 1, 5, existant?.moral ?? 3),
    douleurs: r.douleur === undefined ? existant?.douleurs ?? '' : zone ?? '',
    douleur_intensite: r.douleur === undefined ? existant?.douleur_intensite ?? 0 : zone ? borne(r.intensite, 1, 10, 3) : 0,
    seance_hier: existant?.seance_hier ?? (r.rpe != null ? (seanceHier ? (seanceHier.cle.startsWith('planche') ? 'planche' : seanceHier.cle.startsWith('oah') ? 'OAHS / handstand' : 'autre') : 'mixte cali') : 'aucune'),
    rpe_hier: r.rpe != null ? borne(r.rpe, 1, 10, null) : existant?.rpe_hier ?? null,
    alcool_verres: borne(r.alcool, 0, 20, existant?.alcool_verres ?? 0),
    boisson_energisante: existant?.boisson_energisante ?? 0, nuit_blanche: existant?.nuit_blanche ?? 0,
    cafeine_tard: existant?.cafeine_tard ?? 0, ecran_tard: existant?.ecran_tard ?? 0, repas_tard: existant?.repas_tard ?? 0,
    jeune_heures: existant?.jeune_heures ?? 0, malade: existant?.malade ?? 0, note: existant?.note ?? 'rempli sur la montre',
  }
}

/** Écran de la montre à ouvrir pour un rappel (à partir de l'onglet visé par la notification) */
export const ecranDuRappel = (onglet: string) => (onglet === 'qcm' ? 'qcm' : onglet === 'seances' ? 'seance' : onglet === 'vie' ? 'missions' : 'accueil')
