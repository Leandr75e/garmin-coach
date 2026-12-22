/** 📆 Le récap du mois, façon « stories » (même lecteur que le Wrapped de la semaine) */
import { useMemo, useState } from 'react'
import { motion } from 'motion/react'
import { dateCourte, duree, nb } from '../lib/dates'
import { recap as calculer } from '../lib/recap'
import type { Donnees, ObjectifVie } from '../lib/types'
import { vibrer } from '../lib/vibrer'
import { etatPierre, titrePierre } from '../lib/pierre'
import { Gemme, Glyphe } from './Glyphe'
import { Pierre } from './Pierre'
import { objectifDuRadar } from '../lib/todo'
import { debloquesEntre, Ecart, Gros, Histoires, Ligne, Surtitre, type Ecran } from './Wrapped'

const pl = (n: number, mot: string) => `${mot}${n > 1 ? 's' : ''}`

export function RecapMois({ d, mois, fermer, adopter }: { d: Donnees; mois: string; fermer: () => void; adopter?: (o: ObjectifVie) => Promise<void> }) {
  const r = useMemo(() => calculer(d, mois), [d, mois])
  const debloques = useMemo(() => debloquesEntre(d, r.ce.debut, r.ce.fin), [d, r])
  const [adopte, setAdopte] = useState(false)
  const { ce, avant } = r
  const vs = `mois d'avant`

  const ecrans: Ecran[] = [
    { fond: '#e6c178', contenu: <>
      <Surtitre>Ton récap du mois</Surtitre>
      <div style={{ margin: '6px 0 10px -34px', width: 'fit-content' }}><Pierre stade={etatPierre(r.caracs.apres).stade} taille={230} humeur="joie" eclat={1} /></div>
      <div style={{ fontSize: 34, fontWeight: 300, lineHeight: 1.1, textTransform: 'capitalize' }}>{r.nom} {r.annee}</div>
      <Ligne i={0}>{r.enCours ? 'Il n\'est pas fini, mais voilà déjà le bilan.' : 'Un mois entier. Installe-toi, on fait le bilan.'}</Ligne>
    </> },
    { fond: '#5aa9f0', contenu: <>
      <Surtitre>Entraînement</Surtitre>
      <Gros>{ce.joursSport}</Gros>
      <Ligne i={-1}>{pl(ce.joursSport, 'jour')} d'entraînement</Ligne>
      <Ecart val={ce.joursSport} avant={avant.joursSport} unite=" j" vs={vs} />
      <Ligne i={0}>{ce.seances} {pl(ce.seances, 'séance')} de calisthénie <span style={{ opacity: 0.7 }}>(avant : {avant.seances})</span></Ligne>
      {ce.courses > 0 && <Ligne i={1}>{ce.courses} {pl(ce.courses, 'course')}, <strong>{nb(ce.km, 1)} km</strong> <span style={{ opacity: 0.7 }}>(avant : {nb(avant.km, 1)})</span></Ligne>}
      <Ligne i={2}>QCM rempli {ce.qcm} {pl(ce.qcm, 'matin')}</Ligne>
    </> },
    ...(ce.records.length ? [{ fond: '#e6c178', contenu: <>
      <Surtitre>Tes records</Surtitre>
      <Gros>{ce.records.length}</Gros>
      <Ligne i={-1}>{pl(ce.records.length, 'record')} {pl(ce.records.length, 'battu')} ce mois-ci</Ligne>
      {ce.records.slice(0, 4).map((x, i) => <Ligne key={x.exercice} i={i}>{x.exercice} : <strong>{nb(x.valeur, x.valeur % 1 ? 1 : 0)} {x.unite}</strong> <span style={{ opacity: 0.75 }}>(avant {nb(x.avant, x.avant % 1 ? 1 : 0)})</span></Ligne>)}
    </> }] : []),
    { fond: '#3ddc97', contenu: <>
      <Surtitre>Ton corps</Surtitre>
      <Gros>{ce.recupMoy != null ? `${Math.round(ce.recupMoy)} %` : '–'}</Gros>
      <Ligne i={-1}>de récup en moyenne</Ligne>
      <Ecart val={ce.recupMoy} avant={avant.recupMoy} unite=" pts" vs={vs} />
      <Ligne i={0}>{ce.verts} {pl(ce.verts, 'jour')} dans le vert sur {ce.joursRecup}</Ligne>
      {ce.sommeilMoy != null && <Ligne i={1}><strong>{duree(ce.sommeilMoy)}</strong> de sommeil par nuit <span style={{ opacity: 0.7 }}>(avant : {duree(avant.sommeilMoy)})</span></Ligne>}
      {ce.plusLongue && <Ligne i={2}>Ta plus grosse nuit : <strong>{duree(ce.plusLongue.duree_totale_min)}</strong> le {dateCourte(ce.plusLongue.jour)}</Ligne>}
    </> },
    ...(ce.missions == null ? [] : [{ fond: '#9888f0', contenu: <>
      <Surtitre>Missions</Surtitre>
      <Gros>{Math.round(ce.missions * 100)} %</Gros>
      <Ligne i={-1}>de tes missions du jour accomplies</Ligne>
      <Ecart val={ce.missions * 100} avant={avant.missions != null ? avant.missions * 100 : null} unite=" pts" vs={vs} />
      <Ligne i={0}>{ce.parfaites} {pl(ce.parfaites, 'journée')} {pl(ce.parfaites, 'parfaite')} · meilleure série : {ce.meilleureSerie} j</Ligne>
      <Ligne i={1}><strong>≈ {ce.xp >= 0 ? '+' : ''}{nb(ce.xp)} XP</strong> gagnés (sport et missions)</Ligne>
    </> }]),
    { fond: '#ff7ad9', contenu: <>
      <Surtitre>Ta pierre</Surtitre>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, marginLeft: -22 }}>
        <Pierre stade={etatPierre(r.caracs.apres).stade} taille={150} />
        <div><div style={{ fontSize: 34, fontWeight: 200, lineHeight: 1.1, color: r.caracs.couleurRang }}>{titrePierre(etatPierre(r.caracs.apres))}</div><div style={{ marginTop: 4 }}>{r.caracs.indice} points</div></div>
      </div>
      <Ecart val={r.caracs.indice} avant={r.caracs.indiceAvant} unite=" pts" vs="début du mois" />
      <div style={{ marginTop: 10 }}>
        {r.caracs.apres.map((c, i) => {
          const e = c.valeur - r.caracs.avant[i].valeur
          return (
            <motion.div key={c.id} initial={{ opacity: 0, x: -10 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.6 + i * 0.12 }}
              style={{ display: 'flex', justifyContent: 'space-between', fontSize: 16, padding: '5px 0' }}>
              <span style={{ display: 'flex', gap: 10, alignItems: 'center' }}><Glyphe nom={c.id} couleur={c.couleur} />{c.nom}</span>
              <span><strong>{c.valeur}</strong>{e !== 0 && <span style={{ marginLeft: 8, fontWeight: 600, color: e > 0 ? '#3ddc97' : '#f0697a' }}>{e > 0 ? '▲' : '▼'} {Math.abs(e)}</span>}</span>
            </motion.div>
          )
        })}
      </div>
    </> },
    ...(debloques.length ? [{ fond: '#e07ab8', contenu: <>
      <Surtitre>Débloqué ce mois-ci</Surtitre>
      <Gros>{debloques.length}</Gros>
      {debloques.slice(0, 6).map((n, i) => <Ligne key={n} i={i}>{n}</Ligne>)}
      {debloques.length > 6 && <Ligne i={6}>… et {debloques.length - 6} autre{debloques.length > 7 ? 's' : ''}</Ligne>}
    </> }] : []),
    ...(r.meilleurJour ? [{ fond: '#3fc9bb', contenu: <>
      <Surtitre>Ton plus beau jour</Surtitre>
      <Gros>{dateCourte(r.meilleurJour.jour)}</Gros>
      <Ligne i={0}>{r.meilleurJour.pourquoi}</Ligne>
      <Ligne i={1}>Une journée comme celle-là, c'est le modèle à recopier.</Ligne>
    </> }] : []),
    { fond: '#e6c178', contenu: <>
      <Surtitre>Ton titre du mois</Surtitre>
      <motion.div initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ delay: 0.2, type: 'spring', stiffness: 160, damping: 10 }}
        style={{ margin: '34px 0 34px 14px', width: 'fit-content' }}><Gemme couleur="#e6c178" taille={132} anime>{r.titre.emoji}</Gemme></motion.div>
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.6 }} style={{ fontSize: 36, fontWeight: 200, lineHeight: 1.1 }}>{r.titre.nom}</motion.div>
      <Ligne i={1}>{r.titre.phrase}</Ligne>
    </> },
    { fond: '#f0a35e', contenu: <>
      <Surtitre>Le mois prochain</Surtitre>
      {r.objectif ? <>
        <Gros>{r.objectif.emoji}</Gros>
        <div style={{ fontSize: 26, fontWeight: 300, lineHeight: 1.15 }}>{r.objectif.titre}</div>
        <Ligne i={0}>{r.objectif.pourquoi}. C'est là que ta pierre a le plus à gagner.</Ligne>
        {adopter && (
          <motion.button initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1 }} className={adopte ? 'btn ghost' : 'btn'} style={{ marginTop: 14 }} disabled={adopte}
            onClick={async (e) => { e.stopPropagation(); vibrer([10, 30, 10]); await adopter(objectifDuRadar(r.objectif!)); setAdopte(true) }}>
            {adopte ? '✓ Ajouté à tes objectifs' : 'Adopter cet objectif'}
          </motion.button>
        )}
      </> : <>
        <Gros>🌟</Gros>
        <Ligne i={0}>Ta pierre est solide partout. Garde le rythme, et vise un nouveau record.</Ligne>
      </>}
    </> },
  ]
  return <Histoires ecrans={ecrans} fermer={fermer} fin="Au mois prochain" />
}
