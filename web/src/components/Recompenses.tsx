import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Fiche } from './Fiche'
import { NIVEAUX_TROPHEE, niveauTrophee, profil, RARETES, XP_TROPHEE, type Badge, type Rarete, type Trophee } from '../lib/gamification'
import type { Deblocages, Nouveaute } from '../lib/deblocages'
import { nb } from '../lib/dates'
import type { Donnees } from '../lib/types'
import { vibrer } from '../lib/vibrer'

export function BarreAnimee({ part, couleur, hauteur = 6, delai = 0 }: { part: number; couleur: string; hauteur?: number; delai?: number }) {
  return (
    <div style={{ height: hauteur, borderRadius: 99, background: 'var(--card-2)', overflow: 'hidden' }}>
      <motion.div initial={{ width: 0 }} animate={{ width: `${Math.max(0, Math.min(1, part)) * 100}%` }} transition={{ delay: delai, duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
        style={{ height: '100%', borderRadius: 99, background: `linear-gradient(90deg, color-mix(in srgb, ${couleur} 45%, transparent), ${couleur})`, boxShadow: `0 0 10px color-mix(in srgb, ${couleur} 45%, transparent)` }} />
    </div>
  )
}

/** Niveau global (sport + vie + trophées) */
export function CarteNiveau({ d }: { d: Donnees }) {
  const p = profil(d)
  const r = 34, c = 2 * Math.PI * r
  return (
    <motion.div className="card" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      style={{ background: 'linear-gradient(150deg, #e6c17810, transparent 60%), var(--card)', borderColor: '#e6c17826', position: 'relative', overflow: 'hidden' }}>
      <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
        <div style={{ position: 'relative', width: 80, height: 80, flex: 'none' }}>
          <div className="couronne" style={{ inset: -10 }} />
          <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: 'var(--bg)' }} />
          <svg width={80} height={80} style={{ transform: 'rotate(-90deg)', position: 'relative' }}>
            <circle cx={40} cy={40} r={r} fill="none" stroke="rgba(255,255,255,.06)" strokeWidth={4} />
            <motion.circle cx={40} cy={40} r={r} fill="none" stroke="#e6c178" strokeWidth={4} strokeLinecap="round" strokeDasharray={c}
              initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - p.part) }} transition={{ duration: 1.2, delay: 0.2 }} />
          </svg>
          <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}>
            <div><div style={{ fontSize: 10, color: 'var(--muted)', letterSpacing: '.1em' }}>NIV.</div><div style={{ fontSize: 28, fontWeight: 250, lineHeight: 1 }}>{p.niveau}</div></div>
          </div>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 300, fontSize: 19 }}>{p.titre}</div>
          <div className="small muted" style={{ margin: '2px 0 8px' }}>{p.xp} XP · encore {p.reste} XP pour le niveau {p.niveau + 1}</div>
          <BarreAnimee part={p.part} couleur="#e6c178" hauteur={4} delai={0.3} />
          <div className="small muted" style={{ marginTop: 6 }}>🏋️ {p.xpSport} · 🌱 {p.xpVie} · 🏆 {p.xpTrophees} · 🎖️ {p.xpBadges} XP</div>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', marginTop: 14, gap: 6, textAlign: 'center' }}>
        {[['💪', p.seances, 'séances'], ['🏃', Math.round(p.km), 'km'], ['🏆', p.records, 'records'], ['🚩', p.paliers, 'paliers']].map(([e, v, l]) => (
          <div key={l as string}><div style={{ fontWeight: 600, fontSize: 18 }}>{e} {v}</div><div className="small muted">{l}</div></div>
        ))}
      </div>
    </motion.div>
  )
}

