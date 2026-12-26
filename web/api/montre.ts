/**
 * Garmin Coach sur la montre : le pont entre ta Vivoactive (appli + cadran) et ta base.
 *
 *  Montre → serveur (en-tête « X-Montre: <jeton> », le jeton est créé par la montre elle-même) :
 *   GET  ?quoi=fond   petit résumé (anneaux, coucher, missions, dernier rappel) pour le cadran, le glance et les rappels
 *   GET  ?quoi=tout   tout pour l'appli (séance adaptée détaillée, missions, QCM)
 *   POST { action: 'mission' | 'qcm' | 'seance', ... }   ce que tu fais au poignet
 *   Montre pas encore associée : elle envoie aussi « X-Code » (le code affiché à l'écran) et attend.
 *
 *  App téléphone → serveur (ta connexion Supabase, en-tête Authorization) :
 *   POST { action: 'appairer', code }   associe la montre qui affiche ce code
 *   POST { action: 'montres' }          liste des montres associées
 *   POST { action: 'retirer', id }      dissocie une montre
 *
 * Sécurité : seule l'empreinte (SHA-256) des jetons est gardée. Une montre n'est acceptée que si TU
 * as tapé son code dans l'app, connecté, dans les 15 minutes. Tableaux privés (RLS, aucun accès public).
 * Besoin sur Vercel : GARMIN_COACH_DB_URL (la même adresse que le secret GitHub SUPABASE_DB_URL).
 */
import { createHash } from 'node:crypto'
import postgres from 'postgres'
import { ecranDuRappel, paquetComplet, qcmDepuisMontre, resume, seanceChrono, seanceDepuisMontre, texteMontre, type SerieMontre } from '../src/lib/montre.js'
import { missionCochable } from '../src/lib/vie.js'
import { decaler, iso } from '../src/lib/dates.js'
import type { Donnees } from '../src/lib/types.js'
import { apresRecalage } from '../src/lib/recalage.js'

// Le serveur est à l'heure UTC : tout se calcule à l'heure de Paris (comme sur ton téléphone)
process.env.TZ = 'Europe/Paris'

const json = (corps: unknown, status = 200) =>
  new Response(JSON.stringify(corps), { status, headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } })
const empreinte = (t: string) => createHash('sha256').update(t).digest('hex')
const JETON = /^[0-9a-f]{32,64}$/
const CODE = /^[ACDEFGHJKLMNPQRTUVWXY34679]{6}$/

