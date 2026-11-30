import { useState } from 'react'
import { motion } from 'motion/react'
import { Fiche } from './Fiche'
import { NIVEAUX_TROPHEE, niveauTrophee, profil, type Badge, type Trophee } from '../lib/gamification'
import { nb } from '../lib/dates'
import type { Donnees } from '../lib/types'
import { vibrer } from '../lib/vibrer'

export function BarreAnimee({ part, couleur, hauteur = 10, delai = 0 }: { part: number; couleur: string; hauteur?: number; delai?: number }) {
  return (
    <div style={{ height: hauteur, borderRadius: 99, background: 'var(--card-2)', overflow: 'hidden' }}>
      <motion.div initial={{ width: 0 }} animate={{ width: `${Math.max(0, Math.min(1, part)) * 100}%` }} transition={{ delay: delai, duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
        style={{ height: '100%', borderRadius: 99, background: `linear-gradient(90deg, color-mix(in srgb, ${couleur} 55%, transparent), ${couleur})` }} />
    </div>
  )
}

/** Niveau global (sport + vie + trophées) */
export function CarteNiveau({ d }: { d: Donnees }) {
  const p = profil(d)
  const r = 34, c = 2 * Math.PI * r
  return (
    <motion.div className="card" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      style={{ background: 'linear-gradient(135deg, #1a1f3a, var(--card) 70%)', borderColor: '#2b3260' }}>
      <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
        <div style={{ position: 'relative', width: 80, height: 80, flex: 'none' }}>
          <svg width={80} height={80} style={{ transform: 'rotate(-90deg)' }}>
            <circle cx={40} cy={40} r={r} fill="none" stroke="#2b3260" strokeWidth={7} />
            <motion.circle cx={40} cy={40} r={r} fill="none" stroke="#a371f7" strokeWidth={7} strokeLinecap="round" strokeDasharray={c}
              initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - p.part) }} transition={{ duration: 1.2, delay: 0.2 }} />
          </svg>
          <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}>
            <div><div style={{ fontSize: 10, color: 'var(--muted)', letterSpacing: '.1em' }}>NIV.</div><div style={{ fontSize: 28, fontWeight: 800, lineHeight: 1 }}>{p.niveau}</div></div>
          </div>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 800, fontSize: 18 }}>{p.titre}</div>
          <div className="small muted" style={{ margin: '2px 0 8px' }}>{p.xp} XP · encore {p.reste} XP pour le niveau {p.niveau + 1}</div>
          <BarreAnimee part={p.part} couleur="#a371f7" hauteur={8} delai={0.3} />
          <div className="small muted" style={{ marginTop: 6 }}>🏋️ {p.xpSport} · 🌱 {p.xpVie} · 🏆 {p.xpTrophees} XP</div>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', marginTop: 14, gap: 6, textAlign: 'center' }}>
        {[['💪', p.seances, 'séances'], ['🏃', Math.round(p.km), 'km'], ['🏆', p.records, 'records'], ['🚩', p.paliers, 'paliers']].map(([e, v, l]) => (
          <div key={l as string}><div style={{ fontWeight: 800, fontSize: 18 }}>{e} {v}</div><div className="small muted">{l}</div></div>
        ))}
      </div>
    </motion.div>
  )
}

export function GrilleBadges({ liste }: { liste: Badge[] }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
      {liste.map((b, i) => (
        <motion.div key={b.id} initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: Math.min(i, 15) * 0.03 }}
          style={{ padding: '12px 6px', borderRadius: 16, textAlign: 'center', background: b.ok ? 'linear-gradient(160deg, #2a2410, var(--card))' : 'var(--card)',
            border: `1px solid ${b.ok ? '#6b5a1a' : 'var(--line)'}` }}>
          <div style={{ fontSize: 28, filter: b.ok ? 'drop-shadow(0 0 8px #f5c51866)' : 'grayscale(1) opacity(.35)' }}>{b.emoji}</div>
          <div style={{ fontSize: 12, fontWeight: 700, marginTop: 4 }}>{b.nom}</div>
          <div style={{ fontSize: 10.5, color: 'var(--muted)', marginTop: 2, lineHeight: 1.3 }}>{b.ok ? b.desc : `🔒 ${b.avance ?? b.desc}`}</div>
        </motion.div>
      ))}
    </div>
  )
}

