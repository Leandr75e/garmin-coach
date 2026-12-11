import { supabase, MODE_DEMO } from './supabase'
import { aujourdhui, decaler } from './dates'
import type { Donnees, Journal, ObjectifVie, Progression, SeanceFaite, SuiviVie } from './types'
import { apresRecalage } from './recalage'

const CACHE = 'garmin-coach-donnees'

/** Dernières données connues (pour afficher l'app instantanément, même sans réseau) */
export function donneesEnCache(): Donnees | null {
  try {
    const t = localStorage.getItem(CACHE)
    return t ? completer(JSON.parse(t)) : null
  } catch {
    return null
  }
}

/** Ajoute les listes manquantes (une copie gardée par une ancienne version de l'app peut ne pas les avoir) */
const LISTES = ['recup', 'effort', 'sommeil', 'corps', 'journal', 'progression', 'activites', 'seances', 'vie_objectifs', 'vie_suivi', 'energie', 'activite_jour', 'deblocages', 'forme', 'profil'] as const
export function completer(d: Partial<Donnees>): Donnees {
  const x = { ...d } as Donnees
  for (const cle of LISTES) if (!Array.isArray(x[cle])) (x as any)[cle] = []
  x.progression = apresRecalage(x.progression)   // le carnet repart de ton dernier recalage
  return x
}

/** Efface la copie gardée sur le téléphone (bouton « Réparer ») */
export function viderCache() {
  try { localStorage.removeItem(CACHE) } catch { /* rien */ }
}

export async function chargerDonnees(): Promise<Donnees> {
  let d: Donnees
  if (MODE_DEMO) {
    d = completer({ ...(await (await fetch('/demo.json')).json()), chargeLe: new Date().toISOString() })
    d.seances = [...d.seances, ...seancesEnAttente()]
  } else {
    const debut = decaler(aujourdhui(), -120)
    const lire = async (table: string, colonnes = '*', depuis = true) => {
      let q = supabase!.from(table).select(colonnes).order('jour')
      if (depuis) q = q.gte('jour', debut)
      const { data, error } = await q
      if (error) throw new Error(`${table} : ${error.message}`)
      return data as any[]
    }
    const [recup, effort, sommeil, corps, journal, progression, activites, seances, vie_objectifs, vie_suivi, energie, activite_jour, deblocages, forme, profil] = await Promise.all([
      lire('recuperation'),
      lire('effort', '*'),
      lire('sommeil'),
      lire('corps'),
      lire('journal', '*', false),
      lire('progression', '*', false),
      lire('activites', 'id,jour,debut,type,nom,duree_min,distance_km,fc_moy,fc_max,calories'),
      lire('seances', '*', false).catch(() => []),
      supabase!.from('vie_objectifs').select('*').order('ordre').then(({ data }) => data ?? []),
      lire('vie_suivi', '*', false).catch(() => []),
      lire('energie', 'jour,bb_actuel,bb_heure,bb_charge,bb_drain').catch(() => []),
      lire('activite_jour', 'jour,pas,distance_km,minutes_moderees,minutes_intenses,calories_actives').catch(() => []),
      supabase!.from('deblocages').select('id,jour').then(({ data }) => data ?? [], () => []),
      lire('forme', 'jour,vo2max').catch(() => []),
      supabase!.from('profil').select('cle,valeur').then(({ data }) => data ?? [], () => []),
    ])
    // Ce qui a été fait hors ligne (séances, carnet) part maintenant, et reste affiché en attendant
    await envoyerSeancesEnAttente()
    await envoyerCarnetEnAttente()
    const attente = seancesEnAttente()
    const carnet = carnetEnAttente()
    const progressionAvecAttente = [...progression.filter((p: Progression) => !carnet.some((c) => cleCarnet(c) === cleCarnet(p))), ...carnet]
    d = { recup, effort, sommeil, corps, journal, progression: apresRecalage(progressionAvecAttente), activites, vie_objectifs: vie_objectifs as ObjectifVie[], vie_suivi, energie, activite_jour, deblocages, forme, profil,
      seances: [...seances.filter((s) => !attente.some((a) => a.id === s.id)), ...attente], chargeLe: new Date().toISOString() }
  }
  try {
    localStorage.setItem(CACHE, JSON.stringify(d))
  } catch { /* stockage plein ou indisponible : pas grave */ }
  return d
}

export async function enregistrerJournal(ligne: Journal) {
  if (MODE_DEMO) return
  let { error } = await supabase!.from('journal').upsert(ligne, { onConflict: 'jour' })
  // Les colonnes « stress_hier » et « jeune_hier » sont créées en ligne par la synchro suivante :
  // en attendant, on enregistre le reste du QCM plutôt que d'échouer
  if (error && /stress_hier|jeune_hier/.test(error.message)) {
    const { stress_hier: _s, jeune_hier: _j, ...sansNouveautes } = ligne
    ;({ error } = await supabase!.from('journal').upsert(sansNouveautes, { onConflict: 'jour' }))
  }
  if (error) throw new Error(error.message)
}

