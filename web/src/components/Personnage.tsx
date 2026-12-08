import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import { animate, AnimatePresence, motion } from 'motion/react'
import { Fiche } from './Fiche'
import { BarreAnimee } from './Recompenses'
import { caracteristiques, FENETRE, objectifsRadar, rangGlobal, type Carac, type IdCarac } from '../lib/caracteristiques'
import { ObjectifsRadar } from './ObjectifsRadar'
import { collections, ORDRE_RARETES, profil, RARETES, type Badge } from '../lib/gamification'
import { aujourdhui, decaler } from '../lib/dates'
import type { Donnees, ObjectifVie } from '../lib/types'
import { historiqueJours, statsVie } from '../lib/vie'
import { style } from '../lib/arsenal'
import { MAX_VITRINE, useVitrine } from '../lib/vitrine'
import { vibrer } from '../lib/vibrer'

const OR = '#e6c178'
const DU_PLUS_RARE = [...ORDRE_RARETES].reverse()

/** Ton niveau dans son anneau (avec le cadre que tu portes) */
function AnneauNiveau({ d, taille }: { d: Donnees; taille: number }) {
  const p = profil(d)
  const { cadre } = style(d)
  const anneau = cadre.couleur ?? OR, [c1, c2, c3] = cadre.couronne ?? []
  const r = taille / 2 - 6, c = 2 * Math.PI * r
  return (
    <div style={{ position: 'relative', width: taille, height: taille, flex: 'none' }}>
      <div className={`couronne${cadre.anime ? ' prisme' : ''}`} style={{ inset: -8, ...(c1 ? { '--c1': c1, '--c2': c2, '--c3': c3 } : {}) } as CSSProperties} />
      <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: 'var(--bg)' }} />
      <svg width={taille} height={taille} style={{ transform: 'rotate(-90deg)', position: 'relative' }}>
        <circle cx={taille / 2} cy={taille / 2} r={r} fill="none" stroke="rgba(255,255,255,.06)" strokeWidth={4} />
        <motion.circle className={cadre.anime ? 'prisme' : undefined} cx={taille / 2} cy={taille / 2} r={r} fill="none" stroke={anneau} strokeWidth={4} strokeLinecap="round" strokeDasharray={c}
          initial={{ strokeDashoffset: c }} animate={{ strokeDashoffset: c * (1 - p.part) }} transition={{ duration: 1.2, delay: 0.2 }} />
      </svg>
      <div style={{ position: 'absolute', inset: 0, display: 'grid', placeItems: 'center', textAlign: 'center' }}>
        <div><div style={{ fontSize: 9.5, color: 'var(--muted)', letterSpacing: '.1em' }}>NIV.</div><div style={{ fontSize: taille * 0.34, fontWeight: 250, lineHeight: 1 }}>{p.niveau}</div></div>
      </div>
    </div>
  )
}

/** Ton grade : le titre que tu portes (ou celui de ton niveau), et le titre de collection épinglé */
function Grade({ d, liste, taille = 19 }: { d: Donnees; liste: Badge[]; taille?: number }) {
  const p = profil(d)
  const { titre: titrePorte } = style(d)
  const { titre } = useVitrine()
  const porte = titre ? collections(liste).find((c) => c.id === titre && c.complete) : undefined
  return (
    <>
      {titrePorte.id === 'titre-niveau'
        ? <div style={{ fontWeight: 300, fontSize: taille, lineHeight: 1.2 }}>{p.titre}</div>
        : <div className={titrePorte.rarete === 'mythique' ? 'mythique-texte' : titrePorte.rarete === 'legendaire' ? 'or-texte' : undefined}
            style={{ fontWeight: 400, fontSize: taille, lineHeight: 1.2, color: RARETES[titrePorte.rarete].couleur }}>{titrePorte.nom}</div>}
      {porte && (
        <div style={{ display: 'inline-block', marginTop: 4, padding: '2px 10px', borderRadius: 99, fontSize: 11.5, fontWeight: 600, letterSpacing: '.03em',
          color: porte.couleur, background: `color-mix(in srgb, ${porte.couleur} 16%, transparent)`, border: `1px solid color-mix(in srgb, ${porte.couleur} 45%, transparent)` }}>
          {porte.emoji} {porte.titre}
        </div>
      )}
    </>
  )
}

