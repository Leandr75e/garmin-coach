import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { comparaisons, type Comparaison } from '../lib/monde'
import type { Donnees } from '../lib/types'
import { vibrer } from '../lib/vibrer'

const OR = '#e6c178', MENTHE = '#3ddc97'
const elite = (c: Comparaison) => (c.percentile != null && c.percentile >= 90) || /athlète|×/.test(c.rang)

/** Une comparaison : ta valeur, ton rang, ta position sur la barre, et à qui tu es comparé */
function Carte({ c, i, compact }: { c: Comparaison; i: number; compact?: boolean }) {
  const [ouvert, setOuvert] = useState(false)
  const couleur = elite(c) ? OR : (c.percentile != null && c.percentile < 35) || /^Sous|Au-dessus des repères/.test(c.rang) ? 'var(--muted)' : MENTHE
  return (
    <motion.div className="card" role="button" tabIndex={0} onClick={() => { vibrer(6); setOuvert((x) => !x) }}
      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 * i }}
      style={{ width: '100%', textAlign: 'left', display: 'block', position: 'relative', overflow: 'hidden', cursor: 'pointer',
        ...(elite(c) ? { background: `linear-gradient(150deg, ${OR}12, transparent 65%), var(--card)`, borderColor: `${OR}38` } : {}) }}>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div style={{ minWidth: 0 }}>
          <div className="small muted" style={{ letterSpacing: '.06em' }}>{c.emoji} {c.titre}{c.estime ? ' · estimé' : ''}</div>
          <div style={{ fontSize: 30, fontWeight: 200, lineHeight: 1.15, marginTop: 2 }}>{c.toi}</div>
        </div>
        <span style={{ flex: 'none', padding: '5px 10px', borderRadius: 99, fontSize: 12.5, fontWeight: 600, color: couleur,
          background: `color-mix(in srgb, ${couleur} 12%, transparent)`, border: `1px solid color-mix(in srgb, ${couleur} 35%, transparent)`,
          boxShadow: elite(c) ? `0 0 16px ${OR}33` : 'none' }}>{c.rang}</span>
      </div>
      {c.percentile != null && (
        <div style={{ position: 'relative', height: 4, borderRadius: 4, background: 'rgba(255,255,255,.06)', margin: '12px 0 4px' }}>
          <motion.div initial={{ width: 0 }} animate={{ width: `${c.percentile}%` }} transition={{ delay: 0.2 + 0.05 * i, duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
            style={{ height: '100%', borderRadius: 4, background: `linear-gradient(90deg, color-mix(in srgb, ${couleur} 30%, transparent), ${couleur})`, boxShadow: `0 0 10px ${couleur}66` }} />
          <div style={{ position: 'absolute', left: '50%', top: -3, bottom: -3, width: 1, background: 'rgba(255,255,255,.25)' }} title="moyenne" />
        </div>
      )}
      {c.percentile != null && <div className="row small muted" style={{ fontSize: 10.5 }}><span>0</span><span>moyenne</span><span>100</span></div>}
      {!compact && <p className="small" style={{ margin: '10px 0 0', lineHeight: 1.5, color: '#d4d7dd' }}>{c.verdict}</p>}
      {ouvert && (
        <div className="small muted" style={{ marginTop: 10, lineHeight: 1.55, borderTop: '1px solid var(--line)', paddingTop: 10 }}>
          <div>👥 Comparé à : {c.groupe}</div>
          <div>📏 Repère : {c.repere}</div>
          <div>📚 Source : <a href={c.source.url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} style={{ color: 'var(--text)' }}>{c.source.nom}</a></div>
          <div style={{ marginTop: 4, fontSize: 11 }}>Ordre de grandeur calculé entre les repères publiés, pas un classement officiel.</div>
        </div>
      )}
    </motion.div>
  )
}

/** L'écran complet (onglet Bilan › Monde) */
export function Monde({ d }: { d: Donnees }) {
  const liste = useMemo(() => comparaisons(d), [d])
  if (!liste.length) return <p className="muted small">Les comparaisons arrivent dès la prochaine synchro (il faut ton âge, ton sexe et quelques nuits).</p>
  const top10 = liste.filter((c) => c.percentile != null && c.percentile >= 90)
  return (
    <div>
      <div className="card" style={{ textAlign: 'center', padding: '22px 16px', position: 'relative', overflow: 'hidden', background: `linear-gradient(160deg, ${OR}10, transparent 60%), var(--card)`, borderColor: `${OR}30` }}>
        <div style={{ position: 'relative', width: 74, height: 74, margin: '0 auto 12px' }}>
          <div className="couronne" style={{ inset: -12 }} />
          <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: 'var(--bg)', display: 'grid', placeItems: 'center', fontSize: 30 }}>🌍</div>
        </div>
        <div style={{ fontSize: 22, fontWeight: 250 }}>
          {top10.length ? <>Top 10 % sur <strong style={{ fontWeight: 500, color: OR }}>{top10.length} indicateur{top10.length > 1 ? 's' : ''}</strong></> : 'Toi vs le monde'}
        </div>
        <div className="small muted" style={{ marginTop: 6 }}>Touche une carte pour voir à qui tu es comparé et la source.</div>
      </div>
      <div style={{ marginTop: 10 }}>{liste.map((c, i) => <Carte key={c.id} c={c} i={i} />)}</div>
    </div>
  )
}

/** Version courte pour le Profil : tes 2 meilleurs classements */
export function MondeApercu({ d, voir }: { d: Donnees; voir?: () => void }) {
  const liste = useMemo(() => comparaisons(d).filter((c) => c.percentile != null).slice(0, 2), [d])
  if (!liste.length) return null
  return (
    <>
      <div className="row" style={{ margin: '28px 4px 10px' }}>
        <span className="section-title" style={{ margin: 0 }}>Toi vs le monde</span>
        {voir && <button className="chip" onClick={() => { vibrer(); voir() }}>Tout voir ›</button>}
      </div>
      {liste.map((c, i) => <Carte key={c.id} c={c} i={i} compact />)}
    </>
  )
}