function connexion() {
  const brut = process.env.GARMIN_COACH_DB_URL ?? ''
  const url = brut.match(/postgres(?:ql)?(?:\+\w+)?:\/\/[^\s"']+/)?.[0]?.replace(/^postgresql\+\w+:/, 'postgresql:')
  if (!url) return null
  // prepare: false → marche aussi avec le « transaction pooler » de Supabase ; bigint → nombres
  return postgres(url, { ssl: 'require', max: 1, prepare: false, idle_timeout: 5, connect_timeout: 10,
    types: { bigint: { to: 20, from: [20], serialize: (x: number) => String(x), parse: (x: string) => Number(x) } } })
}
type Sql = NonNullable<ReturnType<typeof connexion>>

let pret = false
/** Les tableaux privés de la montre (créés une fois, verrouillés : aucun accès depuis l'API publique) */
async function preparer(sql: Sql) {
  if (pret) return
  await sql`CREATE TABLE IF NOT EXISTS montre_jetons (empreinte TEXT PRIMARY KEY, nom TEXT, cree TIMESTAMPTZ DEFAULT now(), vu TIMESTAMPTZ)`
  await sql`CREATE TABLE IF NOT EXISTS montre_demandes (code TEXT PRIMARY KEY, empreinte TEXT NOT NULL, nom TEXT, cree TIMESTAMPTZ DEFAULT now())`
  await sql`ALTER TABLE montre_jetons ADD COLUMN IF NOT EXISTS rappel_vu BIGINT`
  await sql`CREATE TABLE IF NOT EXISTS montre_rappels (id BIGSERIAL PRIMARY KEY, titre TEXT, texte TEXT, onglet TEXT, cree TIMESTAMPTZ DEFAULT now())`
  for (const t of ['montre_jetons', 'montre_demandes', 'montre_rappels']) {
    await sql.unsafe(`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY`)
    await sql.unsafe(`REVOKE ALL ON ${t} FROM anon, authenticated`)
  }
  pret = true
}

/** Tes données (120 derniers jours ; tout le carnet pour les records) */
async function charger(sql: Sql): Promise<Donnees> {
  const debut = decaler(iso(new Date()), -120)
  const lire = async (table: string, depuis = true): Promise<any[]> => {
    try { return depuis ? await sql.unsafe(`SELECT * FROM ${table} WHERE jour >= $1 ORDER BY jour`, [debut]) : await sql.unsafe(`SELECT * FROM ${table} ORDER BY jour`) }
    catch { return [] }
  }
  const [recup, effort, sommeil, corps, journal, progression, activites, seances, vie_suivi, energie, activite_jour, forme, vie_objectifs] = await Promise.all([
    lire('recuperation'), lire('effort'), lire('sommeil'), lire('corps'), lire('journal'), lire('progression', false),
    lire('activites'), lire('seances'), lire('vie_suivi'), lire('energie'), lire('activite_jour'), lire('forme'),
    sql`SELECT * FROM vie_objectifs ORDER BY ordre`.then((l) => l as any[], () => []),   // tes objectifs comptent dans ta pierre
  ])
  return { recup, effort, sommeil, corps, journal, progression: apresRecalage(progression), activites, seances, vie_objectifs, vie_suivi, energie, activite_jour, forme, deblocages: [], chargeLe: new Date().toISOString() }
}

/** Le dernier rappel (notification) envoyé il y a moins de 90 min */
async function dernierRappel(sql: Sql) {
  const [r] = await sql`SELECT id, titre, texte, onglet, extract(epoch FROM now() - cree)::int AS age FROM montre_rappels
                        WHERE cree > now() - interval '90 minutes' ORDER BY id DESC LIMIT 1`
  return r ? { id: Number(r.id), titre: texteMontre(r.titre, 60), texte: texteMontre(r.texte, 160), ecran: ecranDuRappel(r.onglet ?? ''), ageMin: Math.floor(Number(r.age) / 60) } : null
}

/** La montre qui appelle : connue (jeton associé) ou en attente d'association */
async function montre(sql: Sql, request: Request): Promise<{ ok: true; empreinte: string } | { ok: false; reponse: Response }> {
  const jeton = (request.headers.get('x-montre') ?? '').toLowerCase()
  if (!JETON.test(jeton)) return { ok: false, reponse: json({ erreur: 'Montre non associée' }, 401) }
  const e = empreinte(jeton)
  const [connue] = await sql`UPDATE montre_jetons SET vu = now() WHERE empreinte = ${e} RETURNING empreinte`
  if (connue) return { ok: true, empreinte: e }
  // Pas encore associée : on (re)note sa demande avec le code qu'elle affiche
  const code = (request.headers.get('x-code') ?? '').toUpperCase()
  if (!CODE.test(code)) return { ok: false, reponse: json({ erreur: 'Montre non associée' }, 401) }
  await sql`DELETE FROM montre_demandes WHERE cree < now() - interval '15 minutes'`
  const [{ n }] = await sql`SELECT count(*)::int AS n FROM montre_demandes`
  if (n >= 30) return { ok: false, reponse: json({ erreur: 'Trop de demandes, réessaie plus tard' }, 429) }
  const nom = request.headers.get('x-appli') === 'cadran' ? 'Cadran' : 'Appli'
  const [l] = await sql`INSERT INTO montre_demandes (code, empreinte, nom) VALUES (${code}, ${e}, ${nom})
                        ON CONFLICT (code) DO UPDATE SET cree = now() WHERE montre_demandes.empreinte = ${e} RETURNING code`
  // Code déjà pris par une autre montre (très improbable) : elle en tirera un autre
  return { ok: false, reponse: json({ appairage: l ? 'attente' : 'nouveau-code', code }, 200) }
}

/** L'app téléphone : vérifie que c'est bien TON compte */
async function proprietaire(sql: Sql, request: Request): Promise<boolean> {
  const jeton = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  const url = process.env.VITE_SUPABASE_URL, cle = process.env.VITE_SUPABASE_KEY
  if (!jeton || !url || !cle) return false
  const r = await fetch(`${url}/auth/v1/user`, { headers: { apikey: cle, Authorization: `Bearer ${jeton}` } })
  if (!r.ok) return false
  const id = ((await r.json()) as { id?: string }).id
  const [p] = await sql`SELECT contenu FROM coffre WHERE nom = 'proprietaire'`.catch(() => [])
  return !p || Buffer.from(p.contenu).toString().trim() === id
}

async function traiter(request: Request) {
  process.env.TZ = 'Europe/Paris'
  const sql = connexion()
  if (!sql) return json({ erreur: 'GARMIN_COACH_DB_URL manquant sur Vercel' }, 500)
  try {
    await preparer(sql)

    // --- L'app téléphone (association des montres)
    if (request.method === 'POST' && request.headers.get('authorization')) {
      if (!(await proprietaire(sql, request))) return json({ erreur: 'Non connecté' }, 401)
      const c = await request.json().catch(() => ({})) as { action?: string; code?: string; id?: string }
      if (c.action === 'appairer') {
        const code = String(c.code ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '')
        if (!CODE.test(code)) return json({ erreur: 'Code invalide (6 caractères)' }, 400)
        const [dem] = await sql`DELETE FROM montre_demandes WHERE code = ${code} AND cree > now() - interval '15 minutes' RETURNING empreinte, nom`
        if (!dem) return json({ erreur: 'Code inconnu ou expiré : vérifie l\'écran de ta montre' }, 404)
        await sql`INSERT INTO montre_jetons (empreinte, nom, vu) VALUES (${dem.empreinte}, ${dem.nom}, now()) ON CONFLICT (empreinte) DO NOTHING`
        return json({ ok: true, nom: dem.nom })
      }
      if (c.action === 'montres') {
        const l = await sql`SELECT left(empreinte, 12) AS id, nom, cree, vu FROM montre_jetons ORDER BY cree`
        return json({ montres: l })
      }
      if (c.action === 'retirer') {
        const id = String(c.id ?? '')
        if (!/^[0-9a-f]{12}$/.test(id)) return json({ erreur: 'Montre inconnue' }, 400)
        await sql`DELETE FROM montre_jetons WHERE left(empreinte, 12) = ${id}`
        return json({ ok: true })
      }
      return json({ erreur: 'Action inconnue' }, 400)
    }

    // --- La montre
    const m = await montre(sql, request)
    if (!m.ok) return m.reponse
    const d = await charger(sql)

    if (request.method === 'GET') {
      const params = new URL(request.url).searchParams
      const rappel = await dernierRappel(sql)
      // Rappel à faire vibrer sur la montre : livré UNE seule fois par montre (même si elle redemande)
      let nouveauRappel = null
      if (rappel && params.get('rappels') === '1') {
        const [ok] = await sql`UPDATE montre_jetons SET rappel_vu = ${rappel.id} WHERE empreinte = ${m.empreinte}
                               AND (rappel_vu IS NULL OR rappel_vu < ${rappel.id}) RETURNING 1`
        if (ok) nouveauRappel = rappel
      }
      return json({ ...(params.get('quoi') === 'tout' ? paquetComplet(d) : resume(d)), rappel, nouveauRappel, heure: new Date().getHours() * 60 + new Date().getMinutes() })
    }

    const c = await request.json().catch(() => ({})) as Record<string, any>
    // Fait hors ligne puis envoyé plus tard : on garde le jour où tu l'as fait (aujourd'hui ou hier)
    const auj = iso(new Date())
    const jour = typeof c.jour === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c.jour) && c.jour <= auj && c.jour >= decaler(auj, -1) ? c.jour : auj
    if (c.action === 'mission') {
      const mission = missionCochable(jour, String(c.id))
      if (!mission) return json({ erreur: 'Mission inconnue aujourd\'hui' }, 400)
      const valeur = c.fait === false ? 0 : 1
      await sql`INSERT INTO vie_suivi (id, objectif_id, jour, valeur, note) VALUES (${`m_${mission.id}_${jour}`}, ${mission.id}, ${jour}, ${valeur}, null)
                ON CONFLICT (id) DO UPDATE SET valeur = ${valeur}`
      return json({ ok: true })
    }
    if (c.action === 'qcm') {
      const ligne = qcmDepuisMontre(d, jour, c)
      await sql`INSERT INTO journal ${sql(ligne)} ON CONFLICT (jour) DO UPDATE SET
        energie = excluded.energie, moral = excluded.moral, douleurs = excluded.douleurs, douleur_intensite = excluded.douleur_intensite,
        seance_hier = excluded.seance_hier, rpe_hier = excluded.rpe_hier, alcool_verres = excluded.alcool_verres, note = excluded.note`
      return json({ ok: true })
    }
    if (c.action === 'seance') {
      const id = String(c.id ?? '')
      const maintenant = Date.now() / 1000
      if (!/^[0-9a-f]{16,40}$/.test(id) || typeof c.debut !== 'number' || c.debut > maintenant + 300 || c.debut < maintenant - 14 * 86400) return json({ erreur: 'Séance mal formée' }, 400)
      // Chrono actif / repos (l'appli montre actuelle)
      if (Array.isArray(c.blocs)) {
        const seance = seanceChrono(d, { debut: c.debut, dureeMin: Number(c.dureeMin), blocs: c.blocs, repos: c.repos }, `montre-${id}`)
        await sql`INSERT INTO seances ${sql(seance)} ON CONFLICT (id) DO NOTHING`
        return json({ ok: true, records: [] })
      }
      if (!Array.isArray(c.series)) return json({ erreur: 'Séance mal formée' }, 400)
      const { seance, carnet, records } = seanceDepuisMontre(d, {
        cle: String(c.cle), plan: c.plan, debut: c.debut, dureeMin: Number(c.dureeMin) || 1, rpe: typeof c.rpe === 'number' ? c.rpe : null,
        series: (c.series as any[]).slice(0, 200).map((x): SerieMontre => ({ exo: String(x.exo), serie: Number(x.serie), bras: x.bras ?? null, valeur: Number(x.valeur) })),
      }, `montre-${id}`)
      await sql.begin(async (t) => {
        await t`INSERT INTO seances ${t(seance)} ON CONFLICT (id) DO NOTHING`
        for (const p of carnet) {
          await t`INSERT INTO progression ${t(p)} ON CONFLICT (jour, exercice) DO UPDATE SET valeur = GREATEST(progression.valeur, excluded.valeur)`
        }
      })
      return json({ ok: true, records })
    }
    return json({ erreur: 'Action inconnue' }, 400)
  } catch (e) {
    // Seulement le code de l'erreur (ex. 28P01 = mot de passe refusé) : jamais d'adresse ni de détail personnel
    const code = String((e as { code?: unknown }).code ?? (e as Error).name).replace(/[^A-Za-z0-9_]/g, '').slice(0, 20)
    console.error(`montre ${request.method} : erreur ${code}`)
    return json({ erreur: `Erreur serveur (${code})` }, 500)
  } finally {
    await sql.end({ timeout: 2 }).catch(() => {})
  }
}

export const GET = traiter
export const POST = traiter
