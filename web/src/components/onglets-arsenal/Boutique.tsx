import { useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { achatsRecompenses, catalogue, GAMMES, ligneAchatRecompense, nouvelleRecompense, prixRecompense, recompenses, type EtatArsenal, type Gamme } from '../../lib/arsenal'
import { dateCourte } from '../../lib/dates'
import type { Donnees, ObjectifVie, SuiviVie } from '../../lib/types'
import { vibrer } from '../../lib/vibrer'
import { OR } from './commun'
import { Confirmer } from './Confirmer'

// ------------------------------------------------------------------ 🛍️ Boutique : tes vraies récompenses
const Intitule = ({ children }: { children: ReactNode }) => (
  <div className="small muted" style={{ margin: '18px 0 4px', letterSpacing: '.12em', fontSize: 11 }}>{children}</div>
)

/** Une récompense à acheter (la tienne ou celle du catalogue) */
function LigneRecompense({ d, a, o, premiere, achats, offrir, retirer }: {
  d: Donnees; a: EtatArsenal; o: ObjectifVie; premiere: boolean; achats: SuiviVie[]
  offrir: (o: ObjectifVie, p: number) => void; retirer?: (o: ObjectifVie) => void
}) {
  const p = prixRecompense(d, o), manque = Math.max(0, p - a.pieces)
  const miens = achats.filter((h) => h.objectif_id === `rc:${o.id}`)
  return (
    <div style={{ padding: '11px 0', borderTop: premiere ? 'none' : '1px solid var(--line)' }}>
      <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
        <div style={{ width: 46, height: 46, flex: 'none', borderRadius: 14, display: 'grid', placeItems: 'center', fontSize: 24, background: 'var(--card-2)', border: '1px solid var(--line)' }}>{o.emoji}</div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 600, fontSize: 14.5 }}>{o.titre}</div>
          <div className="small muted" style={{ fontSize: 12 }}>
            {miens.length ? `Offerte ${miens.length} fois · dernière le ${dateCourte(miens[0].jour)}` : manque ? `Encore ${manque} 🪙` : 'Tu peux te l\'offrir'}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center', flex: 'none' }}>
          <Confirmer texte={`🪙 ${p}`} confirmer="Me l'offrir" couleur="#3ddc97" desactive={!!manque} faire={() => offrir(o, p)} />
          {retirer && <Confirmer texte="✕" confirmer="Retirer" couleur="#7c828d" faire={() => retirer(o)} />}
        </div>
      </div>
      {manque > 0 && <div style={{ height: 3, borderRadius: 3, background: 'var(--line)', marginTop: 9, marginLeft: 58, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${Math.min(100, (a.pieces / p) * 100)}%`, background: OR, borderRadius: 3 }} />
      </div>}
    </div>
  )
}

export function Boutique({ d, a, sauver, sauverObjectif }: { d: Donnees; a: EtatArsenal; sauver: (s: SuiviVie) => Promise<void>; sauverObjectif: (o: ObjectifVie) => Promise<void> }) {
  const liste = recompenses(d)
  const historique = achatsRecompenses(d)
  const [gamme, setGamme] = useState<Gamme>('petit')
  const haut = useRef<HTMLParagraphElement>(null)
  const [ajout, setAjout] = useState(false)
  const [fete, setFete] = useState<string | null>(null)
  const [emoji, setEmoji] = useState('🎁'), [titre, setTitre] = useState(''), [prix, setPrix] = useState(150)
  const offrir = async (o: ObjectifVie, p: number) => {
    vibrer([20, 60, 20, 60, 120])
    await sauver(ligneAchatRecompense(o, p))
    setFete(`${o.emoji} ${o.titre}`); setTimeout(() => setFete(null), 3500)
    haut.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }
  const ajouter = async () => {
    if (!titre.trim()) return
    vibrer([10, 30, 10])
    await sauverObjectif(nouvelleRecompense(emoji, titre, prix))
    setAjout(false); setTitre(''); setEmoji('🎁'); setPrix(150)
  }
  const retirer = async (o: ObjectifVie) => { vibrer(8); await sauverObjectif({ ...o, archive: 1 }) }
  return (
    <div>
      <p ref={haut} className="small muted" style={{ marginTop: 0 }}>De vraies récompenses à t'offrir avec tes pièces. Repère : une bonne journée rapporte environ 15 🪙.</p>
      <AnimatePresence>
        {fete && (
          <motion.div initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
            style={{ padding: '12px 14px', marginBottom: 10, borderRadius: 16, textAlign: 'center', fontWeight: 600, background: 'linear-gradient(120deg, #3ddc9726, #e6c17826)', border: '1px solid #3ddc9766' }}>
            🎉 Tu l'as mérité. Profite bien : {fete} !
          </motion.div>
        )}
      </AnimatePresence>

      {/* Les tiennes d'abord */}
      {liste.length > 0 && <Intitule>LES TIENNES</Intitule>}
      {liste.map((o, i) => <LigneRecompense key={o.id} d={d} a={a} o={o} premiere={!i} achats={historique} offrir={offrir} retirer={retirer} />)}
      {ajout ? (
        <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} style={{ marginTop: 12, padding: 14, borderRadius: 18, background: 'var(--card)', border: '1px solid var(--line-2)' }}>
          <div style={{ display: 'flex', gap: 8 }}>
            <input className="field" value={emoji} onChange={(e) => setEmoji([...e.target.value].slice(-2).join(''))} style={{ width: 54, textAlign: 'center', fontSize: 20 }} aria-label="Emoji" />
            <input className="field" value={titre} onChange={(e) => setTitre(e.target.value)} placeholder="Ta récompense" style={{ flex: 1 }} />
          </div>
          <div className="row" style={{ marginTop: 12 }}>
            <span className="small muted">Prix</span>
            <strong style={{ color: OR }}>🪙 {prix}</strong>
          </div>
          <input type="range" min={20} max={3000} step={10} value={prix} onChange={(e) => setPrix(+e.target.value)} style={{ width: '100%', accentColor: OR }} />
          <div className="small muted" style={{ fontSize: 11.5 }}>≈ {Math.max(1, Math.round(prix / 15))} jour{prix / 15 >= 1.5 ? 's' : ''} de bonnes missions</div>
          <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
            <button className="btn" style={{ flex: 2, padding: 12 }} disabled={!titre.trim()} onClick={ajouter}>Ajouter</button>
            <button className="btn ghost" style={{ flex: 1, padding: 12 }} onClick={() => setAjout(false)}>Annuler</button>
          </div>
        </motion.div>
      ) : (
        <button className="btn ghost" style={{ marginTop: liste.length ? 8 : 0, padding: 12 }} onClick={() => { vibrer(6); setAjout(true) }}>＋ Créer ma propre récompense</button>
      )}

      {/* Le catalogue */}
      <Intitule>LE CATALOGUE</Intitule>
      <div className="seg" style={{ display: 'flex', margin: '6px 0 4px' }}>
        {GAMMES.map((g) => (
          <button key={g.id} className={gamme === g.id ? 'on' : ''} style={{ flex: 1, padding: '7px 2px', fontSize: 12, whiteSpace: 'nowrap' }} onClick={() => { vibrer(6); setGamme(g.id) }}>{g.nom}</button>
        ))}
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={gamme} initial={{ opacity: 0, x: 10 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -10 }} transition={{ duration: 0.15 }}>
          {catalogue(gamme).map((o, i) => <LigneRecompense key={o.id} d={d} a={a} o={o} premiere={!i} achats={historique} offrir={offrir} />)}
        </motion.div>
      </AnimatePresence>

      {historique.length > 0 && (
        <>
          <Intitule>DÉJÀ OFFERTES</Intitule>
          {historique.slice(0, 5).map((h) => (
            <div key={h.id} className="row small" style={{ padding: '5px 0' }}>
              <span>{h.note}</span><span className="muted">{dateCourte(h.jour)} · 🪙 {h.valeur}</span>
            </div>
          ))}
        </>
      )}
    </div>
  )
}
