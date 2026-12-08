import { useEffect, useState, type ReactNode } from 'react'
import { motion } from 'motion/react'
import { vibrer } from '../../lib/vibrer'
import { OR } from './commun'

/** Un bouton qui demande confirmation (2e appui) avant de dépenser */
export function Confirmer({ texte, confirmer, faire, couleur = OR, desactive, plein }: {
  texte: ReactNode; confirmer: ReactNode; faire: () => void; couleur?: string; desactive?: boolean; plein?: boolean
}) {
  const [arme, setArme] = useState(false)
  useEffect(() => { if (!arme) return; const t = setTimeout(() => setArme(false), 3000); return () => clearTimeout(t) }, [arme])
  return (
    <motion.button whileTap={{ scale: 0.92 }} disabled={desactive}
      onClick={(e) => { e.stopPropagation(); if (arme) { setArme(false); faire() } else { vibrer(6); setArme(true) } }}
      style={{ padding: plein ? '12px 14px' : '6px 11px', width: plein ? '100%' : undefined, borderRadius: 99, fontSize: plein ? 15 : 12.5, fontWeight: 600, whiteSpace: 'nowrap',
        opacity: desactive ? 0.4 : 1, transition: 'background .2s, color .2s',
        background: arme ? couleur : `color-mix(in srgb, ${couleur} 14%, transparent)`, color: arme ? '#0b0c0f' : couleur,
        border: `1px solid color-mix(in srgb, ${couleur} 45%, transparent)` }}>
      {arme ? confirmer : texte}
    </motion.button>
  )
}
