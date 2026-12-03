import type React from 'react'
import { motion } from 'motion/react'
import { Nombre } from './Nombre'

export const COULEURS = { '🟢': 'var(--green)', '🟡': 'var(--yellow)', '🔴': 'var(--red)' } as const

/** Un anneau qui se remplit à l'ouverture (récupération, sommeil, effort...) */
export function Anneau({ valeur, max = 100, couleur, taille = 190, epaisseur, titre, suffixe = '%', decimales = 0, delai = 0, interieur, sous, approx, couronne }: {
  valeur: number | null; max?: number; couleur: string; taille?: number; epaisseur?: number
  titre: string; suffixe?: string; decimales?: number; delai?: number
  interieur?: { valeur: number; max?: number; couleur: string } | null   // 2e anneau plus fin, à l'intérieur
  sous?: string | null        // petite ligne sous le titre
  approx?: boolean            // valeur estimée : affiche « ≈ »
  couronne?: [string, string, string] | true   // halo d'éclipse qui tourne derrière (couleurs, ou celles par défaut)
}) {
  const ep = epaisseur ?? Math.max(5, taille * 0.05)
  const r = (taille - ep) / 2
  const circonference = 2 * Math.PI * r
  const part = valeur == null ? 0 : Math.min(1, Math.max(0, valeur / max))
  const id = `lueur-${titre.replace(/\W/g, '')}`
  return (
    <div style={{ position: 'relative', width: taille, height: taille }}>
      {couronne && (
        <>
          <div className="couronne" style={{ inset: -taille * 0.09, ...(couronne === true ? {} : { '--c1': couronne[0], '--c2': couronne[1], '--c3': couronne[2] }) } as React.CSSProperties} />
          <div style={{ position: 'absolute', inset: ep * 0.2, borderRadius: '50%', background: 'var(--bg)', boxShadow: `inset 0 0 ${taille * 0.15}px ${couleur}22` }} />
        </>
      )}
      <svg width={taille} height={taille} style={{ transform: 'rotate(-90deg)', overflow: 'visible', position: 'relative' }}>
        <defs>
          <filter id={id} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation={taille / 40} result="flou" />
            <feMerge><feMergeNode in="flou" /><feMergeNode in="SourceGraphic" /></feMerge>
          </filter>
        </defs>
        <circle cx={taille / 2} cy={taille / 2} r={r} fill="none" stroke="rgba(255,255,255,.06)" strokeWidth={ep} />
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
              <circle cx={taille / 2} cy={taille / 2} r={ri} fill="none" stroke="rgba(255,255,255,.06)" strokeWidth={ep * 0.45} />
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
          <div style={{ fontSize: taille * (interieur ? 0.22 : 0.26), fontWeight: 200, letterSpacing: '-0.03em', lineHeight: 1 }}>
            {approx && valeur != null && <span style={{ fontSize: taille * 0.12, color: 'var(--muted)', marginRight: 1 }}>≈</span>}
            {valeur != null
              ? <><Nombre valeur={valeur} decimales={decimales} /><span style={{ fontSize: taille * 0.1, color: 'var(--muted)' }}>{suffixe}</span></>
              : '–'}
          </div>
          <div style={{ fontSize: Math.max(8.5, taille * 0.055), letterSpacing: '.2em', color: 'var(--muted)', marginTop: taille * 0.04 }}>{titre}</div>
          {sous && <div style={{ fontSize: Math.max(9, taille * 0.07), color: interieur?.couleur ?? 'var(--muted)', marginTop: 3, fontWeight: 500 }}>{sous}</div>}
        </div>
      </div>
    </div>
  )
}
