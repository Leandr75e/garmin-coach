import { ligneAchat, ligneUsage, POUVOIRS, prixPouvoir, type EtatArsenal, type IdPouvoir } from '../../lib/arsenal'
import { aujourdhui } from '../../lib/dates'
import type { Donnees, SuiviVie } from '../../lib/types'
import { pouvoirActif } from '../../lib/vie'
import { vibrer } from '../../lib/vibrer'
import { Monture } from '../Glyphe'
import { Confirmer } from './Confirmer'

// ------------------------------------------------------------------ ⚡ Pouvoirs
export function Pouvoirs({ d, a, sauver }: { d: Donnees; a: EtatArsenal; sauver: (s: SuiviVie) => Promise<void> }) {
  const jour = aujourdhui()
  const acheter = async (id: IdPouvoir, prix: number) => { vibrer([10, 30, 10]); await sauver(ligneAchat(`pv:${id}`, prix)) }
  const activer = async (id: IdPouvoir) => { vibrer([20, 40, 20]); await sauver(ligneUsage(d, id)) }
  return (
    <div>
      {POUVOIRS.map((p, i) => {
        const n = a.stock[p.id], actif = p.quand === 'jour' && pouvoirActif(d, jour, p.id), prix = prixPouvoir(d, p.id)
        return (
          <div key={p.id} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '11px 0', borderTop: i ? '1px solid var(--line)' : 'none' }}>
            <div style={{ position: 'relative', flex: 'none', opacity: n || actif ? 1 : 0.75, filter: actif ? `drop-shadow(0 0 9px ${p.couleur}aa)` : 'none' }}>
              <Monture couleur={p.couleur} taille={50}>{p.emoji}</Monture>
              {n > 0 && <span style={{ position: 'absolute', right: -3, bottom: -2, minWidth: 20, height: 20, padding: '0 5px', borderRadius: 99, fontSize: 11, fontWeight: 700,
                display: 'grid', placeItems: 'center', background: p.couleur, color: '#0b0c0f', border: '2px solid #0b0c0f' }}>{n}</span>}
            </div>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 500, fontSize: 14.5 }}>{p.nom}{actif && <span style={{ color: p.couleur, fontSize: 12, marginLeft: 6 }}>actif aujourd'hui</span>}</div>
              <div className="small muted" style={{ fontSize: 12, lineHeight: 1.35 }}>{p.desc}{p.quand === 'roulette' ? ' S\'utilise depuis la roulette.' : ''}</div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, alignItems: 'flex-end', flex: 'none' }}>
              {p.quand === 'jour' && n > 0 && !actif && <Confirmer texte="Activer" confirmer="Confirmer" couleur={p.couleur} faire={() => activer(p.id)} />}
              <Confirmer texte={`🪙 ${prix}`} confirmer={`Acheter ${prix}`} desactive={a.pieces < prix} faire={() => acheter(p.id, prix)} />
            </div>
          </div>
        )
      })}
      <p className="small muted" style={{ margin: '10px 0 0', fontSize: 12 }}>Le prix d'un pouvoir monte à chaque achat dans la semaine. Les coffres en donnent aussi.</p>
    </div>
  )
}
