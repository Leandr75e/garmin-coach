/** 💎 Le moment où ta pierre change de grade : elle tremble, un éclair, et elle réapparaît mieux taillée. */
import { useEffect, useState } from 'react'
import { motion } from 'motion/react'
import { GRADES } from '../lib/grades'
import { ASTRES, titrePierre, type EtatPierre } from '../lib/pierre'
import { vibrer } from '../lib/vibrer'
import { Pierre } from './Pierre'

export function Sacre({ de, p, fermer }: { de: number | null; p: EtatPierre; fermer: () => void }) {
  const [revelee, setRevelee] = useState(false)
  const decouverte = de == null
  useEffect(() => {
    const a = setTimeout(() => vibrer([10, 90, 14, 70, 18, 50, 24]), 500)
    const b = setTimeout(() => { setRevelee(true); vibrer([40, 40, 90]) }, 1900)
    return () => { clearTimeout(a); clearTimeout(b) }
  }, [])
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} role="dialog" aria-label={decouverte ? 'Voici ta pierre' : 'Ta pierre évolue'}
      style={{ position: 'fixed', inset: 0, zIndex: 70, background: 'color-mix(in srgb, var(--bg) 96%, transparent)', display: 'grid', placeItems: 'center', padding: 24, overflow: 'hidden', contain: 'paint' }}>
      <div style={{ textAlign: 'center', maxWidth: 330, display: 'grid', justifyItems: 'center' }}>
        <div style={{ position: 'relative', height: 290, display: 'grid', placeItems: 'center' }}>
          {revelee && <motion.div aria-hidden initial={{ scale: 0.2, opacity: 0.9 }} animate={{ scale: 3.4, opacity: 0 }} transition={{ duration: 1.1, ease: 'easeOut' }}
            style={{ position: 'absolute', width: 190, height: 190, borderRadius: '50%', background: `radial-gradient(circle, #fff, ${p.couleur} 45%, transparent 70%)` }} />}
          {revelee
            ? <motion.div key="apres" initial={{ scale: 0.5 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 210, damping: 13 }}><Pierre stade={p.stade} taille={290} eclat={1} humeur="joie" aura={p.astre.couleur} /></motion.div>
            : <motion.div key="avant" animate={{ x: [0, 0, -3, 3, -5, 5, -7, 7, -6, 6, 0], scale: [1, 1, 1, 1, 1.03, 1.03, 1.06, 1.06, 1.1, 1.1, 0.9] }} transition={{ duration: 1.9, ease: 'easeIn' }}><Pierre stade={de ?? 0} taille={290} eclat={0.5} /></motion.div>}
        </div>
        <motion.div initial={false} animate={{ opacity: revelee ? 1 : 0, y: revelee ? 0 : 14 }} transition={{ delay: revelee ? 0.25 : 0, duration: 0.6 }} style={{ pointerEvents: revelee ? 'auto' : 'none' }}>
          <p className="muted" style={{ margin: '0 0 4px' }}>{decouverte ? 'Voici ta pierre' : 'Ta pierre évolue'}</p>
          <h1 style={{ margin: 0, fontSize: 36, fontWeight: 200, letterSpacing: '-.02em', color: p.couleur }}>{titrePierre(p)}</h1>
          <p style={{ margin: '12px 0 24px', lineHeight: 1.55, color: '#c6cad2', fontSize: 15 }}>
            {decouverte
              ? <>Elle se taille avec tes 28 derniers jours : force, endurance, récup, discipline, ambition, vitalité. Toute l'app prend sa couleur. {p.suivant && `Prochain grade : ${GRADES[p.stade + 1].nom}.`}</>
              : ASTRES[p.astre.id].phrase}
          </p>
          <button className="btn" onClick={() => { vibrer(10); fermer() }}>{decouverte ? 'Enchanté' : 'Continuer'}</button>
        </motion.div>
      </div>
    </motion.div>
  )
}
