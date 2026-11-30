import { useCallback, useEffect, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import type { Session } from '@supabase/supabase-js'
import { Navigation, type Onglet } from './components/Navigation'
import { chargerDonnees, donneesEnCache, enregistrerJournal, enregistrerObjectifVie, enregistrerProgression, enregistrerSeance, enregistrerSuiviVie } from './lib/data'
import { aujourdhui } from './lib/dates'
import { MODE_DEMO, supabase } from './lib/supabase'
import { vibrer } from './lib/vibrer'
import type { Donnees, Journal, ObjectifVie, Progression, SeanceFaite, SuiviVie } from './lib/types'
import { Aujourdhui } from './pages/Aujourdhui'
import { Bilan } from './pages/Bilan'
import { Connexion } from './pages/Connexion'
import { Progres } from './pages/Progres'
import { Qcm } from './pages/Qcm'
import { Seances } from './pages/Seances'
import { Vie } from './pages/Vie'

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(MODE_DEMO ? null : undefined)
  const [d, setD] = useState<Donnees | null>(donneesEnCache)
  const [onglet, setOnglet] = useState<Onglet>('jour')
  const [toast, setToast] = useState<string | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const connecte = MODE_DEMO || !!session

  useEffect(() => {
    if (MODE_DEMO) return
    supabase!.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase!.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const recharger = useCallback(async () => {
    try {
      setD(await chargerDonnees())
      setErreur(null)
    } catch (e) {
      setErreur(navigator.onLine ? `Chargement impossible (${(e as Error).message})` : 'Hors ligne : dernières données connues')
    }
  }, [])

  useEffect(() => {
    if (!connecte) return
    recharger()
    // Rafraîchit quand tu reviens sur l'app
    const auRetour = () => document.visibilityState === 'visible' && recharger()
    document.addEventListener('visibilitychange', auRetour)
    return () => document.removeEventListener('visibilitychange', auRetour)
  }, [connecte, recharger])

  const afficher = (t: string) => { setToast(t); setTimeout(() => setToast(null), 2200) }

  const sauverJournal = async (j: Journal) => {
    try {
      await enregistrerJournal(j)
      setD((x) => x && { ...x, journal: [...x.journal.filter((y) => y.jour !== j.jour), j].sort((a, b) => a.jour.localeCompare(b.jour)) })
      vibrer([12, 40, 12])
      afficher('✓ QCM enregistré')
      setOnglet('jour')
      window.scrollTo({ top: 0 })
    } catch (e) {
      afficher(`✗ ${(e as Error).message}`)
    }
  }
  const sauverProgression = async (p: Progression) => {
    try {
      await enregistrerProgression(p)
      setD((x) => x && { ...x, progression: [...x.progression.filter((y) => !(y.jour === p.jour && y.exercice === p.exercice)), p] })
      vibrer(12)
      afficher('✓ Enregistré')
    } catch (e) {
      afficher(`✗ ${(e as Error).message}`)
      throw e
    }
  }

  const sauverSeance = async (s: SeanceFaite, carnet: Progression[]) => {
    const enLigne = await enregistrerSeance(s)
    // Le carnet se remplit tout seul (on garde le meilleur résultat du jour)
    const ajouts: Progression[] = []
    for (const p of carnet) {
      const deja = d?.progression.find((x) => x.jour === p.jour && x.exercice === p.exercice)
      const ligne = { ...p, valeur: Math.max(p.valeur, deja?.valeur ?? 0) }
      ajouts.push(ligne)
      try { await enregistrerProgression(ligne) } catch { /* hors ligne : ajouté au carnet plus tard à la main */ }
    }
    setD((x) => x && {
      ...x,
      seances: [...x.seances.filter((y) => y.id !== s.id), s],
      progression: [...x.progression.filter((y) => !ajouts.some((a) => a.jour === y.jour && a.exercice === y.exercice)), ...ajouts],
    })
    vibrer([12, 40, 12])
    afficher(enLigne ? '✓ Séance enregistrée' : '📴 Gardée sur le téléphone, envoi au retour du réseau')
  }

  // Objectifs de vie : affichage immédiat, puis envoi (retour en arrière si l'envoi échoue)
  const sauverObjectifVie = async (o: ObjectifVie) => {
    const avant = d
    setD((x) => x && { ...x, vie_objectifs: [...x.vie_objectifs.filter((y) => y.id !== o.id), o].sort((a, b) => a.ordre - b.ordre) })
    try { await enregistrerObjectifVie(o) } catch (e) { setD(avant); afficher(`✗ ${(e as Error).message}`) }
  }
  const sauverSuiviVie = async (s: SuiviVie) => {
    const avant = d
    setD((x) => x && { ...x, vie_suivi: [...x.vie_suivi.filter((y) => y.id !== s.id), s] })
    try { await enregistrerSuiviVie(s) } catch (e) { setD(avant); afficher(`✗ ${(e as Error).message}`) }
  }

  if (session === undefined) return null
  if (!connecte) return <div className="app"><Connexion /></div>
  if (!d) return <div className="app center"><motion.div animate={{ rotate: 360 }} transition={{ repeat: Infinity, duration: 1.2, ease: 'linear' }} style={{ fontSize: 40 }}>💚</motion.div></div>

  const qcmFait = d.journal.some((j) => j.jour === aujourdhui())
  const choisir = (o: Onglet) => { setOnglet(o); window.scrollTo({ top: 0 }) }

  return (
    <>
      <div className="app">
        {erreur && <div className="badge" style={{ display: 'block', textAlign: 'center', marginBottom: 10 }}>{erreur}</div>}
        {MODE_DEMO && <div className="badge" style={{ display: 'block', textAlign: 'center', marginBottom: 10 }}>Mode démo (données locales)</div>}
        <AnimatePresence mode="wait">
          <motion.div key={onglet} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}>
            {onglet === 'jour' && <Aujourdhui d={d} allerAuQcm={() => choisir('qcm')} allerVie={() => choisir('vie')} sauverSuivi={sauverSuiviVie} />}
            {onglet === 'qcm' && <Qcm d={d} enregistrer={sauverJournal} />}
            {onglet === 'seances' && <Seances d={d} sauverSeance={sauverSeance} />}
            {onglet === 'progres' && <Progres d={d} enregistrer={sauverProgression} />}
            {onglet === 'vie' && <Vie d={d} sauverObjectif={sauverObjectifVie} sauverSuivi={sauverSuiviVie} />}
            {onglet === 'bilan' && <Bilan d={d} />}
          </motion.div>
        </AnimatePresence>
        {!MODE_DEMO && onglet === 'bilan' && (
          <button className="btn ghost" style={{ marginTop: 24 }} onClick={() => supabase!.auth.signOut()}>Se déconnecter</button>
        )}
      </div>
      <Navigation actif={onglet} choisir={choisir} pastille={qcmFait ? [] : ['qcm']} />
      <AnimatePresence>
        {toast && <motion.div className="toast" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }}>{toast}</motion.div>}
      </AnimatePresence>
    </>
  )
}
