/**
 * Notifications sur ton téléphone (Web Push).
 * L'app s'abonne auprès du navigateur, puis enregistre l'abonnement dans la base (réservé à ton compte).
 * Les messages sont envoyés par un petit robot sur GitHub (scripts/notifier.ts) aux heures prévues.
 * Sur iPhone : il faut d'abord « Ajouter à l'écran d'accueil » et ouvrir l'app depuis l'icône (iOS 16.4+).
 */
import { supabase, MODE_DEMO } from './supabase'

// Clé publique (pas secrète) : la clé privée correspondante est rangée dans le coffre privé
const CLE_PUBLIQUE = 'BEa-KwXJADpOc1sn1TtOKZERTrai_nA3RkU9KhctwNUoUYFLHmw9ZYHB-tBTeAKEu5bKCbH30yzUPBcP8T0_pnQ'

export type Intensite = 'chill' | 'normal' | 'sans-pitie'
export const INTENSITES: { cle: Intensite; emoji: string; nom: string; detail: string }[] = [
  { cle: 'chill', emoji: '😌', nom: 'Chill', detail: '4 max par jour, espacés de 2h30, pas de dernier appel' },
  { cle: 'normal', emoji: '😏', nom: 'Normal', detail: '8 max par jour, au moins 1h15 entre deux' },
  { cle: 'sans-pitie', emoji: '🎭', nom: 'Drama', detail: '8 max par jour aussi, mais plus rapprochées : aucun entracte' },
]
type Interrupteurs = 'matin' | 'relance' | 'midi' | 'seance' | 'missions' | 'bravo' | 'coucher' | 'semaine' | 'defis' | 'jeu' | 'wrapped' | 'surcharge' | 'panne'
export type Preferences = Record<Interrupteurs, boolean> & { intensite: Intensite }
export const PREFERENCES_DEFAUT: Preferences = {
  matin: true, relance: true, midi: true, seance: true, missions: true, bravo: true, coucher: true, semaine: true, defis: true, jeu: true,
  wrapped: true, surcharge: true, panne: true, intensite: 'normal',
}
export const TYPES_NOTIF: { cle: Interrupteurs; emoji: string; nom: string; quand: string }[] = [
  { cle: 'matin', emoji: '☀️', nom: 'Briefing du matin', quand: 'vers 7h30-9h30 : ta récup, ta séance, tes missions, ton heure de coucher' },
  { cle: 'relance', emoji: '📝', nom: 'Relances', quand: 'QCM pas rempli, aucune mission en fin de matinée, retard l\'après-midi, dernier appel avant minuit' },
  { cle: 'midi', emoji: '🥪', nom: 'Point de midi', quand: 'vers 12h30 : où en sont tes missions' },
  { cle: 'jeu', emoji: '💎', nom: 'Le show de ta pierre', quand: 'roulette pas tournée, caprices de ta pierre, potins sur tes vrais chiffres' },
  { cle: 'seance', emoji: '🏋️', nom: 'Séance', quand: 'avant l\'horaire prévu, et si elle passe à la trappe' },
  { cle: 'missions', emoji: '🎯', nom: 'Missions du soir', quand: 'vers 20h30, s\'il t\'en reste (avant de perdre des XP)' },
  { cle: 'bravo', emoji: '✨', nom: 'Bravos', quand: 'quand tu boucles une journée parfaite' },
  { cle: 'coucher', emoji: '🛏️', nom: 'Heure du coucher', quand: '45 min avant ton heure de coucher conseillée' },
  { cle: 'semaine', emoji: '📆', nom: 'Missions de la semaine', quand: 'mercredi soir (mi-parcours) et dimanche soir (dernière chance)' },
  { cle: 'defis', emoji: '🗺️', nom: 'Défis et quêtes', quand: 'si ton défi du mois ou ta quête n\'avance plus (au plus tous les 4 jours)' },
  { cle: 'wrapped', emoji: '🎬', nom: 'Wrapped du dimanche', quand: 'dimanche soir : ta semaine résumée en quelques écrans' },
  { cle: 'surcharge', emoji: '🚨', nom: 'Alerte de surcharge', quand: 'le matin, si ta charge monte et que ta VFC ou ta FC décroche' },
  { cle: 'panne', emoji: '⚠️', nom: 'Synchro en panne', quand: 'si aucune donnée n\'est arrivée depuis 12 h' },
]

export const pushPossible = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
export const estIphoneNonInstalle = () =>
  /iphone|ipad/i.test(navigator.userAgent) && !(window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone)

const base64VersOctets = (b64: string) => {
  const s = atob((b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(s, (c) => c.charCodeAt(0))
}
const idDe = async (endpoint: string) => {
  const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint))
  return [...new Uint8Array(h)].slice(0, 16).map((b) => b.toString(16).padStart(2, '0')).join('')
}

export async function abonnementActuel(): Promise<PushSubscription | null> {
  if (!pushPossible()) return null
  const reg = await navigator.serviceWorker.getRegistration()
  return (await reg?.pushManager.getSubscription()) ?? null
}

async function enregistrer(abo: PushSubscription, prefs: Preferences, actif: boolean) {
  if (MODE_DEMO) return
  const j = abo.toJSON()
  const { error } = await supabase!.from('notif_abonnements').upsert({
    id: await idDe(abo.endpoint), endpoint: abo.endpoint, p256dh: j.keys?.p256dh, auth: j.keys?.auth,
    preferences: JSON.stringify({ ...prefs, actif }), appareil: navigator.userAgent.slice(0, 120), cree_le: new Date().toISOString(),
  }, { onConflict: 'id' })
  if (error) throw new Error(error.message)
}

/** Active les notifications (doit être appelé après un toucher de l'utilisateur) */
export async function activer(prefs: Preferences) {
  if (!pushPossible()) throw new Error('Notifications non disponibles sur ce navigateur')
  if ((await Notification.requestPermission()) !== 'granted') throw new Error('Autorisation refusée : active-la dans les réglages du téléphone')
  const reg = await navigator.serviceWorker.ready
  const abo = (await reg.pushManager.getSubscription())
    ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64VersOctets(CLE_PUBLIQUE) }))
  await enregistrer(abo, prefs, true)
}

export async function mettreAJour(prefs: Preferences) {
  const abo = await abonnementActuel()
  if (abo) await enregistrer(abo, prefs, true)
}

export async function desactiver(prefs: Preferences) {
  const abo = await abonnementActuel()
  if (!abo) return
  await enregistrer(abo, prefs, false)
  await abo.unsubscribe()
}

const CLE_PREFS = 'garmin-coach-notif-prefs'
export const lirePrefs = (): Preferences => { try { return { ...PREFERENCES_DEFAUT, ...JSON.parse(localStorage.getItem(CLE_PREFS) || '{}') } } catch { return PREFERENCES_DEFAUT } }
export const ecrirePrefs = (p: Preferences) => { try { localStorage.setItem(CLE_PREFS, JSON.stringify(p)) } catch { /* rien */ } }
