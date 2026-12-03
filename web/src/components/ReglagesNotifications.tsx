import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import {
  abonnementActuel, activer, desactiver, ecrirePrefs, estIphoneNonInstalle, INTENSITES, lirePrefs, mettreAJour, pushPossible, TYPES_NOTIF, type Intensite, type Preferences,
} from '../lib/notifications'
import { vibrer } from '../lib/vibrer'

/** Carte « 🔔 Notifications » : activer, choisir les rappels, tester */
export function ReglagesNotifications({ tester }: { tester?: () => Promise<void> }) {
  const [actif, setActif] = useState<boolean | null>(null)
  const [prefs, setPrefs] = useState<Preferences>(lirePrefs)
  const [message, setMessage] = useState<string | null>(null)
  const [occupe, setOccupe] = useState(false)
  useEffect(() => { abonnementActuel().then((a) => setActif(!!a && Notification.permission === 'granted')).catch(() => setActif(false)) }, [])

  const faire = async (action: () => Promise<void>, ok: string) => {
    setOccupe(true); setMessage(null)
    try { await action(); setMessage(ok); vibrer([10, 30, 10]) } catch (e) { setMessage(`✗ ${(e as Error).message}`) } finally { setOccupe(false) }
  }
  const changer = async (p: Preferences) => {
    setPrefs(p); ecrirePrefs(p); vibrer(6)
    if (actif) await mettreAJour(p).catch(() => setMessage('✗ Réglage non enregistré (réseau ?)'))
  }
  const basculer = (cle: (typeof TYPES_NOTIF)[number]['cle']) => changer({ ...prefs, [cle]: !prefs[cle] })
  const choisirIntensite = (i: Intensite) => changer({ ...prefs, intensite: i })
  const intensite = INTENSITES.find((x) => x.cle === prefs.intensite) ?? INTENSITES[1]

  return (
    <div className="card">
      <div className="row">
        <strong>🔔 Notifications</strong>
        {actif && <span className="badge" style={{ color: 'var(--green)' }}>● activées</span>}
      </div>
      {!pushPossible() ? (
        <p className="small muted" style={{ marginBottom: 0 }}>
          {estIphoneNonInstalle() ? 'Sur iPhone : ajoute d\'abord l\'app à l\'écran d\'accueil (Partager → Sur l\'écran d\'accueil), puis ouvre-la depuis l\'icône.' : 'Ton navigateur ne gère pas les notifications.'}
        </p>
      ) : (
        <>
          <p className="small muted" style={{ margin: '6px 0 12px' }}>Ton coach perso, un peu trop honnête. Même app fermée.</p>
          <div className="k" style={{ fontSize: 11, letterSpacing: '.18em', color: 'var(--muted)', marginBottom: 8 }}>INTENSITÉ</div>
          <div className="seg" style={{ display: 'flex' }}>
            {INTENSITES.map((x) => (
              <button key={x.cle} className={prefs.intensite === x.cle ? 'on' : ''} style={{ flex: 1, padding: '8px 4px' }} onClick={() => choisirIntensite(x.cle)}>{x.emoji} {x.nom}</button>
            ))}
          </div>
          <p className="small muted" style={{ margin: '8px 0 12px' }}>{intensite.detail}</p>
          {TYPES_NOTIF.map((t) => (
            <button key={t.cle} onClick={() => basculer(t.cle)} style={{ display: 'flex', gap: 10, alignItems: 'center', width: '100%', padding: '9px 0', textAlign: 'left', borderTop: '1px solid var(--line)' }}>
              <span style={{ fontSize: 20 }}>{t.emoji}</span>
              <span style={{ flex: 1 }}><span style={{ display: 'block', fontWeight: 600 }}>{t.nom}</span><span className="small muted">{t.quand}</span></span>
              <span style={{ width: 44, height: 26, borderRadius: 99, background: prefs[t.cle] ? 'var(--green)' : 'var(--card-2)', border: '1px solid var(--line)', position: 'relative', flex: 'none' }}>
                <motion.span animate={{ x: prefs[t.cle] ? 18 : 0 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }}
                  style={{ position: 'absolute', top: 2, left: 2, width: 20, height: 20, borderRadius: 99, background: '#fff' }} />
              </span>
            </button>
          ))}
          {actif ? (
            <div className="row" style={{ marginTop: 12, gap: 8 }}>
              {tester && <button className="btn" style={{ padding: 11, fontSize: 14 }} disabled={occupe}
                onClick={() => faire(tester, '📨 Notification de test envoyée : elle arrive dans 1 à 2 min.')}>Tester</button>}
              <button className="btn ghost" style={{ padding: 11, fontSize: 14 }} disabled={occupe}
                onClick={() => faire(async () => { await desactiver(prefs); setActif(false) }, 'Notifications désactivées.')}>Désactiver</button>
            </div>
          ) : (
            <button className="btn" style={{ marginTop: 12 }} disabled={occupe || actif === null}
              onClick={() => faire(async () => { await activer(prefs); setActif(true) }, '✓ Notifications activées !')}>Activer les notifications</button>
          )}
        </>
      )}
      {message && <p className="small" style={{ marginBottom: 0 }}>{message}</p>}
    </div>
  )
}