/** La salle des trophées : chaque trophée monte de bronze à platine */
export function SalleTrophees({ liste }: { liste: Trophee[] }) {
  const [ouvert, setOuvert] = useState<Trophee | null>(null)
  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
        {liste.map((tr, i) => {
          const n = niveauTrophee(tr)
          const coul = n ? NIVEAUX_TROPHEE[n - 1].couleur : '#3a4552'
          const suivant = tr.seuils[n]
          const precedent = n ? tr.seuils[n - 1] : 0
          return (
            <motion.button key={tr.id} whileTap={{ scale: 0.94 }} onClick={() => { vibrer(); setOuvert(tr) }}
              initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 15) * 0.03 }}
              style={{ padding: '12px 6px 10px', borderRadius: 16, textAlign: 'center', background: n ? `linear-gradient(165deg, color-mix(in srgb, ${coul} 18%, var(--card)), var(--card) 70%)` : 'var(--card)',
                border: `1px solid ${n ? `color-mix(in srgb, ${coul} 45%, transparent)` : 'var(--line)'}` }}>
              <div style={{ width: 46, height: 46, margin: '0 auto', borderRadius: 99, display: 'grid', placeItems: 'center', fontSize: 22,
                background: n ? `radial-gradient(circle at 35% 30%, #fff6, ${coul})` : 'var(--card-2)', boxShadow: n ? `0 0 16px ${coul}55` : 'none',
                filter: n ? 'none' : 'grayscale(1) opacity(.5)' }}>{tr.emoji}</div>
              <div style={{ fontSize: 12, fontWeight: 700, marginTop: 6 }}>{tr.nom}</div>
              <div style={{ fontSize: 10.5, color: n ? coul : 'var(--muted)', fontWeight: 650 }}>{n ? NIVEAUX_TROPHEE[n - 1].nom : 'À débloquer'}</div>
              <div style={{ display: 'flex', gap: 3, justifyContent: 'center', margin: '6px 0 5px' }}>
                {NIVEAUX_TROPHEE.map((nv, k) => <span key={k} style={{ width: 7, height: 7, borderRadius: 9, background: k < n ? nv.couleur : 'var(--line)' }} />)}
              </div>
              {suivant != null && <BarreAnimee part={(tr.valeur - precedent) / (suivant - precedent)} couleur={NIVEAUX_TROPHEE[n].couleur} hauteur={4} />}
            </motion.button>
          )
        })}
      </div>
      <Fiche ouverte={!!ouvert} fermer={() => setOuvert(null)} titre={ouvert ? `${ouvert.emoji} ${ouvert.nom}` : ''}>
        {ouvert && (
          <div>
            <p className="muted" style={{ marginTop: 0 }}>{ouvert.desc} · actuellement <strong style={{ color: 'var(--text)' }}>{nb(ouvert.valeur, ouvert.valeur % 1 ? 1 : 0)} {ouvert.unite}</strong></p>
            {NIVEAUX_TROPHEE.map((nv, k) => {
              const ok = ouvert.valeur >= ouvert.seuils[k]
              return (
                <div key={k} className="row" style={{ padding: '12px 0', borderTop: '1px solid var(--line)' }}>
                  <span style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                    <span style={{ width: 28, height: 28, borderRadius: 99, display: 'grid', placeItems: 'center', background: ok ? nv.couleur : 'var(--card-2)', color: '#06130c', fontWeight: 800 }}>{ok ? '✓' : ''}</span>
                    <strong style={{ color: ok ? nv.couleur : 'var(--muted)' }}>{nv.nom}</strong>
                  </span>
                  <span className="small">{nb(ouvert.seuils[k], ouvert.seuils[k] % 1 ? 1 : 0)} {ouvert.unite} · +{[50, 100, 200, 400][k]} XP</span>
                </div>
              )
            })}
          </div>
        )}
      </Fiche>
    </>
  )
}
