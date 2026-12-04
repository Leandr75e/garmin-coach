/**
 * Bouton « ✓ » d'une notification : le téléphone (service worker, sans ta session) envoie
 * { mission, jour, sig }. On vérifie juste la forme ici, puis on demande à GitHub de lancer
 * « Cocher une mission », qui vérifie la signature avec la clé secrète du coffre avant d'écrire.
 * Le jeton GitHub reste côté serveur (variable GITHUB_TOKEN sur Vercel).
 */
const DEPOT = 'Leandr75e/garmin-coach'
const json = (corps: unknown, status = 200) => new Response(JSON.stringify(corps), { status, headers: { 'Content-Type': 'application/json' } })

export async function POST(request: Request) {
  if (!process.env.GITHUB_TOKEN) return json({ erreur: 'GITHUB_TOKEN manquant sur Vercel' }, 500)
  const c = await request.json().catch(() => ({})) as { mission?: string; jour?: string; sig?: string }
  const mission = String(c.mission ?? ''), jour = String(c.jour ?? ''), sig = String(c.sig ?? '')
  if (!/^[a-z0-9-]{1,40}$/.test(mission) || !/^\d{4}-\d{2}-\d{2}$/.test(jour) || !/^[0-9a-f]{32}$/.test(sig))
    return json({ erreur: 'Demande mal formée' }, 400)
  const r = await fetch(`https://api.github.com/repos/${DEPOT}/actions/workflows/cocher.yml/dispatches`, {
    method: 'POST',
    headers: {
      Accept: 'application/vnd.github+json', Authorization: `Bearer ${process.env.GITHUB_TOKEN}`,
      'X-GitHub-Api-Version': '2022-11-28', 'User-Agent': 'garmin-coach',
    },
    body: JSON.stringify({ ref: 'main', inputs: { mission, jour, sig } }),
  })
  if (r.status !== 204) return json({ erreur: `GitHub a refusé (${r.status})` }, 502)
  return json({ ok: true }, 202)
}