const dateTexte = (d?: string) => (d ? `le ${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : 'avant le suivi des dates')

export function GrilleBadges({ liste, dates }: { liste: Badge[]; dates: Deblocages }) {
  const [ouvert, setOuvert] = useState<Badge | null>(null)
  const [filtre, setFiltre] = useState<'tous' | 'obtenus' | 'a-faire'>('tous')
  const ordre: Rarete[] = ['legendaire', 'epique', 'rare', 'commun']
  const tries = [...liste].filter((b) => filtre === 'tous' || (filtre === 'obtenus' ? b.ok : !b.ok))
    .sort((a, b) => Number(b.ok) - Number(a.ok) || ordre.indexOf(a.rarete) - ordre.indexOf(b.rarete))
  const r = ouvert ? RARETES[ouvert.rarete] : null
  const cache = (b: Badge) => !b.ok && !!b.secret
  return (
    <>
      <div className="chips" style={{ marginBottom: 10 }}>
        {([['tous', 'Tous'], ['obtenus', '✓ Obtenus'], ['a-faire', '🔒 À débloquer']] as const).map(([v, nom]) => (
          <button key={v} className={`chip ${filtre === v ? 'on' : ''}`} onClick={() => { vibrer(6); setFiltre(v) }}>{nom}</button>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
        {tries.map((b, i) => {
          const c = RARETES[b.rarete].couleur
          return (
            <motion.button key={b.id} whileTap={{ scale: 0.94 }} onClick={() => { vibrer(); setOuvert(b) }}
              initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: Math.min(i, 15) * 0.03 }}
              style={{ padding: '12px 6px 10px', borderRadius: 16, textAlign: 'center', position: 'relative',
                background: b.ok ? `linear-gradient(160deg, color-mix(in srgb, ${c} 20%, var(--card)), var(--card))` : 'var(--card)',
                border: `1px solid ${b.ok ? `color-mix(in srgb, ${c} 55%, transparent)` : 'var(--line)'}` }}>
              <div style={{ fontSize: 28, filter: b.ok ? `drop-shadow(0 0 8px ${c}88)` : 'grayscale(1) opacity(.35)' }}>{cache(b) ? '❔' : b.emoji}</div>
              <div style={{ fontSize: 12, fontWeight: 600, marginTop: 4 }}>{cache(b) ? 'Badge secret' : b.nom}</div>
              <div style={{ fontSize: 10, color: c, fontWeight: 600, letterSpacing: '.04em', textTransform: 'uppercase', marginTop: 2 }}>{RARETES[b.rarete].nom}</div>
              {!b.ok && b.progres != null && b.progres > 0 && <div style={{ marginTop: 6 }}><BarreAnimee part={b.progres} couleur={c} hauteur={3} /></div>}
            </motion.button>
          )
        })}
      </div>
      <Fiche ouverte={!!ouvert} fermer={() => setOuvert(null)} titre={ouvert ? (cache(ouvert) ? '❔ Badge secret' : `${ouvert.emoji} ${ouvert.nom}`) : ''}>
        {ouvert && r && (
          <div style={{ textAlign: 'center' }}>
            <motion.div initial={{ scale: 0.5, rotate: -10 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }}
              style={{ width: 96, height: 96, margin: '4px auto 12px', borderRadius: 99, display: 'grid', placeItems: 'center', fontSize: 46,
                background: ouvert.ok ? `radial-gradient(circle at 35% 30%, #fff5, ${r.couleur})` : 'var(--card-2)',
                boxShadow: ouvert.ok ? `0 0 30px ${r.couleur}77` : 'none', filter: ouvert.ok ? 'none' : 'grayscale(1) opacity(.5)' }}>
              {cache(ouvert) ? '❔' : ouvert.emoji}
            </motion.div>
            <div style={{ color: r.couleur, fontWeight: 600, letterSpacing: '.08em', textTransform: 'uppercase', fontSize: 13 }}>{r.nom} · +{r.xp} XP</div>
            <p style={{ margin: '10px 0' }}>{cache(ouvert) ? <>Indice : <em>« {ouvert.secret} »</em></> : ouvert.desc}</p>
            {ouvert.ok ? (
              <p className="small" style={{ color: 'var(--green)', fontWeight: 600 }}>✓ Débloqué {dateTexte(dates[`b:${ouvert.id}`])}</p>
            ) : (
              <>
                {ouvert.progres != null && <div style={{ margin: '0 20px 6px' }}><BarreAnimee part={ouvert.progres} couleur={r.couleur} /></div>}
                <p className="small muted">🔒 {cache(ouvert) ? 'Continue comme ça, il tombera tout seul.' : (ouvert.avance ?? 'Pas encore débloqué')}</p>
              </>
            )}
          </div>
        )}
      </Fiche>
    </>
  )
}

/** « Presque ! » : les 3 récompenses les plus proches */
export function Presque({ badges, trophees }: { badges: Badge[]; trophees: Trophee[] }) {
  const cibles = [
    ...badges.filter((b) => !b.ok && !b.secret && b.progres != null && b.progres > 0)
      .map((b) => ({ id: b.id, emoji: b.emoji, nom: b.nom, detail: b.avance ?? '', part: b.progres!, couleur: RARETES[b.rarete].couleur, xp: RARETES[b.rarete].xp })),
    ...trophees.filter((tr) => niveauTrophee(tr) < tr.seuils.length).map((tr) => {
      const n = niveauTrophee(tr), prec = n ? tr.seuils[n - 1] : 0, suiv = tr.seuils[n]
      return { id: tr.id, emoji: tr.emoji, nom: `${tr.nom} ${NIVEAUX_TROPHEE[n].nom}`, detail: `${nb(tr.valeur, tr.valeur % 1 ? 1 : 0)}/${nb(suiv, suiv % 1 ? 1 : 0)} ${tr.unite}`,
        part: (tr.valeur - prec) / (suiv - prec), couleur: NIVEAUX_TROPHEE[n].couleur, xp: XP_TROPHEE[n] }
    }),
  ].filter((c) => c.part < 1).sort((a, b) => b.part - a.part).slice(0, 3)
  if (!cibles.length) return null
  return (
    <div className="card">
      {cibles.map((c, i) => (
        <div key={c.id} style={{ padding: '8px 0', borderTop: i ? '1px solid var(--line)' : 'none' }}>
          <div className="row small" style={{ marginBottom: 6 }}>
            <span style={{ fontWeight: 600 }}>{c.emoji} {c.nom}</span>
            <span className="muted">{c.detail} · +{c.xp} XP</span>
          </div>
          <BarreAnimee part={c.part} couleur={c.couleur} hauteur={6} delai={0.1 * i} />
        </div>
      ))}
    </div>
  )
}

