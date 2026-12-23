import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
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
import { Connexion } from './pages/Connexion'
import type { VueObjectifs } from './pages/Objectifs'
import type { VueSport } from './pages/Seances'
import { Fiche } from './components/Fiche'
import { moisDuRecap, recapDisponible } from './lib/recap'
import { EVENEMENT_ARSENAL, EVENEMENT_COFFRES, EVENEMENT_ROULETTE, type OngletArsenal } from './lib/evenements'
import { paresseux } from './lib/paresseux'
import { Pierre } from './components/Pierre'
import { EffetToucher } from './components/EffetToucher'
import { teintes } from './lib/grades'
import { gradeVu, maPierre, noterGrade } from './lib/pierre'
import { arsenal, ID_DEPART, ligneDepart, ligneRegle, nomTheme, style, type Cosmetique } from './lib/arsenal'
import { choixRoulette, DEBUT_ROULETTE } from './lib/vie'
import { semaineDuWrapped, wrappedDisponible } from './lib/wrapped'
import type { VueBilan } from './pages/Bilan'

// ⚡ Ouverture rapide : seul l'écran « Aujourd'hui » est dans le fichier de démarrage. Le reste (dont les graphiques,
// très lourds) est chargé à part, en arrière-plan juste après l'ouverture : prêt avant que tu touches un onglet.
const Qcm = paresseux(() => import('./pages/Qcm').then((m) => m.Qcm))
const Objectifs = paresseux(() => import('./pages/Objectifs').then((m) => m.Objectifs))
const Seances = paresseux(() => import('./pages/Seances').then((m) => m.Seances))
const Profil = paresseux(() => import('./pages/Profil').then((m) => m.Profil))
const Bilan = paresseux(() => import('./pages/Bilan').then((m) => m.Bilan))
const Roulette = paresseux(() => import('./components/Roulette').then((m) => m.Roulette))
const FicheArsenal = paresseux(() => import('./components/Arsenal').then((m) => m.FicheArsenal))
const OuvertureCoffres = paresseux(() => import('./components/Coffre').then((m) => m.OuvertureCoffres))
const Wrapped = paresseux(() => import('./components/Wrapped').then((m) => m.Wrapped))
const Sacre = paresseux(() => import('./components/Sacre').then((m) => m.Sacre))
const RecapMois = paresseux(() => import('./components/RecapMois').then((m) => m.RecapMois))
// Dans l'ordre où tu risques d'en avoir besoin
const A_PRECHARGER = [Roulette, Qcm, Objectifs, Seances, Profil, FicheArsenal, Bilan, OuvertureCoffres, Wrapped, RecapMois, Sacre]

