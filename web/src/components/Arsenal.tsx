import { useMemo } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { arsenal } from '../lib/arsenal'
import type { Donnees, ObjectifVie, SuiviVie } from '../lib/types'
import { vibrer } from '../lib/vibrer'
import { Gemme, Glyphe, Monture, type NomGlyphe } from './Glyphe'
import { Fiche } from './Fiche'
import { ouvrirArsenal, ouvrirCoffres, type OngletArsenal } from '../lib/evenements'
import { OR, pieces } from './onglets-arsenal/commun'
import { Boutique } from './onglets-arsenal/Boutique'
import { Pouvoirs } from './onglets-arsenal/Pouvoirs'
import { Talents } from './onglets-arsenal/Talents'
import { Style } from './onglets-arsenal/Style'

// Ouvrir l'Arsenal ou les coffres depuis n'importe où : ouvrirArsenal() et ouvrirCoffres() dans lib/evenements.ts

/** Sur le Profil : un aperçu (pièces, coffres, pouvoirs, points) qui ouvre l'Arsenal */
export function ArsenalApercu({ d }: { d: Donnees }) {
  const a = useMemo(() => arsenal(d), [d])
  const nbPouvoirs = Object.values(a.stock).reduce((x, y) => x + y, 0)
  const cases: [NomGlyphe, number, string, boolean][] = [
    ['sac', a.pieces, 'pièces', false],
    ['badge', a.aOuvrir.length, a.aOuvrir.length > 1 ? 'coffres' : 'coffre', a.aOuvrir.length > 0],
    ['vitalite', nbPouvoirs, nbPouvoirs > 1 ? 'pouvoirs' : 'pouvoir', false],
    ['arbre', a.points, a.points > 1 ? 'points' : 'point', a.points > 0],
  ]
  return (
    <motion.button className="card" whileTap={{ scale: 0.98 }} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}
      onClick={() => { vibrer(8); ouvrirArsenal(a.points > 0 && !a.aOuvrir.length ? 'talents' : 'boutique') }}
      style={{ display: 'block', width: '100%', textAlign: 'left', marginTop: 10, padding: '12px 14px' }}>
      <div className="row">
        <span style={{ fontSize: 16 }}>Arsenal</span>
        <span className="small muted">Boutique, pouvoirs, talents, style <Glyphe nom="chevron" taille={14} /></span>
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6, marginTop: 14, textAlign: 'center' }}>
        {cases.map(([e, v, l, chaud]) => (
          <div key={l} style={{ position: 'relative' }}>
            <Monture nom={e} couleur={chaud ? OR : 'var(--accent)'} taille={40} />
            <div style={{ fontWeight: 300, fontSize: 19, marginTop: 4, color: chaud ? OR : undefined }}>{pieces(v)}</div>
            <div className="small muted">{l}</div>
            {chaud && <span className="pulse" style={{ position: 'absolute', top: 1, right: '26%', width: 7, height: 7, borderRadius: 9, background: OR }} />}
          </div>
        ))}
      </div>
    </motion.button>
  )
}

/** L'Arsenal : pouvoirs, arbre de talents, style. Les coffres s'ouvrent depuis la bannière du haut. */
export function FicheArsenal({ d, onglet, setOnglet, fermer, sauver, sauverObjectif }: {
  d: Donnees; onglet: OngletArsenal | null; setOnglet: (o: OngletArsenal) => void; fermer: () => void
  sauver: (s: SuiviVie) => Promise<void>; sauverObjectif: (o: ObjectifVie) => Promise<void>
}) {
  const a = useMemo(() => arsenal(d), [d])
  return (
    <Fiche ouverte={!!onglet} fermer={fermer} titre="Arsenal">
      <div className="row" style={{ marginTop: -4 }}>
        <div>
          <div style={{ fontSize: 26, fontWeight: 250, color: OR }}>🪙 {pieces(a.pieces)}</div>
          <div className="small muted">1 pièce pour 10 XP gagnés</div>
        </div>
        <div style={{ textAlign: 'right' }}>
          <div style={{ fontSize: 15, fontWeight: 600, color: a.points > 0 ? 'var(--accent)' : undefined }}>{a.points} point{a.points > 1 ? 's' : ''}</div>
          <div className="small muted">niveau {a.niveau}</div>
        </div>
      </div>

      {a.aOuvrir.length > 0 && (
        <motion.button whileTap={{ scale: 0.97 }} onClick={() => { vibrer([10, 30, 10]); ouvrirCoffres() }}
          initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="coffre-banniere"
          style={{ display: 'flex', alignItems: 'center', gap: 14, width: '100%', marginTop: 16, padding: '12px 14px', borderRadius: 18, textAlign: 'left',
            background: 'linear-gradient(120deg, #e6c17826, #9888f01a)', border: '1px solid #e6c17866' }}>
          <motion.span animate={{ rotate: [0, -9, 9, -5, 0], scale: [1, 1.08, 1] }} transition={{ repeat: Infinity, repeatDelay: 1.4, duration: 0.7 }}><Gemme couleur={OR} taille={48}>🎁</Gemme></motion.span>
          <span style={{ flex: 1 }}>
            <span style={{ display: 'block', fontWeight: 600 }}>{a.aOuvrir.length} coffre{a.aOuvrir.length > 1 ? 's' : ''} à ouvrir</span>
            <span className="small muted">{a.aOuvrir[0].source}{a.aOuvrir.length > 1 ? ` et ${a.aOuvrir.length - 1} autre${a.aOuvrir.length > 2 ? 's' : ''}` : ''}</span>
          </span>
          <span className="chip on" style={{ background: OR, borderColor: OR, color: '#0b0c0f', fontWeight: 700 }}>Ouvrir</span>
        </motion.button>
      )}

      <div className="seg" style={{ display: 'flex', margin: '16px 0 14px' }}>
        {([['boutique', 'sac', 'Boutique'], ['pouvoirs', 'vitalite', 'Pouvoirs'], ['talents', 'arbre', 'Talents'], ['style', 'palette', 'Style']] as const).map(([v, e, nom]) => (
          <button key={v} className={onglet === v ? 'on' : ''} style={{ flex: 1, padding: '8px 2px 7px', fontSize: 12, lineHeight: 1.25 }} onClick={() => { vibrer(6); setOnglet(v) }}>
            <span style={{ display: 'block', marginBottom: 3 }}><Glyphe nom={e} taille={19} /></span>{nom}
          </button>
        ))}
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={onglet} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.16 }}>
          {onglet === 'boutique' && <Boutique d={d} a={a} sauver={sauver} sauverObjectif={sauverObjectif} />}
          {onglet === 'pouvoirs' && <Pouvoirs d={d} a={a} sauver={sauver} />}
          {onglet === 'talents' && <Talents d={d} a={a} sauver={sauver} />}
          {onglet === 'style' && <Style d={d} a={a} sauver={sauver} />}
        </motion.div>
      </AnimatePresence>
    </Fiche>
  )
}