/** La fête quand quelque chose a été débloqué depuis ta dernière visite */
export function Celebration({ liste, fermer }: { liste: Nouveaute[]; fermer: () => void }) {
  return (
    <AnimatePresence>
      {liste.length > 0 && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={fermer}
          style={{ position: 'fixed', inset: 0, zIndex: 80, background: 'rgba(5,8,12,.82)', backdropFilter: 'blur(6px)', display: 'grid', placeItems: 'center', padding: 24 }}>
          <div style={{ textAlign: 'center', maxWidth: 340, width: '100%' }}>
            <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 220, damping: 12 }}
              style={{ fontSize: 13, letterSpacing: '.2em', fontWeight: 600, color: '#e6c178', marginBottom: 18 }}>🎉 DÉBLOQUÉ</motion.div>
            {liste.slice(0, 4).map((n, i) => (
              <motion.div key={n.id} initial={{ opacity: 0, y: 30, scale: 0.7 }} animate={{ opacity: 1, y: 0, scale: 1 }}
                transition={{ delay: 0.25 + i * 0.35, type: 'spring', stiffness: 200, damping: 14 }}
                style={{ display: 'flex', alignItems: 'center', gap: 14, padding: 12, marginBottom: 10, borderRadius: 18, textAlign: 'left',
                  background: `linear-gradient(135deg, color-mix(in srgb, ${n.couleur} 14%, #0b0c0f), #08090b)`, border: `1px solid ${n.couleur}88` }}>
                <motion.span animate={{ rotate: [0, -12, 12, 0] }} transition={{ delay: 0.6 + i * 0.35, duration: 0.6 }}
                  style={{ width: 52, height: 52, flex: 'none', borderRadius: 99, display: 'grid', placeItems: 'center', fontSize: 28,
                    background: `radial-gradient(circle at 35% 30%, #fff6, ${n.couleur})`, boxShadow: `0 0 24px ${n.couleur}88` }}>{n.emoji}</motion.span>
                <span><span style={{ display: 'block', fontWeight: 600, fontSize: 16 }}>{n.titre}</span><span className="small muted">{n.sous}</span></span>
              </motion.div>
            ))}
            {liste.length > 4 && <div className="small muted">et {liste.length - 4} autre{liste.length > 5 ? 's' : ''}…</div>}
            <div className="small muted" style={{ marginTop: 14 }}>Touche pour continuer</div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

/** La salle des trophées : chaque trophée monte de bronze à platine */
export function SalleTrophees({ liste, dates }: { liste: Trophee[]; dates: Deblocages }) {
  const [ouvert, setOuvert] = useState<Trophee | null>(null)
  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
        {liste.map((tr, i) => {
          const n = niveauTrophee(tr)
          const coul = n ? NIVEAUX_TROPHEE[n - 1].couleur : '#2a2e35'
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
              <div style={{ fontSize: 12, fontWeight: 600, marginTop: 6 }}>{tr.nom}</div>
              <div style={{ fontSize: 10.5, color: n ? coul : 'var(--muted)', fontWeight: 500 }}>{n ? NIVEAUX_TROPHEE[n - 1].nom : 'À débloquer'}</div>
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
                    <span style={{ width: 28, height: 28, borderRadius: 99, display: 'grid', placeItems: 'center', background: ok ? nv.couleur : 'var(--card-2)', color: '#03140d', fontWeight: 600 }}>{ok ? '✓' : ''}</span>
                    <span><strong style={{ color: ok ? nv.couleur : 'var(--muted)', display: 'block' }}>{nv.nom}</strong>
                      {ok && <span className="small muted" style={{ fontSize: 11 }}>{dateTexte(dates[`t:${ouvert.id}:${k + 1}`])}</span>}</span>
                  </span>
                  <span className="small">{nb(ouvert.seuils[k], ouvert.seuils[k] % 1 ? 1 : 0)} {ouvert.unite} · +{XP_TROPHEE[k]} XP</span>
                </div>
              )
            })}
          </div>
        )}
      </Fiche>
    </>
  )
}
