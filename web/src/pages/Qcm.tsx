import { useState } from 'react'
import { motion } from 'motion/react'
import { listeDouleurs } from '../lib/conseils'
import { aujourdhui, decaler } from '../lib/dates'
import type { Donnees, Journal } from '../lib/types'

const ENERGIE = ['🪫', '😴', '😐', '🙂', '⚡']
const MORAL = ['😣', '😕', '😐', '😊', '🤩']
const STRESS = ['😌', '🙂', '😐', '😰', '🤯']
const NOMS_STRESS = ['zen', 'léger', 'moyen', 'fort', 'énorme']
const ZONES = ['poignets', 'coudes', 'épaules', 'dos', 'jambes', 'autre']
const SEANCES = ['aucune', 'planche', 'OAHS / handstand', 'HSPU / push', 'mixte cali', 'course', 'foot', 'autre']
// Ce qui s'est passé hier soir et cette nuit (ça pèse sur ta récup de ce matin)
const HABITUDES: [keyof Journal, string][] = [
  ['boisson_energisante', '🥤 Boisson énergisante'], ['nuit_blanche', '🌃 Nuit blanche / très tard'],
  ['cafeine_tard', '☕ Café après 16h'], ['ecran_tard', '📱 Écrans au lit'],
  ['repas_tard', '🍔 Repas tard / lourd'],
]
const couleurRpe = (r: number) => (r <= 4 ? 'var(--green)' : r <= 7 ? 'var(--yellow)' : 'var(--red)')

function Echelle({ valeur, emojis, choisir }: { valeur: number | null; emojis: string[]; choisir: (v: number) => void }) {
  return (
    <div className="scale">
      {emojis.map((e, i) => (
        <motion.button key={i} whileTap={{ scale: 0.9 }} className={valeur === i + 1 ? 'on' : ''} onClick={() => choisir(i + 1)}>{e}</motion.button>
      ))}
    </div>
  )
}

function Compteur({ valeur, changer, max, pas = 1 }: { valeur: number; changer: (v: number) => void; max: number; pas?: number }) {
  return (
    <div className="stepper">
      <button onClick={() => changer(Math.max(0, valeur - pas))}>−</button>
      <span className="n">{valeur}</span>
      <button onClick={() => changer(Math.min(max, valeur + pas))}>+</button>
    </div>
  )
}

