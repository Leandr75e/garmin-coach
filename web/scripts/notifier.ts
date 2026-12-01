/**
 * Garmin Coach - le robot des notifications (lancé par GitHub, voir .github/workflows/notifications.yml).
 * Il lit tes données dans la base, décide s'il faut te prévenir, et envoie la notification à ton téléphone.
 *
 *  ☀️ matin    (7h30-11h30) : récup du jour + rappel du QCM, si pas encore rempli
 *  🎯 missions (20h30-23h)  : missions du jour pas encore faites
 *  🛏️ coucher  (45 min avant l'heure conseillée)
 *  📆 semaine  (dimanche 17h30-23h) : missions de la semaine pas terminées
 * Chaque rappel n'est envoyé qu'une fois (mémorisé dans le tableau privé notif_envois).
 *
 * ⚠️ Le journal GitHub est public : on n'y écrit que des compteurs, jamais le contenu des messages.
 */
import postgres from 'postgres'
import webpush from 'web-push'
import { aujourdhui, decaler, duree, lundi } from '../src/lib/dates'
import { besoinCetteNuit, effortMaintenant } from '../src/lib/direct'
import { analyseDuJour } from '../src/lib/jour'
import { ENDORMISSEMENT_MIN } from '../src/lib/reglages'
import type { Donnees } from '../src/lib/types'
import { compteHebdo, faite, missionsDeLaSemaine, missionsDuJour, XP_VIE } from '../src/lib/vie'

