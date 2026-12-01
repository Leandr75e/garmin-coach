import { motion } from 'motion/react'
import { Nombre } from './Nombre'

export const COULEURS = { '🟢': 'var(--green)', '🟡': 'var(--yellow)', '🔴': 'var(--red)' } as const

/** Un anneau qui se remplit à l'ouverture (récupération, sommeil, effort...) */
export function Anneau({ valeur, max = 100, couleur, taille = 190, epaisseur, titre, suffixe = '%', decimales = 0, delai = 0, interieur, sous, approx }: {
  valeur: number | null; max?: number; couleur: string; taille?: number; epaisseur?: number
  titre: string; suffixe?: string; decimales?: number; delai?: number
  interieur?: { valeur: number; max?: number; couleur: string } | null   // 2e anneau plus fin, à l'intérieur
  sous?: string | null        // petite ligne sous le titre
  approx?: boolean            // valeur estimée : affiche « ≈ »
}) {
  const ep = epaisseur ?? Math.max(8, taille * 0.075)
  const r = (taille - ep) / 2
  const circonference = 2 * Math.PI * r
  const part = valeur == null ? 0 : Math.min(1, Math.max(0, valeur / max))
  const id = `lueur-${titre.replace(/\W/g, '')}`
  return (
    <div style={{ position: 'relative', width: taille, height: taille }}>
      <svg width={taille} height={taille} style={{ transform: 'rotate(-90deg)', overflow: 'visible' }}>
        <defs>
          <filter id={id} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation={taille / 32} result="flou" />
            <feMerge><feMergeNode in="flou" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>
        <circle cx={taille / 2} cy={taille / 2} r={r} fill="none" stroke="var(--card-2)" strokeWidth={ep} />
        {valeur != null && (
          <motion.circle
            cx={taille / 2} cy={taille / 2} r={r} fill="none" stroke={couleur} strokeWidth={ep}
            strokeLinecap="round" strokeDasharray={circonference} filter={`url(#${id})`}
            initial={{ strokeDashoffset: circonference }}
            animate={{ strokeDashoffset: circonference * (1 - part) }}
            transition={{ delay: delai, duration: 1.3, ease: [0.16, 1, 0.3, 1] }}
          />
        )}
        {interieur && (() => {
          const ri = r - ep * 1.25, ci = 2 * Math.PI * ri
          return (
            <>
              <circle cx={taille / 2} cy={taille / 2} r={ri} fill="none" stroke="var(--card-2)" strokeWidth={ep * 0.45} />
              <motion.circle cx={taille / 2} cy={taille / 2} r={ri} fill="none" stroke={interieur.couleur} strokeWidth={ep * 0.45}
                strokeLinecap="round" strokeDasharray={ci} initial={{ strokeDashoffset: ci }}
                animate={{ strokeDashoffset: ci * (1 - Math.min(1, Math.max(0, interieur.valeur / (interieur.max ?? 100)))) }}
                transition={{ delay: delai + 0.3, duration: 1.3, ease: [0.16, 1, 0.3, 1] }} />
            </>
          )
        })()}
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}>
        <div>
          <div style={{ fontSize: taille * (interieur ? 0.21 : 0.25), fontWeight: 800, letterSpacing: '-0.04em', lineHeight: 1 }}>
            {approx && valeur != null && <span style={{ fontSize: taille * 0.12, opacity: 0.6, marginRight: 1 }}>≈</span>}
            {valeur != null
              ? <><Nombre valeur={valeur} decimales={decimales} /><span style={{ fontSize: taille * 0.11, opacity: 0.6 }}>{suffixe}</span></>
              : '–'}
          </div>
          <div style={{ fontSize: Math.max(9, taille * 0.062), letterSpacing: '.12em', color: 'var(--muted)', marginTop: taille * 0.03 }}>{titre}</div>
          {sous && <div style={{ fontSize: Math.max(9, taille * 0.07), color: interieur?.couleur ?? 'var(--muted)', marginTop: 2, fontWeight: 650 }}>{sous}</div>}
        </div>
      </div>
    </div>
  )
}
