import type { ReactNode } from 'react'
import { motion } from 'motion/react'
import { Glyphe, type NomGlyphe } from './Glyphe'

export function Metrique({ label, valeur, unite, delta, sens, icone, i = 0 }: {
  label: string; valeur: ReactNode; unite?: string; delta?: string | null
  sens?: 'bien' | 'mal' | null; icone?: NomGlyphe; i?: number
}) {
  return (
    <motion.div className="metric" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.15 + i * 0.04, duration: 0.4 }}>
      <div className="label">{icone && <Glyphe nom={icone} taille={15} couleur="var(--accent)" />}{label}</div>
      <div className="value">{valeur}{unite && <small>{unite}</small>}</div>
      {delta && <div className={`delta ${sens === 'bien' ? 'good' : sens === 'mal' ? 'bad' : ''}`}>{delta}</div>}
    </motion.div>
  )
}
