import { useEffect, useState } from 'react'
import { besoinCetteNuit, couleurEnergie, drainParHeure, effortMaintenant, energieMaintenant, heureCourte } from '../lib/direct'
import { motion } from 'motion/react'
import { Anneau, COULEURS } from '../components/Anneau'
import { Fiche } from '../components/Fiche'
import { FicheJour } from '../components/FicheJour'
import { ouvrirRoulette } from '../lib/evenements'
import { CATEGORIES, choixRoulette, DEBUT_ROULETTE, faite, missionsDuJour, statsVie } from '../lib/vie'
import { taches } from '../lib/todo'
import { Glyphe } from '../components/Glyphe'
import { NomPierre, PierreParlante } from '../components/Pierre'
import { paroles, type EtatPierre } from '../lib/pierre'
import { JaugeEffort } from '../components/JaugeEffort'
import { Metrique } from '../components/Metrique'
import { rapportCharge } from '../lib/conseils'
import { dateLongue, decaler, duree, nb } from '../lib/dates'
import { analyseDuJour } from '../lib/jour'
import { couleurRecup, POIDS_BATTERIE, POIDS_REPOS, SEUIL_JAUNE, SEUIL_VERT } from '../lib/recup'
import { ENDORMISSEMENT_MIN } from '../lib/reglages'
import { besoinSommeil, origineBesoin } from '../lib/sommeil'
import { detteSommeil } from '../lib/direct'
import type { Donnees } from '../lib/types'
import { vibrer } from '../lib/vibrer'

const CLASSE = { '🛑': 'stop', '⚠️': 'warn', '💡': '', '✅': '' } as const
const PICTO = { '🛑': ['stop', 'var(--red)'], '⚠️': ['alerte', 'var(--yellow)'], '💡': ['idee', 'var(--accent)'], '✅': ['coche', 'var(--green)'] } as const
const COULEUR_SOMMEIL = '#9888f0'
const COULEUR_EFFORT = '#5aa9f0'
const LETTRES = ['D', 'L', 'M', 'M', 'J', 'V', 'S']

const salutation = () => {
  const h = new Date().getHours()
  return h < 5 ? 'Bonne nuit' : h < 12 ? 'Bonjour' : h < 18 ? 'Bon après-midi' : 'Bonsoir'
}
const heureEnMin = (h: string | null) => (h ? +h.slice(11, 13) * 60 + +h.slice(14, 16) : null)
const minEnHeure = (m: number) => {
  const x = ((Math.round(m / 5) * 5) % 1440 + 1440) % 1440
  return `${Math.floor(x / 60)}h${String(x % 60).padStart(2, '0')}`
}

function Barre({ nom, valeur, max = 100, couleur, detail, i = 0 }: { nom: string; valeur: number | null; max?: number; couleur: string; detail?: string; i?: number }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <div className="row small" style={{ marginBottom: 6 }}><span>{nom}</span><span className="muted">{detail}</span></div>
      <div style={{ height: 10, borderRadius: 9, background: 'var(--card-2)', overflow: 'hidden' }}>
        <motion.div initial={{ width: 0 }} animate={{ width: `${valeur == null ? 0 : Math.min(100, (valeur / max) * 100)}%` }}
          transition={{ delay: 0.15 + i * 0.08, duration: 0.7, ease: 'easeOut' }} style={{ height: '100%', borderRadius: 9, background: couleur }} />
      </div>
    </div>
  )
}

