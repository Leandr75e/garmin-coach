/**
 * Coche une mission depuis le bouton « ✓ » d'une notification (lancé par GitHub, voir .github/workflows/cocher.yml).
 * Vérifie la signature du bouton (clé secrète du coffre), que la mission existe bien ce jour-là,
 * puis la marque comme faite. Le journal GitHub est public : on n'y écrit rien de personnel.
 */
import postgres from 'postgres'
import { aujourdhui, decaler } from '../src/lib/dates'
import { missionsDuJour } from '../src/lib/vie'
import { cleSecrete, signatureValide } from './signature'

const brut = process.env.GARMIN_COACH_DB_URL ?? ''
const url = brut.match(/postgres(?:ql)?(?:\+\w+)?:\/\/[^\s"']+/)?.[0]?.replace(/^postgresql\+\w+:/, 'postgresql:')
const mission = process.env.MISSION ?? '', jour = process.env.JOUR ?? '', sig = process.env.SIG ?? ''
// Une demande refusée n'est pas une panne : on la signale sans faire échouer la tâche (pas d'alerte)
const refus = (raison: string): never => { console.log(`::warning::Refusé : ${raison}`); process.exit(0) }

if (!url) { console.log('::error::Adresse de la base manquante'); process.exit(1) }   // vraie panne : alerte
if (!/^[a-z0-9-]{1,40}$/.test(mission) || !/^\d{4}-\d{2}-\d{2}$/.test(jour) || !/^[0-9a-f]{32}$/.test(sig)) refus('demande mal formée')
if (jour > aujourdhui() || jour < decaler(aujourdhui(), -1)) refus('jour hors délai')
const m = missionsDuJour(jour).find((x) => x.id === mission)
if (!m || m.auto) refus('mission inconnue ce jour-là')

const sql = postgres(url!, { ssl: 'require', max: 1 })
try {
  const cle = await cleSecrete(sql)
  if (!cle || !signatureValide(cle, mission, jour, sig)) refus('signature invalide')
  await sql`INSERT INTO vie_suivi (id, objectif_id, jour, valeur, note) VALUES (${`m_${mission}_${jour}`}, ${mission}, ${jour}, 1, null)
            ON CONFLICT (id) DO UPDATE SET valeur = 1`
  console.log('::notice::Mission cochée ✓')
} finally {
  await sql.end()
}