const brut = process.env.GARMIN_COACH_DB_URL ?? ''
const url = brut.match(/postgres(?:ql)?(?:\+\w+)?:\/\/[^\s"']+/)?.[0]?.replace(/^postgresql\+\w+:/, 'postgresql:')
if (!url) { console.log('::error::Adresse de la base manquante'); process.exit(1) }
const test = process.env.NOTIF_TEST === 'true'
// Sur le PC uniquement : affiche les messages au lieu de les envoyer (NOTIF_SIMULATION=1, NOTIF_HEURE=21:00)
const simulation = !!process.env.NOTIF_SIMULATION && !process.env.GITHUB_ACTIONS

// Les entiers 64 bits (créés par pandas) reviennent en texte par défaut : on les convertit en nombres
const sql = postgres(url, { ssl: 'require', max: 1, types: { bigint: { to: 20, from: [20], serialize: (x: number) => String(x), parse: (x: string) => Number(x) } } })

const lire = async (table: string): Promise<any[]> => {
  try { return await sql.unsafe(`SELECT * FROM ${table}`) } catch { return [] }
}
const coffre = async (nom: string) => {
  const [l] = await sql`SELECT contenu FROM coffre WHERE nom = ${nom}`
  return l ? Buffer.from(l.contenu).toString() : null
}
const minutes = (h: string | null | undefined) => (h ? +h.slice(11, 13) * 60 + +h.slice(14, 16) : null)
const hhmm = (m: number) => { const x = ((Math.round(m / 5) * 5) % 1440 + 1440) % 1440; return `${Math.floor(x / 60)}h${String(x % 60).padStart(2, '0')}` }

async function principal() {
  const [prive, publique] = [await coffre('vapid_prive'), await coffre('vapid_public')]
  if (!prive || !publique) { console.log('::error::Clés de notification absentes du coffre'); process.exit(1) }
  webpush.setVapidDetails('https://garmin-coach-sigma.vercel.app', publique, prive)

  const abonnes = simulation ? [{ id: 'simulation', prefs: { actif: true } }] as any[]
    : (await lire('notif_abonnements')).map((a) => ({ ...a, prefs: JSON.parse(a.preferences || '{}') })).filter((a) => a.prefs.actif)
  if (!abonnes.length) { console.log('::notice::Aucun téléphone abonné'); return }

  const d: Donnees = {
    recup: await lire('recuperation'), effort: await lire('effort'), sommeil: await lire('sommeil'), corps: await lire('corps'),
    journal: await lire('journal'), progression: [], activites: await lire('activites'), seances: await lire('seances'),
    vie_objectifs: [], vie_suivi: await lire('vie_suivi'), energie: await lire('energie'), chargeLe: new Date().toISOString(),
  }
  const maintenant = new Date()
  if (simulation && process.env.NOTIF_HEURE) { const [h, m] = process.env.NOTIF_HEURE.split(':'); maintenant.setHours(+h, +m) }
  const hm = maintenant.getHours() * 60 + maintenant.getMinutes(), jour = aujourdhui()
  const dejaEnvoye = async (cle: string) => !simulation && (await sql`SELECT 1 FROM notif_envois WHERE cle = ${cle}`).length > 0
  const messages: { cle: string; type: string; titre: string; texte: string; onglet: string }[] = []

  if (test) messages.push({ cle: '', type: 'test', titre: '✅ Notifications prêtes', texte: 'Garmin Coach pourra te prévenir le matin, le soir et à l\'heure du coucher.', onglet: 'jour' })

  // ☀️ Bilan du matin (seulement si le QCM n'est pas encore rempli)
  if (!test && hm >= 450 && hm < 690 && !d.journal.some((q) => q.jour === jour) && !(await dejaEnvoye(`matin_${jour}`))) {
    const a = analyseDuJour(d)
    const texte = a.recup
      ? `Récup ${a.recup.score} % ${a.recup.couleur} · effort conseillé ${a.effortMin} à ${a.effortMax}. Remplis ton QCM (30 s) pour des conseils sur mesure.`
      : 'Ta nuit n\'est pas encore arrivée : ouvre Garmin Connect pour synchroniser ta montre, puis touche 🔄 dans l\'app.'
    messages.push({ cle: `matin_${jour}`, type: 'matin', titre: '☀️ Bonjour !', texte, onglet: a.recup ? 'qcm' : 'jour' })
  }

  // 🎯 Missions du jour pas encore faites
  if (!test && hm >= 1230 && hm < 1380 && !(await dejaEnvoye(`missions_${jour}`))) {
    const reste = missionsDuJour(jour).filter((m) => !m.auto && !faite(d, m, jour))
    if (reste.length) messages.push({
      cle: `missions_${jour}`, type: 'missions', titre: `🎯 Encore ${reste.length} mission${reste.length > 1 ? 's' : ''} avant minuit`,
      texte: `${reste.map((m) => `${m.emoji} ${m.titre}`).join(' · ')} — sinon ${reste.length * XP_VIE.rateJour} XP.`, onglet: 'vie',
    })
  }

  // 🛏️ Heure du coucher (45 min avant l'heure conseillée)
  const soiree = hm < 300 ? decaler(jour, -1) : jour
  const levers = d.sommeil.filter((s) => s.jour > decaler(soiree, -7) && s.jour <= soiree).map((s) => minutes(s.lever)).filter((m): m is number => m != null)
  if (!test && levers.length && !(await dejaEnvoye(`coucher_${soiree}`))) {
    const leverMoy = levers.reduce((a, b) => a + b, 0) / levers.length
    const besoin = besoinCetteNuit(d, effortMaintenant(d, maintenant).valeur)
    let coucher = leverMoy - besoin.total - ENDORMISSEMENT_MIN          // en minutes depuis minuit (peut être négatif)
    if (coucher < 12 * 60) coucher += 1440                              // la nuit : 23h30 = 1410, 0h30 = 1470
    const t = hm < 12 * 60 ? hm + 1440 : hm
    if (t >= coucher - 60 && t <= coucher - 15) messages.push({
      cle: `coucher_${soiree}`, type: 'coucher', titre: `🛏️ Au lit vers ${hhmm(coucher)}`,
      texte: `Pour dormir ${duree(besoin.total)} avant ton réveil habituel (${hhmm(leverMoy)}). Pose le téléphone 😉`, onglet: 'jour',
    })
  }

  // 📆 Fin de semaine (dimanche)
  if (!test && maintenant.getDay() === 0 && hm >= 1050 && hm < 1380 && !(await dejaEnvoye(`semaine_${lundi(jour)}`))) {
    const reste = missionsDeLaSemaine(lundi(jour)).filter((m) => compteHebdo(d, m, lundi(jour)) < m.cible)
    if (reste.length) messages.push({
      cle: `semaine_${lundi(jour)}`, type: 'semaine', titre: `📆 Dernier jour : ${reste.length} mission${reste.length > 1 ? 's' : ''} de la semaine`,
      texte: `${reste.map((m) => `${m.emoji} ${m.titre} (${compteHebdo(d, m, lundi(jour))}/${m.cible})`).join(' · ')} — sinon ${reste.length * XP_VIE.rateHebdo} XP.`, onglet: 'vie',
    })
  }

  let envoyes = 0, retires = 0
  if (simulation) { for (const m of messages) console.log(`[${m.type}] ${m.titre}
    ${m.texte}`); return }
  for (const m of messages) {
    for (const a of abonnes) {
      if (m.type !== 'test' && a.prefs[m.type] === false) continue
      try {
        await webpush.sendNotification({ endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } },
          JSON.stringify({ titre: m.titre, texte: m.texte, onglet: m.onglet, tag: m.type }), { TTL: 3 * 3600 })
        envoyes++
      } catch (e: any) {
        if (e?.statusCode === 404 || e?.statusCode === 410) { await sql`DELETE FROM notif_abonnements WHERE id = ${a.id}`; retires++ }
        else console.log(`::warning::Envoi refusé (code ${e?.statusCode ?? '?'})`)
      }
    }
    if (m.cle) await sql`INSERT INTO notif_envois (cle) VALUES (${m.cle}) ON CONFLICT (cle) DO NOTHING`
  }
  console.log(`::notice::${envoyes} notification(s) envoyée(s)${retires ? `, ${retires} abonnement(s) expiré(s) retiré(s)` : ''}`)
}

principal().catch((e) => { console.log(`::error::Erreur (${e?.name ?? 'inconnue'})`); process.exitCode = 1 }).finally(() => sql.end())
