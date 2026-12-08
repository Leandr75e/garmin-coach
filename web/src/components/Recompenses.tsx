import { useState, type CSSProperties } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Fiche } from './Fiche'
import { collections, COLLECTIONS, NIVEAUX_TROPHEE, niveauTrophee, ORDRE_RARETES, profil, RARETES, XP_TROPHEE, type Badge, type EtatCollection, type Rarete, type Trophee } from '../lib/gamification'
import type { Deblocages, Nouveaute } from '../lib/deblocages'
import { nb } from '../lib/dates'
import type { Donnees } from '../lib/types'
import { vibrer } from '../lib/vibrer'
import { MAX_VITRINE, useVitrine } from '../lib/vitrine'
import { style } from '../lib/arsenal'

// Du plus rare au plus simple
const ORDRE_RARETE: Rarete[] = [...ORDRE_RARETES].reverse()

export function BarreAnimee({ part, couleur, hauteur = 6, delai = 0 }: { part: number; couleur: string; hauteur?: number; delai?: number }) {
  return (
    <div style={{ height: hauteur, borderRadius: 99, background: 'var(--card-2)', overflow: 'hidden' }}>
      <motion.div initial={{ width: 0 }} animate={{ width: `${Math.max(0, Math.min(1, part)) * 100}%` }} transition={{ delay: delai, duration: 0.9, ease: [0.16, 1, 0.3, 1] }}
        style={{ height: '100%', borderRadius: 99, background: `linear-gradient(90deg, color-mix(in srgb, ${couleur} 45%, transparent), ${couleur})`, boxShadow: `0 0 10px color-mix(in srgb, ${couleur} 45%, transparent)` }} />
    </div>
  )
}