/** Niveau, grade et vitrine. Un tap ouvre ta fiche complète (caractéristiques, XP, chiffres). */
type Adopter = (o: ObjectifVie) => Promise<void>
export function CarteNiveau({ d, liste = [], adopter }: { d: Donnees; liste?: Badge[]; adopter?: Adopter }) {
  const [ouverte, setOuverte] = useState(false)
  const { epingles } = useVitrine()
  const obtenus = liste.filter((b) => b.ok)
  // Ta vitrine : tes badges épinglés, sinon tes 3 plus rares
  const vitrine = epingles.length
    ? epingles.map((id) => obtenus.find((b) => b.id === id)).filter((b): b is Badge => !!b)
    : [...obtenus].sort((a, b) => DU_PLUS_RARE.indexOf(a.rarete) - DU_PLUS_RARE.indexOf(b.rarete)).slice(0, MAX_VITRINE)
  return (
    <>
      <motion.button className="card" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} whileTap={{ scale: 0.98 }}
        onClick={() => { vibrer(8); setOuverte(true) }} aria-label="Ouvrir ta fiche"
        style={{ display: 'flex', gap: 16, alignItems: 'center', width: '100%', textAlign: 'left', padding: '16px 14px 16px 18px',
          background: 'linear-gradient(150deg, #e6c17810, transparent 60%), var(--card)', borderColor: '#e6c17826' }}>
        <AnneauNiveau d={d} taille={70} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <Grade d={d} liste={liste} />
          {vitrine.length > 0 && (
            <div style={{ display: 'flex', gap: 7, marginTop: 10 }}>
              {vitrine.map((b, i) => {
                const c = RARETES[b.rarete].couleur
                return (
                  <motion.div key={b.id} title={b.nom} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.25 + i * 0.08, type: 'spring', stiffness: 260, damping: 16 }}
                    className={b.rarete === 'mythique' ? 'mythique' : undefined}
                    style={{ width: 34, height: 34, borderRadius: 99, display: 'grid', placeItems: 'center', fontSize: 17, background: `radial-gradient(circle at 35% 30%, #fff5, ${c})`, boxShadow: `0 0 10px ${c}55` }}>
                    {b.emoji}
                  </motion.div>
                )
              })}
            </div>
          )}
        </div>
        <span className="muted" style={{ fontSize: 22, fontWeight: 200 }}>›</span>
      </motion.button>
      <FicheProfil d={d} liste={liste} ouverte={ouverte} fermer={() => setOuverte(false)} adopter={adopter} />
    </>
  )
}

