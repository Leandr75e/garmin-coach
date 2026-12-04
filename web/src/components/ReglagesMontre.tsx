import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { MODE_DEMO, supabase } from '../lib/supabase'
import { vibrer } from '../lib/vibrer'

interface Montre { id: string; nom: string; cree: string; vu: string | null }

/** Appelle le pont montre du serveur avec ta connexion */
async function appeler(corps: Record<string, unknown>) {
  const jeton = (await supabase?.auth.getSession())?.data.session?.access_token
  if (!jeton) throw new Error('Non connecté')
  const r = await fetch('/api/montre', { method: 'POST', headers: { Authorization: `Bearer ${jeton}`, 'Content-Type': 'application/json' }, body: JSON.stringify(corps) })
  const x = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(x.erreur ?? `erreur ${r.status}`)
  return x
}

const ilYa = (t: string | null) => {
  if (!t) return 'jamais vue'
  const m = Math.round((Date.now() - new Date(t).getTime()) / 60000)
  return m < 2 ? 'vue à l\'instant' : m < 60 ? `vue il y a ${m} min` : m < 1440 ? `vue il y a ${Math.round(m / 60)} h` : `vue il y a ${Math.round(m / 1440)} j`
}

/** Carte « ⌚ Ma montre » : associer l'appli et le cadran Garmin Coach avec le code affiché sur la montre */
export function ReglagesMontre() {
  const [montres, setMontres] = useState<Montre[] | null>(null)
  const [code, setCode] = useState('')
  const [message, setMessage] = useState<string | null>(null)
  const [occupe, setOccupe] = useState(false)

  const charger = () => appeler({ action: 'montres' }).then((x) => setMontres(x.montres ?? [])).catch((e) => { setMontres([]); setMessage(`✗ ${(e as Error).message}`) })
  useEffect(() => { if (!MODE_DEMO) charger() }, [])

  const associer = async () => {
    setOccupe(true); setMessage(null)
    try {
      const x = await appeler({ action: 'appairer', code })
      vibrer([12, 40, 12]); setCode('')
      setMessage(`✓ ${x.nom === 'Cadran' ? 'Cadran' : 'Appli'} associé ! ${x.nom === 'Cadran' ? 'Il se met à jour dans les 5 min.' : 'Ta montre se remplit dans quelques secondes.'}`)
      await charger()
    } catch (e) { setMessage(`✗ ${(e as Error).message}`) } finally { setOccupe(false) }
  }
  const retirer = async (m: Montre) => {
    setOccupe(true)
    try { await appeler({ action: 'retirer', id: m.id }); vibrer(8); await charger() } catch (e) { setMessage(`✗ ${(e as Error).message}`) } finally { setOccupe(false) }
  }

  const propre = code.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6)
  return (
    <div className="card">
      <div className="row">
        <strong>⌚ Ma montre</strong>
        {!!montres?.length && <span className="badge" style={{ color: 'var(--green)' }}>● {montres.length} associée{montres.length > 1 ? 's' : ''}</span>}
      </div>
      <p className="small muted" style={{ margin: '6px 0 12px' }}>
        L'appli et le cadran Garmin Coach affichent un code à 6 caractères tant qu'ils ne sont pas associés. Tape-le ici.
      </p>
      {(
        <>
          <div style={{ display: 'flex', gap: 8 }}>
            <input value={propre} onChange={(e) => setCode(e.target.value)} placeholder="K7P2QX" maxLength={8} autoCapitalize="characters" autoComplete="off" spellCheck={false}
              style={{ flex: 1, minWidth: 0, padding: '12px 14px', borderRadius: 14, background: 'var(--card-2)', border: '1px solid var(--line-2)', color: 'var(--text)',
                fontSize: 20, letterSpacing: '.32em', fontWeight: 700, textAlign: 'center', fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace' }} />
            <motion.button whileTap={{ scale: 0.94 }} className="btn" style={{ width: 'auto', padding: '0 18px' }} disabled={occupe || propre.length !== 6} onClick={associer}>Associer</motion.button>
          </div>
          {montres?.map((m) => (
            <div key={m.id} className="row" style={{ padding: '10px 0 0', marginTop: 10, borderTop: '1px solid var(--line)' }}>
              <span><span style={{ fontWeight: 600 }}>{m.nom === 'Cadran' ? '🕐 Cadran' : '📱 Appli'} Garmin Coach</span><br /><span className="small muted">{ilYa(m.vu)}</span></span>
              <button className="badge" disabled={occupe} onClick={() => retirer(m)}>Retirer</button>
            </div>
          ))}
        </>
      )}
      {message && <p className="small" style={{ marginBottom: 0 }}>{message}</p>}
    </div>
  )
}
