/**
 * Alerte quand une tâche GitHub plante (synchro, notifications, cochage d'une mission).
 * Lancé par l'étape « alerte » des workflows, seulement en cas d'échec.
 *  - au plus une alerte par tâche et par jour (mémorisé dans notif_envois)
 *  - synchro : seulement si aucune synchro n'a réussi depuis 3 h (un raté passager de Garmin ne dérange pas)
 *  - respecte le réglage « Synchro en panne » de l'app
 * Le journal GitHub est public : on n'y écrit que des compteurs.
 */
import postgres from 'postgres'
import webpush from 'web-push'
import { iso } from '../src/lib/dates'

const brut = process.env.GARMIN_COACH_DB_URL ?? ''
const url = brut.match(/postgres(?:ql)?(?:\+\w+)?:\/\/[^\s"']+/)?.[0]?.replace(/^postgresql\+\w+:/, 'postgresql:')
const tache = process.env.TACHE ?? 'synchro'
if (!url) { console.log('::warning::Alerte impossible : adresse de la base manquante'); process.exit(0) }

const MESSAGES: Record<string, { titre: string; texte: string; onglet: string }[]> = {
  synchro: [
    { titre: '⚠️ La synchro Garmin a planté', texte: 'Ça fait 3 h que rien ne passe. Si ça dure, lance « Mettre à jour Garmin Coach » sur le PC pour reconnecter ta session.', onglet: 'jour' },
    { titre: '⚠️ Garmin me snobe', texte: 'Plus de données depuis 3 h. Session expirée ou Garmin en vrac : un coup de « Mettre à jour Garmin Coach » sur le PC devrait régler ça.', onglet: 'jour' },
  ],
  notifications: [
    { titre: '⚠️ Mon robot à notifs a buggé', texte: 'Je n\'ai pas pu préparer tes rappels. Rien de grave : je réessaie dans 30 min.', onglet: 'jour' },
  ],
  cocher: [
    { titre: '✗ Mission pas cochée', texte: 'Le bouton n\'a pas marché cette fois. Coche-la dans l\'app, je compte sur toi (vraiment).', onglet: 'vie' },
  ],
}

const sql = postgres(url, { ssl: 'require', max: 1 })
try {
  const jour = iso(new Date())
  const cle = `echec_${tache}_${jour}`
  if ((await sql`SELECT 1 FROM notif_envois WHERE cle = ${cle}`).length) { console.log('::notice::Alerte déjà envoyée aujourd\'hui'); process.exit(0) }
  const coffre = async (nom: string) => { const [l] = await sql`SELECT contenu FROM coffre WHERE nom = ${nom}`; return l ? Buffer.from(l.contenu).toString() : null }

  if (tache === 'synchro') {
    const derniere = Number(await coffre('derniere_maj')) * 1000
    if (derniere && Date.now() - derniere < 3 * 3600000) { console.log('::notice::Raté passager (synchro réussie il y a moins de 3 h) : pas d\'alerte'); process.exit(0) }
  }

  const [prive, publique] = [await coffre('vapid_prive'), await coffre('vapid_public')]
  if (!prive || !publique) { console.log('::warning::Clés de notification absentes'); process.exit(0) }
  webpush.setVapidDetails('https://garmin-coach-sigma.vercel.app', publique, prive)
  const abonnes = (await sql`SELECT * FROM notif_abonnements`.catch(() => []))
    .map((a: any) => ({ ...a, prefs: JSON.parse(a.preferences || '{}') }))
    .filter((a: any) => a.prefs.actif && a.prefs.panne !== false)
  const liste = MESSAGES[tache] ?? MESSAGES.synchro
  const m = liste[new Date().getDate() % liste.length]
  let envoyes = 0
  for (const a of abonnes) {
    try {
      await webpush.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } },
        JSON.stringify({ ...m, tag: `echec-${tache}` }), { TTL: 6 * 3600 })
      envoyes++
    } catch { /* abonnement expiré : le robot des notifications fera le ménage */ }
  }
  await sql`INSERT INTO notif_envois (cle) VALUES (${cle}) ON CONFLICT (cle) DO NOTHING`
  console.log(`::notice::${envoyes} alerte(s) envoyée(s)`)
} finally {
  await sql.end()
}