/** Niveau global (sport + vie + trophées) */
export function CarteNiveau({ d, liste = [] }: { d: Donnees; liste?: Badge[] }) {
  const p = profil(d)
  const { cadre, titre: titrePorte } = style(d)
  const anneau = cadre.couleur ?? '#e6c178', [c1, c2, c3] = cadre.couronne ?? []
  const { epingles, titre } = useVitrine()
  const obtenus = liste.filter((b) => b.ok)
  // Ta vitrine : tes badges épinglés, sinon tes 3 plus rares
  const vitrine = epingles.length
    ? epingles.map((id) => obtenus.find((b) => b.id === id)).filter((b): b is Badge => !!b)
    : [...obtenus].sort((a, b) => ORDRE_RARETE.indexOf(a.rarete) - ORDRE_RARETE.indexOf(b.rarete)).slice(0, MAX_VITRINE)
  const porte = titre ? collections(liste).find((c) => c.id === titre && c.complete) : undefined
  const r = 34, c = 2 * Math.PI * r
  return (
    <motion.div className="card" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      style={{ background: 'linear-gradient(150deg, #e6c17810, transparent 60%), var(--card)', borderColor: '#e6c17826', position: 'relative', overflow: 'hidden' }}>
      <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
        <div style={{ position: 'relative', width: 80, height: 80, flex: 'none' }}>
          <div className={`couronne${cadre.anime ? ' prisme' : ''}`} style={{ inset: -10, ...(c1 ? { '--c1': c1, '--c2': c2, '--c3': c3 } : {}) } as CSSProperties} />
          <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: 'var(--bg)' }} />
          <svg width={80} height={80} style={{ transform: 'rotate(-90deg)', position: 'relative' }}>
            <circle cx={40} cy={40} r={r} fill="none" stroke="rgba(255,255,255,.06)" strokeWidth={4} />
            <motion.circle className={cadre.anime ? 'prisme' : undefined} cx={40} cy={40} r={r} fill="none" stroke={anneau} strokeWidth={4} strokeLinecap="round" strokeDasharray={c}
              initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - p.part) }} transition={{ duration: 1.2, delay: 0.2 }} />
          </svg>
          <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}>
            <div><div style={{ fontSize: 10, color: 'var(--muted)', letterSpacing: '.1em' }}>NIV.</div><div style={{ fontSize: 28, fontWeight: 250, lineHeight: 1 }}>{p.niveau}</div></div>
          </div>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          {titrePorte.id === 'titre-niveau'
            ? <div style={{ fontWeight: 300, fontSize: 19 }}>{p.titre}</div>
            : <div className={titrePorte.rarete === 'mythique' ? 'mythique-texte' : titrePorte.rarete === 'legendaire' ? 'or-texte' : undefined}
                style={{ fontWeight: 400, fontSize: 19, color: RARETES[titrePorte.rarete].couleur }}>{titrePorte.nom}</div>}
          {porte && (
            <motion.div initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }}
              style={{ display: 'inline-block', marginTop: 4, padding: '2px 10px', borderRadius: 99, fontSize: 11.5, fontWeight: 600, letterSpacing: '.03em',
                color: porte.couleur, background: `color-mix(in srgb, ${porte.couleur} 16%, transparent)`, border: `1px solid color-mix(in srgb, ${porte.couleur} 45%, transparent)` }}>
              {porte.emoji} {porte.titre}
            </motion.div>
          )}
          <div className="small muted" style={{ margin: '2px 0 8px' }}>{p.xp} XP · encore {p.reste} XP pour le niveau {p.niveau + 1}</div>
          <BarreAnimee part={p.part} couleur="#e6c178" hauteur={4} delai={0.3} />
          <div className="small muted" style={{ marginTop: 6 }}>🏋️ {p.xpSport} · 🌱 {p.xpVie} · 🏆 {p.xpTrophees} · 🎖️ {p.xpBadges}{p.xpCollections ? ` · 🗂️ ${p.xpCollections}` : ''} XP</div>
        </div>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', marginTop: 14, gap: 6, textAlign: 'center' }}>
        {[['💪', p.seances, 'séances'], ['🏃', Math.round(p.km), 'km'], ['🏆', p.records, 'records'], ['🚩', p.paliers, 'paliers']].map(([e, v, l]) => (
          <div key={l as string}><div style={{ fontWeight: 600, fontSize: 18 }}>{e} {v}</div><div className="small muted">{l}</div></div>
        ))}
      </div>
      {vitrine.length > 0 && (
        <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--line)' }}>
          <div className="small muted" style={{ fontSize: 10, letterSpacing: '.14em', marginBottom: 8 }}>VITRINE{epingles.length ? '' : ' · TES PLUS RARES'}</div>
          <div style={{ display: 'flex', gap: 8 }}>
            {vitrine.map((b, i) => {
              const c = RARETES[b.rarete].couleur
              return (
                <motion.div key={b.id} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.3 + i * 0.1, type: 'spring', stiffness: 260, damping: 16 }}
                  style={{ flex: 1, minWidth: 0, textAlign: 'center' }}>
                  <div className={b.rarete === 'mythique' ? 'mythique' : undefined} style={{ width: 44, height: 44, margin: '0 auto', borderRadius: 99, display: 'grid', placeItems: 'center', fontSize: 22,
                    background: `radial-gradient(circle at 35% 30%, #fff5, ${c})`, boxShadow: `0 0 14px ${c}66` }}>{b.emoji}</div>
                  <div style={{ fontSize: 11, marginTop: 5, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{b.nom}</div>
                </motion.div>
              )
            })}
          </div>
        </div>
      )}
    </motion.div>
  )
}

