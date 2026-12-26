import { nomSeanceGarmin } from '../lib/historique'
import { Anneau, COULEURS } from './Anneau'
import { Fiche } from './Fiche'
import { Metrique } from './Metrique'
import { listeDouleurs } from '../lib/conseils'
import { aujourdhui, dateLongue, decaler, duree, nb } from '../lib/dates'
import { couleurRecup } from '../lib/recup'
import { besoinSommeil } from '../lib/sommeil'
import { SEANCES } from '../lib/programme'
import type { Donnees } from '../lib/types'

const ENERGIE = ['🪫', '😴', '😐', '🙂', '⚡']
const MORAL = ['😣', '😕', '😐', '😊', '🤩']

/** Tout ce qui s'est passé un jour donné (ouvert en touchant un cercle de la semaine) */
export function FicheJour({ d, jour, fermer }: { d: Donnees; jour: string | null; fermer: () => void }) {
  const j = jour ?? aujourdhui()
  const recup = d.recup.find((r) => r.jour === j)
  const nuit = d.sommeil.find((s) => s.jour === j)
  const corps = d.corps.find((c) => c.jour === j)
  const scoreRecup = recup?.score ?? corps?.bb_reveil ?? null
  const effort = d.effort.find((e) => e.jour === j)
  const q = d.journal.find((x) => x.jour === j)
  const seances = d.seances.filter((s) => s.jour === j)
  const acts = d.activites.filter((a) => a.jour === j && a.type !== 'meditation')
  const carnet = d.progression.filter((p) => p.jour === j)
  const perf = nuit?.duree_totale_min != null ? Math.round(Math.min(100, (nuit.duree_totale_min / besoinSommeil(d, j).minutes) * 100)) : null
  const habitudes = q ? [
    (q.alcool_verres ?? 0) > 0 && `🍸 ${q.alcool_verres} verre${(q.alcool_verres ?? 0) > 1 ? 's' : ''}`,
    q.boisson_energisante && '🥤 boisson énergisante', q.nuit_blanche && '🌃 nuit blanche', q.cafeine_tard && '☕ café tard',
    q.ecran_tard && '📱 écrans au lit', q.repas_tard && '🍔 repas tard', q.malade && '🤒 malade',
    (q.jeune_heures ?? 0) >= 12 && `⏳ à jeun depuis ${q.jeune_heures} h`,
  ].filter(Boolean) as string[] : []
  // Ce que le QCM du lendemain matin dit de cette journée-là
  const lendemain = d.journal.find((x) => x.jour === decaler(j, 1))
  if (lendemain?.stress_hier) habitudes.push(`${['😌', '🙂', '😐', '😰', '🤯'][lendemain.stress_hier - 1]} stress ${lendemain.stress_hier}/5`)
  if ((lendemain?.jeune_hier ?? 0) >= 12) habitudes.push(`${lendemain!.jeune_hier} h de jeûne`)
  const douleurs = q ? listeDouleurs(q.douleurs) : []

  return (
    <Fiche ouverte={jour != null} fermer={fermer} titre={dateLongue(j).replace(/^./, (c) => c.toUpperCase())}>
      <div style={{ display: 'flex', justifyContent: 'space-around', marginBottom: 18 }}>
        <Anneau valeur={perf} couleur="#9888f0" taille={88} titre="Sommeil" />
        <Anneau valeur={scoreRecup} couleur={scoreRecup != null ? COULEURS[recup?.couleur ?? couleurRecup(scoreRecup)] : 'var(--muted)'} taille={88} titre="Récup" delai={0.1} />
        <Anneau valeur={effort?.score ?? null} max={21} couleur="#5aa9f0" taille={88} titre="Effort" suffixe="" decimales={1} delai={0.2} />
      </div>

      <div className="grid2">
        <Metrique icone="recup" label="Sommeil" valeur={duree(nuit?.duree_totale_min)}
          delta={nuit?.coucher ? `${nuit.coucher.slice(11, 16)} → ${nuit.lever?.slice(11, 16)}` : null} />
        <Metrique i={1} icone="pouls" label="VFC" valeur={nb(recup?.vfc_ms)} unite="ms"
          delta={recup ? `habitude ${nb(recup.vfc_reference_ms)}` : null} sens={recup ? (recup.vfc_ms >= recup.vfc_reference_ms ? 'bien' : 'mal') : null} />
        <Metrique i={2} icone="coeur" label="FC au repos" valeur={nb(recup?.fc_repos_bpm)} unite="bpm"
          delta={recup ? `habitude ${nb(recup.fc_reference_bpm)}` : null} sens={recup ? (recup.fc_repos_bpm <= recup.fc_reference_bpm ? 'bien' : 'mal') : null} />
        <Metrique i={3} icone="poumons" label="Respiration" valeur={nb(corps?.respiration_nuit)} unite="/min" />
        <Metrique i={4} icone="pile" label="Body Battery" valeur={nb(corps?.bb_reveil)} delta={corps?.bb_recharge != null ? `+${corps.bb_recharge} la nuit` : null} />
        <Metrique i={5} icone="vitalite" label="Effort" valeur={nb(effort?.score, 1)} unite="/21" delta={effort?.niveau} />
      </div>

      <div className="section-title">Ton ressenti (QCM)</div>
      {q ? (
        <div className="card">
          <div className="row"><span>Énergie {ENERGIE[(q.energie ?? 3) - 1]}</span><span>Moral {MORAL[(q.moral ?? 3) - 1]}</span></div>
          {douleurs.length > 0 && (q.douleur_intensite ?? 0) > 0 && <div className="small" style={{ marginTop: 8 }}>Douleurs : {douleurs.join(', ')} · {q.douleur_intensite}/10</div>}
          {q.seance_hier && q.seance_hier !== 'aucune' && <div className="small muted" style={{ marginTop: 6 }}>Séance de la veille : {q.seance_hier}{q.rpe_hier ? ` · ressenti ${q.rpe_hier}/10` : ''}</div>}
          {habitudes.length > 0 && <div className="chips" style={{ marginTop: 10 }}>{habitudes.map((h) => <span key={h} className="badge">{h}</span>)}</div>}
          {q.note && <p className="small muted" style={{ marginBottom: 0 }}>{q.note}</p>}
        </div>
      ) : habitudes.length > 0
        ? <div className="chips">{habitudes.map((h) => <span key={h} className="badge">{h}</span>)}</div>
        : <p className="small muted">QCM non rempli ce jour-là.</p>}

      <div className="section-title">Entraînement</div>
      {seances.length === 0 && acts.length === 0 && <p className="small muted">Pas de séance ce jour-là.</p>}
      {seances.map((s) => (
        <div key={s.id} className="card" style={{ padding: 12 }}>
          <div className="row"><strong>{SEANCES[s.cle]?.emoji ?? '💪'} {s.nom}</strong><span className="small muted">{nb(s.duree_min)} min</span></div>
          {s.rpe && <div className="small muted">Ressenti {s.rpe}/10{s.note ? ` · ${s.note}` : ''}</div>}
        </div>
      ))}
      {acts.map((a) => (
        <div key={a.id} className="card" style={{ padding: 12 }}>
          <div className="row"><strong>{a.type === 'strength_training' ? nomSeanceGarmin(a) : a.type === 'running' ? 'Course' : a.nom}</strong><span className="small muted">{a.debut.slice(11, 16)}</span></div>
          <div className="small muted">{nb(a.duree_min)} min{a.distance_km ? ` · ${nb(a.distance_km, 1)} km` : ''}{a.fc_moy ? ` · ${a.fc_moy} bpm moy · ${a.fc_max} max` : ''}</div>
        </div>
      ))}
      {carnet.length > 0 && (
        <div className="chips" style={{ marginTop: 10 }}>
          {carnet.map((p) => <span key={p.exercice} className="badge">{p.exercice} : {p.valeur} {p.unite}</span>)}
        </div>
      )}
    </Fiche>
  )
}