// --- Carnet : pareil que les séances, un résultat noté sans réseau attend sur le téléphone
const ATTENTE_CARNET = 'garmin-coach-carnet-en-attente'
const cleCarnet = (p: Progression) => `${p.jour}|${p.exercice}`
export function carnetEnAttente(): Progression[] {
  try { return JSON.parse(localStorage.getItem(ATTENTE_CARNET) || '[]') } catch { return [] }
}
const ecrireCarnet = (l: Progression[]) => { try { localStorage.setItem(ATTENTE_CARNET, JSON.stringify(l)) } catch { /* plein */ } }

async function envoyerCarnetEnAttente() {
  if (MODE_DEMO) return
  const reste: Progression[] = []
  for (const p of carnetEnAttente()) {
    try {
      const { error } = await supabase!.from('progression').upsert(p, { onConflict: 'jour,exercice' })
      if (error) reste.push(p)
    } catch { reste.push(p) }
  }
  ecrireCarnet(reste)
}

/** Enregistre un résultat. Renvoie true s'il est en ligne, false s'il attend le réseau (jamais perdu). */
export async function enregistrerProgression(ligne: Progression): Promise<boolean> {
  // On garde le meilleur du jour si une version attend déjà
  const autres = carnetEnAttente().filter((x) => cleCarnet(x) !== cleCarnet(ligne))
  const deja = carnetEnAttente().find((x) => cleCarnet(x) === cleCarnet(ligne))
  ecrireCarnet([...autres, deja && deja.valeur > ligne.valeur ? deja : ligne])
  if (MODE_DEMO) { ecrireCarnet(autres); return true }
  await envoyerCarnetEnAttente()
  return !carnetEnAttente().some((x) => cleCarnet(x) === cleCarnet(ligne))
}

/** Au retour du réseau : tout ce qui attend part (séances et carnet) */
export async function envoyerToutEnAttente() {
  try { await envoyerSeancesEnAttente() } catch { /* toujours pas de réseau */ }
  try { await envoyerCarnetEnAttente() } catch { /* idem */ }
  return seancesEnAttente().length + carnetEnAttente().length
}

// --- Séances : si pas de réseau à la salle, on les garde sur le téléphone et on les envoie plus tard
const ATTENTE = 'garmin-coach-seances-en-attente'
export function seancesEnAttente(): SeanceFaite[] {
  try { return JSON.parse(localStorage.getItem(ATTENTE) || '[]') } catch { return [] }
}
const ecrireAttente = (l: SeanceFaite[]) => { try { localStorage.setItem(ATTENTE, JSON.stringify(l)) } catch { /* plein */ } }

async function envoyerSeancesEnAttente() {
  if (MODE_DEMO) return
  const reste: SeanceFaite[] = []
  for (const s of seancesEnAttente()) {
    const { error } = await supabase!.from('seances').upsert(s, { onConflict: 'id' })
    if (error) reste.push(s)
  }
  ecrireAttente(reste)
}

/** Enregistre une séance. Renvoie true si elle est déjà en ligne, false si elle attend le réseau. */
export async function enregistrerSeance(s: SeanceFaite): Promise<boolean> {
  ecrireAttente([...seancesEnAttente().filter((x) => x.id !== s.id), s])
  if (MODE_DEMO) return false
  try {
    await envoyerSeancesEnAttente()
  } catch { /* pas de réseau : elle partira plus tard */ }
  return !seancesEnAttente().some((x) => x.id === s.id)
}

// --- Dates des badges et trophées : gardées en ligne (pour ne rien perdre en changeant de téléphone)
export async function enregistrerDeblocages(lignes: { id: string; jour: string }[]) {
  if (MODE_DEMO || !lignes.length) return
  for (let i = 0; i < lignes.length; i += 200) {
    const { error } = await supabase!.from('deblocages').upsert(lignes.slice(i, i + 200), { onConflict: 'id' })
    if (error) throw new Error(error.message)
  }
}

// --- Objectifs de vie
export async function enregistrerObjectifVie(o: ObjectifVie) {
  if (MODE_DEMO) return
  const { error } = await supabase!.from('vie_objectifs').upsert(o, { onConflict: 'id' })
  if (error) throw new Error(error.message)
}
export async function enregistrerSuiviVie(s: SuiviVie) {
  if (MODE_DEMO) return
  const { error } = await supabase!.from('vie_suivi').upsert(s, { onConflict: 'id' })
  if (error) throw new Error(error.message)
}
