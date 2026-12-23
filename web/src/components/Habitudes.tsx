import { AnimatePresence, motion } from 'motion/react'
import { useState } from 'react'
import { aujourdhui } from '../lib/dates'
import type { Donnees, SuiviVie } from '../lib/types'
import { CATEGORIES, faite, geleLe, idJour, missionsDuJour, MONTRE, NIVEAUX, niveauDe, parMontre, pouvoirActif, protegeLe, suivi, xpMission } from '../lib/vie'
import { ouvrirArsenal, ouvrirRoulette } from '../lib/evenements'
import { vibrer } from '../lib/vibrer'
import { Glyphe, Monture } from './Glyphe'

/** Les missions du jour (imposées par l'app), à cocher. Les "auto" se valident toutes seules. */
export function MissionsDuJour({ d, sauver, compact }: { d: Donnees; sauver: (s: SuiviVie) => Promise<void>; compact?: boolean }) {
  const jour = aujourdhui()
  const [bonus, setBonus] = useState<string | null>(null)
  const missions = missionsDuJour(jour, d)
  // Pouvoirs actifs aujourd'hui (une ligne discrète, seulement s'il y en a)
  const actifs = [
    pouvoirActif(d, jour, 'double') && { e: 'vitalite' as const, t: 'Double XP', c: '#e6c178' },
    protegeLe(d, jour) && { e: 'badge' as const, t: 'Protégé', c: '#9888f0' },
    geleLe(d, jour) && { e: 'goutte' as const, t: 'Série gelée', c: '#7cc4f2' },
  ].filter((x): x is { e: 'vitalite' | 'badge' | 'goutte'; t: string; c: string } => !!x)
  return (
    <div className="card" style={{ padding: compact ? '6px 14px' : '6px 16px' }}>
      {actifs.length > 0 && (
        <button onClick={() => ouvrirArsenal('pouvoirs')} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', padding: '8px 0 6px', fontSize: 12, fontWeight: 600 }}>
          {actifs.map((x) => <span key={x.t} style={{ color: x.c }}><Glyphe nom={x.e} taille={14} /> {x.t}</span>)}
        </button>
      )}
      {missions.map((m, i) => {
        const etat = faite(d, m, jour)
        const montre = parMontre(d, m, jour)
        const auto = !!m.auto || montre
        const n = m.roulette ? NIVEAUX[niveauDe(m)] : null
        const basculer = async () => {
          if (!etat) { vibrer([10, 30, 10]); setBonus(m.id); setTimeout(() => setBonus(null), 900) } else vibrer(6)
          await sauver(suivi(idJour(m.id, jour), m.id, jour, etat ? 0 : 1))
        }
        return (
          <div key={m.id} className="row" style={{ padding: compact ? '9px 0' : '12px 0', borderTop: i || actifs.length ? '1px solid var(--line)' : 'none', position: 'relative' }}>
            <div style={{ display: 'flex', gap: 13, alignItems: 'center', flex: 1, minWidth: 0 }}>
              <Monture couleur={CATEGORIES[m.categorie] ?? '#8d929c'} taille={compact ? 34 : 42}>{m.emoji}</Monture>
              <span style={{ minWidth: 0 }}>
                <span style={{ display: 'block', fontWeight: 500, lineHeight: 1.3, fontSize: compact ? 14 : 15, textDecoration: etat ? 'line-through' : 'none', opacity: etat ? 0.6 : 1 }}>{m.titre}</span>
                {m.detail && !m.auto && !etat && <span className="small" style={{ display: 'block', fontSize: 12.5, lineHeight: 1.4, margin: '2px 0', opacity: 0.78 }}>{m.detail}</span>}
                <span className="small muted" style={{ fontSize: 11.5 }}>
                  {n && <span style={{ color: n.couleur, fontWeight: 600 }}>{n.nom} {n.etoiles} · +{xpMission(m, d, jour)} XP · </span>}
                  {m.categorie}{montre ? (MONTRE[m.montre!]?.source === 'carnet' ? ', validée par ton carnet' : ', validée par ta montre') : m.auto ? `, ${m.detail ?? 'automatique'}` : m.montre ? `, automatique si ${MONTRE[m.montre].texte}` : ''}
                </span>
              </span>
            </div>
            <AnimatePresence>
              {bonus === m.id && (
                <motion.span initial={{ opacity: 1, y: 0 }} animate={{ opacity: 0, y: -26 }} exit={{ opacity: 0 }} transition={{ duration: 0.9 }}
                  style={{ position: 'absolute', right: 6, top: 0, fontSize: 12, fontWeight: 600, color: n?.couleur ?? '#9888f0' }}>+{xpMission(m, d, jour)} XP</motion.span>
              )}
            </AnimatePresence>
            {m.id === 'roulette' && etat == null ? (
              <motion.button whileTap={{ scale: 0.9 }} className="chip on" onClick={() => { vibrer(10); ouvrirRoulette() }}
                animate={{ scale: [1, 1.06, 1] }} transition={{ repeat: Infinity, duration: 1.6 }} style={{ flex: 'none', fontWeight: 600 }}>Tourner</motion.button>
            ) : <motion.button whileTap={{ scale: 0.8 }} disabled={auto} onClick={basculer}
              style={{ width: 34, height: 34, flex: 'none', borderRadius: 99, display: 'grid', placeItems: 'center', fontWeight: 600,
                border: `1.5px solid ${etat ? 'var(--accent)' : etat === false ? 'var(--red)' : 'var(--line)'}`,
                background: etat ? 'var(--accent)' : 'transparent', color: etat ? 'var(--btn-texte, #03140d)' : 'var(--muted)' }}>
              <motion.span key={String(etat)} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', stiffness: 500, damping: 18 }}>
                {etat ? <Glyphe nom="coche" taille={17} trait={2.4} /> : etat === false ? '✗' : auto ? <Glyphe nom="sablier" taille={15} /> : ''}
              </motion.span>
            </motion.button>}
          </div>
        )
      })}
    </div>
  )
}
