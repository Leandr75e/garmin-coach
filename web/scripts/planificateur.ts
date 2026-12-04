/**
 * Installe (ou vérifie) le réveil de Garmin Coach dans la base Supabase.
 * pg_cron (planificateur intégré à Postgres) appelle /api/tick toutes les 15 min via pg_net.
 * Lancé à la main depuis GitHub : workflow « Planificateur » (installer, ou etat pour vérifier).
 * Le journal GitHub est public : on n'y écrit que des heures et des codes de réponse.
 */
import postgres from 'postgres'

const brut = process.env.GARMIN_COACH_DB_URL ?? ''
const url = brut.match(/postgres(?:ql)?(?:\+\w+)?:\/\/[^\s"']+/)?.[0]?.replace(/^postgresql\+\w+:/, 'postgresql:')
if (!url) { console.log('::error::Adresse de la base manquante'); process.exit(1) }
const mode = process.env.MODE === 'etat' ? 'etat' : 'installer'
const NOM = 'garmin-coach-reveil'
const ADRESSE = 'https://garmin-coach-sigma.vercel.app/api/tick'

const sql = postgres(url, { ssl: 'require', max: 1 })
try {
  if (mode === 'installer') {
    await sql`CREATE EXTENSION IF NOT EXISTS pg_cron`
    await sql`CREATE EXTENSION IF NOT EXISTS pg_net`
    // Idempotent : on retire l'ancienne version du réveil avant de reprogrammer
    await sql`SELECT cron.unschedule(jobid) FROM cron.job WHERE jobname = ${NOM}`
    const commande = `SELECT net.http_get(url := '${ADRESSE}', timeout_milliseconds := 25000)`
    await sql`SELECT cron.schedule(${NOM}, '*/15 * * * *', ${commande})`
    console.log('::notice::Réveil installé : /api/tick toutes les 15 min')
  }
  const [job] = await sql`SELECT jobid, schedule, active FROM cron.job WHERE jobname = ${NOM}`
  console.log(job ? `::notice::Réveil ${job.active ? 'actif' : 'INACTIF'} (${job.schedule})` : '::warning::Aucun réveil installé')
  if (job) {
    const passages = await sql`SELECT status, start_time FROM cron.job_run_details WHERE jobid = ${job.jobid} ORDER BY start_time DESC LIMIT 6`
    for (const p of passages) console.log(`passage ${new Date(p.start_time).toISOString().slice(0, 16)} : ${p.status}`)
    const reponses = await sql`SELECT status_code, timed_out, created FROM net._http_response ORDER BY created DESC LIMIT 6`.catch(() => [])
    for (const r of reponses) console.log(`réponse ${new Date(r.created).toISOString().slice(0, 16)} : HTTP ${r.status_code ?? '-'}${r.timed_out ? ' (délai dépassé)' : ''}`)
  }
} finally {
  await sql.end()
}