/** Édition limitée : le badge du mois (à décrocher avant la fin du mois), et ceux des mois passés */
export function EditionLimitee({ liste, dates }: { liste: Badge[]; dates: Deblocages }) {
  const limites = liste.filter((b) => b.limite)
  const actuel = limites.find((b) => b.limite!.enCours)
  const passes = limites.filter((b) => !b.limite!.enCours).reverse()
  if (!actuel && !passes.length) return null
  const or = '#e6c178'
  return (
    <>
      {actuel && (() => {
        const l = actuel.limite!
        const urgent = !actuel.ok && l.restant <= 5
        return (
          <motion.div className="card" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
            style={{ position: 'relative', overflow: 'hidden', borderColor: `${or}55`,
              background: `linear-gradient(135deg, ${or}1c, transparent 55%), var(--card)` }}>
            {/* Reflet qui passe sur la carte */}
            <motion.div aria-hidden animate={{ x: ['-120%', '220%'] }} transition={{ duration: 2.6, repeat: Infinity, repeatDelay: 3.5, ease: 'easeInOut' }}
              style={{ position: 'absolute', top: 0, bottom: 0, width: '35%', pointerEvents: 'none',
                background: 'linear-gradient(100deg, transparent, rgba(255,255,255,.07), transparent)' }} />
            <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
              <motion.div animate={actuel.ok ? { rotate: [0, -8, 8, 0] } : { scale: [1, 1.05, 1] }} transition={{ duration: 2.4, repeat: Infinity, repeatDelay: 1 }}
                style={{ width: 62, height: 62, flex: 'none', borderRadius: 99, display: 'grid', placeItems: 'center', fontSize: 30,
                  background: actuel.ok ? `radial-gradient(circle at 35% 30%, #fff6, ${or})` : `radial-gradient(circle at 35% 30%, ${or}33, var(--card-2))`,
                  boxShadow: actuel.ok ? `0 0 26px ${or}88` : `inset 0 0 0 1.5px ${or}66`, filter: actuel.ok ? 'none' : 'saturate(.6)' }}>
                {actuel.emoji}
              </motion.div>
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 10.5, letterSpacing: '.16em', fontWeight: 600, color: or }}>⏳ {l.mois.toUpperCase()} UNIQUEMENT</div>
                <div style={{ fontSize: 18, fontWeight: 600, margin: '2px 0' }}>{actuel.nom}</div>
                <div className="small muted">{l.objectif} avant la fin du mois</div>
              </div>
            </div>
            <div style={{ margin: '12px 0 6px' }}><BarreAnimee part={l.valeur / l.cible} couleur={or} hauteur={7} /></div>
            <div className="row small">
              <span style={{ fontWeight: 600 }}>{nb(Math.min(l.valeur, l.cible))}/{l.cible} {l.unite}</span>
              {actuel.ok
                ? <span style={{ color: 'var(--green)', fontWeight: 600 }}>✓ Décroché, à toi pour toujours</span>
                : <span style={{ color: urgent ? 'var(--red)' : 'var(--muted)', fontWeight: urgent ? 600 : 400 }}>
                    {l.restant <= 1 ? 'Dernier jour !' : `Plus que ${l.restant} jours`} · +{RARETES.epique.xp} XP</span>}
            </div>
          </motion.div>
        )
      })()}
      {passes.length > 0 && (
        <div style={{ display: 'flex', gap: 10, overflowX: 'auto', padding: '2px 2px 6px' }}>
          {passes.map((b) => (
            <div key={b.id} title={b.ok ? `${b.nom} : décroché ${dateTexte(dates[`b:${b.id}`])}` : `${b.nom} : manqué`} style={{ flex: 'none', width: 70, textAlign: 'center' }}>
              <div style={{ position: 'relative', width: 46, height: 46, margin: '0 auto', borderRadius: 99, display: 'grid', placeItems: 'center', fontSize: 22,
                background: b.ok ? `radial-gradient(circle at 35% 30%, #fff5, ${or})` : 'var(--card-2)', boxShadow: b.ok ? `0 0 14px ${or}66` : 'none',
                filter: b.ok ? 'none' : 'grayscale(1) opacity(.45)' }}>
                {b.emoji}
                {!b.ok && <span style={{ position: 'absolute', right: -2, bottom: -2, fontSize: 13 }}>✕</span>}
              </div>
              <div style={{ fontSize: 10.5, marginTop: 4, color: b.ok ? 'var(--text)' : 'var(--muted)' }}>{b.limite!.mois}</div>
              <div style={{ fontSize: 10, color: b.ok ? or : 'var(--muted)' }}>{b.ok ? 'décroché' : 'manqué'}</div>
            </div>
          ))}
        </div>
      )}
    </>
  )
}

