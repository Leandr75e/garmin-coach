import { supabase, MODE_DEMO } from './supabase'
import { aujourdhui, decaler } from './dates'
import type { Donnees, Journal, ObjectifVie, Progression, SeanceFaite, SuiviVie } from './types'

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
const LISTES = ['recup', 'effort', 'sommeil', 'corps', 'journal', 'progression', 'activites', 'seances', 'vie_objectifs', 'vie_suivi', 'energie'] as const
export function completer(d: Partial<Donnees>): Donnees {
  const x = { ...d } as Donnees
  for (const cle of LISTES) if (!Array.isArray(x[cle])) (x as any)[cle] = []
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
    const [recup, effort, sommeil, corps, journal, progression, activites, seances, vie_objectifs, vie_suivi, energie] = await Promise.all([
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
    ])
    // Les séances faites hors ligne partent maintenant (et restent affichées en attendant)
    await envoyerSeancesEnAttente()
    const attente = seancesEnAttente()
    d = { recup, effort, sommeil, corps, journal, progression, activites, vie_objectifs: vie_objectifs as ObjectifVie[], vie_suivi, energie,
      seances: [...seances.filter((s) => !attente.some((a) => a.id === s.id)), ...attente], chargeLe: new Date().toISOString() }
  }
  try {
    localStorage.setItem(CACHE, JSON.stringify(d))
  } catch { /* stockage plein ou indisponible : pas grave */ }
  return d
}

export async function enregistrerJournal(ligne: Journal) {
  if (MODE_DEMO) return
  const { error } = await supabase!.from('journal').upsert(ligne, { onConflict: 'jour' })
  if (error) throw new Error(error.message)
}

export async function enregistrerProgression(ligne: Progression) {
  if (MODE_DEMO) return
  const { error } = await supabase!.from('progression').upsert(ligne, { onConflict: 'jour,exercice' })
  if (error) throw new Error(error.message)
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
