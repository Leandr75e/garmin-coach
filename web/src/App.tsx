import { useCallback, useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'motion/react'
import type React from 'react'
import type { Session } from '@supabase/supabase-js'
import { Navigation, type Onglet } from './components/Navigation'
import { chargerDonnees, donneesEnCache, enregistrerJournal, enregistrerObjectifVie, enregistrerProgression, enregistrerSeance, enregistrerSuiviVie, envoyerToutEnAttente } from './lib/data'
import { aujourdhui } from './lib/dates'
import { MODE_DEMO, supabase } from './lib/supabase'
import { vibrer } from './lib/vibrer'
import type { Donnees, Journal, ObjectifVie, Progression, SeanceFaite, SuiviVie } from './lib/types'
import { apresRecalage, garderRecalage } from './lib/recalage'
import { Aujourdhui } from './pages/Aujourdhui'
import { Bilan } from './pages/Bilan'
import { Connexion } from './pages/Connexion'
import { Objectifs, type VueObjectifs } from './pages/Objectifs'
import { Profil } from './pages/Profil'
import { Qcm } from './pages/Qcm'
import { Seances, type VueSport } from './pages/Seances'
import { Fiche } from './components/Fiche'
import { Wrapped } from './components/Wrapped'
import { RecapMois } from './components/RecapMois'
import { moisDuRecap, recapDisponible } from './lib/recap'
import { EVENEMENT_ROULETTE, Roulette } from './components/Roulette'
import { EVENEMENT_ARSENAL, EVENEMENT_COFFRES, FicheArsenal, type OngletArsenal } from './components/Arsenal'
import { OuvertureCoffres } from './components/Coffre'
import { arsenal, ID_DEPART, ligneDepart, nomTheme, style, type Cosmetique } from './lib/arsenal'
import { choixRoulette, DEBUT_ROULETTE } from './lib/vie'
import { semaineDuWrapped, wrappedDisponible } from './lib/wrapped'
import type { VueBilan } from './pages/Bilan'

// Teinte des deux aurores du fond selon l'onglet (sombres exprès : une ambiance, pas une couleur)
const AURORES: Record<Onglet, [string, string]> = {
  jour: ['#2c2775', '#0c5545'], seances: ['#0c5545', '#123d66'], objectifs: ['#5e4516', '#2c2775'],
  bilan: ['#123d66', '#2c2775'], profil: ['#5e4516', '#35266b'],
}
// Un thème de l'Arsenal remplace ces teintes par les siennes
const Aurore = ({ onglet, theme, eveil }: { onglet: Onglet; theme?: Cosmetique; eveil?: boolean }) => {
  const [h1, h2] = theme?.halos ?? AURORES[onglet]
  return <>
    <div className={`aurore${theme?.halos ? ' theme' : ''}${theme?.anime ? ' prisme' : ''}`} aria-hidden style={{ '--halo-1': h1, '--halo-2': h2 } as React.CSSProperties} />
    {theme?.halos && <div className="decor" data-theme={nomTheme(theme)} aria-hidden />}
    {/* ✦ Thème éveillé : une pluie d'étincelles aux couleurs du thème */}
    {eveil && <div className="etincelles" aria-hidden />}
  </>
}

export default function App() {
  const [session, setSession] = useState<Session | null | undefined>(MODE_DEMO ? null : undefined)
  const [d, setD] = useState<Donnees | null>(donneesEnCache)
  // Une notification peut ouvrir directement un écran (?onglet=vie, ?onglet=qcm…)
  const lien = new URLSearchParams(location.search).get('onglet')
  const [onglet, setOnglet] = useState<Onglet>(() =>
    lien === 'vie' || lien === 'objectifs' ? 'objectifs' : lien === 'progres' ? 'seances'
      : (['seances', 'bilan', 'profil'] as const).find((x) => x === lien) ?? 'jour')
  const [vueObjectifs, setVueObjectifs] = useState<VueObjectifs>('jour')
  const [vueSport, setVueSport] = useState<VueSport>(lien === 'progres' ? 'progres' : 'entrainement')
  const [vueBilan, setVueBilan] = useState<VueBilan>('semaine')
  const [qcmOuvert, setQcmOuvert] = useState(lien === 'qcm')
  // 🎬 Wrapped : ouvert par la notification du dimanche, ou tout seul le dimanche soir / lundi (une fois par semaine)
  const WRAPPED_VU = 'garmin-coach-wrapped-vu'
  const [wrapped, setWrapped] = useState<string | null>(() => {
    if (lien === 'wrapped') return semaineDuWrapped()
    try { if (wrappedDisponible() && localStorage.getItem(WRAPPED_VU) !== semaineDuWrapped()) return semaineDuWrapped() } catch { /* rien */ }
    return null
  })
  const fermerWrapped = () => {
    try { if (wrapped === semaineDuWrapped()) localStorage.setItem(WRAPPED_VU, wrapped) } catch { /* rien */ }
    setWrapped(null)
  }
  // 📆 Récap du mois : ouvert par la notification, ou tout seul les 3 premiers jours du mois (une fois par mois)
  const RECAP_VU = 'garmin-coach-recap-vu'
  const [recapMois, setRecapMois] = useState<string | null>(() => {
    if (lien === 'recap') return moisDuRecap()
    try { if (recapDisponible() && localStorage.getItem(RECAP_VU) !== moisDuRecap()) return moisDuRecap() } catch { /* rien */ }
    return null
  })
  const fermerRecap = () => {
    try { if (recapMois === moisDuRecap()) localStorage.setItem(RECAP_VU, recapMois) } catch { /* rien */ }
    setRecapMois(null)
  }
  const [toast, setToast] = useState<string | null>(null)
  const [erreur, setErreur] = useState<string | null>(null)
  const connecte = MODE_DEMO || !!session

  useEffect(() => {
    if (MODE_DEMO) return
    supabase!.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase!.auth.onAuthStateChange((_e, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  // 🎰 Roulette du matin : s'ouvre toute seule à la première ouverture du jour (données fraîches), sinon depuis tes missions
  const [roulette, setRoulette] = useState(false)
  const [frais, setFrais] = useState(false)
  useEffect(() => {
    const ouvrir = () => setRoulette(true)
    window.addEventListener(EVENEMENT_ROULETTE, ouvrir)
    return () => window.removeEventListener(EVENEMENT_ROULETTE, ouvrir)
  }, [])
  useEffect(() => {
    const jour = aujourdhui()
    if (!d || !frais || jour < DEBUT_ROULETTE || choixRoulette(d, jour)) return
    try {
      if (localStorage.getItem('garmin-coach-roulette') === jour) return
      localStorage.setItem('garmin-coach-roulette', jour)
    } catch { /* rien */ }
    setRoulette(true)
  }, [d, frais])

  // 🎒 Arsenal (pouvoirs, talents, style) et coffres : ouverts depuis le Profil, la roulette ou les missions
  const [ongletArsenal, setOngletArsenal] = useState<OngletArsenal | null>(null)
  const [coffres, setCoffres] = useState(false)
  useEffect(() => {
    const ouvrirA = (e: Event) => setOngletArsenal((e as CustomEvent<OngletArsenal>).detail ?? 'pouvoirs')
    const ouvrirC = () => setCoffres(true)
    window.addEventListener(EVENEMENT_ARSENAL, ouvrirA)
    window.addEventListener(EVENEMENT_COFFRES, ouvrirC)
    return () => { window.removeEventListener(EVENEMENT_ARSENAL, ouvrirA); window.removeEventListener(EVENEMENT_COFFRES, ouvrirC) }
  }, [])
  const etatArsenal = useMemo(() => (d ? arsenal(d) : null), [d])
  const theme = useMemo(() => (d ? style(d).theme : undefined), [d])
  const eveil = useMemo(() => (d ? style(d).eveil : false), [d])
  useEffect(() => { if (eveil) document.documentElement.dataset.eveil = ''; else delete document.documentElement.dataset.eveil }, [eveil])
  // Le thème : couleurs des couronnes lumineuses et couleur d'action de toute l'app
  useEffect(() => {
    const r = document.documentElement.style
    ;(['--c1', '--c2', '--c3'] as const).forEach((v, i) => (theme?.couronne ? r.setProperty(v, theme.couronne[i]) : r.removeProperty(v)))
    ;(['--accent', '--accent-2'] as const).forEach((v, i) => (theme?.accent ? r.setProperty(v, theme.accent[i]) : r.removeProperty(v)))
    // Toute l'identité du thème (fond, verre, arrondis, typo…) est dans index.css, sous [data-theme]
    const racine = document.documentElement
    if (theme) racine.dataset.theme = nomTheme(theme); else delete racine.dataset.theme
    // La barre d'état de l'iPhone prend la couleur du fond
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(racine).getPropertyValue('--bg').trim() || '#030405')
  }, [theme])

  const recharger = useCallback(async () => {
    try {
      setD(await chargerDonnees())
      setFrais(true)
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
    // Retour du réseau : ce qui attendait sur le téléphone (séances, carnet) part tout de suite
    const reseau = async () => {
      if (MODE_DEMO) return
      const reste = await envoyerToutEnAttente()
      if (reste === 0) { await recharger(); setToast('📶 Réseau retrouvé : tout est en ligne'); setTimeout(() => setToast(null), 2500) }
    }
    window.addEventListener('online', reseau)
    return () => { document.removeEventListener('visibilitychange', auRetour); window.removeEventListener('online', reseau) }
  }, [connecte, recharger])

  const afficher = (t: string, duree = 2200) => { setToast(t); setTimeout(() => setToast(null), duree) }

  // Bouton « Synchroniser » : demande aux serveurs GitHub de récupérer les données Garmin maintenant
  const [synchro, setSynchro] = useState(false)
  const synchroniser = async () => {
    if (MODE_DEMO || !session || synchro) return
    setSynchro(true)
    vibrer(10)
    const entetes = { Authorization: `Bearer ${session.access_token}` }
    try {
      const r = await fetch('/api/synchro', { method: 'POST', headers: entetes })
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).erreur ?? `erreur ${r.status}`)
      afficher('🔄 Synchro lancée (environ 1 à 2 min)…', 3500)
      const depart = Date.now()
      await new Promise((ok) => setTimeout(ok, 15000))
      while (Date.now() - depart < 6 * 60000) {
        const s = await (await fetch('/api/synchro', { headers: entetes })).json()
        if (s.statut === 'completed' && new Date(s.debut).getTime() >= depart - 60000) {
          if (s.conclusion === 'success') { await recharger(); vibrer([12, 40, 12]); afficher('✓ Données à jour') }
          else afficher('✗ Synchro échouée (Garmin indisponible ?). Réessaie plus tard.', 4000)
          return
        }
        await new Promise((ok) => setTimeout(ok, 10000))
      }
      afficher('⏳ La synchro prend du temps : rouvre l’app dans quelques minutes.', 4000)
    } catch (e) {
      afficher(`✗ ${(e as Error).message}`, 4000)
    } finally {
      setSynchro(false)
    }
  }

  const sauverJournal = async (j: Journal) => {
    try {
      await enregistrerJournal(j)
      setD((x) => x && { ...x, journal: [...x.journal.filter((y) => y.jour !== j.jour), j].sort((a, b) => a.jour.localeCompare(b.jour)) })
      vibrer([12, 40, 12])
      afficher('✓ QCM enregistré')
      setQcmOuvert(false)
    } catch (e) {
      afficher(`✗ ${(e as Error).message}`)
    }
  }
  const sauverProgression = async (brut: Progression) => {
    const p = garderRecalage(brut, d?.progression ?? [])
    // Jamais perdu : sans réseau, le résultat attend sur le téléphone et part tout seul plus tard
    const enLigne = await enregistrerProgression(p)
    setD((x) => x && { ...x, progression: apresRecalage([...x.progression.filter((y) => !(y.jour === p.jour && y.exercice === p.exercice)), p]) })
    vibrer(12)
    afficher(enLigne ? '✓ Enregistré' : '📴 Gardé sur le téléphone, envoi au retour du réseau')
  }

  const sauverSeance = async (s: SeanceFaite, carnet: Progression[]) => {
    const enLigne = await enregistrerSeance(s)
    // Le carnet se remplit tout seul (on garde le meilleur résultat du jour)
    const ajouts: Progression[] = []
    for (const p of carnet) {
      const deja = d?.progression.find((x) => x.jour === p.jour && x.exercice === p.exercice)
      const ligne = garderRecalage({ ...p, valeur: Math.max(p.valeur, deja?.valeur ?? 0) }, d?.progression ?? [])
      ajouts.push(ligne)
      await enregistrerProgression(ligne)   // sans réseau : attend sur le téléphone, part tout seul plus tard
    }
    setD((x) => x && {
      ...x,
      seances: [...x.seances.filter((y) => y.id !== s.id), s],
      progression: [...x.progression.filter((y) => !ajouts.some((a) => a.jour === y.jour && a.exercice === y.exercice)), ...ajouts],
    })
    vibrer([12, 40, 12])
    afficher(enLigne ? '✓ Séance enregistrée' : '📴 Gardée sur le téléphone, envoi au retour du réseau')
  }

  // Missions de vie : affichage immédiat, puis envoi (retour en arrière si l'envoi échoue)
  const sauverSuiviVie = async (s: SuiviVie) => {
    const avant = d
    setD((x) => x && { ...x, vie_suivi: [...x.vie_suivi.filter((y) => y.id !== s.id), s] })
    try { await enregistrerSuiviVie(s) } catch (e) { setD(avant); afficher(`✗ ${(e as Error).message}`) }
  }
  // To-do et objectifs perso : pareil, affichage immédiat puis envoi
  const sauverObjectifVie = async (o: ObjectifVie) => {
    const avant = d
    setD((x) => x && { ...x, vie_objectifs: [...x.vie_objectifs.filter((y) => y.id !== o.id), o] })
    try { await enregistrerObjectifVie(o) } catch (e) { setD(avant); afficher(`✗ ${(e as Error).message}`) }
  }

  // Le niveau du jour où l'Arsenal arrive : les coffres de niveau comptent à partir de là (noté une seule fois)
  useEffect(() => {
    if (!d || !frais || !etatArsenal || d.vie_suivi.some((s) => s.id === ID_DEPART)) return
    sauverSuiviVie(ligneDepart(etatArsenal.niveau))
  }, [d, frais, etatArsenal])   // eslint-disable-line react-hooks/exhaustive-deps

  // Envoie une vraie notification de test (via le robot GitHub)
  const testerNotification = async () => {
    if (!session) throw new Error('Non connecté')
    const r = await fetch('/api/synchro', { method: 'POST', headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'test-notification' }) })
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).erreur ?? `erreur ${r.status}`)
  }

  if (session === undefined) return null
  if (!connecte) return <><Aurore onglet="jour" /><div className="app"><Connexion /></div></>
  if (!d) return (
    <><Aurore onglet="jour" /><div className="app center">
      <div style={{ position: 'relative', width: 64, height: 64 }}>
        <div className="couronne" style={{ inset: -10, animationDuration: '2.4s' }} />
        <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: 'var(--bg)' }} />
      </div>
    </div></>
  )

  const qcmFait = d.journal.some((j) => j.jour === aujourdhui())
  const choisir = (o: Onglet) => { setOnglet(o); window.scrollTo({ top: 0 }) }

  return (
    <>
      <Aurore onglet={onglet} theme={theme} eveil={eveil} />
      <div className="app">
        {erreur && <div className="badge" style={{ display: 'block', textAlign: 'center', marginBottom: 10 }}>{erreur}</div>}
        {MODE_DEMO && <div className="badge" style={{ display: 'block', textAlign: 'center', marginBottom: 10 }}>Mode démo (données locales)</div>}
        <AnimatePresence mode="wait">
          <motion.div key={onglet} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}>
            {onglet === 'jour' && <Aujourdhui d={d} allerAuQcm={() => { vibrer(); setQcmOuvert(true) }}
              allerVie={() => { setVueObjectifs('jour'); choisir('objectifs') }}
              synchroniser={MODE_DEMO ? undefined : synchroniser} synchro={synchro} />}
            {onglet === 'seances' && <Seances d={d} vue={vueSport} setVue={setVueSport} sauverSeance={sauverSeance} sauverProgression={sauverProgression} />}
            {onglet === 'objectifs' && <Objectifs d={d} vue={vueObjectifs} setVue={setVueObjectifs} sauverSuivi={sauverSuiviVie} sauverObjectif={sauverObjectifVie} />}
            {onglet === 'bilan' && <Bilan d={d} vue={vueBilan} setVue={setVueBilan} ouvrirWrapped={setWrapped} ouvrirRecap={setRecapMois} />}
            {onglet === 'profil' && <Profil d={d} sauverObjectif={sauverObjectifVie} testerNotification={MODE_DEMO ? undefined : testerNotification}
              deconnecter={MODE_DEMO ? undefined : () => supabase!.auth.signOut()} />}
          </motion.div>
        </AnimatePresence>
      </div>
      <Navigation actif={onglet} choisir={choisir} pastille={[...(qcmFait ? [] : ['jour' as const]), ...(etatArsenal?.aOuvrir.length ? ['profil' as const] : [])]} />
      <Fiche ouverte={qcmOuvert} fermer={() => setQcmOuvert(false)} titre="📝 Comment tu te sens ?" glisser={false}>
        <Qcm d={d} enregistrer={sauverJournal} />
      </Fiche>
      <AnimatePresence>{recapMois && !qcmOuvert && <RecapMois d={d} mois={recapMois} fermer={fermerRecap} adopter={sauverObjectifVie} />}</AnimatePresence>
      <AnimatePresence>{wrapped && !recapMois && !qcmOuvert && <Wrapped d={d} lundi={wrapped} fermer={fermerWrapped} />}</AnimatePresence>
      <AnimatePresence>{roulette && !wrapped && !recapMois && !qcmOuvert && <Roulette d={d} fermer={() => setRoulette(false)} sauverSuivi={sauverSuiviVie} />}</AnimatePresence>
      <FicheArsenal d={d} onglet={ongletArsenal} setOnglet={setOngletArsenal} fermer={() => setOngletArsenal(null)} sauver={sauverSuiviVie} sauverObjectif={sauverObjectifVie} />
      <AnimatePresence>{coffres && <OuvertureCoffres d={d} fermer={() => setCoffres(false)} sauver={sauverSuiviVie} />}</AnimatePresence>
      <AnimatePresence>
        {toast && <motion.div className="toast" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }}>{toast}</motion.div>}
      </AnimatePresence>
    </>
  )
}
