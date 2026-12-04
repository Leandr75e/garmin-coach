/**
 * Signature des boutons « ✓ Fait » des notifications.
 * Le robot signe (mission + jour) avec une clé secrète rangée dans le coffre privé ;
 * le script qui coche la mission vérifie la signature avant d'écrire quoi que ce soit.
 * Sans la clé, impossible de fabriquer un bouton valide.
 */
import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'
import type { Sql } from 'postgres'

export const signer = (cle: string, mission: string, jour: string) =>
  createHmac('sha256', cle).update(`${mission}|${jour}`).digest('hex').slice(0, 32)

export const signatureValide = (cle: string, mission: string, jour: string, sig: string) => {
  const attendu = Buffer.from(signer(cle, mission, jour)), recu = Buffer.from(sig)
  return attendu.length === recu.length && timingSafeEqual(attendu, recu)
}

/** La clé secrète, créée la première fois (rangée dans le coffre, jamais affichée) */
export async function cleSecrete(sql: Sql, creer = false): Promise<string | null> {
  const [l] = await sql`SELECT contenu FROM coffre WHERE nom = 'secret_actions'`
  if (l) return Buffer.from(l.contenu).toString()
  if (!creer) return null
  const cle = randomBytes(32).toString('hex')
  await sql`INSERT INTO coffre (nom, contenu, empreinte, maj) VALUES ('secret_actions', ${Buffer.from(cle)}, '-', now()) ON CONFLICT (nom) DO NOTHING`
  const [l2] = await sql`SELECT contenu FROM coffre WHERE nom = 'secret_actions'`
  return Buffer.from(l2.contenu).toString()
}