/** Les collections : compléter une famille de badges = un titre à porter + un bonus d'XP */
export function Collections({ liste, choisie, choisir }: { liste: EtatCollection[]; choisie: string | null; choisir: (id: string | null) => void }) {
  const { titre, porter } = useVitrine()
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
      {liste.map((c, i) => {
        const on = choisie === c.id, porte = titre === c.id
        return (
          <motion.div key={c.id} role="button" tabIndex={0} whileTap={{ scale: 0.97 }} onClick={() => { vibrer(6); choisir(on ? null : c.id) }}
            initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}
            style={{ padding: 12, borderRadius: 16, cursor: 'pointer', position: 'relative', overflow: 'hidden',
              background: c.complete ? `linear-gradient(160deg, color-mix(in srgb, ${c.couleur} 22%, var(--card)), var(--card) 75%)` : 'var(--card)',
              border: `1px solid ${on ? c.couleur : c.complete ? `color-mix(in srgb, ${c.couleur} 55%, transparent)` : 'var(--line)'}`,
              boxShadow: on ? `0 0 0 1px ${c.couleur}` : 'none' }}>
            <div className="row" style={{ alignItems: 'flex-start' }}>
              <span style={{ fontSize: 24, filter: c.obtenus ? `drop-shadow(0 0 6px ${c.couleur}88)` : 'grayscale(1) opacity(.5)' }}>{c.emoji}</span>
              <span className="small" style={{ fontWeight: 600, color: c.complete ? c.couleur : 'var(--muted)' }}>{c.obtenus}/{c.total}</span>
            </div>
            <div style={{ fontWeight: 600, fontSize: 13.5, margin: '4px 0 8px' }}>{c.nom}</div>
            <BarreAnimee part={c.obtenus / c.total} couleur={c.couleur} hauteur={4} delai={0.05 * i} />
            <div style={{ fontSize: 11, color: 'var(--muted)', marginTop: 7, lineHeight: 1.3 }}>
              {c.complete ? <>Titre « <strong style={{ color: c.couleur }}>{c.titre}</strong> » débloqué</> : <>🏷️ « {c.titre} » · +{c.xp} XP</>}
            </div>
            {c.complete && (
              <button className={`chip ${porte ? 'on' : ''}`} style={{ marginTop: 8, fontSize: 11.5 }}
                onClick={(e) => { e.stopPropagation(); vibrer(10); porter(porte ? null : c.id) }}>
                {porte ? '✓ Porté' : 'Porter ce titre'}
              </button>
            )}
          </motion.div>
        )
      })}
    </div>
  )
}

const dateTexte = (d?: string) => (d ? `le ${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}` : 'avant le suivi des dates')

