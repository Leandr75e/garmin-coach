import { useState } from 'react'
import { motion } from 'motion/react'
import { supabase } from '../lib/supabase'
import { gradeVu } from '../lib/pierre'
import { Pierre } from '../components/Pierre'

export function Connexion() {
  const [email, setEmail] = useState('')
  const [mdp, setMdp] = useState('')
  const [erreur, setErreur] = useState('')
  const [envoi, setEnvoi] = useState(false)

  const valider = async (e: React.FormEvent) => {
    e.preventDefault()
    setEnvoi(true); setErreur('')
    const { error } = await supabase!.auth.signInWithPassword({ email: email.trim(), password: mdp })
    if (error) setErreur(error.message === 'Invalid login credentials' ? 'E-mail ou mot de passe incorrect.' : error.message)
    setEnvoi(false)
  }

  return (
    <div className="center">
      <motion.form onSubmit={valider} style={{ width: '100%', maxWidth: 360 }} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
        <div style={{ display: 'grid', placeItems: 'center' }}><Pierre stade={gradeVu() ?? 0} taille={230} /></div>
        <h1 className="page-title" style={{ margin: '0 auto 6px' }}>Garmin Coach</h1>
        <p className="muted" style={{ marginTop: 0, marginBottom: 24 }}>Connecte-toi pour voir tes données</p>
        <input className="field" type="email" autoComplete="email" placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input className="field" style={{ marginTop: 10 }} type="password" autoComplete="current-password" placeholder="Mot de passe" value={mdp} onChange={(e) => setMdp(e.target.value)} />
        {erreur && <p className="bad small">{erreur}</p>}
        <button className="btn" style={{ marginTop: 16 }} disabled={envoi || !email || !mdp}>{envoi ? 'Connexion…' : 'Se connecter'}</button>
      </motion.form>
    </div>
  )
}