/* =========================================================================== */
/** 🕸️ Le radar des 6 caractéristiques, avec en pointillés ta forme d'il y a 28 jours */
function Radar({ actuel, avant, choisie, choisir }: { actuel: Carac[]; avant: Carac[]; choisie: IdCarac | null; choisir: (id: IdCarac) => void }) {
  const L = 340, H = 320, cx = L / 2, cy = H / 2, R = 104
  const [t, setT] = useState(0)
  useEffect(() => { const a = animate(0, 1, { duration: 1, ease: [0.16, 1, 0.3, 1], onUpdate: setT }); return () => a.stop() }, [])
  const angle = (k: number) => -Math.PI / 2 + (k * 2 * Math.PI) / actuel.length
  const pt = (k: number, v: number) => [cx + Math.cos(angle(k)) * R * v, cy + Math.sin(angle(k)) * R * v] as const
  const forme = (l: Carac[], f = 1) => l.map((c, k) => pt(k, Math.max(0.03, c.valeur / 100) * f).join(',')).join(' ')
  return (
    <svg viewBox={`0 0 ${L} ${H}`} style={{ width: '100%', display: 'block', overflow: 'visible' }} role="img" aria-label="Radar de tes caractéristiques">
      <defs>
        <radialGradient id="radar-remplissage" cx="50%" cy="50%" r="60%">
          <stop offset="0%" stopColor="#3ddc97" stopOpacity={0.15} />
          <stop offset="100%" stopColor={OR} stopOpacity={0.45} />
        </radialGradient>
      </defs>
      {/* La toile */}
      {[0.25, 0.5, 0.75, 1].map((f) => (
        <polygon key={f} points={actuel.map((_, k) => pt(k, f).join(',')).join(' ')} fill={f === 1 ? 'rgba(255,255,255,.02)' : 'none'}
          stroke="var(--line)" strokeWidth={f === 1 ? 1.2 : 0.8} strokeDasharray={f === 1 ? undefined : '2 4'} />
      ))}
      {actuel.map((c, k) => { const [x, y] = pt(k, 1); return <line key={c.id} x1={cx} y1={cy} x2={x} y2={y} stroke="var(--line)" strokeWidth={0.8} /> })}
      {/* Le mois dernier, puis maintenant */}
      <polygon points={forme(avant, t)} fill="none" stroke="rgba(255,255,255,.35)" strokeWidth={1.2} strokeDasharray="4 4" />
      <polygon points={forme(actuel, t)} fill="url(#radar-remplissage)" stroke={OR} strokeWidth={2} strokeLinejoin="round" style={{ filter: `drop-shadow(0 0 8px ${OR}66)` }} />
      {actuel.map((c, k) => { const [x, y] = pt(k, Math.max(0.03, c.valeur / 100) * t); return <circle key={c.id} cx={x} cy={y} r={choisie === c.id ? 5.5 : 3.5} fill={c.couleur} stroke="#0b0c0f" strokeWidth={1.5} /> })}
      {/* Les étiquettes (touche-les pour le détail) */}
      {actuel.map((c, k) => {
        const [x, y] = pt(k, 1.27)
        const cote = Math.abs(x - cx) < 4 ? 'middle' : x > cx ? 'start' : 'end'
        const sel = choisie === c.id
        return (
          <g key={c.id} onClick={() => { vibrer(6); choisir(c.id) }} style={{ cursor: 'pointer' }}>
            <rect x={x - 46} y={y - 20} width={92} height={40} fill="transparent" />
            <text x={cote === 'start' ? x - 14 : cote === 'end' ? x + 14 : x} y={y - 3} textAnchor={cote} fontSize={12.5} fontWeight={sel ? 700 : 500} fill={sel ? c.couleur : 'var(--text)'}>{c.emoji} {c.nom}</text>
            <text x={cote === 'start' ? x - 14 : cote === 'end' ? x + 14 : x} y={y + 14} textAnchor={cote} fontSize={15} fontWeight={700} fill={c.couleur}>{c.valeur}</text>
          </g>
        )
      })}
    </svg>
  )
}

/** Une caractéristique : sa note, sa barre, son évolution sur un mois, et ce qu'elle mesure */
function LigneCarac({ c, avant, ouverte, basculer, delai }: { c: Carac; avant?: Carac; ouverte: boolean; basculer: () => void; delai: number }) {
  const ecart = avant ? c.valeur - avant.valeur : 0
  return (
    <button onClick={basculer} style={{ display: 'block', width: '100%', textAlign: 'left', padding: '10px 0', borderTop: '1px solid var(--line)' }}>
      <div className="row" style={{ alignItems: 'baseline' }}>
        <span style={{ fontWeight: 600, fontSize: 14.5 }}>{c.emoji} {c.nom}</span>
        <span>
          {ecart !== 0 && <span className="small" style={{ color: ecart > 0 ? '#3ddc97' : '#f0697a', fontWeight: 600, marginRight: 8 }}>{ecart > 0 ? '▲' : '▼'} {Math.abs(ecart)}</span>}
          <strong style={{ color: c.couleur, fontSize: 16 }}>{c.valeur}</strong><span className="small muted">/100</span>
        </span>
      </div>
      <div className="small muted" style={{ margin: '2px 0 6px', fontSize: 12 }}>{c.detail}</div>
      <BarreAnimee part={c.valeur / 100} couleur={c.couleur} hauteur={5} delai={delai} />
      <AnimatePresence>
        {ouverte && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} style={{ overflow: 'hidden' }}>
            <div className="small" style={{ marginTop: 8, lineHeight: 1.45, color: 'var(--muted)' }}>{c.explication}</div>
          </motion.div>
        )}
      </AnimatePresence>
    </button>
  )
}

