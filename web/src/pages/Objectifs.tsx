import { useState } from 'react'
import { motion } from 'motion/react'
import { Fiche } from '../components/Fiche'
import type { Donnees, ObjectifVie, SuiviVie } from '../lib/types'
import { BUDGET_ETAPES, DUREE_MINI, NIVEAUX, PLAFOND_TACHES, scoreJour, XP_VIE, type Niveau } from '../lib/vie'
import { aujourdhui } from '../lib/dates'
import { vibrer } from '../lib/vibrer'
import { Monture, type NomGlyphe } from '../components/Glyphe'
import { Vie } from './Vie'

export type VueObjectifs = 'jour' | 'semaine' | 'objectifs'

/** Onglet Missions : la journée (missions + to-do), la semaine, et tes objectifs à moyen et long terme */
export function Objectifs({ d, vue, setVue, sauverSuivi, sauverObjectif }: {
  d: Donnees; vue: VueObjectifs; setVue: (v: VueObjectifs) => void
  sauverSuivi: (s: SuiviVie) => Promise<void>; sauverObjectif: (o: ObjectifVie) => Promise<void>
}) {
  const score = Math.round(scoreJour(d, aujourdhui()) * 100)
  const [regles, setRegles] = useState(false)
  return (
    <div>
      <div className="row">
        <h1 className="page-title">Missions</h1>
        <button className="chip" aria-label="Comment ça marche" onClick={() => { vibrer(6); setRegles(true) }}>Règles</button>
      </div>
      <div className="seg" style={{ display: 'flex', margin: '10px 0 14px' }}>
        {([['jour', `Jour, ${score} %`], ['semaine', 'Semaine'], ['objectifs', 'Objectifs']] as const).map(([v, nom]) => (
          <button key={v} className={vue === v ? 'on' : ''} style={{ flex: 1, padding: '9px 4px', fontSize: 13.5 }}
            onClick={() => { vibrer(6); setVue(v); window.scrollTo({ top: 0 }) }}>{nom}</button>
        ))}
      </div>
      <motion.div key={vue} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.2 }}>
        <Vie d={d} vue={vue} sauverSuivi={sauverSuivi} sauverObjectif={sauverObjectif} />
      </motion.div>
      <Fiche ouverte={regles} fermer={() => setRegles(false)} titre="Comment ça marche">
        <Regles />
      </Fiche>
    </div>
  )
}

/** Toutes les règles du jeu, au même endroit (plutôt qu'une ligne sous chaque section) */
function Regles() {
  const lignes: [NomGlyphe, string, string][] = [
    ['missions', 'Missions du jour', `+${XP_VIE.mission} XP chacune, +${XP_VIE.journeeParfaite} si tout est fait. Ratée à minuit : ${XP_VIE.rateJour} XP.`],
    ['tirage', 'Roulette du matin', `Chaque matin, 3 cartes dont la rareté est tirée au sort. Tu en gardes une : ${([1, 2, 3, 4] as Niveau[]).map((n) => `${NIVEAUX[n].nom} +${NIVEAUX[n].xp}`).join(', ')} XP. Ratée à minuit : de ${NIVEAUX[1].rate} à ${NIVEAUX[4].rate} XP selon la rareté.`],
    ['journal', 'To-do', `+${XP_VIE.tache} XP par tâche cochée, ${PLAFOND_TACHES} tâches payées par jour au maximum. Rien n'est perdu si elle traîne.`],
    ['calendrier', 'Missions de la semaine', `+${XP_VIE.hebdo} XP chacune, +${XP_VIE.semaineParfaite} si tout est réussi. Ratée dimanche soir : ${XP_VIE.rateHebdo} XP.`],
    ['ambition', 'Objectifs', `Défi du mois : +${XP_VIE.etapeMois} XP par étape, +${XP_VIE.mois} à la fin. Quête de saison : +${XP_VIE.etapeSaison} par étape, +${XP_VIE.saison} à la fin. Tes objectifs perso : ${BUDGET_ETAPES.moyen} XP (moyen terme) ou ${BUDGET_ETAPES.long} XP (long terme) répartis sur leurs étapes, puis le même bonus de fin s'ils ont duré au moins ${DUREE_MINI.moyen} ou ${DUREE_MINI.long} jours (sinon la moitié).`],
    ['sac', 'Pièces et Arsenal', '1 pièce pour 10 XP. Dans Profil › Arsenal : tes vraies récompenses, des pouvoirs, des talents et du style. Un coffre à chaque niveau.'],
  ]
  return (
    <div>
      {lignes.map(([e, t, x], i) => (
        <div key={t} style={{ display: 'flex', gap: 13, padding: '13px 0', borderTop: i ? '1px solid var(--line)' : 'none' }}>
          <Monture nom={e} taille={38} />
          <span><span style={{ display: 'block', fontWeight: 500, fontSize: 15, marginBottom: 2 }}>{t}</span><span className="small muted">{x}</span></span>
        </div>
      ))}
    </div>
  )
}
