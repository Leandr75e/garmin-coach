/**
 * Bouton « Synchroniser » de l'app.
 *  - POST : vérifie que c'est bien toi (ta connexion Supabase), puis demande à GitHub
 *           de lancer la synchro Garmin tout de suite.
 *  - GET  : dit où en est la dernière synchro (en cours, terminée, échouée).
 * Le jeton GitHub reste ici, côté serveur (variable GITHUB_TOKEN sur Vercel) : il n'est jamais envoyé au téléphone.
 */
const DEPOT = 'Leandr75e/garmin-coach'
const WORKFLOW = 'synchro.yml'
const WORKFLOW_NOTIF = 'notifications.yml'

async function estConnecte(request: Request): Promise<boolean> {
  const jeton = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  const url = process.env.VITE_SUPABASE_URL, cle = process.env.VITE_SUPABASE_KEY
  if (!jeton || !url || !cle) return false
  const r = await fetch(`${url}/auth/v1/user`, { headers: { apikey: cle, Authorization: `Bearer ${jeton}` } })
  return r.ok
}

const github = (chemin: string, init: RequestInit = {}, workflow = WORKFLOW) =>
  fetch(`https://api.github.com/repos/${DEPOT}/actions/workflows/${workflow}${chemin}`, {
    ...init,
    headers: {
      Accept: 'application/vnd.github+json',
      Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      'X-GitHub-Api-Version': '2022-11-28',
      'User-Agent': 'garmin-coach',
      ...(init.headers ?? {}),
    },
  })

const json = (corps: unknown, status = 200) => new Response(JSON.stringify(corps), { status, headers: { 'Content-Type': 'application/json' } })

export async function POST(request: Request) {
  if (!(await estConnecte(request))) return json({ erreur: 'Non connecté' }, 401)
  if (!process.env.GITHUB_TOKEN) return json({ erreur: 'GITHUB_TOKEN manquant sur Vercel' }, 500)
  // { action: 'test-notification' } : envoie une notification de test au lieu de synchroniser
  const corps = await request.json().catch(() => ({})) as { action?: string }
  const r = corps.action === 'test-notification'
    ? await github('/dispatches', { method: 'POST', body: JSON.stringify({ ref: 'main', inputs: { test: true } }) }, WORKFLOW_NOTIF)
    : await github('/dispatches', { method: 'POST', body: JSON.stringify({ ref: 'main', inputs: { force: true } }) })
  if (r.status !== 204) return json({ erreur: `GitHub a refusé (${r.status})` }, 502)
  return json({ ok: true }, 202)
}

export async function GET(request: Request) {
  if (!(await estConnecte(request))) return json({ erreur: 'Non connecté' }, 401)
  if (!process.env.GITHUB_TOKEN) return json({ erreur: 'GITHUB_TOKEN manquant sur Vercel' }, 500)
  const r = await github('/runs?per_page=1')
  if (!r.ok) return json({ erreur: `GitHub a refusé (${r.status})` }, 502)
  const run = ((await r.json()) as { workflow_runs?: { status: string; conclusion: string | null; created_at: string; updated_at: string }[] }).workflow_runs?.[0]
  return json(run ? { statut: run.status, conclusion: run.conclusion, debut: run.created_at, fin: run.updated_at } : { statut: 'aucune' })
}