const Titre = ({ children }: { children: string }) => (
  <div className="small muted" style={{ margin: '22px 0 8px', letterSpacing: '.14em', fontSize: 10.5 }}>{children}</div>
)

/** Ta fiche complète : grade et XP, radar des caractéristiques, d'où vient ton XP, tes chiffres */
function FicheProfil({ d, liste, ouverte, fermer, adopter }: { d: Donnees; liste: Badge[]; ouverte: boolean; fermer: () => void; adopter?: Adopter }) {
  const [choisie, setChoisie] = useState<IdCarac | null>(null)
  return (
    <Fiche ouverte={ouverte} fermer={() => { fermer(); setChoisie(null) }} titre="Ta fiche">
      {ouverte && <ContenuFiche d={d} liste={liste} choisie={choisie} setChoisie={setChoisie} adopter={adopter} />}
    </Fiche>
  )
}

function ContenuFiche({ d, liste, choisie, setChoisie, adopter }: { d: Donnees; liste: Badge[]; choisie: IdCarac | null; setChoisie: (id: IdCarac | null) => void; adopter?: Adopter }) {
  const p = profil(d)
  const vie = useMemo(() => statsVie(d), [d])
  const { actuel, avant } = useMemo(() => {
    const jours = historiqueJours(d)
    return { actuel: caracteristiques(d, aujourdhui(), jours), avant: caracteristiques(d, decaler(aujourdhui(), -FENETRE), jours) }
  }, [d])
  const g = rangGlobal(actuel), gAvant = rangGlobal(avant)
  const propositions = useMemo(() => objectifsRadar(d, actuel), [d, actuel])
  const sources = [
    { e: '🏋️', nom: 'Sport', xp: p.xpSport, c: '#f0697a' }, { e: '🌱', nom: 'Vie', xp: Math.max(0, p.xpVie), c: '#3ddc97' },
    { e: '🏆', nom: 'Trophées', xp: p.xpTrophees, c: OR }, { e: '🎖️', nom: 'Badges', xp: p.xpBadges, c: '#9888f0' }, { e: '🗂️', nom: 'Collections', xp: p.xpCollections, c: '#3fc9bb' },
  ].filter((s) => s.xp > 0)
  const totalSources = sources.reduce((t, s) => t + s.xp, 0) || 1
  const chiffres: [string, number | string, string][] = [
    ['💪', p.seances, 'séances'], ['🏃', Math.round(p.km), 'km'], ['🏆', p.records, 'records'], ['🚩', p.paliers, 'paliers'],
    ['✨', vie.parfaites, 'jours parfaits'], ['🔥', vie.meilleure, 'meilleure série'], ['📋', vie.taches, 'tâches'], ['🎯', vie.etapes, 'étapes'],
  ]
  return (
    <div>
      {/* Grade et progression */}
      <div style={{ display: 'flex', gap: 16, alignItems: 'center' }}>
        <AnneauNiveau d={d} taille={74} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <Grade d={d} liste={liste} taille={18} />
          <div className="small muted" style={{ margin: '4px 0 7px' }}>{p.xp.toLocaleString('fr-FR')} XP · encore {p.reste.toLocaleString('fr-FR')} pour le niveau {p.niveau + 1}</div>
          <BarreAnimee part={p.part} couleur={OR} hauteur={4} delai={0.2} />
        </div>
      </div>

      {/* Caractéristiques */}
      <div className="small muted" style={{ margin: '24px 0 6px', letterSpacing: '.14em', fontSize: 10.5 }}>TES CARACTÉRISTIQUES · {FENETRE} DERNIERS JOURS</div>
      <div className="row" style={{ alignItems: 'center' }}>
        <div style={{ fontSize: 15 }}>
          Indice <strong style={{ fontSize: 22, color: g.rang.couleur }}>{g.indice}</strong>
          <span style={{ marginLeft: 8, padding: '2px 9px', borderRadius: 99, fontSize: 12, fontWeight: 700, color: g.rang.couleur, background: `color-mix(in srgb, ${g.rang.couleur} 16%, transparent)`, border: `1px solid color-mix(in srgb, ${g.rang.couleur} 45%, transparent)` }}>{g.rang.nom}</span>
        </div>
        {g.indice !== gAvant.indice && <span className="small" style={{ color: g.indice > gAvant.indice ? '#3ddc97' : '#f0697a', fontWeight: 600 }}>{g.indice > gAvant.indice ? '▲' : '▼'} {Math.abs(g.indice - gAvant.indice)} en un mois</span>}
      </div>
      {g.suivant && g.prochain != null && <div className="small muted" style={{ marginTop: 2, fontSize: 12 }}>Encore {g.prochain - g.indice} point{g.prochain - g.indice > 1 ? 's' : ''} d'indice pour passer {g.suivant.nom}.</div>}
      <Radar actuel={actuel} avant={avant} choisie={choisie} choisir={(id) => setChoisie(choisie === id ? null : id)} />
      <div className="small muted" style={{ display: 'flex', gap: 14, justifyContent: 'center', fontSize: 11.5, marginTop: -4 }}>
        <span><span style={{ display: 'inline-block', width: 14, height: 0, borderTop: `2px solid ${OR}`, verticalAlign: 'middle', marginRight: 5 }} />Maintenant</span>
        <span><span style={{ display: 'inline-block', width: 14, height: 0, borderTop: '2px dashed rgba(255,255,255,.5)', verticalAlign: 'middle', marginRight: 5 }} />Il y a {FENETRE} jours</span>
      </div>
      <div style={{ marginTop: 12 }}>
        {actuel.map((c, i) => <LigneCarac key={c.id} c={c} avant={avant[i]} ouverte={choisie === c.id} delai={0.1 + i * 0.05} basculer={() => { vibrer(6); setChoisie(choisie === c.id ? null : c.id) }} />)}
      </div>

      {/* Objectifs taillés pour tes points faibles */}
      <Titre>OBJECTIFS POUR TON RADAR</Titre>
      <div className="small muted" style={{ margin: '-2px 0 8px', fontSize: 12 }}>Un objectif d'un mois pour chacune de tes caractéristiques les plus basses, calibré sur tes chiffres.</div>
      <ObjectifsRadar liste={propositions} adopter={adopter} />

      {/* D'où vient ton XP */}
      <Titre>D'OÙ VIENT TON XP</Titre>
      <div style={{ display: 'flex', height: 10, borderRadius: 99, overflow: 'hidden', gap: 2 }}>
        {sources.map((s, i) => (
          <motion.div key={s.nom} initial={{ flexGrow: 0 }} animate={{ flexGrow: s.xp / totalSources }} transition={{ delay: 0.15 + i * 0.06, duration: 0.8, ease: [0.16, 1, 0.3, 1] }}
            style={{ flexBasis: 0, background: s.c }} />
        ))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 14px', marginTop: 10 }}>
        {sources.map((s) => (
          <div key={s.nom} className="row small" style={{ gap: 6 }}>
            <span><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 9, background: s.c, marginRight: 6 }} />{s.e} {s.nom}</span>
            <span className="muted">{s.xp.toLocaleString('fr-FR')}</span>
          </div>
        ))}
      </div>
      {p.xpVie < 0 && <div className="small muted" style={{ marginTop: 6 }}>🌱 Vie : {p.xpVie} XP pour l'instant (les missions ratées ont coûté plus qu'elles n'ont rapporté).</div>}

      {/* Les chiffres */}
      <Titre>TES CHIFFRES</Titre>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '14px 6px', textAlign: 'center' }}>
        {chiffres.map(([e, v, l]) => (
          <div key={l}><div style={{ fontWeight: 600, fontSize: 17 }}>{e} {v}</div><div className="small muted" style={{ fontSize: 11 }}>{l}</div></div>
        ))}
      </div>
    </div>
  )
}
