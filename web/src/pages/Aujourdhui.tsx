import { motion } from 'motion/react'
import { Anneau, COULEURS } from '../components/Anneau'
import { JaugeEffort } from '../components/JaugeEffort'
import { Metrique } from '../components/Metrique'
import { genererConseils, listeDouleurs, rapportCharge } from '../lib/conseils'
import { aujourdhui, dateLongue, decaler, duree, nb } from '../lib/dates'
import type { Donnees } from '../lib/types'

const CLASSE = { '🛑': 'stop', '⚠️': 'warn', '💡': '', '✅': '' } as const

export function Aujourdhui({ d, allerAuQcm }: { d: Donnees; allerAuQcm: () => void }) {
  const jour = aujourdhui()
  const recup = d.recup.find((r) => r.jour === jour) ?? null
  const qcm = d.journal.find((j) => j.jour === jour) ?? null
  const corps = d.corps.find((c) => c.jour === jour) ?? null
  const nuit = d.sommeil.find((s) => s.jour === jour) ?? null
  const effortJour = d.effort.find((e) => e.jour === jour)
  const effortHier = d.effort.find((e) => e.jour === decaler(jour, -1))
  const avant = d.journal.filter((j) => j.jour < jour).slice(-7)
  const charge = d.effort.filter((e) => e.jour < jour).map((e) => e.points_total)

  const { effortMin, effortMax, conseils } = genererConseils(recup, qcm, {
    vfc: d.recup.map((r) => r.vfc_ms),
    vfcRef: d.recup.map((r) => r.vfc_reference_ms),
    rpe: [...avant.map((j) => j.rpe_hier), ...(qcm ? [qcm.rpe_hier] : [])],
    douleurs: avant.map((j) => listeDouleurs(j.douleurs)),
    sommeilMin: nuit?.duree_totale_min ?? null,
    charge,
    spo2Min: corps?.spo2_min ?? null,
  })
  const ratio = rapportCharge(charge)
  const couleur = recup ? COULEURS[recup.couleur] : 'var(--muted)'
  const derniere = d.recup.at(-1)?.jour

  return (
    <div>
      <div className="page-sub" style={{ marginBottom: 4 }}>{dateLongue(jour)}</div>
      <motion.div initial={{ opacity: 0, scale: 0.94 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.5 }}
        style={{ display: 'grid', placeItems: 'center', padding: '10px 0 18px', position: 'relative' }}>
        <div style={{ position: 'absolute', width: 260, height: 260, borderRadius: '50%', background: couleur, opacity: 0.08, filter: 'blur(50px)' }} />
        <Anneau score={recup?.score ?? null} couleur={couleur} />
      </motion.div>

      <div className="card"><JaugeEffort min={effortMin} max={effortMax} fait={effortJour?.score} /></div>

      {!qcm && (
        <motion.button className="btn" style={{ marginTop: 12 }} onClick={allerAuQcm}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }} whileTap={{ scale: 0.97 }}>
          📝 Remplir le QCM du jour (30 s)
        </motion.button>
      )}

      <div className="section-title">Conseils du jour</div>
      {conseils.map((c, i) => (
        <motion.div key={c.texte} className={`advice ${CLASSE[c.niveau]}`}
          initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.25 + i * 0.07 }}>
          <span className="icon">{c.niveau}</span><span>{c.texte}</span>
        </motion.div>
      ))}

      <div className="section-title">Cette nuit</div>
      <div className="grid2">
        <Metrique i={0} icone="💓" label="VFC" valeur={nb(recup?.vfc_ms)} unite="ms"
          delta={recup ? `${recup.vfc_ms - recup.vfc_reference_ms >= 0 ? '+' : ''}${nb(recup.vfc_ms - recup.vfc_reference_ms)} vs habitude` : null}
          sens={recup ? (recup.vfc_ms >= recup.vfc_reference_ms ? 'bien' : 'mal') : null} />
        <Metrique i={1} icone="❤️" label="FC au repos" valeur={nb(recup?.fc_repos_bpm)} unite="bpm"
          delta={recup ? `${recup.fc_repos_bpm - recup.fc_reference_bpm >= 0 ? '+' : ''}${nb(recup.fc_repos_bpm - recup.fc_reference_bpm)} vs habitude` : null}
          sens={recup ? (recup.fc_repos_bpm <= recup.fc_reference_bpm ? 'bien' : 'mal') : null} />
        <Metrique i={2} icone="🌙" label="Sommeil" valeur={duree(nuit?.duree_totale_min)}
          delta={nuit?.score != null ? `score ${nuit.score}/100` : null} />
        <Metrique i={3} icone="🫁" label="Respiration" valeur={nb(corps?.respiration_nuit)} unite="/min"
          delta={recup?.respiration_reference != null && corps?.respiration_nuit != null
            ? `habitude ${nb(recup.respiration_reference, 1)}` : null}
          sens={recup?.respiration_reference != null && corps?.respiration_nuit != null
            ? (corps.respiration_nuit - recup.respiration_reference >= 1.5 ? 'mal' : null) : null} />
        <Metrique i={4} icone="🔋" label="Body Battery" valeur={nb(corps?.bb_reveil)}
          delta={corps?.bb_recharge != null ? `+${corps.bb_recharge} cette nuit` : null} sens="bien" />
        <Metrique i={5} icone="🩸" label="SpO2" valeur={nb(corps?.spo2_nuit)} unite="%"
          delta={corps?.spo2_min != null ? `min ${corps.spo2_min} %` : null} />
      </div>

      <div className="section-title">Charge</div>
      <div className="grid2">
        <Metrique i={6} icone="🔥" label="Effort hier" valeur={nb(effortHier?.score, 1)} unite="/21" delta={effortHier?.niveau} />
        <Metrique i={7} icone="📈" label="Charge 7 j / 28 j" valeur={nb(ratio, 2)}
          delta={ratio == null ? 'pas assez de recul' : ratio >= 1.5 ? 'trop rapide' : ratio >= 1.3 ? 'en hausse' : ratio <= 0.8 ? 'semaine légère' : 'progression saine'}
          sens={ratio == null ? null : ratio >= 1.3 ? 'mal' : 'bien'} />
      </div>

      <p className="small muted" style={{ textAlign: 'center', marginTop: 24 }}>
        Dernières données de la montre : {derniere ? dateLongue(derniere) : 'aucune'}.<br />Conseils de coach, pas un avis médical.
      </p>
    </div>
  )
}
