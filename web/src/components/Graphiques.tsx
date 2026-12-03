import { Area, AreaChart, Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { ReactNode } from 'react'
import { dateCourte } from '../lib/dates'

const axe = { stroke: '#5d636d', fontSize: 11, tickLine: false, axisLine: false }
const bulle = {
  contentStyle: { background: '#0d0f13', border: '1px solid #1b1e24', borderRadius: 12, fontSize: 13 },
  labelFormatter: (l: unknown) => dateCourte(String(l)),
  cursor: { fill: '#ffffff08', stroke: '#ffffff20' },
}

export interface Serie { cle: string; nom: string; couleur: string; pointille?: boolean; pile?: boolean }

export function Graphique({ titre, donnees, series, type = 'ligne', hauteur = 170, domaine, extra }: {
  titre: string; donnees: object[]; series: Serie[]; type?: 'ligne' | 'barres' | 'aire'
  hauteur?: number; domaine?: [number | string, number | string]; extra?: ReactNode
}) {
  const communs = { data: donnees, margin: { top: 6, right: 12, left: -18, bottom: 0 } }
  const grille = <CartesianGrid vertical={false} stroke="#15181d" />
  const x = <XAxis dataKey="jour" {...axe} tickFormatter={dateCourte} minTickGap={24} />
  const y = <YAxis {...axe} domain={domaine ?? ['auto', 'auto']} width={44} />
  return (
    <div className="card chart-card">
      <div className="row" style={{ paddingRight: 8 }}><h4>{titre}</h4>{extra}</div>
      <ResponsiveContainer width="100%" height={hauteur}>
        {type === 'barres' ? (
          <BarChart {...communs}>{grille}{x}{y}<Tooltip {...bulle} />
            {series.map((s) => <Bar key={s.cle} dataKey={s.cle} name={s.nom} fill={s.couleur} radius={s.pile ? 0 : [4, 4, 0, 0]} stackId={s.pile ? 'p' : undefined} />)}
          </BarChart>
        ) : type === 'aire' ? (
          <AreaChart {...communs}>{grille}{x}{y}<Tooltip {...bulle} />
            <defs>{series.map((s) => (
              <linearGradient key={s.cle} id={`g-${s.cle}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={s.couleur} stopOpacity={0.35} /><stop offset="100%" stopColor={s.couleur} stopOpacity={0} />
              </linearGradient>))}
            </defs>
            {series.map((s) => <Area key={s.cle} type="monotone" dataKey={s.cle} name={s.nom} stroke={s.couleur} strokeWidth={2} fill={`url(#g-${s.cle})`} connectNulls />)}
          </AreaChart>
        ) : (
          <LineChart {...communs}>{grille}{x}{y}<Tooltip {...bulle} />
            {series.map((s) => <Line key={s.cle} type="monotone" dataKey={s.cle} name={s.nom} stroke={s.couleur} strokeWidth={2}
              dot={false} strokeDasharray={s.pointille ? '5 5' : undefined} connectNulls />)}
          </LineChart>
        )}
      </ResponsiveContainer>
    </div>
  )
}