// Teinte des deux aurores du fond selon l'onglet (sombres exprès : une ambiance, pas une couleur)
const AURORES: Record<Onglet, [string, string]> = {
  jour: ['#2c2775', '#0c5545'], seances: ['#0c5545', '#123d66'], objectifs: ['#5e4516', '#2c2775'],
  bilan: ['#123d66', '#2c2775'], profil: ['#5e4516', '#35266b'],
}
// (seulement avant de connaître ta pierre : ensuite c'est elle qui donne sa couleur). Un thème de l'Arsenal les remplace par les siennes
/** Le fond « vu de l'intérieur de la pierre » : ses grandes facettes, autour du haut de l'écran */
const Facettes = () => {
  const c = [200, 215], pt = (r: number, k: number, demi = 0) => { const a = -Math.PI / 2 + ((k + demi) * Math.PI) / 3; return `${c[0] + Math.cos(a) * r},${c[1] + Math.sin(a) * r}` }
  const LUM = [0.05, 0.018, 0.006, 0.01, 0.026, 0.06]
  return (
    <div className="facettes" aria-hidden>
      <svg viewBox="0 0 400 860" preserveAspectRatio="xMidYMin slice" fill="currentColor" stroke="currentColor" strokeOpacity=".05" strokeWidth=".7">
        {LUM.map((l, k) => <g key={k}>
          <polygon points={`${pt(190, k)} ${pt(190, k + 1)} ${pt(330, k, 0.5)}`} fillOpacity={l} />
          <polygon points={`${pt(190, k)} ${pt(330, k, 0.5)} ${pt(330, k - 1, 0.5)}`} fillOpacity={l * 0.45} />
          <polygon points={`${pt(330, k, 0.5)} ${pt(330, k + 1, 0.5)} ${pt(900, k + 1)}`} fillOpacity={l * 0.6} />
        </g>)}
      </svg>
    </div>
  )
}
const Aurore = ({ onglet, theme, eveil, halos }: { onglet: Onglet; theme?: Cosmetique; eveil?: boolean; halos?: readonly [string, string] }) => {
  const [h1, h2] = theme?.halos ?? halos ?? AURORES[onglet]
  return <>
    <div className={`aurore${theme?.halos ? ' theme' : ''}${theme?.anime ? ' prisme' : ''}`} aria-hidden style={{ '--halo-1': h1, '--halo-2': h2 } as React.CSSProperties} />
    {!theme?.halos && <Facettes />}
    {theme?.halos && <div className="decor" data-theme={nomTheme(theme)} aria-hidden>{theme.effet && <><i /><i /><i /></>}</div>}
    {theme?.effet && <EffetToucher effet={theme.effet} />}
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
  // L'Arsenal n'est monté qu'à sa première ouverture (puis gardé, pour l'animation de fermeture)
  const [arsenalMonte, setArsenalMonte] = useState(false)
  useEffect(() => {
    const ouvrirA = (e: Event) => { setOngletArsenal((e as CustomEvent<OngletArsenal>).detail ?? 'pouvoirs'); setArsenalMonte(true) }
    const ouvrirC = () => setCoffres(true)
    window.addEventListener(EVENEMENT_ARSENAL, ouvrirA)
    window.addEventListener(EVENEMENT_COFFRES, ouvrirC)
    return () => { window.removeEventListener(EVENEMENT_ARSENAL, ouvrirA); window.removeEventListener(EVENEMENT_COFFRES, ouvrirC) }
  }, [])

  // ⚡ Une fois l'écran affiché, on charge le reste de l'app en arrière-plan, un morceau après l'autre
  const pret = !!d
  useEffect(() => {
    if (!pret) return
    let fini = false
    const t = setTimeout(async () => {
      for (const ecran of A_PRECHARGER) {
        if (fini) return
        try { await ecran.precharger() } catch { /* hors ligne : chargé quand tu l'ouvriras */ }
      }
    }, 300)
    return () => { fini = true; clearTimeout(t) }
  }, [pret])
  const etatArsenal = useMemo(() => (d ? arsenal(d) : null), [d])
  const theme = useMemo(() => (d ? style(d).theme : undefined), [d])
  const eveil = useMemo(() => (d ? style(d).eveil : false), [d])
  useEffect(() => { if (eveil) document.documentElement.dataset.eveil = ''; else delete document.documentElement.dataset.eveil }, [eveil])
  // 💎 Ta pierre donne sa couleur à toute l'app. Un thème acheté dans l'Arsenal garde les siennes.
  const pierre = useMemo(() => (d ? maPierre(d) : null), [d])
  const eclat = useMemo(() => (pierre ? teintes(pierre.stade, pierre.astre.couleur) : null), [pierre])
  const couleurs = theme?.halos ? null : eclat
  // Le thème : couleurs des couronnes lumineuses et couleur d'action de toute l'app
  useEffect(() => {
    const r = document.documentElement.style
    const couronne = theme?.couronne ?? couleurs?.couronne, accent = theme?.accent ?? couleurs?.accent
    ;(['--c1', '--c2', '--c3'] as const).forEach((v, i) => (couronne ? r.setProperty(v, couronne[i]) : r.removeProperty(v)))
    ;(['--accent', '--accent-2'] as const).forEach((v, i) => (accent ? r.setProperty(v, accent[i]) : r.removeProperty(v)))
    // Les couleurs de la pierre restent connues même sous un thème acheté (l'aperçu d'Aurore s'en sert)
    if (eclat) { r.setProperty('--pierre-1', eclat.accent[0]); r.setProperty('--pierre-2', eclat.accent[1]) }
    if (couleurs) r.setProperty('--texte-pierre', couleurs.texte); else r.removeProperty('--texte-pierre')
    // Toute l'identité du thème (fond, verre, arrondis, typo…) est dans index.css, sous [data-theme]
    const racine = document.documentElement
    if (theme) racine.dataset.theme = nomTheme(theme); else delete racine.dataset.theme
    // La barre d'état de l'iPhone prend la couleur du fond
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', getComputedStyle(racine).getPropertyValue('--bg').trim() || '#030405')
  }, [theme, couleurs, eclat])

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
      if (reste === 0) { await recharger(); setToast('Réseau retrouvé : tout est en ligne'); setTimeout(() => setToast(null), 2500) }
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
      afficher('Synchro lancée (environ 1 à 2 min)…', 3500)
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
      afficher('La synchro prend du temps : rouvre l’app dans quelques minutes.', 4000)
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
    afficher(enLigne ? '✓ Enregistré' : 'Gardé sur le téléphone, envoi au retour du réseau')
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
    afficher(enLigne ? '✓ Séance enregistrée' : 'Gardée sur le téléphone, envoi au retour du réseau')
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
  // Le nouveau tarif des pièces : ce que tu avais déjà gagné est noté une fois, et ne bouge plus (un seul essai par ouverture)
  const regleNotee = useRef(false)
  useEffect(() => {
    if (!d || !frais || !etatArsenal || etatArsenal.regleConnue || !etatArsenal.departConnu || regleNotee.current) return
    regleNotee.current = true
    sauverSuiviVie(ligneRegle(etatArsenal.report))
  }, [d, frais, etatArsenal])   // eslint-disable-line react-hooks/exhaustive-deps

  // Envoie une vraie notification de test (via le robot GitHub)
  const testerNotification = async () => {
    if (!session) throw new Error('Non connecté')
    const r = await fetch('/api/synchro', { method: 'POST', headers: { Authorization: `Bearer ${session.access_token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'test-notification' }) })
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).erreur ?? `erreur ${r.status}`)
  }

  // 💎 Ta pierre a changé de grade (ou tu la découvres) : on le fête une fois, quand rien d'autre n'est ouvert
  const [sacre, setSacre] = useState<{ de: number | null; vers: number } | null>(null)
  const occupe = roulette || !!wrapped || !!recapMois || qcmOuvert || coffres || !!ongletArsenal
  useEffect(() => {
    if (!pierre || !frais || occupe || sacre) return
    const vu = gradeVu()
    if (vu != null && pierre.stade <= vu) return
    // Un court instant : la roulette du matin s'ouvre au même moment, elle passe devant
    const t = setTimeout(() => setSacre({ de: vu, vers: pierre.stade }), 900)
    return () => clearTimeout(t)
  }, [pierre, frais, occupe, sacre])
  const fermerSacre = () => { if (sacre) noterGrade(sacre.vers); setSacre(null) }

  if (session === undefined) return null
  if (!connecte) return <><Aurore onglet="jour" /><div className="app"><Connexion /></div></>
  if (!d) return (
    <><Aurore onglet="jour" /><div className="app center">
      <Pierre stade={gradeVu() ?? 0} taille={190} humeur="dodo" eclat={0.6} />
    </div></>
  )

  const qcmFait = d.journal.some((j) => j.jour === aujourdhui())
  const choisir = (o: Onglet) => { setOnglet(o); window.scrollTo({ top: 0 }) }

  return (
    <>
      <Aurore onglet={onglet} theme={theme} eveil={eveil} halos={couleurs?.halos} />
      <div className="app">
        {erreur && <div className="badge" style={{ display: 'block', textAlign: 'center', marginBottom: 10 }}>{erreur}</div>}
        {MODE_DEMO && <div className="badge" style={{ display: 'block', textAlign: 'center', marginBottom: 10 }}>Mode démo (données locales)</div>}
        <AnimatePresence mode="wait">
          <motion.div key={onglet} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.2 }}>
            <Suspense fallback={<div style={{ minHeight: '70vh' }} />}>
            {onglet === 'jour' && <Aujourdhui d={d} pierre={pierre!} allerAuQcm={() => { vibrer(); setQcmOuvert(true) }}
              allerVie={() => { setVueObjectifs('jour'); choisir('objectifs') }}
              synchroniser={MODE_DEMO ? undefined : synchroniser} synchro={synchro} />}
            {onglet === 'seances' && <Seances d={d} vue={vueSport} setVue={setVueSport} sauverSeance={sauverSeance} sauverProgression={sauverProgression} />}
            {onglet === 'objectifs' && <Objectifs d={d} vue={vueObjectifs} setVue={setVueObjectifs} sauverSuivi={sauverSuiviVie} sauverObjectif={sauverObjectifVie} />}
            {onglet === 'bilan' && <Bilan d={d} vue={vueBilan} setVue={setVueBilan} ouvrirWrapped={setWrapped} ouvrirRecap={setRecapMois} />}
            {onglet === 'profil' && <Profil d={d} sauverObjectif={sauverObjectifVie} testerNotification={MODE_DEMO ? undefined : testerNotification}
              deconnecter={MODE_DEMO ? undefined : () => supabase!.auth.signOut()} />}
            </Suspense>
          </motion.div>
        </AnimatePresence>
      </div>
      <Navigation actif={onglet} choisir={choisir} pastille={[...(qcmFait ? [] : ['jour' as const]), ...(etatArsenal?.aOuvrir.length ? ['profil' as const] : [])]} />
      <Fiche ouverte={qcmOuvert} fermer={() => setQcmOuvert(false)} titre="QCM du jour" glisser={false}>
        <Suspense fallback={<div style={{ minHeight: 320 }} />}><Qcm d={d} enregistrer={sauverJournal} /></Suspense>
      </Fiche>
      {/* Les grands écrans par-dessus l'app : rien ne s'affiche pendant leur (court) chargement */}
      <Suspense fallback={null}>
      <AnimatePresence>{recapMois && !qcmOuvert && <RecapMois d={d} mois={recapMois} fermer={fermerRecap} adopter={sauverObjectifVie} />}</AnimatePresence>
      <AnimatePresence>{wrapped && !recapMois && !qcmOuvert && <Wrapped d={d} lundi={wrapped} fermer={fermerWrapped} />}</AnimatePresence>
      <AnimatePresence>{roulette && !wrapped && !recapMois && !qcmOuvert && <Roulette d={d} fermer={() => setRoulette(false)} sauverSuivi={sauverSuiviVie} />}</AnimatePresence>
      {arsenalMonte && <FicheArsenal d={d} onglet={ongletArsenal} setOnglet={setOngletArsenal} fermer={() => setOngletArsenal(null)} sauver={sauverSuiviVie} sauverObjectif={sauverObjectifVie} />}
      <AnimatePresence>{coffres && <OuvertureCoffres d={d} fermer={() => setCoffres(false)} sauver={sauverSuiviVie} />}</AnimatePresence>
      <AnimatePresence>{sacre && !occupe && pierre && <Sacre de={sacre.de} p={pierre} fermer={fermerSacre} />}</AnimatePresence>
      </Suspense>
      <AnimatePresence>
        {toast && <motion.div className="toast" initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 10 }}>{toast}</motion.div>}
      </AnimatePresence>
    </>
  )
}
