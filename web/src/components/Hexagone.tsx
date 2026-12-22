/** 🕸️ L'hexagone de tes 6 caractéristiques, taillé comme une pierre : chaque côté a une facette claire et une facette sombre. */
import { useEffect, useId, useState } from 'react'
import { animate } from 'motion/react'
import type { Carac, IdCarac } from '../lib/caracteristiques'
import { vibrer } from '../lib/vibrer'

const L = 340, H = 326, CX = L / 2, CY = H / 2 - 2, R = 108
const pt = (k: number, v: number) => { const a = -Math.PI / 2 + (k * Math.PI) / 3; return [CX + Math.cos(a) * R * v, CY + Math.sin(a) * R * v] as const }
const milieu = (a: readonly number[], b: readonly number[]) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2] as const
// La lumière vient d'en haut à gauche, comme sur la pierre : clarté des deux moitiés de chaque branche
const CLARTE = [[0.62, 0.4], [0.34, 0.24], [0.2, 0.17], [0.2, 0.26], [0.34, 0.44], [0.56, 0.7]]
const ecrire = (...p: (readonly number[])[]) => p.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ')

export function Hexagone({ actuel, avant, choisie, choisir, anime = true }: {
  actuel: Carac[]; avant?: Carac[]; choisie?: IdCarac | null; choisir?: (id: IdCarac) => void; anime?: boolean
}) {
  const [t, setT] = useState(anime ? 0 : 1)
  const id = useId().replace(/\W/g, '')
  useEffect(() => {
    if (!anime) return
    const a = animate(0, 1, { duration: 1.1, ease: [0.16, 1, 0.3, 1], onUpdate: setT })
    return () => a.stop()
  }, [anime])
  const p = actuel.map((c, k) => pt(k, Math.max(0.05, c.valeur / 100) * t))
  return (
    <svg viewBox={`0 0 ${L} ${H}`} className="hexagone" role="img" aria-label={`Tes caractéristiques : ${actuel.map((c) => `${c.nom} ${c.valeur}`).join(', ')}`}>
      <defs>
        <linearGradient id={`bord-${id}`} x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff" /><stop offset=".5" stopColor="var(--accent)" /><stop offset="1" stopColor="var(--accent-2)" /></linearGradient>
        <radialGradient id={`fond-${id}`}><stop offset="0" stopColor="var(--accent)" stopOpacity=".1" /><stop offset="1" stopColor="var(--accent)" stopOpacity="0" /></radialGradient>
      </defs>
      <circle cx={CX} cy={CY} r={R * 1.3} fill={`url(#fond-${id})`} />
      {[1 / 3, 2 / 3, 1].map((f) => <polygon key={f} points={ecrire(...actuel.map((_, k) => pt(k, f)))} fill="#fff" fillOpacity={0.012} stroke="#fff" strokeOpacity={f === 1 ? 0.13 : 0.05} />)}
      {actuel.map((c, k) => { const [x, y] = pt(k, 1); return <line key={c.id} x1={CX} y1={CY} x2={x} y2={y} stroke="#fff" strokeOpacity=".05" /> })}
      {/* Les facettes : deux par branche, de la crête vers le milieu des arêtes voisines */}
      {actuel.map((c, k) => {
        const avantLui = milieu(p[(k + 5) % 6], p[k]), apresLui = milieu(p[k], p[(k + 1) % 6])
        return (
          <g key={c.id} fill={c.couleur}>
            <polygon points={ecrire([CX, CY], avantLui, p[k])} fillOpacity={CLARTE[k][0]} />
            <polygon points={ecrire([CX, CY], p[k], apresLui)} fillOpacity={CLARTE[k][1]} />
            <line x1={CX} y1={CY} x2={p[k][0]} y2={p[k][1]} stroke="#fff" strokeOpacity=".3" strokeWidth=".8" />
          </g>
        )
      })}
      <polygon points={ecrire(...p)} fill="none" stroke={`url(#bord-${id})`} strokeWidth="1.6" strokeLinejoin="round" />
      {avant && <polygon points={ecrire(...avant.map((c, k) => pt(k, Math.max(0.05, c.valeur / 100) * t)))} fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth="1.1" strokeDasharray="2 4" strokeLinejoin="round" />}
      {actuel.map((c, k) => <circle key={c.id} cx={p[k][0]} cy={p[k][1]} r={choisie === c.id ? 4.5 : 2.4} fill="#fff" />)}
      {/* Les étiquettes (touche-les pour le détail) */}
      {actuel.map((c, k) => {
        const [x, y] = pt(k, k % 3 === 0 ? 1.24 : 1.13), cote = k % 3 === 0 ? 'middle' : k < 3 ? 'start' : 'end', sel = choisie === c.id
        const toucher = choisir && (() => { vibrer(6); choisir(c.id) })
        return (
          <g key={c.id} role={toucher && 'button'} tabIndex={toucher && 0} aria-label={toucher && `${c.nom} : ${c.valeur} sur 100`} onClick={toucher}
            onKeyDown={toucher && ((e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toucher() } })}>
            <rect x={cote === 'middle' ? x - 44 : cote === 'start' ? x - 6 : x - 74} y={y - 22} width={cote === 'middle' ? 88 : 80} height={44} fill="transparent" />
            <text x={x} y={y - 3} textAnchor={cote} fontSize="12" fill={sel ? c.couleur : 'var(--muted)'} fontWeight={sel ? 600 : 400}>{c.nom}</text>
            <text x={x} y={y + 16} textAnchor={cote} fontSize="19" fontWeight="250" fill={sel ? c.couleur : 'var(--text)'}>{c.valeur}</text>
          </g>
        )
      })}
    </svg>
  )
}