export function Aujourdhui({ d, pierre, allerAuQcm, allerVie, synchroniser, synchro }: {
  d: Donnees; pierre: EtatPierre; allerAuQcm: () => void; allerVie: () => void
  synchroniser?: () => void; synchro?: boolean
}) {
  const [fiche, setFiche] = useState<'sommeil' | 'recup' | 'effort' | null>(null)
  const [jourChoisi, setJourChoisi] = useState<string | null>(null)
  const [tousConseils, setTousConseils] = useState(false)
  const [nuitOuverte, setNuitOuverte] = useState(false)
  const ouvrir = (f: typeof fiche) => { vibrer(); setFiche(f) }
  const { jour, recup, qcm, corps, nuit, charge, effortMin, effortMax, conseils } = analyseDuJour(d)
  const ratio = rapportCharge(charge)
  // Un seul anneau : Body Battery au réveil + chiffres au repos. Nuit incomplète (pas de VFC) : la Body Battery seule.
  const scoreRecup = recup?.score ?? corps?.bb_reveil ?? null
  const couleur = scoreRecup != null ? COULEURS[recup?.couleur ?? couleurRecup(scoreRecup)] : 'var(--muted)'
  const derniere = d.recup.at(-1)?.jour

  // Sommeil : "performance" = sommeil obtenu / sommeil nécessaire (comme Whoop)
  const besoinBase = besoinSommeil(d)
  const perfSommeil = nuit?.duree_totale_min != null ? Math.round(Math.min(100, (nuit.duree_totale_min / besoinBase.minutes) * 100)) : null
  const nuits7 = d.sommeil.filter((s) => s.jour > decaler(jour, -7))
  const dette7 = detteSommeil(nuits7, besoinBase.minutes)
  // Ton heure de réveil habituelle (sert à calculer l'heure de coucher conseillée)
  const levers = nuits7.map((s) => heureEnMin(s.lever)).filter((m): m is number => m != null)
  const leverMoy = levers.length ? levers.reduce((a, b) => a + b, 0) / levers.length : null

  // En direct : les anneaux bougent toute la journée (recalcul chaque minute), même sans synchro
  const [maintenant, setMaintenant] = useState(new Date())
  useEffect(() => { const t = setInterval(() => setMaintenant(new Date()), 60000); return () => clearInterval(t) }, [])
  const energie = energieMaintenant(d, maintenant)
  const effortLive = effortMaintenant(d, maintenant)
  const besoin = besoinCetteNuit(d, effortLive.valeur)
  const coucherMin = leverMoy != null ? leverMoy - besoin.total - ENDORMISSEMENT_MIN : null
  const minutesMaintenant = maintenant.getHours() * 60 + maintenant.getMinutes()
  const avantCoucher = coucherMin != null ? ((Math.round(coucherMin - minutesMaintenant) % 1440) + 1440) % 1440 : null
  const sousSommeil = maintenant.getHours() >= 18 && avantCoucher != null && avantCoucher < 360
    ? (avantCoucher <= 10 ? 'au lit !' : `lit à ${minEnHeure(coucherMin!)}`)
    : `besoin ${duree(besoin.total)}`

  // Effort du jour (mesuré + estimé jusqu'à maintenant)
  const effortJour = d.effort.find((e) => e.jour === jour)
  const actsEffort = d.activites.filter((a) => a.jour === jour && a.type !== 'meditation')
  const seancesApp = d.seances.filter((s) => s.jour === jour)

  // Série de jours avec le QCM rempli (jusqu'à aujourd'hui ou hier)
  const joursQcm = new Set(d.journal.map((j) => j.jour))
  let serie = 0
  for (let j = joursQcm.has(jour) ? jour : decaler(jour, -1); joursQcm.has(j); j = decaler(j, -1)) serie++

  // 💎 Ta pierre : elle brille selon ta récupération, et chaque mission faite aujourd'hui lui ajoute un éclat
  const missions = missionsDuJour(jour, d).map((m) => ({ fait: !!faite(d, m, jour), couleur: CATEGORIES[m.categorie] ?? '#cfd4dc' }))
  const faites = missions.filter((m) => m.fait).length, heure = maintenant.getHours()
  const humeur = missions.length > 0 && faites === missions.length ? 'joie' : heure >= 23 || heure < 5 ? 'dodo' : 'calme'
  const phrases = paroles(pierre, { heure, qcm: !!qcm, recup: scoreRecup, faites, total: missions.length, serie: statsVie(d).serie })

  const semaine = Array.from({ length: 7 }, (_, i) => decaler(jour, i - 6))

  return (
    <div>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div>
          <h1 className="page-title" style={{ fontSize: 26 }}>{salutation()}</h1>
          <div className="page-sub" style={{ marginBottom: 10 }}>{dateLongue(jour)}</div>
        </div>
        <div style={{ display: 'flex', gap: 8, marginTop: 6 }}>
          {serie > 0 && (
            <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', delay: 0.6 }}
              className="badge" title="Jours de suite avec le QCM rempli" style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 14, padding: '7px 11px', borderRadius: 99, color: 'var(--text)' }}>
              <Glyphe nom="discipline" taille={15} couleur="var(--orange)" />{serie} j
            </motion.div>
          )}
          {synchroniser && (
            <motion.button whileTap={{ scale: 0.85 }} onClick={synchroniser} disabled={synchro} aria-label="Synchroniser"
              className="badge" style={{ width: 36, height: 36, padding: 0, borderRadius: 99, display: 'grid', placeItems: 'center', color: 'var(--text)' }}>
              <motion.span style={{ display: 'grid' }} animate={synchro ? { rotate: 360 } : { rotate: 0 }}
                transition={synchro ? { repeat: Infinity, duration: 1, ease: 'linear' } : { duration: 0 }}><Glyphe nom="sync" taille={17} /></motion.span>
            </motion.button>
          )}
        </div>
      </div>

      {/* 💎 Ta pierre */}
      <div style={{ display: 'grid', justifyItems: 'center', marginTop: -34 }}>
        <PierreParlante p={pierre} taille={248} eclat={scoreRecup == null ? 0.6 : 0.25 + (scoreRecup / 100) * 0.75} humeur={humeur} eclats={missions} phrases={phrases} />
      </div>
      <div style={{ marginTop: -22 }}><NomPierre p={pierre} /></div>

      {/* Les 3 anneaux */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', justifyItems: 'center', padding: '26px 0 18px', position: 'relative' }}>
        <div style={{ position: 'absolute', left: '50%', top: '50%', width: 240, height: 240, transform: 'translate(-50%,-50%)', borderRadius: '50%', background: couleur, opacity: 0.06, filter: 'blur(60px)' }} />
        <motion.button whileTap={{ scale: 0.92 }} onClick={() => ouvrir('sommeil')} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 }}>
          <Anneau valeur={perfSommeil} couleur={COULEUR_SOMMEIL} taille={86} titre="Sommeil" delai={0.2} sous={sousSommeil} />
        </motion.button>
        <motion.button whileTap={{ scale: 0.95 }} onClick={() => ouvrir('recup')} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}>
          <Anneau couronne valeur={scoreRecup} couleur={couleur} taille={136} titre="Récup"
            sous={energie ? `${energie.estime ? '≈' : ''}${energie.valeur} maintenant` : null} couleurSous={energie ? couleurEnergie(energie.valeur) : undefined} />
        </motion.button>
        <motion.button whileTap={{ scale: 0.92 }} onClick={() => ouvrir('effort')} initial={{ opacity: 0, x: -20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 }}>
          <Anneau valeur={effortLive.valeur} max={21} couleur={COULEUR_EFFORT} taille={86} titre="Effort" suffixe="" decimales={1} delai={0.3}
            approx={effortLive.estime} sous={effortLive.estime ? 'en direct' : 'mesuré'} />
        </motion.button>
      </div>
      {(effortLive.estime || energie?.estime) && <p className="small muted" style={{ textAlign: 'center', margin: '-2px 0 14px', fontSize: 12 }}>≈ estimé depuis la dernière synchro</p>}

      {!qcm && (
        <motion.button className="btn" style={{ marginBottom: 4 }} onClick={() => { vibrer(); allerAuQcm() }}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }} whileTap={{ scale: 0.97 }}>
          {serie > 0 ? 'Remplir le QCM et garder ta série' : 'Remplir le QCM du jour'}
        </motion.button>
      )}

      {/* La semaine en un coup d'œil */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6, margin: '20px 0 18px' }}>
        {semaine.map((j, i) => {
          const r = d.recup.find((x) => x.jour === j)
          const c = r ? COULEURS[r.couleur] : 'var(--card-2)'
          return (
            <motion.button key={j} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}
              whileTap={{ scale: 0.88 }} onClick={() => { vibrer(); setJourChoisi(j) }}
              style={{ textAlign: 'center', fontSize: 11, color: j === jour ? 'var(--text)' : 'var(--muted)', fontWeight: j === jour ? 600 : 400 }}>
              {LETTRES[new Date(j + 'T12:00').getDay()]}
              <div style={{ margin: '5px auto 0', width: 30, height: 30, borderRadius: 99, display: 'grid', placeItems: 'center',
                background: r ? `color-mix(in srgb, ${c} 13%, transparent)` : 'var(--card)', border: `1px solid ${j === jour ? 'var(--text)' : r ? `color-mix(in srgb, ${c} 50%, transparent)` : 'var(--line)'}`,
                fontSize: 11, color: r ? c : 'var(--muted)', fontWeight: 500 }}>
                {r ? r.score : '·'}
              </div>
            </motion.button>
          )
        })}
      </div>

      <div className="card"><JaugeEffort min={effortMin} max={effortMax} fait={effortLive.valeur} /></div>
      <ResumeMissions d={d} jour={jour} ouvrir={() => { vibrer(); allerVie() }} />

      <div className="section-title">Conseils du jour</div>
      {(tousConseils ? conseils : conseils.slice(0, 2)).map((c, i) => (
        <motion.div key={c.texte} className={`advice ${CLASSE[c.niveau]}`}
          initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.25 + i * 0.07 }}>
          <Glyphe nom={PICTO[c.niveau][0]} couleur={PICTO[c.niveau][1]} taille={20} /><span>{c.texte}</span>
        </motion.div>
      ))}
      {conseils.length > 2 && (
        <button className="small" style={{ margin: '6px 0 0', padding: '6px 4px', color: 'var(--accent)' }} onClick={() => { vibrer(6); setTousConseils((x) => !x) }}>
          {tousConseils ? 'Moins de conseils' : `${conseils.length - 2} autre${conseils.length > 3 ? 's' : ''} conseil${conseils.length > 3 ? 's' : ''}`}
        </button>
      )}
      {(tousConseils || conseils.length <= 2) && coucherMin != null && (
        <motion.div className="advice" initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.3 + conseils.length * 0.07 }}
          style={{ background: 'linear-gradient(150deg, #9888f014, transparent 70%), var(--card)', borderColor: '#9888f030' }}>
          <Glyphe nom="lit" couleur={COULEUR_SOMMEIL} taille={20} />
          <span>Ce soir, vise le lit vers <strong>{minEnHeure(coucherMin)}</strong> pour dormir {duree(besoin.total)} avant ton réveil habituel ({minEnHeure(leverMoy!)}){besoin.rattrapage + besoin.effort > 0 ? ` : ton besoin de base + ${besoin.rattrapage + besoin.effort} min pour ta dette et l'effort du jour` : ''}.</span>
        </motion.div>
      )}

      <button className="row" style={{ width: '100%', margin: '26px 0 10px', padding: '0 4px' }} onClick={() => { vibrer(6); setNuitOuverte((x) => !x) }}>
        <span className="section-title" style={{ margin: 0 }}>Détails de la nuit</span>
        <span className="small muted">{nuitOuverte ? 'Masquer' : `VFC ${nb(recup?.vfc_ms)}, FC ${nb(recup?.fc_repos_bpm)}`}<motion.span style={{ display: 'inline-block', marginLeft: 6 }} animate={{ rotate: nuitOuverte ? 90 : 0 }}><Glyphe nom="chevron" taille={14} /></motion.span></span>
      </button>
      {nuitOuverte && <div className="grid2">
        <Metrique i={0} icone="pouls" label="VFC" valeur={nb(recup?.vfc_ms)} unite="ms"
          delta={recup ? `${recup.vfc_ms - recup.vfc_reference_ms >= 0 ? '+' : ''}${nb(recup.vfc_ms - recup.vfc_reference_ms)} vs habitude` : null}
          sens={recup ? (recup.vfc_ms >= recup.vfc_reference_ms ? 'bien' : 'mal') : null} />
        <Metrique i={1} icone="coeur" label="FC au repos" valeur={nb(recup?.fc_repos_bpm)} unite="bpm"
          delta={recup ? `${recup.fc_repos_bpm - recup.fc_reference_bpm >= 0 ? '+' : ''}${nb(recup.fc_repos_bpm - recup.fc_reference_bpm)} vs habitude` : null}
          sens={recup ? (recup.fc_repos_bpm <= recup.fc_reference_bpm ? 'bien' : 'mal') : null} />
        <Metrique i={2} icone="poumons" label="Respiration" valeur={nb(corps?.respiration_nuit)} unite="/min"
          delta={recup?.respiration_reference != null && corps?.respiration_nuit != null ? `habitude ${nb(recup.respiration_reference, 1)}` : null}
          sens={recup?.respiration_reference != null && corps?.respiration_nuit != null ? (corps.respiration_nuit - recup.respiration_reference >= 1.5 ? 'mal' : null) : null} />
        <Metrique i={3} icone="pile" label="Body Battery" valeur={nb(corps?.bb_reveil)}
          delta={corps?.bb_recharge != null ? `+${corps.bb_recharge} cette nuit` : null} sens="bien" />
        <Metrique i={4} icone="goutte" label="SpO2" valeur={nb(corps?.spo2_nuit)} unite="%" delta={corps?.spo2_min != null ? `min ${corps.spo2_min} %` : null} />
        <Metrique i={5} icone="courbe" label="Charge 7 j / 28 j" valeur={nb(ratio, 2)}
          delta={ratio == null ? 'pas assez de recul' : ratio >= 1.5 ? 'trop rapide' : ratio >= 1.3 ? 'en hausse' : ratio <= 0.8 ? 'semaine légère' : 'progression saine'}
          sens={ratio == null ? null : ratio >= 1.3 ? 'mal' : 'bien'} />
      </div>}

      <p className="small muted" style={{ textAlign: 'center', marginTop: 24 }}>
        Dernières données de la montre : {derniere ? dateLongue(derniere) : 'aucune'}.<br />
        {synchroniser && <>Pas à jour ? Synchronise ta montre dans Garmin Connect, puis touche <Glyphe nom="sync" taille={13} /> en haut.<br /></>}
        Conseils de coach, pas un avis médical.
      </p>

      <FicheJour d={d} jour={jourChoisi} fermer={() => setJourChoisi(null)} />

      {/* --- Fiches détaillées --- */}
      <Fiche ouverte={fiche === 'sommeil'} fermer={() => setFiche(null)} titre="Sommeil">
        <div style={{ display: 'flex', gap: 18, alignItems: 'center', marginBottom: 18 }}>
          <Anneau couronne={['#b9adff', '#9888f0', '#5a4fc0']} valeur={perfSommeil} couleur={COULEUR_SOMMEIL} taille={110} titre="Sommeil" />
          <div>
            <div style={{ fontSize: 30, fontWeight: 250 }}>{duree(nuit?.duree_totale_min)}</div>
            <div className="muted small">sur {duree(besoinBase.minutes)} nécessaires{besoinBase.personnalise ? ' (ton besoin)' : ''}</div>
            {nuit?.coucher && <div className="small" style={{ marginTop: 6 }}>De {nuit.coucher.slice(11, 16)} à {nuit.lever?.slice(11, 16)}</div>}
            {nuit?.score != null && <div className="small muted">Score Garmin : {nuit.score}/100</div>}
          </div>
        </div>
        {nuit?.duree_totale_min ? (
          <>
            <div className="small muted" style={{ marginBottom: 8 }}>Phases de la nuit</div>
            <div style={{ display: 'flex', height: 16, borderRadius: 9, overflow: 'hidden', marginBottom: 8 }}>
              {([['profond_min', '#4a63d8'], ['paradoxal_min', '#9888f0'], ['leger_min', '#7cc4f2'], ['eveille_min', '#f08a94']] as const).map(([k, c], i) => (
                <motion.div key={k} initial={{ flexGrow: 0 }} animate={{ flexGrow: nuit[k] ?? 0 }} transition={{ delay: 0.2 + i * 0.1, duration: 0.6 }} style={{ background: c, flexBasis: 0 }} />
              ))}
            </div>
            <div className="chips small" style={{ marginBottom: 18 }}>
              <span className="badge">🟦 Profond {duree(nuit.profond_min)}</span><span className="badge">🟪 Paradoxal {duree(nuit.paradoxal_min)}</span>
              <span className="badge">🩵 Léger {duree(nuit.leger_min)}</span><span className="badge">🟥 Éveillé {duree(nuit.eveille_min)}</span>
            </div>
          </>
        ) : <p className="muted">Pas de nuit enregistrée pour aujourd'hui.</p>}
        <div className="grid2">
          <Metrique label="Dette sur 7 jours" valeur={duree(dette7)} sens={dette7 > 300 ? 'mal' : null} delta={dette7 > 300 ? 'à rattraper' : 'ça va'} />
          <Metrique i={1} label="Coucher conseillé" valeur={coucherMin != null ? minEnHeure(coucherMin) : '–'} delta="ce soir" />
        </div>
        <div className="section-title">Cette nuit, il te faut</div>
        <div className="card">
          <div style={{ fontSize: 28, fontWeight: 250 }}>{duree(besoin.total)}</div>
          <div className="small muted" style={{ lineHeight: 1.6 }}>
            {duree(besoinBase.minutes)} de base{besoin.rattrapage > 0 ? ` + ${besoin.rattrapage} min de dette` : ''}{besoin.effort > 0 ? ` + ${besoin.effort} min pour l'effort du jour` : ''}.
            {coucherMin != null && <> Au lit vers <strong style={{ color: 'var(--text)' }}>{minEnHeure(coucherMin)}</strong> pour te réveiller à ton heure habituelle.</>}
          </div>
        </div>
        <p className="small muted" style={{ marginTop: 14 }}>
          Ton besoin de base ({duree(besoinBase.minutes)}) est {origineBesoin(besoinBase)} : c'est la durée de sommeil typique des nuits après lesquelles tu te réveilles le plus en forme.
        </p>
        <p className="small muted">Le profond répare les muscles et tendons, le paradoxal consolide l'apprentissage des mouvements (équilibre en handstand, technique de planche).</p>
      </Fiche>

      <Fiche ouverte={fiche === 'recup'} fermer={() => setFiche(null)} titre="Récupération">
        <div style={{ display: 'flex', gap: 18, alignItems: 'center', marginBottom: 20 }}>
          <Anneau couronne valeur={scoreRecup} couleur={couleur} taille={110} titre="Récup" />
          <div className="small" style={{ lineHeight: 1.5 }}>L'énergie que tu as <strong>pour la journée</strong> : surtout ta Body Battery au réveil, nuancée par tes chiffres au repos.</div>
        </div>
        {recup?.score_repos != null && recup.body_battery != null && (
          <>
            <Barre i={0} nom={`Body Battery au réveil · ${POIDS_BATTERIE} %`} valeur={recup.body_battery} couleur="var(--green)" detail={`${recup.body_battery}/100`} />
            <Barre i={1} nom={`Chiffres au repos · ${POIDS_REPOS} %`} valeur={recup.score_repos} couleur="var(--accent)" detail={`${recup.score_repos}/100`} />
          </>
        )}
        {!recup && scoreRecup != null && <p className="small muted">Nuit incomplète (VFC ou FC manquante) : le score est ta Body Battery seule.</p>}
        <p className="small muted"><strong className="good">{SEUIL_VERT} et plus</strong> : pousse. <strong style={{ color: 'var(--yellow)' }}>{SEUIL_JAUNE} à {SEUIL_VERT - 1}</strong> : modéré. <strong className="bad">Moins de {SEUIL_JAUNE}</strong> : récupère.</p>
        {recup ? (
          <>
            <div className="section-title">Tes chiffres au repos</div>
            <p className="small muted" style={{ marginTop: 0 }}>Comparés à tes propres habitudes (28 derniers jours). 50 = comme d'habitude.</p>
            <Barre i={0} nom="VFC · 45 %" valeur={recup.note_vfc} couleur="var(--green)" detail={`${nb(recup.vfc_ms)} ms (hab. ${nb(recup.vfc_reference_ms)}) · ${recup.note_vfc}/100`} />
            <Barre i={1} nom="FC au repos · 20 %" valeur={recup.note_fc} couleur="var(--red)" detail={`${recup.fc_repos_bpm} bpm (hab. ${nb(recup.fc_reference_bpm)}) · ${recup.note_fc}/100`} />
            <Barre i={2} nom="Sommeil · 20 %" valeur={recup.note_sommeil} couleur={COULEUR_SOMMEIL} detail={`${recup.note_sommeil}/100`} />
            <Barre i={3} nom="Respiration · 15 %" valeur={recup.note_respiration} couleur="#7cc4f2"
              detail={recup.respiration != null ? `${nb(recup.respiration)}/min (hab. ${nb(recup.respiration_reference, 1)}) · ${recup.note_respiration ?? '–'}/100` : '–'} />
          </>
        ) : scoreRecup == null && <p className="muted">Pas encore de score pour aujourd'hui.</p>}
        {energie && (
          <>
            <div className="section-title">Énergie en ce moment</div>
            <div className="card">
              <div className="row">
                <div style={{ fontSize: 30, fontWeight: 250, color: couleurEnergie(energie.valeur) }}>{energie.estime ? '≈ ' : ''}{energie.valeur}<span className="small muted"> /100</span></div>
                <span className="small muted" style={{ textAlign: 'right' }}>{energie.source}<br />{energie.depuis ? `mesurée à ${heureCourte(energie.depuis)}` : ''}</span>
              </div>
              <div style={{ marginTop: 10 }}><Barre nom="" valeur={energie.valeur} couleur={couleurEnergie(energie.valeur)} /></div>
              <p className="small muted" style={{ margin: 0 }}>
                Ta récupération est fixée au réveil : c'est ton plein de la journée. Ici, c'est ce qu'il en reste :
                {energie.estime ? ` depuis la dernière mesure, on retire ~${nb(drainParHeure(d), 1)} points par heure (ta dépense habituelle) et tes séances notées dans l'app.` : ' valeur mesurée par la montre.'}
              </p>
            </div>
          </>
        )}
      </Fiche>

      <Fiche ouverte={fiche === 'effort'} fermer={() => setFiche(null)} titre="Effort">
        <div style={{ display: 'flex', gap: 18, alignItems: 'center', marginBottom: 18 }}>
          <Anneau couronne={['#9fd0ff', '#5aa9f0', '#3a6fc0']} valeur={effortLive.valeur} max={21} couleur={COULEUR_EFFORT} taille={110} titre="Effort" suffixe="" decimales={1} approx={effortLive.estime} />
          <div>
            <div style={{ fontSize: 22, fontWeight: 250 }}>{effortLive.valeur >= 18 ? 'Très intense' : effortLive.valeur >= 14 ? 'Élevé' : effortLive.valeur >= 10 ? 'Modéré' : 'Léger'}</div>
            <div className="muted small">{nb(effortLive.points)} points aujourd'hui</div>
            <div className="small" style={{ marginTop: 6 }}>Conseillé aujourd'hui : <strong>{effortMin} à {effortMax}</strong></div>
          </div>
        </div>
        <div className="card" style={{ padding: 12, marginBottom: 10 }}>
          <div className="small">
            {effortJour ? <>Mesuré par la montre : <strong>{nb(effortJour.score, 1)}</strong> ({nb(effortJour.points_total)} pts){effortLive.depuis ? ` jusqu'à ${heureCourte(effortLive.depuis)}` : ''}</> : 'Pas encore de mesure de la montre aujourd\'hui'}
          </div>
          {effortLive.estime && <div className="small muted" style={{ marginTop: 4 }}>≈ Depuis : ton activité habituelle{seancesApp.length ? ' + tes séances notées dans l\'app' : ''}. La prochaine synchro remplacera l'estimation par la vraie mesure.</div>}
        </div>
        {seancesApp.map((s) => (
          <div key={s.id} className="card" style={{ padding: 12 }}>
            <div className="row"><strong>{s.nom}</strong><span className="small muted">{heureCourte(new Date(s.debut))}</span></div>
            <div className="small muted">{nb(s.duree_min)} min{s.rpe ? ` · ressenti ${s.rpe}/10` : ''} · noté dans l'app</div>
          </div>
        ))}
        {actsEffort.length > 0 ? actsEffort.map((a) => (
          <div key={a.id} className="card" style={{ padding: 12 }}>
            <div className="row"><strong>{a.type === 'strength_training' ? 'Calisthénie' : a.type === 'running' ? 'Course' : a.nom}</strong><span className="small muted">{a.debut.slice(11, 16)}</span></div>
            <div className="small muted">{nb(a.duree_min)} min{a.fc_moy ? ` · ${a.fc_moy} bpm moy` : ''}{a.distance_km ? ` · ${nb(a.distance_km, 1)} km` : ''}</div>
          </div>
        )) : !seancesApp.length && <p className="muted small">Pas de séance enregistrée : l'effort vient de ton activité de la journée.</p>}
        <div style={{ marginTop: 16 }}>
          <Barre nom="0–9 léger · 10–13 modéré · 14–17 élevé · 18–21 très intense" valeur={effortLive.valeur} max={21} couleur={COULEUR_EFFORT} />
        </div>
        <p className="small muted">Calculé avec le temps passé dans chaque zone cardiaque. Pour la calisthénie, ton effort ressenti du QCM du lendemain est pris en compte.</p>
      </Fiche>
    </div>
  )
}

/** Tes missions en une carte : où tu en es, la roulette, la suite. Tout le détail est dans l'onglet Missions. */
function ResumeMissions({ d, jour, ouvrir }: { d: Donnees; jour: string; ouvrir: () => void }) {
  const ms = missionsDuJour(jour, d)
  const etats = ms.map((m) => faite(d, m, jour))
  const faites = etats.filter(Boolean).length, part = faites / ms.length
  const aTourner = jour >= DEBUT_ROULETTE && !choixRoulette(d, jour)
  const suivante = ms.find((m, i) => !etats[i] && !m.auto && m.id !== 'roulette')
  const nbTaches = taches(d, jour).filter((t) => !t.fait && (t.horizon === 'jour' || t.horizon === 'semaine')).length
  const serie = statsVie(d).serie
  return (
    <motion.div className="card" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }} onClick={ouvrir}
      style={{ marginTop: 12, display: 'flex', gap: 14, alignItems: 'center', cursor: 'pointer' }}>
      <Anneau valeur={Math.round(part * 100)} couleur={part === 1 ? '#e6c178' : 'var(--accent)'} taille={58} epaisseur={4} titre="" />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div className="row" style={{ gap: 8 }}>
          <span style={{ fontWeight: 600 }}>{part === 1 ? 'Journée parfaite' : `Missions · ${faites}/${ms.length}`}</span>
          {serie > 0 && <span className="small muted"><Glyphe nom="discipline" taille={13} couleur="var(--orange)" /> {serie} j</span>}
        </div>
        <div className="small muted" style={{ marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {suivante ? `Ensuite : ${suivante.titre}` : part === 1 ? 'Tout est fait, bravo.' : 'Le reste se valide tout seul.'}
        </div>
        {nbTaches > 0 && <div className="small muted">{nbTaches} tâche{nbTaches > 1 ? 's' : ''} cette semaine</div>}
      </div>
      {aTourner
        ? <motion.button className="chip on" style={{ flex: 'none', fontWeight: 600 }} animate={{ scale: [1, 1.06, 1] }} transition={{ repeat: Infinity, duration: 1.6 }}
            onClick={(e) => { e.stopPropagation(); vibrer(10); ouvrirRoulette() }}>Tourner</motion.button>
        : <span className="muted" style={{ fontSize: 20 }}>›</span>}
    </motion.div>
  )
}
