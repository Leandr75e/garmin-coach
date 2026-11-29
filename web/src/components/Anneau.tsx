import { motion } from 'motion/react'
import { Nombre } from './Nombre'

export const COULEURS = { '🟢': 'var(--green)', '🟡': 'var(--yellow)', '🔴': 'var(--red)' } as const

/** L'anneau de récupération, qui se remplit à l'ouverture */
export function Anneau({ score, couleur, taille = 190 }: { score: number | null; couleur: string; taille?: number }) {
  const epaisseur = 14
  const r = (taille - epaisseur) / 2
  const circonference = 2 * Math.PI * r
  return (
    <div style={{ position: 'relative', width: taille, height: taille }}>
      <svg width={taille} height={taille} style={{ transform: 'rotate(-90deg)', overflow: 'visible' }}>
        <defs>
          <filter id="lueur" x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="6" result="flou" />
            <feMerge><feMergeNode in="flou" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>
        <circle cx={taille / 2} cy={taille / 2} r={r} fill="none" stroke="var(--card-2)" strokeWidth={epaisseur} />
        {score != null && (
          <motion.circle
            cx={taille / 2} cy={taille / 2} r={r} fill="none" stroke={couleur} strokeWidth={epaisseur}
            strokeLinecap="round" strokeDasharray={circonference} filter="url(#lueur)"
            initial={{ strokeDashoffset: circonference }}
            animate={{ strokeDashoffset: circonference * (1 - score / 100) }}
            transition={{ duration: 1.3, ease: [0.16, 1, 0.3, 1] }}
          />
        )}
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}>
        <div>
          <div style={{ fontSize: taille * 0.25, fontWeight: 800, letterSpacing: '-0.04em', lineHeight: 1 }}>
            {score != null ? <><Nombre valeur={score} /><span style={{ fontSize: taille * 0.11, opacity: 0.6 }}>%</span></> : '–'}
          </div>
          <div style={{ fontSize: 12, letterSpacing: '.12em', color: 'var(--muted)', marginTop: 6 }}>RÉCUPÉRATION</div>
        </div>
      </div>
    </div>
  )
}