export function GrilleBadges({ liste: tousLesBadges, dates, collection = null, effacerCollection }: { liste: Badge[]; dates: Deblocages; collection?: string | null; effacerCollection?: () => void }) {
  const { epingles, basculer } = useVitrine()
  const col = COLLECTIONS.find((c) => c.id === collection)
  const liste = tousLesBadges.filter((b) => !b.limite && (!col || b.collection === col.id))
  const [ouvert, setOuvert] = useState<Badge | null>(null)
  const [filtre, setFiltre] = useState<'tous' | 'obtenus' | 'a-faire'>('tous')
  const ordre = ORDRE_RARETE
  const tries = [...liste].filter((b) => filtre === 'tous' || (filtre === 'obtenus' ? b.ok : !b.ok))
    .sort((a, b) => Number(b.ok) - Number(a.ok) || ordre.indexOf(a.rarete) - ordre.indexOf(b.rarete))
  const r = ouvert ? RARETES[ouvert.rarete] : null
  const cache = (b: Badge) => !b.ok && !!b.secret
  return (
    <>
      <div className="chips" style={{ marginBottom: 10 }}>
        {col && <button className="chip on" onClick={() => { vibrer(6); effacerCollection?.() }}>{col.emoji} {col.nom} ✕</button>}
        {([['tous', 'Tous'], ['obtenus', '✓ Obtenus'], ['a-faire', '🔒 À débloquer']] as const).map(([v, nom]) => (
          <button key={v} className={`chip ${filtre === v ? 'on' : ''}`} onClick={() => { vibrer(6); setFiltre(v) }}>{nom}</button>
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
        {tries.map((b, i) => {
          const c = RARETES[b.rarete].couleur
          return (
            <motion.button key={b.id} whileTap={{ scale: 0.94 }} onClick={() => { vibrer(); setOuvert(b) }} className={b.ok && b.rarete === 'mythique' ? 'mythique' : undefined}
              initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: Math.min(i, 15) * 0.03 }}
              style={{ padding: '12px 6px 10px', borderRadius: 16, textAlign: 'center', position: 'relative',
                background: b.ok ? `linear-gradient(160deg, color-mix(in srgb, ${c} 20%, var(--card)), var(--card))` : 'var(--card)',
                border: `1px solid ${b.ok ? `color-mix(in srgb, ${c} 55%, transparent)` : 'var(--line)'}` }}>
              <div style={{ fontSize: 28, filter: b.ok ? `drop-shadow(0 0 8px ${c}88)` : 'grayscale(1) opacity(.35)' }}>{cache(b) ? '❔' : b.emoji}</div>
              <div style={{ fontSize: 12, fontWeight: 600, marginTop: 4 }}>{cache(b) ? 'Badge secret' : b.nom}</div>
              <div className={b.rarete === 'mythique' ? 'mythique-texte' : undefined} style={{ fontSize: 10, color: c, fontWeight: 600, letterSpacing: '.04em', textTransform: 'uppercase', marginTop: 2 }}>{RARETES[b.rarete].nom}</div>
              {!b.ok && b.progres != null && b.progres > 0 && <div style={{ marginTop: 6 }}><BarreAnimee part={b.progres} couleur={c} hauteur={3} /></div>}
            </motion.button>
          )
        })}
      </div>
      <Fiche ouverte={!!ouvert} fermer={() => setOuvert(null)} titre={ouvert ? (cache(ouvert) ? '❔ Badge secret' : `${ouvert.emoji} ${ouvert.nom}`) : ''}>
        {ouvert && r && (
          <div style={{ textAlign: 'center' }}>
            <motion.div initial={{ scale: 0.5, rotate: -10 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }}
              className={ouvert.ok && ouvert.rarete === 'mythique' ? 'mythique' : undefined}
              style={{ width: 96, height: 96, margin: '4px auto 12px', borderRadius: 99, display: 'grid', placeItems: 'center', fontSize: 46,
                background: ouvert.ok ? `radial-gradient(circle at 35% 30%, #fff5, ${r.couleur})` : 'var(--card-2)',
                boxShadow: ouvert.ok ? `0 0 30px ${r.couleur}77` : 'none', filter: ouvert.ok ? 'none' : 'grayscale(1) opacity(.5)' }}>
              {cache(ouvert) ? '❔' : ouvert.emoji}
            </motion.div>
            <div className={ouvert.rarete === 'mythique' ? 'mythique-texte' : undefined} style={{ color: r.couleur, fontWeight: 600, letterSpacing: '.08em', textTransform: 'uppercase', fontSize: 13 }}>{r.nom} · +{r.xp} XP</div>
            <div className="small muted" style={{ marginTop: 2 }}>Rareté {ORDRE_RARETES.indexOf(ouvert.rarete) + 1}/{ORDRE_RARETES.length} · {ORDRE_RARETES.map((x) => RARETES[x].nom).join(' → ')}</div>
            <p style={{ margin: '10px 0' }}>{cache(ouvert) ? <>Indice : <em>« {ouvert.secret} »</em></> : ouvert.desc}</p>
            {ouvert.collection && !cache(ouvert) && (() => {
              const c = COLLECTIONS.find((x) => x.id === ouvert.collection)
              return c ? <p className="small muted" style={{ margin: '0 0 10px' }}>Collection <strong style={{ color: c.couleur }}>{c.emoji} {c.nom}</strong> · titre « {c.titre} »</p> : null
            })()}
            {ouvert.ok ? (
              <>
                <p className="small" style={{ color: 'var(--green)', fontWeight: 600 }}>✓ Débloqué {dateTexte(dates[`b:${ouvert.id}`])}</p>
                <button className={`chip ${epingles.includes(ouvert.id) ? 'on' : ''}`} style={{ marginTop: 4 }}
                  onClick={() => { vibrer(10); basculer(ouvert.id) }}>
                  {epingles.includes(ouvert.id) ? '📌 Dans ta vitrine · retirer' : `📌 Épingler dans ta vitrine (${MAX_VITRINE} max)`}
                </button>
              </>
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
    ...badges.filter((b) => !b.ok && !b.secret && !b.limite?.expire && b.progres != null && b.progres > 0)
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
                      {ok && <span className="small muted" style={{ fontSize: 11 }}>{dateTexte(dates[`t:${ouvert.id}:${nv.cle}`])}</span>}</span>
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
