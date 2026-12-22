/** Ton âge biologique estimé : le chiffre, ce qui te rajeunit ou te vieillit, et d'où ça vient (Profil › Pierre) */
import { useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { ageBiologique, AGE_MIN, evolutionAge, METHODE, type Facteur } from '../lib/age'
import type { Donnees } from '../lib/types'
import { vibrer } from '../lib/vibrer'
import { Monture, type NomGlyphe } from './Glyphe'

const PICTO: Record<Facteur['id'], NomGlyphe> = { vo2: 'poumons', fc: 'coeur', pas: 'endurance', sommeil: 'recup' }
const ans = (x: number) => { const v = Math.abs(x).toFixed(1).replace('.', ','); return `${v} an${Math.abs(x) >= 1.95 ? 's' : ''}` }
const signe = (x: number) => (Math.abs(x) < 0.05 ? 'neutre' : `${x < 0 ? '−' : '+'}${ans(x)}`)
const teinte = (x: number) => (Math.abs(x) < 0.05 ? 'var(--muted)' : x < 0 ? 'var(--green)' : 'var(--red)')

function Ligne({ f, max, ouvert, basculer }: { f: Facteur; max: number; ouvert: boolean; basculer: () => void }) {
  const c = teinte(f.annees), part = max ? Math.min(1, Math.abs(f.annees) / max) * 50 : 0
  return (
    <div style={{ borderTop: '1px solid var(--line)' }}>
      <button onClick={basculer} aria-expanded={ouvert} style={{ display: 'flex', gap: 13, alignItems: 'center', width: '100%', textAlign: 'left', padding: '12px 0' }}>
        <Monture nom={PICTO[f.id]} couleur={c} taille={38} />
        <span style={{ flex: 1, minWidth: 0 }}>
          <span className="row" style={{ alignItems: 'baseline' }}>
            <span style={{ fontWeight: 500, fontSize: 15 }}>{f.nom}</span>
            <span className="small" style={{ color: c, whiteSpace: 'nowrap' }}>{signe(f.annees)}</span>
          </span>
          <span className="small muted" style={{ display: 'block', margin: '1px 0 8px', fontSize: 12 }}>{f.toi}, {f.repere}</span>
          {/* Le milieu = ton âge réel ; à gauche tu rajeunis, à droite tu vieillis */}
          <span style={{ display: 'block', position: 'relative', height: 4, borderRadius: 99, background: 'var(--card-2)' }}>
            <span style={{ position: 'absolute', top: 0, bottom: 0, borderRadius: 99, background: c, width: `${part}%`, [f.annees < 0 ? 'right' : 'left']: '50%' }} />
            <span style={{ position: 'absolute', left: '50%', top: -3, bottom: -3, width: 1, background: 'rgba(255,255,255,.3)' }} />
          </span>
        </span>
      </button>
      <AnimatePresence>
        {ouvert && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: 'hidden' }}>
            <p className="small muted" style={{ margin: '0 0 12px', lineHeight: 1.5 }}>{f.explication} <a href={f.source.url} target="_blank" rel="noreferrer" style={{ color: 'var(--text)' }}>{f.source.nom}</a></p>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function AgeBiologique({ d }: { d: Donnees }) {
  const a = useMemo(() => ageBiologique(d), [d])
  const evolution = useMemo(() => (a ? evolutionAge(d, a) : null), [d, a])
  const [ouvert, setOuvert] = useState<string | null>(null)
  const basculer = (id: string) => { vibrer(6); setOuvert(ouvert === id ? null : id) }
  if (!a) return <div className="card"><p className="small muted" style={{ margin: 0, lineHeight: 1.5 }}>Pas encore calculable : il faut ton âge et ton sexe (lus dans ton profil Garmin à la synchro) et une semaine de nuits avec la montre, ou une course en extérieur.</p></div>
  const ecart = a.age - a.reel, max = Math.max(...a.facteurs.map((f) => Math.abs(f.annees)))
  return (
    <div className="card" style={{ paddingBottom: 6 }}>
      <div style={{ textAlign: 'center', padding: '8px 0 18px' }}>
        <div style={{ fontSize: 58, fontWeight: 200, lineHeight: 1.05, letterSpacing: '-0.03em' }}>{a.age}<span style={{ fontSize: 20, fontWeight: 300, letterSpacing: 0, marginLeft: 7 }}>ans</span></div>
        <div style={{ marginTop: 6, color: teinte(ecart), fontSize: 14.5 }}>
          {ecart === 0 ? `Pile ton âge réel (${a.reel} ans)` : `${Math.abs(ecart)} an${Math.abs(ecart) > 1 ? 's' : ''} de ${ecart < 0 ? 'moins' : 'plus'} que ton âge réel (${a.reel})`}
        </div>
        {a.plancher && <p className="small muted" style={{ margin: '8px auto 0', maxWidth: 290, lineHeight: 1.5 }}>C'est le minimum de l'échelle : avant {AGE_MIN} ans, un corps n'a pas fini de grandir. Ton avance se lit dans le détail.</p>}
        {evolution != null && Math.abs(evolution) >= 0.1 && <p className="small" style={{ margin: '8px 0 0', color: teinte(evolution) }}>{evolution < 0 ? 'Rajeuni' : 'Vieilli'} de {ans(evolution)} en un mois</p>}
      </div>
      {a.facteurs.map((f) => <Ligne key={f.id} f={f} max={max} ouvert={ouvert === f.id} basculer={() => basculer(f.id)} />)}
      <div style={{ borderTop: '1px solid var(--line)', padding: '12px 0' }}>
        {a.manque.length > 0 && <p className="small muted" style={{ margin: '0 0 8px', lineHeight: 1.5 }}>Il manque : {a.manque.join(', ')}.</p>}
        <p className="small muted" style={{ margin: 0, fontSize: 11.5, lineHeight: 1.5 }}>
          Estimation sur tes 28 derniers jours, pas un examen médical. Les études portent surtout sur des plus de 30 ans : avant, c'est encore plus approximatif. <a href={METHODE.url} target="_blank" rel="noreferrer" style={{ color: 'var(--text)' }}>La méthode</a>
        </p>
      </div>
    </div>
  )
}
