import { useState, type CSSProperties } from 'react'
import { motion } from 'motion/react'
import { COSMETIQUES, ligneAchat, ligneStyle, nomTheme, prixCosmetique, prixEveil, type Cosmetique, type Emplacement, type EtatArsenal } from '../../lib/arsenal'
import { RARETES } from '../../lib/gamification'
import type { Donnees, SuiviVie } from '../../lib/types'
import { vibrer } from '../../lib/vibrer'
import { Confirmer } from './Confirmer'

// ------------------------------------------------------------------ 🎨 Style
const SLOTS: [Emplacement, string][] = [['theme', 'Thèmes'], ['cadre', 'Cadres'], ['titre', 'Titres']]
function Apercu({ c }: { c: Cosmetique }) {
  if (c.slot === 'theme') {
    // Une mini-app dans le thème : son fond, son décor, sa typo de titre, une carte et un bouton.
    // Image fixe (pas d'animation ni de flou) : 17 aperçus animés en même temps faisaient saccader l'onglet
    const [h1, h2] = c.halos ?? ['color-mix(in srgb, var(--pierre-1) 45%, #000)', 'color-mix(in srgb, var(--pierre-2) 40%, #000)'], t = nomTheme(c)
    return (
      <div className={`apercu-theme${c.effet ? ' anime' : ''}`} data-theme={t} style={c.halos ? undefined : { '--accent': 'var(--pierre-1)', '--accent-2': 'var(--pierre-2)' } as CSSProperties}>
        <div className="mini-halo" style={{ left: -34, top: -36, background: `radial-gradient(circle, ${h1}, transparent 68%)` }} />
        <div className="mini-halo" style={{ right: -36, bottom: -40, background: `radial-gradient(circle, ${h2}, transparent 68%)` }} />
        <div className="decor" data-theme={t}>{c.effet && <><i /><i /><i /></>}</div>
        <div className="page-title mini-titre">Aa</div>
        <div className="mini-carte" />
        <div className="mini-btn" />
      </div>
    )
  }
  if (c.slot === 'cadre') {
    return (
      <div className={c.anime ? 'prisme' : undefined} style={{ width: 46, height: 46, borderRadius: 99, display: 'grid', placeItems: 'center',
        border: `4px solid ${c.couleur}`, boxShadow: `0 0 14px ${c.couleur}77, inset 0 0 10px ${c.couleur}44`, fontSize: 13, fontWeight: 300 }}>7</div>
    )
  }
  const coul = RARETES[c.rarete].couleur
  return <div className={c.rarete === 'mythique' ? 'mythique-texte' : undefined} style={{ minHeight: 46, display: 'grid', placeItems: 'center', fontSize: 12.5, fontWeight: 600, lineHeight: 1.2, color: c.id === 'titre-niveau' ? 'var(--muted)' : coul, padding: '0 2px' }}>
    {c.id === 'titre-niveau' ? '—' : `« ${c.nom} »`}
  </div>
}
export function Style({ d, a, sauver }: { d: Donnees; a: EtatArsenal; sauver: (s: SuiviVie) => Promise<void> }) {
  const [slot, setSlot] = useState<Emplacement>('theme')
  const porte = a.style[slot]
  const porter = async (c: Cosmetique) => { vibrer(10); await sauver(ligneStyle(slot, c.id)) }
  const acheter = async (c: Cosmetique, prix: number) => { vibrer([20, 50, 20]); await sauver(ligneAchat(`co:${c.id}`, prix)); await sauver(ligneStyle(c.slot, c.id)) }
  const liste = COSMETIQUES.filter((c) => c.slot === slot && !c.effet), animes = COSMETIQUES.filter((c) => c.slot === slot && c.effet)
  return (
    <div>
      <div className="chips" style={{ marginBottom: 12 }}>
        {SLOTS.map(([s, nom]) => <button key={s} className={`chip${slot === s ? ' on' : ''}`} onClick={() => { vibrer(6); setSlot(s) }}>{nom}</button>)}
      </div>
      <p className="small muted" style={{ margin: '0 0 12px', fontSize: 12.5 }}>
        {slot === 'theme' ? 'Change toute l\'identité de l\'app : couleurs, fond, verre des cartes, arrondis, typo des titres et un décor animé. Aurore, le thème de départ, prend la couleur de ta pierre.'
          : slot === 'cadre' ? 'Entoure ton niveau dans le Profil, avec sa couronne lumineuse.'
          : 'Remplace ton grade sous ton niveau, dans le Profil.'}
      </p>
      {slot === 'theme' && (() => {
        // ✦ Éveil du thème porté : des effets en plus, pour toujours (un achat par thème)
        const t = a.style.theme, ev = a.style.eveilles.has(t.id), prix = prixEveil(d, t), coul = t.accent?.[0] ?? 'var(--accent)'
        return (
          <div className="card" style={{ marginBottom: 12, padding: 14, position: 'relative', overflow: 'hidden',
            background: `linear-gradient(135deg, color-mix(in srgb, ${coul} ${ev ? 20 : 10}%, transparent), transparent 60%), var(--card)`,
            borderColor: `color-mix(in srgb, ${coul} ${ev ? 60 : 30}%, transparent)` }}>
            <div className="row" style={{ alignItems: 'center' }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 16, color: coul }}>Éveil du thème {t.nom}</div>
                <div className="small muted" style={{ fontSize: 12, marginTop: 2, lineHeight: 1.35 }}>
                  {ev ? 'Ton thème est éveillé : titres lumineux, décor plus intense, étincelles et onglets qui brillent.'
                    : 'Pour le thème que tu portes : titres lumineux, décor plus intense, étincelles et onglets qui brillent. Pour toujours.'}
                </div>
              </div>
              {ev ? <span style={{ flex: 'none', fontWeight: 700, color: coul, fontSize: 13 }}>✓ Éveillé</span>
                : <span style={{ flex: 'none' }}><Confirmer texte={`🪙 ${prix}`} confirmer="Éveiller ?" couleur={coul} desactive={a.pieces < prix}
                    faire={async () => { vibrer([20, 50, 20, 50, 40]); await sauver(ligneAchat(`ev:${t.id}`, prix)) }} /></span>}
            </div>
          </div>
        )
      })()}
      {animes.length > 0 && <>
        <div className="sous-titre" style={{ marginTop: 18 }}>Thèmes animés</div>
        {animes.map((c) => {
          const aMoi = a.style.possedes.has(c.id), sur = porte.id === c.id, prix = prixCosmetique(d, c) ?? 0, r = RARETES[c.rarete]
          return (
            <motion.div key={c.id} whileTap={aMoi && !sur ? { scale: 0.98 } : undefined} onClick={() => { if (aMoi && !sur) porter(c) }}
              style={{ display: 'flex', gap: 12, alignItems: 'center', padding: 10, marginBottom: 8, borderRadius: 18, cursor: aMoi ? 'pointer' : 'default',
                background: sur ? `linear-gradient(165deg, color-mix(in srgb, ${c.accent![0]} 16%, var(--card)), var(--card) 75%)` : 'var(--card)',
                border: `1px solid ${sur ? c.accent![0] : `color-mix(in srgb, ${c.accent![0]} 28%, transparent)`}` }}>
              <Apercu c={c} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="row" style={{ gap: 8 }}>
                  <span style={{ minWidth: 0 }}>
                    <span style={{ display: 'block', fontSize: 15, fontWeight: 500, lineHeight: 1.2 }}>{c.nom}{a.style.eveilles.has(c.id) && <span style={{ color: c.accent![0] }}> ✦</span>}</span>
                    <span style={{ fontSize: 11, color: r.couleur }}>{r.nom}</span>
                  </span>
                  <span style={{ flex: 'none' }}>
                    {sur ? <span style={{ fontSize: 12, fontWeight: 700, color: c.accent![0] }}>✓ Porté</span>
                      : aMoi ? <span className="small muted">Porter</span>
                      : <Confirmer texte={`🪙 ${prix}`} confirmer="Acheter ?" desactive={a.pieces < prix} faire={() => acheter(c, prix)} />}
                  </span>
                </div>
                <div className="small muted" style={{ fontSize: 12, lineHeight: 1.4, marginTop: 4 }}>{c.desc}</div>
              </div>
            </motion.div>
          )
        })}
        <div className="sous-titre">Thèmes classiques</div>
      </>}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
        {liste.map((c) => {
          const a_ = a.style.possedes.has(c.id), sur = porte.id === c.id, prix = prixCosmetique(d, c), r = RARETES[c.rarete]
          return (
            <motion.div key={c.id} whileTap={a_ ? { scale: 0.95 } : undefined} onClick={() => { if (a_ && !sur) porter(c) }}
              style={{ padding: '10px 6px', borderRadius: 16, textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, cursor: a_ ? 'pointer' : 'default',
                background: sur ? `linear-gradient(165deg, color-mix(in srgb, ${r.couleur} 18%, var(--card)), var(--card) 75%)` : 'var(--card)',
                border: `1px solid ${sur ? r.couleur : a_ ? `color-mix(in srgb, ${r.couleur} 35%, transparent)` : 'var(--line)'}` }}>
              <div style={{ filter: a_ || prix != null ? 'none' : 'grayscale(.6) opacity(.6)' }}><Apercu c={c} /></div>
              <div style={{ fontSize: 12.5, fontWeight: 500, lineHeight: 1.2 }}>{c.slot === 'titre' && c.id !== 'titre-niveau' ? r.nom : c.nom}{a.style.eveilles.has(c.id) && <span style={{ color: c.accent?.[0] }}> ✦</span>}</div>
              {c.slot !== 'titre' && <div style={{ fontSize: 11, color: r.couleur, marginTop: -4 }}>{r.nom}</div>}
              {sur ? <span style={{ fontSize: 11.5, fontWeight: 700, color: r.couleur }}>✓ Porté</span>
                : a_ ? <span className="small muted" style={{ fontSize: 11.5 }}>Porter</span>
                : c.deblocage ? <span className="small muted" style={{ fontSize: 11 }}>{c.deblocage.texte}</span>
                : prix == null ? <span className="small muted" style={{ fontSize: 11 }}>Dans les coffres</span>
                : <Confirmer texte={`🪙 ${prix}`} confirmer="Acheter ?" desactive={a.pieces < prix} faire={() => acheter(c, prix)} />}
            </motion.div>
          )
        })}
      </div>
      <p className="small muted" style={{ margin: '12px 0 0', fontSize: 12 }}>{slot === 'theme' ? 'Classiques légendaires' : 'Légendaires'} et Mythiques : seulement dans les coffres. À débloquer : badges secrets (Profil › Badges), niveau, collections.</p>
    </div>
  )
}
