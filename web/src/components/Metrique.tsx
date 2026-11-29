import type { ReactNode } from 'react'
import { motion } from 'motion/react'

export function Metrique({ label, valeur, unite, delta, sens, icone, i = 0 }: {
  label: string; valeur: ReactNode; unite?: string; delta?: string | null
  sens?: 'bien' | 'mal' | null; icone?: string; i?: number
}) {
  return (
    <motion.div className="metric" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}
      transition={{ delay: 0.15 + i * 0.04, duration: 0.4 }}>
      <div className="label">{icone && <span>{icone}</span>}{label}</div>
      <div className="value">{valeur}{unite && <small>{unite}</small>}</div>
      {delta && <div className={`delta ${sens === 'bien' ? 'good' : sens === 'mal' ? 'bad' : ''}`}>{delta}</div>}
    </motion.div>
  )
}
