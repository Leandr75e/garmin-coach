import { useMemo, useState, type CSSProperties } from 'react'
import { motion } from 'motion/react'
import { Fiche } from './Fiche'
import { BarreAnimee } from './Recompenses'
import { Gemme } from './Glyphe'
import { collections, ORDRE_RARETES, profil, RARETES, type Badge } from '../lib/gamification'
import type { Donnees } from '../lib/types'
import { statsVie } from '../lib/vie'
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
        <div><div style={{ fontSize: 10.5, color: 'var(--muted)' }}>niveau</div><div style={{ fontSize: taille * 0.34, fontWeight: 250, lineHeight: 1 }}>{p.niveau}</div></div>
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

/** Niveau, grade et vitrine. Un tap ouvre ta fiche complète (XP, chiffres). */
export function CarteNiveau({ d, liste = [] }: { d: Donnees; liste?: Badge[] }) {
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
        }}>
        <AnneauNiveau d={d} taille={70} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <Grade d={d} liste={liste} />
          {vitrine.length > 0 && (
            <div style={{ display: 'flex', gap: 7, marginTop: 10 }}>
              {vitrine.map((b, i) => {
                return (
                  <motion.span key={b.id} title={b.nom} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.25 + i * 0.08, type: 'spring', stiffness: 260, damping: 16 }}>
                    <Gemme couleur={RARETES[b.rarete].couleur} taille={38} anime={b.rarete === 'mythique'}>{b.emoji}</Gemme>
                  </motion.span>
                )
              })}
            </div>
          )}
        </div>
        <span className="muted" style={{ fontSize: 22, fontWeight: 200 }}>›</span>
      </motion.button>
      <Fiche ouverte={ouverte} fermer={() => setOuverte(false)} titre="Ta fiche">{ouverte && <ContenuFiche d={d} liste={liste} />}</Fiche>
    </>
  )
}

const Titre = ({ children }: { children: string }) => (
  <div className="sous-titre">{children}</div>
)

/** Ta fiche : grade et XP, d'où vient ton XP, tes chiffres (les caractéristiques sont dans Profil › Pierre) */
function ContenuFiche({ d, liste }: { d: Donnees; liste: Badge[] }) {
  const p = profil(d)
  const vie = useMemo(() => statsVie(d), [d])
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

      {/* D'où vient ton XP */}
      <Titre>D'où vient ton XP</Titre>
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
      {p.xpVie < 0 && <div className="small muted" style={{ marginTop: 6 }}>Vie : {p.xpVie} XP pour l'instant (les missions ratées ont coûté plus qu'elles n'ont rapporté).</div>}

      {/* Les chiffres */}
      <Titre>Tes chiffres</Titre>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '14px 6px', textAlign: 'center' }}>
        {chiffres.map(([e, v, l]) => (
          <div key={l}><div style={{ fontWeight: 600, fontSize: 17 }}>{e} {v}</div><div className="small muted" style={{ fontSize: 11 }}>{l}</div></div>
        ))}
      </div>
    </div>
  )
}
