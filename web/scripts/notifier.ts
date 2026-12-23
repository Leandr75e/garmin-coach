/**
 * Garmin Coach - le robot des notifications (lancé toutes les 30 min, voir .github/workflows/notifications.yml et api/tick.ts).
 * Il lit tes données, choisit LE message le plus utile du moment (scripts/messages.ts), et l'envoie à ton téléphone et à ta montre.
 *
 * Anti-spam : UN message par passage, un écart minimum entre deux messages, et 8 par jour au plus,
 * selon l'intensité choisie dans l'app. Chaque message n'est envoyé qu'une fois (mémorisé avec son heure
 * dans le tableau privé notif_envois).
 *
 * ⚠️ Le journal GitHub est public : on n'y écrit que des compteurs, jamais le contenu des messages.
 */
import postgres from 'postgres'
import webpush from 'web-push'
import type { Donnees } from '../src/lib/types'
import { candidats, choisir, journee, MESSAGE_TEST, ORDRE, type Intensite } from './messages'
import { cleSecrete, signer } from './signature'

const brut = process.env.GARMIN_COACH_DB_URL ?? ''
const url = brut.match(/postgres(?:ql)?(?:\+\w+)?:\/\/[^\s"']+/)?.[0]?.replace(/^postgresql\+\w+:/, 'postgresql:')
if (!url) { console.log('::error::Adresse de la base manquante'); process.exit(1) }
const test = process.env.NOTIF_TEST === 'true'
// Sur le PC uniquement : affiche les messages au lieu de les envoyer (NOTIF_SIMULATION=1, NOTIF_HEURE=21:00, NOTIF_TOUT=1 pour voir tous les candidats)
const simulation = !!process.env.NOTIF_SIMULATION && !process.env.GITHUB_ACTIONS

// Les entiers 64 bits (créés par pandas) reviennent en texte par défaut : on les convertit en nombres
const sql = postgres(url, { ssl: 'require', max: 1, types: { bigint: { to: 20, from: [20], serialize: (x: number) => String(x), parse: (x: string) => Number(x) } } })

const lire = async (table: string): Promise<any[]> => {
  try {
    const lignes: any[] = await sql.unsafe(`SELECT * FROM ${table}`)
    return [...lignes].sort((a, b) => String(a.jour ?? '').localeCompare(String(b.jour ?? '')))   // du plus ancien au plus récent, comme dans l'app
  } catch { return [] }
}
const coffre = async (nom: string) => {
  const [l] = await sql`SELECT contenu FROM coffre WHERE nom = ${nom}`
  return l ? Buffer.from(l.contenu).toString() : null
}
// Messages qui parlent des missions du jour : on y ajoute des boutons « ✓ » pour cocher sans ouvrir l'app
const AVEC_BOUTONS = new Set(['matinee', 'midi', 'aprem', 'missions', 'dernier'])

async function principal() {
  const [prive, publique] = [await coffre('vapid_prive'), await coffre('vapid_public')]
  if (!prive || !publique) { console.log('::error::Clés de notification absentes du coffre'); process.exit(1) }
  webpush.setVapidDetails('https://garmin-coach-sigma.vercel.app', publique, prive)

  const abonnes = simulation ? [{ id: 'simulation', prefs: { actif: true, intensite: process.env.NOTIF_INTENSITE } }] as any[]
    : (await lire('notif_abonnements')).map((a) => ({ ...a, prefs: JSON.parse(a.preferences || '{}') })).filter((a) => a.prefs.actif)
  if (!abonnes.length) { console.log('::notice::Aucun téléphone abonné'); return }
  // L'intensité la plus forte parmi tes téléphones (en pratique : la tienne)
  const intensite = abonnes.map((a) => (ORDRE.includes(a.prefs.intensite) ? a.prefs.intensite : 'normal') as Intensite)
    .sort((a, b) => ORDRE.indexOf(b) - ORDRE.indexOf(a))[0]

  const d: Donnees = {
    recup: await lire('recuperation'), effort: await lire('effort'), sommeil: await lire('sommeil'), corps: await lire('corps'),
    journal: await lire('journal'), progression: await lire('progression'), activites: await lire('activites'), seances: await lire('seances'),
    vie_objectifs: await lire('vie_objectifs'), vie_suivi: await lire('vie_suivi'), energie: await lire('energie'), activite_jour: await lire('activite_jour'), deblocages: await lire('deblocages'), forme: await lire('forme'), profil: await lire('profil'), chargeLe: new Date().toISOString(),
  }
  const maintenant = new Date()
  if (simulation && process.env.NOTIF_HEURE) { const [h, m] = process.env.NOTIF_HEURE.split(':'); maintenant.setHours(+h, +m) }

  // Historique des envois (4 derniers jours) : pour ne rien répéter et espacer les messages
  const envois: { cle: string; envoye_le: Date }[] = simulation ? [] : await sql`SELECT cle, envoye_le FROM notif_envois WHERE envoye_le > now() - interval '4 days'`
  const deja = (cle: string) => envois.some((e) => e.cle === cle)
  const duJour = envois.filter((e) => journee(new Date(e.envoye_le)) === journee(maintenant))
  const dernier = envois.reduce((m, e) => Math.max(m, new Date(e.envoye_le).getTime()), 0)

  const synchro = Number(await coffre('derniere_maj')) * 1000
  const c = candidats({ d, maintenant, deja, intensite, derniereSynchro: synchro || null })
  const { restantes, jour } = c
  const nbDuJour = duJour.length
  const choisi = test ? MESSAGE_TEST : choisir(c, {
    intensite, nbDuJour, minutesDepuis: dernier ? (maintenant.getTime() - dernier) / 60000 : Infinity,
    voulu: (type) => abonnes.some((ab) => ab.prefs[type] !== false),   // types coupés dans l'app : ignorés
  })
  const messages = c.messages

  if (simulation) {
    console.log(`Intensité ${intensite} · ${nbDuJour} envoi(s) aujourd'hui · candidats : ${messages.map((m) => m.cle || m.type).join(', ') || 'aucun'}`)
    for (const m of process.env.NOTIF_TOUT ? messages : choisi ? [choisi] : []) console.log(`[${m.type}] ${m.titre}\n    ${m.texte}`)
    if (choisi && AVEC_BOUTONS.has(choisi.cle.split('_')[0]) && restantes.length) console.log(`    boutons : ${restantes.slice(0, 2).map((m) => `[✓ ${m.emoji} ${m.titre}]`).join(' ')}`)
    return
  }
  if (!choisi) { console.log(`::notice::Rien à envoyer (${messages.length} en attente)`); return }

  // Boutons « ✓ » (Android : jusqu'à 2 ; iPhone n'affiche pas les boutons, toucher la notif ouvre l'app)
  let boutons: { action: string; title: string }[] = [], sigs: Record<string, string> = {}
  if (AVEC_BOUTONS.has(choisi.cle.split('_')[0]) && restantes.length) {
    const cle = await cleSecrete(sql, true)
    const court = (t: string) => (t.length > 22 ? `${t.slice(0, 21)}…` : t)
    const choix = restantes.slice(0, 2)
    boutons = choix.map((m) => ({ action: `m:${m.id}`, title: `✓ ${m.emoji} ${court(m.titre)}` }))
    sigs = Object.fromEntries(choix.map((m) => [m.id, signer(cle!, m.id, jour)]))
  }

  let envoyes = 0, retires = 0
  for (const ab of abonnes) {
    if (choisi.type !== 'test' && ab.prefs[choisi.type] === false) continue
    try {
      await webpush.sendNotification({ endpoint: ab.endpoint, keys: { p256dh: ab.p256dh, auth: ab.auth } },
        JSON.stringify({ titre: choisi.titre, texte: choisi.texte, onglet: choisi.onglet, tag: choisi.type, actions: boutons, jour, sigs }), { TTL: 3 * 3600 })
      envoyes++
    } catch (e: any) {
      if (e?.statusCode === 404 || e?.statusCode === 410) { await sql`DELETE FROM notif_abonnements WHERE id = ${ab.id}`; retires++ }
      else console.log(`::warning::Envoi refusé (code ${e?.statusCode ?? '?'})`)
    }
  }
  if (choisi.cle) await sql`INSERT INTO notif_envois (cle) VALUES (${choisi.cle}) ON CONFLICT (cle) DO NOTHING`
  // ⌚ Le même rappel sur la montre : l'appli Garmin Coach le récupère (toutes les 10 min) et fait vibrer ton poignet
  try {
    await sql`CREATE TABLE IF NOT EXISTS montre_rappels (id BIGSERIAL PRIMARY KEY, titre TEXT, texte TEXT, onglet TEXT, cree TIMESTAMPTZ DEFAULT now())`
    await sql`ALTER TABLE montre_rappels ENABLE ROW LEVEL SECURITY`
    await sql`REVOKE ALL ON montre_rappels FROM anon, authenticated`
    await sql`INSERT INTO montre_rappels (titre, texte, onglet) VALUES (${choisi.titre}, ${choisi.texte}, ${choisi.onglet})`
    await sql`DELETE FROM montre_rappels WHERE cree < now() - interval '3 days'`
  } catch { console.log('::warning::Rappel montre non enregistré') }
  console.log(`::notice::${envoyes} notification(s) envoyée(s) · ${Math.max(0, messages.length - 1)} autre(s) en attente${retires ? ` · ${retires} abonnement(s) expiré(s) retiré(s)` : ''}`)
}

principal().catch((e) => { console.log(`::error::Erreur (${e?.name ?? 'inconnue'})`); process.exitCode = 1 }).finally(() => sql.end())
