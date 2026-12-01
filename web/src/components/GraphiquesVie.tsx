import { motion } from 'motion/react'
import { Area, AreaChart, Bar, BarChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Anneau } from './Anneau'
import { aujourdhui, dateCourte, decaler, lundi } from '../lib/dates'
import type { Donnees } from '../lib/types'
import {
  clePeriodeMois, clePeriodeSaison, compteHebdo, defiDuMois, etapesFaites, historiqueJours, historiqueSemaines,
  missionsDeLaSemaine, queteDeSaison,
} from '../lib/vie'

const bulle = { contentStyle: { background: '#18202a', border: '1px solid #222c38', borderRadius: 12, fontSize: 13 }, cursor: { fill: '#ffffff08' } }

/** Les 3 anneaux : semaine, mois, saison (le jour est dans la carte du haut) */
export function AnneauxMissions({ d }: { d: Donnees }) {
  const jour = aujourdhui(), l = lundi(jour)
  const hebdo = missionsDeLaSemaine(l)
  const partSemaine = hebdo.reduce((t, m) => t + Math.min(1, compteHebdo(d, m, l) / m.cible), 0) / hebdo.length
  const mois = defiDuMois(jour), saison = queteDeSaison(jour)
  const partMois = etapesFaites(d, `mois_${clePeriodeMois(jour)}`, mois.etapes.length).filter(Boolean).length / mois.etapes.length
  const partSaison = etapesFaites(d, `saison_${clePeriodeSaison(jour)}`, saison.etapes.length).filter(Boolean).length / saison.etapes.length
  const anneaux: [string, number, string][] = [
    ['SEMAINE', partSemaine, '#4ea1ff'], ['MOIS', partMois, '#f5c518'], ['SAISON', partSaison, '#a371f7'],
  ]
  return (
    <div className="card" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', justifyItems: 'center', padding: '16px 6px' }}>
      {anneaux.map(([t, p, c], i) => <Anneau key={t} valeur={Math.round(p * 100)} couleur={c} taille={84} titre={t} delai={i * 0.12} />)}
    </div>
  )
}

/** Calendrier façon GitHub : une case par jour, plus c'est vert plus tu as fait de missions */
export function Calendrier({ d }: { d: Donnees }) {
  const jours = new Map(historiqueJours(d).map((x) => [x.jour, x.score]))
  const fin = aujourdhui(), debut = decaler(lundi(fin), -7 * 11)
  const semaines = Array.from({ length: 12 }, (_, s) => Array.from({ length: 7 }, (_, i) => decaler(debut, s * 7 + i)))
  const couleur = (s: number | undefined) => s == null ? 'var(--card-2)' : s === 1 ? '#f5c518' : s >= 0.8 ? '#16c784' : s >= 0.6 ? '#16c784aa' : s >= 0.4 ? '#16c78466' : s > 0 ? '#16c78433' : '#ff4d4f44'
  return (
    <div className="card">
      <div style={{ display: 'grid', gridTemplateColumns: '14px repeat(12, 1fr)', gap: 4 }}>
        <div style={{ display: 'grid', gridTemplateRows: 'repeat(7, 1fr)', gap: 4, fontSize: 9, color: 'var(--muted)' }}>
          {['L', '', 'M', '', 'V', '', 'D'].map((x, i) => <span key={i} style={{ lineHeight: '14px' }}>{x}</span>)}
        </div>
        {semaines.map((sem, s) => (
          <div key={s} style={{ display: 'grid', gridTemplateRows: 'repeat(7, 1fr)', gap: 4 }}>
            {sem.map((j) => (
              <motion.div key={j} title={`${dateCourte(j)} : ${jours.has(j) ? Math.round(jours.get(j)! * 100) + ' %' : '–'}`}
                initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: s * 0.03 }}
                style={{ aspectRatio: '1', borderRadius: 4, background: j > fin ? 'transparent' : couleur(jours.get(j)), outline: j === fin ? '1.5px solid var(--text)' : 'none' }} />
            ))}
          </div>
        ))}
      </div>
      <div className="row small muted" style={{ marginTop: 10 }}>
        <span>{dateCourte(debut)}</span>
        <span style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
          moins {['#16c78433', '#16c78466', '#16c784aa', '#16c784', '#f5c518'].map((c) => <span key={c} style={{ width: 10, height: 10, borderRadius: 3, background: c }} />)} parfait
        </span>
      </div>
    </div>
  )
}

/** XP gagnés / perdus par semaine + total cumulé */
export function GraphiquesXp({ d }: { d: Donnees }) {
  const semaines = historiqueSemaines(d)
  let cumul = 0
  const total = historiqueJours(d).map((x) => ({ jour: x.jour, xp: (cumul += x.gain - x.perte) }))
  return (
    <>
      <div className="card chart-card">
        <h4>XP par semaine</h4>
        <ResponsiveContainer width="100%" height={150}>
          <BarChart data={semaines} stackOffset="sign" margin={{ top: 6, right: 12, left: -18, bottom: 0 }}>
            <XAxis dataKey="jour" tickFormatter={dateCourte} stroke="#5b6776" fontSize={11} tickLine={false} axisLine={false} />
            <YAxis stroke="#5b6776" fontSize={11} tickLine={false} axisLine={false} width={44} />
            <Tooltip {...bulle} labelFormatter={(x) => `Semaine du ${dateCourte(String(x))}`} />
            <ReferenceLine y={0} stroke="#2a3542" />
            <Bar dataKey="gain" name="gagnés" stackId="x" fill="#16c784" radius={[4, 4, 0, 0]} />
            <Bar dataKey="perte" name="perdus" stackId="x" fill="#ff4d4f" radius={[0, 0, 4, 4]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
      {total.length > 1 && (
        <div className="card chart-card">
          <h4>Total XP vie</h4>
          <ResponsiveContainer width="100%" height={140}>
            <AreaChart data={total} margin={{ top: 6, right: 12, left: -18, bottom: 0 }}>
              <defs><linearGradient id="xpvie" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#a371f7" stopOpacity={0.4} /><stop offset="100%" stopColor="#a371f7" stopOpacity={0} /></linearGradient></defs>
              <XAxis dataKey="jour" tickFormatter={dateCourte} stroke="#5b6776" fontSize={11} tickLine={false} axisLine={false} minTickGap={24} />
              <YAxis stroke="#5b6776" fontSize={11} tickLine={false} axisLine={false} width={44} />
              <Tooltip {...bulle} labelFormatter={(x) => dateCourte(String(x))} />
              <Area type="monotone" dataKey="xp" name="XP" stroke="#a371f7" strokeWidth={2.5} fill="url(#xpvie)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      )}
    </>
  )
}
