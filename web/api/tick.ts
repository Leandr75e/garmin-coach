/**
 * Le « réveil » de Garmin Coach, appelé toutes les 15 min par le planificateur de la base Supabase (pg_cron).
 * Il remplace le planificateur de GitHub, qui saute beaucoup de passages.
 *
 * Il lance, sur GitHub, la synchro Garmin et le robot des notifications — comme le bouton 🔄 de l'app.
 * Sûr même sans mot de passe : il ne lance une tâche que si la précédente date d'assez longtemps
 * (25 min pour les notifications, 55 min pour la synchro). Impossible donc de déclencher plus que le
 * planning normal, même en appelant cette adresse en boucle. Chaque tâche a en plus ses propres
 * garde-fous (synchro « déjà à jour », plafond et écart entre notifications).
 * Le jeton GitHub reste côté serveur (variable GITHUB_TOKEN sur Vercel).
 */
const DEPOT = 'Leandr75e/garmin-coach'
const json = (corps: unknown, status = 200) => new Response(JSON.stringify(corps), { status, headers: { 'Content-Type': 'application/json' } })

const github = (chemin: string, init: RequestInit = {}) =>
  fetch(`https://api.github.com/repos/${DEPOT}/actions/workflows/${chemin}`, {
    ...init,
    headers: {
      Accept: 'application/vnd.github+json', Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'garmin-coach', ...(init.headers ?? {}),
    },
  })

/** Minutes écoulées depuis le dernier lancement d'une tâche (quelle que soit son origine) */
async function minutesDepuis(workflow: string): Promise<number> {
  const r = await github(`${workflow}/runs?per_page=1`)
  if (!r.ok) throw new Error(`GitHub ${r.status}`)
  const run = ((await r.json()) as { workflow_runs?: { created_at: string }[] }).workflow_runs?.[0]
  return run ? (Date.now() - new Date(run.created_at).getTime()) / 60000 : Infinity
}

async function lancer(workflow: string, inputs: Record<string, unknown>) {
  const r = await github(`${workflow}/dispatches`, { method: 'POST', body: JSON.stringify({ ref: 'main', inputs }) })
  return r.status === 204
}

async function reveil() {
  if (!process.env.GITHUB_TOKEN) return json({ erreur: 'GITHUB_TOKEN manquant sur Vercel' }, 500)
  // Heure de Paris (le serveur est en UTC)
  // (format « en-GB » : renvoie juste « 9 » ; le format français renverrait « 9 h », illisible comme nombre)
  const h = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Paris', hour: 'numeric', hourCycle: 'h23' }).format(new Date()))
  if (!Number.isInteger(h) || h < 0 || h > 23) return json({ erreur: 'Heure de Paris illisible' }, 500)
  const fait: Record<string, string> = {}
  // Notifications : de 6h à 1h59 (le robot décide lui-même s'il envoie quelque chose)
  if (h >= 6 || h < 2) {
    const m = await minutesDepuis('notifications.yml')
    fait.notifications = m >= 25 ? ((await lancer('notifications.yml', { test: false })) ? 'lancé' : 'refusé') : `attente (${Math.round(m)} min)`
  } else fait.notifications = 'nuit'
  // Synchro Garmin : de 6h à 23h59, au plus toutes les 55 min (elle-même attend 4 h quand la nuit est reçue)
  if (h >= 6) {
    const m = await minutesDepuis('synchro.yml')
    fait.synchro = m >= 55 ? ((await lancer('synchro.yml', { force: false })) ? 'lancé' : 'refusé') : `attente (${Math.round(m)} min)`
  } else fait.synchro = 'nuit'
  return json({ heure: h, ...fait })
}

export async function POST() {
  try { return await reveil() } catch (e) { return json({ erreur: (e as Error).message }, 502) }
}
export async function GET() {
  try { return await reveil() } catch (e) { return json({ erreur: (e as Error).message }, 502) }
}
