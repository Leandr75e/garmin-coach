import { useEffect, useRef, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import { listeDouleurs } from '../lib/conseils'
import { aujourdhui, decaler } from '../lib/dates'
import type { Donnees, Journal } from '../lib/types'
import { vibrer } from '../lib/vibrer'

const NOMS_ENERGIE = ['vidé', 'fatigué', 'moyen', 'bien', 'à fond']
const NOMS_MORAL = ['très bas', 'bas', 'neutre', 'bon', 'au top']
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

function Echelle({ valeur, emojis, noms, choisir }: { valeur: number | null; emojis: string[]; noms: string[]; choisir: (v: number) => void }) {
  return (
    <div className="scale grande">
      {emojis.map((e, i) => (
        <motion.button key={i} whileTap={{ scale: 0.9 }} className={valeur === i + 1 ? 'on' : ''} aria-pressed={valeur === i + 1} onClick={() => choisir(i + 1)}>
          {e}<small>{noms[i]}</small>
        </motion.button>
      ))}
    </div>
  )
}

interface Page { moment: string; titre: string; aide?: string; contenu: ReactNode }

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

  // --- Une question par page
  const [page, setPage] = useState(0)
  const [sens, setSens] = useState(1)   // 1 = on avance, -1 = on recule (sens du glissement)
  const minuteur = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(minuteur.current), [])
  const aller = (n: number) => {
    clearTimeout(minuteur.current)
    vibrer(6)
    setSens(n > page ? 1 : -1)
    setPage(n)
  }
  // Une seule réponse possible sur la page : la suivante arrive toute seule (le temps de voir son choix)
  const repondre = (champ: Partial<Journal>) => {
    maj(champ)
    clearTimeout(minuteur.current)
    minuteur.current = setTimeout(() => aller(page + 1), 280)
  }

  const MATIN = 'Ce matin', HIER = 'Hier'
  const pages: Page[] = [
    { moment: MATIN, titre: 'Ton énergie ?', contenu: <Echelle valeur={q.energie ?? 3} emojis={ENERGIE} noms={NOMS_ENERGIE} choisir={(v) => repondre({ energie: v })} /> },
    { moment: MATIN, titre: 'Ton moral ?', contenu: <Echelle valeur={q.moral ?? 3} emojis={MORAL} noms={NOMS_MORAL} choisir={(v) => repondre({ moral: v })} /> },
    { moment: MATIN, titre: 'Des courbatures ou des douleurs ?', aide: 'Rien à signaler ? Passe à la suite.', contenu: (
      <>
        <div className="chips">
          {ZONES.map((z) => <button key={z} className={`chip ${douleurs.includes(z) ? 'on' : ''}`} onClick={() => basculerDouleur(z)}>{z}</button>)}
        </div>
        {douleurs.length > 0 && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}>
            <div className="q-label">Intensité <span>{q.douleur_intensite}/10</span></div>
            <input type="range" aria-label="Intensité de la douleur" min={0} max={10} value={q.douleur_intensite ?? 0} onChange={(e) => maj({ douleur_intensite: +e.target.value })} />
          </motion.div>
        )}
      </>
    ) },
    { moment: MATIN, titre: 'Malade ou à jeun ?', aide: "Ni l'un ni l'autre ? Passe à la suite.", contenu: (
      <>
        <div className="chips">
          <button className={`chip ${q.malade ? 'on' : ''}`} onClick={() => maj({ malade: q.malade ? 0 : 1 })}>Je me sens malade</button>
          <button className={`chip ${aJeun ? 'on' : ''}`} onClick={() => { setAJeun(!aJeun); if (!aJeun && !q.jeune_heures) maj({ jeune_heures: 14 }) }}>Je suis en plein jeûne</button>
        </div>
        {aJeun && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}>
            <div className="row" style={{ marginTop: 18 }}>
              <span>Heures depuis ton dernier repas</span>
              <Compteur valeur={q.jeune_heures ?? 0} max={72} changer={(v) => maj({ jeune_heures: v })} />
            </div>
          </motion.div>
        )}
      </>
    ) },
    { moment: HIER, titre: 'Le stress de ta journée ?', aide: 'Examens, boulot, conflits…', contenu: <Echelle valeur={q.stress_hier ?? null} emojis={STRESS} noms={NOMS_STRESS} choisir={(v) => repondre({ stress_hier: v })} /> },
    { moment: HIER, titre: 'Ta séance ?', contenu: (
      <>
        <div className="chips">
          {SEANCES.map((s) => <button key={s} className={`chip ${q.seance_hier === s ? 'on' : ''}`} onClick={() => maj({ seance_hier: s })}>{s}</button>)}
        </div>
        {q.seance_hier !== 'aucune' && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }}>
            <div className="q-label">Effort ressenti <span style={{ color: couleurRpe(q.rpe_hier ?? 6), fontWeight: 600 }}>{q.rpe_hier ?? 6}/10</span></div>
            <input type="range" aria-label="Effort ressenti" min={1} max={10} value={q.rpe_hier ?? 6} onChange={(e) => maj({ rpe_hier: +e.target.value })}
              style={{ accentColor: couleurRpe(q.rpe_hier ?? 6) }} />
            <div className="row small muted"><span>très facile</span><span>maximal</span></div>
          </motion.div>
        )}
      </>
    ) },
    { moment: HIER, titre: 'Ta soirée et ta nuit ?', aide: "Coche ce qui s'est passé.", contenu: (
      <>
        <div className="chips">
          {HABITUDES.map(([cle, nom]) => (
            <button key={cle} className={`chip ${q[cle] ? 'on' : ''}`} onClick={() => maj({ [cle]: q[cle] ? 0 : 1 })}>{nom}</button>
          ))}
        </div>
        <div className="row" style={{ marginTop: 18 }}>
          <span>Verres d'alcool</span>
          <Compteur valeur={q.alcool_verres ?? 0} max={30} changer={(v) => maj({ alcool_verres: v })} />
        </div>
      </>
    ) },
    { moment: HIER, titre: 'Pour finir', contenu: (
      <>
        <div className="row">
          <span>Heures de jeûne hier</span>
          <Compteur valeur={q.jeune_hier ?? 0} max={48} changer={(v) => maj({ jeune_hier: v })} />
        </div>
        <input className="field" style={{ marginTop: 18 }} placeholder="Note libre (facultatif)"
          value={q.note ?? ''} onChange={(e) => maj({ note: e.target.value })} />
      </>
    ) },
  ]
  const { moment, titre, aide, contenu } = pages[page]
  const derniere = page === pages.length - 1

  return (
    <div>
      <div style={{ display: 'flex', gap: 5 }} role="progressbar" aria-label="Avancement du QCM" aria-valuemin={1} aria-valuemax={pages.length} aria-valuenow={page + 1}>
        {pages.map((p, i) => (
          <div key={p.titre} style={{ flex: 1, height: 4, borderRadius: 9, background: i <= page ? 'var(--accent)' : 'var(--card-2)', transition: 'background .25s' }} />
        ))}
      </div>
      <div className="row small muted" style={{ margin: '10px 2px 0' }}>
        <span>{moment}</span><span>{page + 1} / {pages.length}</span>
      </div>

      {/* Hauteur fixe au minimum : la fiche ne saute pas d'une page à l'autre */}
      <div style={{ minHeight: 270, overflowX: 'clip' }}>
        <AnimatePresence mode="wait" initial={false} custom={sens}>
          <motion.div key={page} custom={sens} initial="entre" animate="ici" exit="sort"
            variants={{ entre: (s: number) => ({ opacity: 0, x: 40 * s }), ici: { opacity: 1, x: 0 }, sort: (s: number) => ({ opacity: 0, x: -40 * s }) }}
            transition={{ duration: 0.16, ease: 'easeOut' }}>
            <h3 style={{ fontSize: 27, fontWeight: 250, letterSpacing: '-.02em', margin: '20px 2px 4px' }}>{titre}</h3>
            <p className="small muted" style={{ margin: '0 2px 18px', minHeight: 18 }}>{aide}</p>
            {contenu}
          </motion.div>
        </AnimatePresence>
      </div>

      <div style={{ display: 'flex', gap: 10, marginTop: 16 }}>
        {page > 0 && <button className="btn ghost" style={{ flex: 1 }} disabled={envoi} onClick={() => aller(page - 1)}>Retour</button>}
        <motion.button className="btn" style={{ flex: 2 }} whileTap={{ scale: 0.97 }} disabled={envoi} onClick={() => (derniere ? valider() : aller(page + 1))}>
          {envoi ? 'Enregistrement…' : !derniere ? 'Suivant' : existant ? 'Mettre à jour' : 'Enregistrer'}
        </motion.button>
      </div>
      {existant && !derniere && (
        <button className="small muted" style={{ display: 'block', margin: '14px auto 0' }} disabled={envoi} onClick={valider}>
          Déjà rempli aujourd'hui : enregistrer mes changements
        </button>
      )}
    </div>
  )
}
