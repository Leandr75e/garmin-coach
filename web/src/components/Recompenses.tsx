import { useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { Fiche } from './Fiche'
import { COLLECTIONS, NIVEAUX_TROPHEE, niveauTrophee, ORDRE_RARETES, RARETES, XP_TROPHEE, type Badge, type EtatCollection, type Rarete, type Trophee } from '../lib/gamification'
import type { Deblocages, Nouveaute } from '../lib/deblocages'
import { nb } from '../lib/dates'
import { vibrer } from '../lib/vibrer'
import { MAX_VITRINE, useVitrine } from '../lib/vitrine'
import type { Succes } from '../lib/succes'
import { cosmetique } from '../lib/arsenal'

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

/** 🕵️ Les succès cachés : une énigme tant qu'ils ne sont pas découverts, puis leur histoire et leur récompense */
export function SuccesCaches({ liste, dates }: { liste: Succes[]; dates: Deblocages }) {
  const [ouvert, setOuvert] = useState<Succes | null>(null)
  const tries = [...liste].sort((a, b) => Number(b.ok) - Number(a.ok) || ORDRE_RARETE.indexOf(a.rarete) - ORDRE_RARETE.indexOf(b.rarete))
  const r = ouvert ? RARETES[ouvert.rarete] : null
  const recompense = ouvert?.recompense ? cosmetique(ouvert.recompense) : undefined
  const slot = (s: string) => (s === 'theme' ? 'Thème' : s === 'cadre' ? 'Cadre' : 'Titre')
  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
        {tries.map((s, i) => {
          const c = RARETES[s.rarete].couleur
          return (
            <motion.button key={s.id} whileTap={{ scale: 0.94 }} onClick={() => { vibrer(); setOuvert(s) }} className={s.ok && s.rarete === 'mythique' ? 'mythique' : undefined}
              initial={{ opacity: 0, scale: 0.85 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: Math.min(i, 15) * 0.03 }}
              style={{ padding: '12px 6px 10px', borderRadius: 16, textAlign: 'center', position: 'relative', overflow: 'hidden',
                background: s.ok ? `linear-gradient(160deg, color-mix(in srgb, ${c} 22%, var(--card)), var(--card))`
                  : 'repeating-linear-gradient(135deg, rgba(255,255,255,.018) 0 6px, transparent 6px 12px), var(--card)',
                border: `1px ${s.ok ? 'solid' : 'dashed'} ${s.ok ? `color-mix(in srgb, ${c} 55%, transparent)` : 'var(--line-2)'}` }}>
              <div style={{ fontSize: 28, filter: s.ok ? `drop-shadow(0 0 8px ${c}88)` : 'grayscale(1) opacity(.5)' }}>{s.ok ? s.emoji : '❔'}</div>
              <div style={{ fontSize: 12, fontWeight: 600, marginTop: 4, color: s.ok ? 'var(--text)' : 'var(--muted)' }}>{s.ok ? s.nom : '???'}</div>
              <div className={s.ok && s.rarete === 'mythique' ? 'mythique-texte' : undefined} style={{ fontSize: 10, color: s.ok ? c : 'var(--muted)', fontWeight: 600, letterSpacing: '.04em', textTransform: 'uppercase', marginTop: 2 }}>
                {s.ok ? RARETES[s.rarete].nom : 'Caché'}</div>
              {s.recompense && <span title="Débloque un style" style={{ position: 'absolute', top: 6, right: 7, fontSize: 11, opacity: s.ok ? 1 : 0.6 }}>🎨</span>}
            </motion.button>
          )
        })}
      </div>
      <Fiche ouverte={!!ouvert} fermer={() => setOuvert(null)} titre={ouvert ? (ouvert.ok ? `${ouvert.emoji} ${ouvert.nom}` : '❔ Succès caché') : ''}>
        {ouvert && r && (
          <div style={{ textAlign: 'center' }}>
            <motion.div initial={{ scale: 0.5, rotate: -10 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 14 }}
              className={ouvert.ok && ouvert.rarete === 'mythique' ? 'mythique' : undefined}
              style={{ width: 96, height: 96, margin: '4px auto 12px', borderRadius: 99, display: 'grid', placeItems: 'center', fontSize: 46,
                background: ouvert.ok ? `radial-gradient(circle at 35% 30%, #fff5, ${r.couleur})` : 'var(--card-2)',
                boxShadow: ouvert.ok ? `0 0 30px ${r.couleur}77` : 'none', filter: ouvert.ok ? 'none' : 'grayscale(1) opacity(.5)' }}>
              {ouvert.ok ? ouvert.emoji : '❔'}
            </motion.div>
            <div style={{ color: ouvert.ok ? r.couleur : 'var(--muted)', fontWeight: 600, letterSpacing: '.08em', textTransform: 'uppercase', fontSize: 13 }}>
              {ouvert.ok ? r.nom : 'Rareté inconnue'} · +{ouvert.pieces} 🪙</div>
            <p style={{ margin: '12px 0' }}>{ouvert.ok ? ouvert.desc : <>Indice : <em>« {ouvert.indice} »</em></>}</p>
            {ouvert.recompense && (
              <p className="small" style={{ margin: '0 0 10px' }}>
                🎨 {ouvert.ok && recompense
                  ? <>Débloque le {slot(recompense.slot).toLowerCase()} <strong style={{ color: RARETES[recompense.rarete].couleur }}>« {recompense.nom} »</strong>, à porter dans l'Arsenal › Style</>
                  : <span className="muted">Débloque aussi un style introuvable ailleurs</span>}
              </p>
            )}
            {ouvert.ok
              ? <p className="small" style={{ color: 'var(--green)', fontWeight: 600 }}>✓ Découvert {dateTexte(dates[`s:${ouvert.id}`])}</p>
              : <p className="small muted">🔒 Personne ne te dira comment. Il tombera peut-être sans que tu le cherches.</p>}
          </div>
        )}
      </Fiche>
    </>
  )
}