export function Qcm({ d, enregistrer }: { d: Donnees; enregistrer: (j: Journal) => Promise<void> }) {
  const jour = aujourdhui()
  const existant = d.journal.find((j) => j.jour === jour)
  // Séance d'hier faite avec le mode séance : on pré-remplit le type et l'effort ressenti
  const seanceHier = d.seances.filter((s) => s.jour === decaler(jour, -1)).at(-1)
  const typeHier = seanceHier ? (seanceHier.cle.startsWith('planche') ? 'planche' : seanceHier.cle.startsWith('oah') ? 'OAHS / handstand' : 'autre') : 'aucune'
  const [q, setQ] = useState<Journal>(existant ?? {
    jour, energie: 3, moral: 3, douleurs: '', douleur_intensite: 0, seance_hier: typeHier, rpe_hier: seanceHier?.rpe ?? 6,
    alcool_verres: 0, boisson_energisante: 0, nuit_blanche: 0, cafeine_tard: 0, ecran_tard: 0, repas_tard: 0,
    jeune_heures: 0, malade: 0, note: '', stress_hier: null, jeune_hier: 0,
  })
  const [aJeun, setAJeun] = useState((existant?.jeune_heures ?? 0) > 0)
  const [envoi, setEnvoi] = useState(false)
  const maj = (champ: Partial<Journal>) => setQ((x) => ({ ...x, ...champ }))
  const douleurs = listeDouleurs(q.douleurs)
  const basculerDouleur = (z: string) =>
    maj({ douleurs: (douleurs.includes(z) ? douleurs.filter((x) => x !== z) : [...douleurs, z]).join(',') })

  const valider = async () => {
    setEnvoi(true)
    try {
      await enregistrer({
        ...q,
        douleur_intensite: douleurs.length ? q.douleur_intensite : 0,
        rpe_hier: q.seance_hier !== 'aucune' ? q.rpe_hier : null,
        jeune_heures: aJeun ? q.jeune_heures : 0,
      })
    } finally {
      setEnvoi(false)
    }
  }

  return (
    <div>
      <div className="page-sub">{existant ? '✓ Déjà rempli aujourd\'hui — tu peux le modifier' : '30 secondes pour des conseils sur mesure'}</div>

      <div className="section-title" style={{ marginTop: 6 }}>🌅 Ce matin</div>
      <div className="card">
        <div className="q-label" style={{ marginTop: 0 }}>Énergie</div>
        <Echelle valeur={q.energie ?? 3} emojis={ENERGIE} choisir={(v) => maj({ energie: v })} />
        <div className="q-label">Moral</div>
        <Echelle valeur={q.moral ?? 3} emojis={MORAL} choisir={(v) => maj({ moral: v })} />
        <div className="chips" style={{ marginTop: 14 }}>
          <button className={`chip ${q.malade ? 'on' : ''}`} onClick={() => maj({ malade: q.malade ? 0 : 1 })}>🤒 Je me sens malade</button>
          <button className={`chip ${aJeun ? 'on' : ''}`} onClick={() => { setAJeun(!aJeun); if (!aJeun && !q.jeune_heures) maj({ jeune_heures: 14 }) }}>⏳ Je suis en plein jeûne</button>
        </div>
        {aJeun && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}>
            <div className="row" style={{ marginTop: 14 }}>
              <span>Heures depuis ton dernier repas</span>
              <Compteur valeur={q.jeune_heures ?? 0} max={72} changer={(v) => maj({ jeune_heures: v })} />
            </div>
          </motion.div>
        )}
      </div>

      <div className="card">
        <div className="q-label" style={{ marginTop: 0 }}>Courbatures ou douleurs</div>
        <div className="chips">
          {ZONES.map((z) => <button key={z} className={`chip ${douleurs.includes(z) ? 'on' : ''}`} onClick={() => basculerDouleur(z)}>{z}</button>)}
        </div>
        {douleurs.length > 0 && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}>
            <div className="q-label">Intensité <span>{q.douleur_intensite}/10</span></div>
            <input type="range" min={0} max={10} value={q.douleur_intensite ?? 0} onChange={(e) => maj({ douleur_intensite: +e.target.value })} />
          </motion.div>
        )}
      </div>

      <div className="section-title">🌙 Ta journée d'hier</div>
      <div className="card">
        <div className="q-label" style={{ marginTop: 0 }}>Stress de la journée {q.stress_hier ? <span>{NOMS_STRESS[q.stress_hier - 1]}</span> : <span>examens, boulot, conflits…</span>}</div>
        <Echelle valeur={q.stress_hier ?? null} emojis={STRESS} choisir={(v) => maj({ stress_hier: v })} />
        <div className="q-label">Séance</div>
        <div className="chips">
          {SEANCES.map((s) => <button key={s} className={`chip ${q.seance_hier === s ? 'on' : ''}`} onClick={() => maj({ seance_hier: s })}>{s}</button>)}
        </div>
        {q.seance_hier !== 'aucune' && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}>
            <div className="q-label">Effort ressenti <span style={{ color: couleurRpe(q.rpe_hier ?? 6), fontWeight: 600 }}>{q.rpe_hier}/10</span></div>
            <input type="range" min={1} max={10} value={q.rpe_hier ?? 6} onChange={(e) => maj({ rpe_hier: +e.target.value })}
              style={{ accentColor: couleurRpe(q.rpe_hier ?? 6) }} />
            <div className="row small muted"><span>très facile</span><span>maximal</span></div>
          </motion.div>
        )}
        <div className="row" style={{ marginTop: 16 }}>
          <span>⏳ Heures de jeûne dans la journée</span>
          <Compteur valeur={q.jeune_hier ?? 0} max={48} changer={(v) => maj({ jeune_hier: v })} />
        </div>
      </div>

      <div className="card">
        <div className="q-label" style={{ marginTop: 0 }}>Hier soir et cette nuit</div>
        <div className="row" style={{ marginBottom: 14 }}>
          <span>🍸 Verres d'alcool</span>
          <Compteur valeur={q.alcool_verres ?? 0} max={30} changer={(v) => maj({ alcool_verres: v })} />
        </div>
        <div className="chips">
          {HABITUDES.map(([cle, nom]) => (
            <button key={cle} className={`chip ${q[cle] ? 'on' : ''}`} onClick={() => maj({ [cle]: q[cle] ? 0 : 1 })}>{nom}</button>
          ))}
        </div>
        <input className="field" style={{ marginTop: 16 }} placeholder="Note libre (facultatif)"
          value={q.note ?? ''} onChange={(e) => maj({ note: e.target.value })} />
      </div>

      <motion.button className="btn" style={{ marginTop: 16 }} whileTap={{ scale: 0.97 }} disabled={envoi} onClick={valider}>
        {envoi ? 'Enregistrement…' : existant ? 'Mettre à jour' : 'Enregistrer'}
      </motion.button>
    </div>
  )
}
