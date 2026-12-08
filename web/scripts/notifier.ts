/**
 * Garmin Coach - le robot des notifications (lancé par GitHub toutes les 30 min, voir .github/workflows/notifications.yml).
 * Il lit tes données, choisit LE message le plus utile du moment, et l'envoie à ton téléphone.
 * Ton : coach sassy, drôle, un peu provocant. Jamais méchant, toujours de mauvaise foi.
 *
 *  ☀️ briefing     (7h30-10h30)   programme du jour + récup (+ rappel du QCM s'il n'est pas fait)
 *  📝 relance QCM  (10h30-12h30)  QCM toujours pas rempli (ta série 🔥 est en danger)
 *  🎯 relance      (10h30-12h)    aucune mission faite · (15h-17h) moins de la moitié · (22h15-23h30) dernier appel
 *  🥪 midi         (12h15-14h)    point sur les missions
 *  🏋️ séance       (1h à 10 min avant l'horaire) · séance ratée (1h40 à 3h20 après)
 *  ✨ bravo        (10h-23h)      journée parfaite
 *  🎯 missions     (20h30-22h)    missions pas encore faites
 *  🛏️ coucher      (1h à 15 min avant l'heure conseillée)
 *  📆 semaine      (mercredi soir : mi-parcours · dimanche soir : dernière chance)
 *  🗺️ défis        (18h-20h30)    défi du mois / quête de saison au point mort (au plus tous les 4 jours)
 *  🚨 surcharge · ⚠️ panne de synchro · 🎬 Wrapped du dimanche
 *
 * Anti-spam : UN message par passage, un écart minimum entre deux messages et un plafond par jour,
 * selon l'intensité choisie dans l'app (chill / normal / sans pitié). Les messages « urgents »
 * (séance, coucher, panne, surcharge, Wrapped) passent même si le dernier message est récent.
 * Chaque message n'est envoyé qu'une fois (mémorisé avec son heure dans le tableau privé notif_envois).
 *
 * ⚠️ Le journal GitHub est public : on n'y écrit que des compteurs, jamais le contenu des messages.
 */
import postgres from 'postgres'
import webpush from 'web-push'
import { decaler, duree, iso, lundi } from '../src/lib/dates'
import { besoinCetteNuit, effortMaintenant } from '../src/lib/direct'
import { surcharge } from '../src/lib/conseils'
import { analyseDuJour } from '../src/lib/jour'
import { wrapped } from '../src/lib/wrapped'
import { ENDORMISSEMENT_MIN } from '../src/lib/reglages'
import type { Donnees } from '../src/lib/types'
import { cleSecrete, signer } from './signature'
import { HORAIRES, PLANNING, SEANCES } from '../src/lib/programme'
import {
  clePeriodeMois, clePeriodeSaison, compteHebdo, defiDuMois, etapesFaites, faite, missionsDeLaSemaine, missionsDuJour, queteDeSaison, XP_VIE,
  type Mission,
} from '../src/lib/vie'

const brut = process.env.GARMIN_COACH_DB_URL ?? ''
const url = brut.match(/postgres(?:ql)?(?:\+\w+)?:\/\/[^\s"']+/)?.[0]?.replace(/^postgresql\+\w+:/, 'postgresql:')
if (!url) { console.log('::error::Adresse de la base manquante'); process.exit(1) }
const test = process.env.NOTIF_TEST === 'true'
// Sur le PC uniquement : affiche les messages au lieu de les envoyer (NOTIF_SIMULATION=1, NOTIF_HEURE=21:00, NOTIF_TOUT=1 pour voir tous les candidats)
const simulation = !!process.env.NOTIF_SIMULATION && !process.env.GITHUB_ACTIONS

// Les entiers 64 bits (créés par pandas) reviennent en texte par défaut : on les convertit en nombres
const sql = postgres(url, { ssl: 'require', max: 1, types: { bigint: { to: 20, from: [20], serialize: (x: number) => String(x), parse: (x: string) => Number(x) } } })

const lire = async (table: string): Promise<any[]> => {
  try { return await sql.unsafe(`SELECT * FROM ${table}`) } catch { return [] }
}
const coffre = async (nom: string) => {
  const [l] = await sql`SELECT contenu FROM coffre WHERE nom = ${nom}`
  return l ? Buffer.from(l.contenu).toString() : null
}
const minutes = (h: string | null | undefined) => (h ? +h.slice(11, 13) * 60 + +h.slice(14, 16) : null)
const hhmm = (m: number) => { const x = ((Math.round(m / 5) * 5) % 1440 + 1440) % 1440; return `${Math.floor(x / 60)}h${String(x % 60).padStart(2, '0')}` }
const s = (n: number) => (n > 1 ? 's' : '')
const maj = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

// --- Intensité : combien de messages par jour, et écart minimum entre deux (en minutes)
export type Intensite = 'chill' | 'normal' | 'sans-pitie'
const REGLES: Record<Intensite, { max: number; ecart: number }> = {
  chill: { max: 5, ecart: 150 },
  normal: { max: 9, ecart: 75 },
  'sans-pitie': { max: 14, ecart: 40 },
}

interface Message { cle: string; type: string; prio: number; urgent?: boolean; titre: string; texte: string; onglet: string }
// Messages qui parlent des missions du jour : on y ajoute des boutons « ✓ » pour cocher sans ouvrir l'app
const AVEC_BOUTONS = new Set(['matinee', 'midi', 'aprem', 'missions', 'dernier'])

async function principal() {
  const [prive, publique] = [await coffre('vapid_prive'), await coffre('vapid_public')]
  if (!prive || !publique) { console.log('::error::Clés de notification absentes du coffre'); process.exit(1) }
  webpush.setVapidDetails('https://garmin-coach-sigma.vercel.app', publique, prive)

  const abonnes = simulation ? [{ id: 'simulation', prefs: { actif: true, intensite: process.env.NOTIF_INTENSITE } }] as any[]
    : (await lire('notif_abonnements')).map((a) => ({ ...a, prefs: JSON.parse(a.preferences || '{}') })).filter((a) => a.prefs.actif)
  if (!abonnes.length) { console.log('::notice::Aucun téléphone abonné'); return }
  // L'intensité la plus forte parmi tes téléphones (en pratique : la tienne)
  const ordre: Intensite[] = ['chill', 'normal', 'sans-pitie']
  const intensite = abonnes.map((a) => (ordre.includes(a.prefs.intensite) ? a.prefs.intensite : 'normal') as Intensite)
    .sort((a, b) => ordre.indexOf(b) - ordre.indexOf(a))[0]

  const d: Donnees = {
    recup: await lire('recuperation'), effort: await lire('effort'), sommeil: await lire('sommeil'), corps: await lire('corps'),
    journal: await lire('journal'), progression: await lire('progression'), activites: await lire('activites'), seances: await lire('seances'),
    vie_objectifs: [], vie_suivi: await lire('vie_suivi'), energie: await lire('energie'), activite_jour: await lire('activite_jour'), deblocages: [], forme: await lire('forme'), profil: await lire('profil'), chargeLe: new Date().toISOString(),
  }
  const maintenant = new Date()
  if (simulation && process.env.NOTIF_HEURE) { const [h, m] = process.env.NOTIF_HEURE.split(':'); maintenant.setHours(+h, +m) }
  const hm = maintenant.getHours() * 60 + maintenant.getMinutes(), jour = iso(maintenant), jsem = maintenant.getDay()

  // Historique des envois (4 derniers jours) : pour ne rien répéter et espacer les messages
  const envois: { cle: string; envoye_le: Date }[] = simulation ? [] : await sql`SELECT cle, envoye_le FROM notif_envois WHERE envoye_le > now() - interval '4 days'`
  const deja = (cle: string) => envois.some((e) => e.cle === cle)
  const duJour = envois.filter((e) => iso(new Date(e.envoye_le)) === jour)
  const dernier = envois.reduce((m, e) => Math.max(m, new Date(e.envoye_le).getTime()), 0)

  const messages: Message[] = []
  const ajouter = (m: Message) => { if (!deja(m.cle)) messages.push(m) }
  // Plusieurs versions de chaque message : une version au hasard (stable pour la journée)
  const varier = <T,>(liste: T[], sel: string) => {
    let h = 0
    for (const c of `${sel}|${jour}`) h = (h * 31 + c.charCodeAt(0)) >>> 0
    return liste[h % liste.length]
  }

  // --- Ce qu'il faut savoir sur ta journée
  const a = analyseDuJour(d, jour)
  const qcmFait = d.journal.some((q) => q.jour === jour)
  const joursQcm = new Set(d.journal.map((q) => q.jour))
  let serie = 0
  for (let j = decaler(jour, -1); joursQcm.has(j); j = decaler(j, -1)) serie++
  const toutes = missionsDuJour(jour, d)
  const manuelles = toutes.filter((m) => !m.auto)
  const restantes = manuelles.filter((m) => !faite(d, m, jour))
  const faites = manuelles.length - restantes.length
  const parfaite = toutes.every((m) => faite(d, m, jour))
  const plusRapide = (l: Mission[]) => l[0] ? `${l[0].emoji} ${l[0].titre}` : ''
  const liste = (l: Mission[]) => l.map((m) => `${m.emoji} ${m.titre}`).join(' · ')
  const perte = (n: number) => n * -XP_VIE.rateJour

  const cleSeance = PLANNING.A[jsem]
  const horaire = HORAIRES[jsem]?.match(/(\d+)h(\d*)/)
  const debutSeance = horaire ? +horaire[1] * 60 + +(horaire[2] || 0) : null
  const nomSeance = cleSeance ? SEANCES[cleSeance].nom.split(' · ')[0] : null
  const seanceFaite = d.seances.some((x) => x.jour === jour) || d.activites.some((x) => x.jour === jour && x.type === 'strength_training')

  // Heure de coucher conseillée (minutes depuis minuit ; 23h30 = 1410, 0h30 = 1470)
  const soiree = hm < 300 ? decaler(jour, -1) : jour
  const levers = d.sommeil.filter((x) => x.jour > decaler(soiree, -7) && x.jour <= soiree).map((x) => minutes(x.lever)).filter((m): m is number => m != null)
  const besoin = besoinCetteNuit(d, effortMaintenant(d, maintenant).valeur)
  let coucher: number | null = null
  if (levers.length) {
    coucher = levers.reduce((x, y) => x + y, 0) / levers.length - besoin.total - ENDORMISSEMENT_MIN
    if (coucher < 12 * 60) coucher += 1440
  }

  const plan = [
    cleSeance && HORAIRES[jsem] ? `🏋️ ${nomSeance} à ${HORAIRES[jsem]}` : '🛋️ jour off',
    `🎯 ${manuelles.length} mission${s(manuelles.length)}`,
    coucher != null ? `🛏️ lit à ${hhmm(coucher)}` : null,
  ].filter(Boolean).join(' · ')

  if (test) messages.push({ cle: '', type: 'test', prio: 100, urgent: true, titre: '✅ Notifs activées. Tu l\'as cherché.',
    texte: 'À partir de maintenant je te suis partout : matin, midi, avant ta séance, le soir et au lit. Bisous 😘', onglet: 'jour' })

  if (!test) {
    // ☀️ Briefing du matin
    if (hm >= 450 && hm < 630) {
      const r = a.recup
      if (qcmFait) {
        ajouter({ cle: `matin_${jour}`, type: 'matin', prio: 60, onglet: 'jour', ...varier([
          { titre: '📋 Ton programme, chef', texte: `${plan}. QCM déjà fait ? Regardez-moi cet élève modèle.` },
          { titre: '☀️ Briefing du jour', texte: `${plan}. ${r ? `Récup ${r.score} %. ` : ''}Allez, on y va.` },
        ], 'brief-ok') })
      } else if (!r) {
        ajouter({ cle: `matin_${jour}`, type: 'matin', prio: 60, onglet: 'jour', ...varier([
          { titre: '☀️ Ta montre fait la grève', texte: 'Aucune nuit reçue. Ouvre Garmin Connect 10 s, que je puisse te juger correctement.' },
          { titre: '☀️ Nuit introuvable 🕵️', texte: 'Soit t\'as pas dormi, soit ta montre garde des secrets. Synchronise-la, on en reparle.' },
        ], 'brief-vide') })
      } else {
        const p = `${r.score} %`
        ajouter({ cle: `matin_${jour}`, type: 'matin', prio: 60, onglet: 'qcm', ...varier(r.couleur === '🟢' ? [
          { titre: `☀️ ${p} 🟢 Ton corps est chaud. Et toi ?`, texte: `Zéro excuse aujourd'hui. ${plan}. QCM d'abord : 30 s, moins long qu'un TikTok.` },
          { titre: `☀️ Récup ${p} 🟢 Mode bête activé`, texte: `${plan}. Remplis le QCM et va écrire l'histoire. Ou au moins une série.` },
          { titre: `☀️ ${p}. T'es une machine (pour l'instant)`, texte: `Vert partout. Si tu ne pousses pas aujourd'hui, c'est de la paresse officielle. ${plan}.` },
        ] : r.couleur === '🟡' ? [
          { titre: `☀️ ${p} 🟡 Correct, sans plus`, texte: `Comme ta playlist. ${plan}. QCM ? Je veux comprendre ce qui s'est passé hier soir 👀` },
          { titre: `☀️ Récup ${p}. On va pas se mentir.`, texte: `C'est moyen. Mais moyen + discipline > parfait + canapé. ${plan}.` },
        ] : [
          { titre: `☀️ ${p} 🔴 Tu ressembles à un lundi`, texte: 'Ton corps a déposé une réclamation officielle. Léger, eau, dodo tôt. Le QCM va balancer le coupable.' },
          { titre: `☀️ Rouge. Genre rouge rouge.`, texte: `Pas de héros aujourd'hui. ${plan}. Remplis le QCM, qu'on sache qui accuser.` },
        ], 'brief') })
      }
    }

    // 📝 Le QCM n'est toujours pas fait
    if (!qcmFait && hm >= 630 && hm < 750) ajouter({ cle: `qcm_${jour}`, type: 'relance', prio: 50, onglet: 'qcm', ...varier(serie >= 2 ? [
      { titre: `🔥 Ta série de ${serie} jours tousse`, texte: 'Elle survivra pas sans ton QCM. 30 secondes pour la sauver. Maintenant.' },
      { titre: `🔥 ${serie} jours de série… RIP ?`, texte: 'Ce serait vraiment dommage de tout gâcher pour 30 secondes. Je dis ça, je dis rien.' },
    ] : [
      { titre: '📝 Ghosté par toi, encore', texte: 'Le QCM se sent seul. Il a même pas eu de vu. 30 s, promis.' },
      { titre: '📝 Ton QCM t\'attend depuis ce matin', texte: 'Même ton café met plus de temps à refroidir. Allez.' },
    ], 'qcm') })

    // 🎯 Fin de matinée : rien n'est coché
    if (manuelles.length && faites === 0 && hm >= 630 && hm < 720) ajouter({ cle: `matinee_${jour}`, type: 'relance', prio: 42, onglet: 'vie', ...varier([
      { titre: `🎯 0/${manuelles.length}. Il est ${hhmm(hm)}.`, texte: `Petite mission pour te chauffer : ${plusRapide(restantes)}. Go, je regarde.` },
      { titre: '🎯 Tes missions t\'attendent sagement', texte: `Pas de pression. Enfin si. ${manuelles.length} missions, 0 faites. Commence par ${plusRapide(restantes)}.` },
      { titre: '👀 Je vois tout', texte: `Toujours 0 mission. ${plusRapide(restantes)}, ça prend 2 min. Montre-moi que t'es pas qu'un profil Strava.` },
    ], 'matinee') })

    // 🥪 Midi
    if (manuelles.length && restantes.length && hm >= 735 && hm < 840) ajouter({ cle: `midi_${jour}`, type: 'midi', prio: 45, onglet: 'vie', ...(faites === 0 ? varier([
      { titre: `🥪 Midi, 0/${manuelles.length}`, texte: 'La journée est à moitié finie. Tes missions, elles, ont même pas commencé. Une seule, pendant ta pause ?' },
      { titre: '🥪 Pause déj, petit audit', texte: `Zéro mission cochée. Je juge pas. Enfin si, un peu. Il en reste ${manuelles.length} : ${manuelles.map((m) => m.emoji).join(' ')}` },
    ], 'midi0') : varier([
      { titre: `🥪 ${faites}/${manuelles.length}, pas mal du tout`, texte: `Il en reste ${restantes.length} : ${liste(restantes)}. La journée parfaite est encore jouable ✨` },
      { titre: '🥪 Mi-temps', texte: `${faites} dans la poche, ${restantes.length} à aller chercher. T'es lancé, gâche pas tout maintenant.` },
    ], 'midi1')) })

    // ☕ Après-midi : moins de la moitié des missions
    if (manuelles.length && faites < manuelles.length / 2 && hm >= 900 && hm < 1020) ajouter({ cle: `aprem_${jour}`, type: 'relance', prio: 40, onglet: 'vie', ...varier([
      { titre: '☕ Pause goûter = pause mission', texte: `${faites}/${manuelles.length} seulement. ${plusRapide(restantes)} te fait de l'œil depuis ce matin.` },
      { titre: '🫠 L\'après-midi ramollit tout', texte: `Sauf toi, j'espère. Encore ${restantes.length} mission${s(restantes.length)}. La plus rapide : ${plusRapide(restantes)}.` },
      { titre: '📉 Statistiquement, t\'es en retard', texte: `${faites}/${manuelles.length} à ${hhmm(hm)}. Pas grave. Sauf si tu t'arrêtes là.` },
    ], 'aprem') })

    // 🏋️ Avant la séance
    if (cleSeance && debutSeance != null && !seanceFaite && hm >= debutSeance - 60 && hm <= debutSeance - 10) {
      const version = a.recup?.couleur === '🔴' ? ' (version récup, t\'es dans le rouge)' : a.recup?.couleur === '🟡' ? ' (version allégée)' : ''
      ajouter({ cle: `seance_${jour}`, type: 'seance', prio: 90, urgent: true, onglet: 'seances', ...varier([
        { titre: `🏋️ ${nomSeance} à ${HORAIRES[jsem]}`, texte: `Échauffe tes poignets, enfile ton short, laisse ton ego au vestiaire${version}.` },
        { titre: `🏋️ T-${debutSeance - hm} min avant ${nomSeance}`, texte: `Ta full planche ne va pas venir te chercher en Uber${version}.` },
        { titre: '🏋️ Rappel totalement innocent', texte: `${nomSeance} à ${HORAIRES[jsem]}${version}. Je dis ça, je dis rien. (Je dis tout.)` },
      ], 'seance') })
    }

    // 👀 Séance ratée
    if (cleSeance && debutSeance != null && !seanceFaite && hm >= debutSeance + 100 && hm <= debutSeance + 200) ajouter({ cle: `ratee_${jour}`, type: 'seance', prio: 57, onglet: 'seances', ...varier([
      { titre: `👀 Euh… et ta séance de ${HORAIRES[jsem]} ?`, texte: 'Je vois rien sur ta montre. Soit t\'as oublié de lancer l\'activité, soit on doit parler.' },
      { titre: '🛋️ Le canapé a gagné ?', texte: `${nomSeance} était prévue à ${HORAIRES[jsem]}. Il reste du temps pour une version courte. 20 min, et je me tais.` },
      { titre: '📉 Ta séance a disparu des radars', texte: 'Si t\'as une vraie excuse, mets-la dans le QCM demain. Sinon… tu sais ce qu\'il te reste à faire.' },
    ], 'ratee') })

    // ✨ Journée parfaite
    if (parfaite && hm >= 600) ajouter({ cle: `bravo_${jour}`, type: 'bravo', prio: 65, onglet: 'vie', ...varier([
      { titre: '✨ Journée parfaite. Qui es-tu ?', texte: `${toutes.length}/${toutes.length}. Franchement je suis presque ému. +${XP_VIE.journeeParfaite} XP bonus. Va dormir en héros.` },
      { titre: '👑 Tout coché. TOUT.', texte: 'Je préparais un message méchant pour ce soir. Tu l\'as rendu inutile. Respect.' },
      { titre: '✨ 100 %. Screenshot ça.', texte: 'Une journée parfaite de plus. Les autres jours commencent à complexer.' },
    ], 'bravo') })

    // 🎯 Le soir : missions restantes
    if (restantes.length && hm >= 1230 && hm < 1320) ajouter({ cle: `missions_${jour}`, type: 'missions', prio: 55, onglet: 'vie', ...varier([
      { titre: `🎯 ${restantes.length} mission${s(restantes.length)} en souffrance`, texte: `${liste(restantes)}. À minuit je te retire ${perte(restantes.length)} XP. Sans aucune pitié. Tic tac ⏰` },
      { titre: `🎯 Il te reste ${restantes.length} mission${s(restantes.length)}`, texte: `${liste(restantes)}. Tu peux encore sauver ta journée. Ou perdre ${perte(restantes.length)} XP. Ton choix 🤷` },
      { titre: '🎯 Petit rappel totalement neutre', texte: `${liste(restantes)}. Ce serait dommage de rater ta journée parfaite pour si peu, non ?` },
    ], 'missions') })

    // ⏰ Dernier appel (pas en mode chill)
    if (intensite !== 'chill' && restantes.length && hm >= 1335 && hm < 1410) ajouter({ cle: `dernier_${jour}`, type: 'relance', prio: 58, onglet: 'vie', ...varier([
      { titre: '⏰ Dernier appel avant minuit', texte: `${liste(restantes)}. À 0h je prends ${perte(restantes.length)} XP. Pas méchamment. Enfin un peu.` },
      { titre: `🚨 ${restantes.length} mission${s(restantes.length)}, ~${1440 - hm} min`, texte: `Option 1 : tu les fais. Option 2 : tu perds ${perte(restantes.length)} XP et ta dignité. Je te laisse choisir.` },
      { titre: '🫵 Toi. Oui, toi.', texte: `${liste(restantes)}. C'est maintenant ou jamais. (C'est maintenant.)` },
    ], 'dernier') })

    // 🛏️ Coucher
    if (coucher != null) {
      const t = hm < 12 * 60 ? hm + 1440 : hm
      if (t >= coucher - 60 && t <= coucher - 15) ajouter({ cle: `coucher_${soiree}`, type: 'coucher', prio: 85, urgent: true, onglet: 'jour', ...varier([
        { titre: `🛏️ Au lit vers ${hhmm(coucher)}`, texte: `Pour dormir ${duree(besoin.total)}. Ce reel peut attendre demain. Ta VFC, non.` },
        { titre: `🌙 ${hhmm(coucher)}, couvre-feu`, texte: `Il te faut ${duree(besoin.total)} cette nuit. Chaque heure en moins, c'est de la récup en moins demain. Tes chiffres, pas les miens.` },
        { titre: '📵 Pose ce téléphone (après ce message)', texte: `Lit à ${hhmm(coucher)} pour ${duree(besoin.total)} de sommeil. Ta planche se construit aussi en dormant.` },
      ], 'coucher') })
    }

    // 📆 Mercredi soir : mi-parcours des missions de la semaine
    const l = lundi(jour)
    const hebdos = missionsDeLaSemaine(l), retard = hebdos.filter((m) => compteHebdo(d, m, l) < m.cible)
    const fmtH = retard.map((m) => `${m.emoji} ${m.titre} (${compteHebdo(d, m, l)}/${m.cible})`).join(' · ')
    if (jsem === 3 && retard.length >= Math.ceil(hebdos.length / 2) && hm >= 1080 && hm < 1290) ajouter({ cle: `misemaine_${l}`, type: 'semaine', prio: 35, onglet: 'vie', ...varier([
      { titre: '📆 Mercredi, check-up', texte: `${fmtH}. T'es à mi-chemin… du temps. Pas des missions.` },
      { titre: '📆 La semaine est à moitié finie', texte: `Tes missions de la semaine, elles, sont à moitié commencées. ${fmtH}.` },
    ], 'misemaine') })

    // 📆 Dimanche soir : dernière chance
    if (jsem === 0 && retard.length && hm >= 1050 && hm < 1380) ajouter({ cle: `semaine_${l}`, type: 'semaine', prio: 52, onglet: 'vie', ...varier([
      { titre: `📆 Dimanche soir, ${retard.length} mission${s(retard.length)} en retard`, texte: `${fmtH}. Quelques heures pour éviter −${retard.length * -XP_VIE.rateHebdo} XP. Pas de pression. (Si, un peu.)` },
      { titre: '📆 Dernière chance de la semaine', texte: `${fmtH}. Lundi c'est trop tard, et j'accepte pas les excuses.` },
    ], 'semaine') })

    // 🗺️ Défi du mois / quête de saison au point mort (au plus tous les 4 jours)
    const derniereEtape = d.vie_suivi.filter((x) => x.id.startsWith('e_') && x.valeur > 0).map((x) => x.jour).sort().at(-1)
    const recemment = [0, 1, 2, 3].some((k) => deja(`defi_${decaler(jour, -k)}`))
    if (!recemment && (!derniereEtape || derniereEtape < decaler(jour, -6)) && hm >= 1080 && hm < 1230) {
      const projets = [
        { p: defiDuMois(jour), cle: `mois_${clePeriodeMois(jour)}`, nom: 'défi du mois' },
        { p: queteDeSaison(jour), cle: `saison_${clePeriodeSaison(jour)}`, nom: 'quête de la saison' },
      ].map((x) => ({ ...x, prochaine: x.p.etapes[etapesFaites(d, x.cle, x.p.etapes.length).findIndex((e) => !e)] })).filter((x) => x.prochaine)
      const x = varier(projets, 'defi-choix')
      if (x) ajouter({ cle: `defi_${jour}`, type: 'defis', prio: 30, onglet: 'vie', ...varier([
        { titre: `🗺️ Ton ${x.nom} prend la poussière`, texte: `« ${x.p.titre} » : prochaine étape → ${x.prochaine}. Une étape cette semaine, c'est tout ce que je demande.` },
        { titre: '🧗 Petit rappel ambition', texte: `${maj(x.nom)} « ${x.p.titre} » : ${x.prochaine}. Les grands projets, c'est des petites étapes. Et des notifs relou.` },
        { titre: `🕸️ « ${x.p.titre} »… t'en es où ?`, texte: `Prochaine étape : ${x.prochaine}. Je pose la question pour un ami (moi).` },
      ], 'defi') })
    }

    // 🚨 Surcharge (au plus 1 fois tous les 3 jours)
    if (hm >= 480 && hm < 690 && ![1, 2].some((k) => deja(`surcharge_${decaler(jour, -k)}`))) {
      const recups = d.recup.filter((r) => r.jour <= jour)
      const alerte = surcharge({
        charge: d.effort.filter((e) => e.jour < jour).map((e) => e.points_total),
        vfc: recups.map((r) => r.vfc_ms), vfcRef: recups.map((r) => r.vfc_reference_ms),
        fcRepos: recups.map((r) => r.fc_repos_bpm), fcRef: recups.map((r) => r.fc_reference_bpm),
      })
      if (alerte) {
        const r = alerte.ratio.toFixed(1).replace('.', ',')
        const signes = [alerte.baisseVfc != null && alerte.baisseVfc >= 5 && `VFC −${Math.round(alerte.baisseVfc)} %`,
          alerte.hausseFc != null && alerte.hausseFc >= 2 && `FC repos +${Math.round(alerte.hausseFc)} bpm`].filter(Boolean).join(', ')
        ajouter({ cle: `surcharge_${jour}`, type: 'surcharge', prio: 75, urgent: true, onglet: 'jour', ...(alerte.niveau === '🛑' ? varier([
          { titre: '🚨 Surcharge. On lève le pied.', texte: `Charge ${r}× ton mois, ${signes}. Ton corps a arrêté de suivre. 2-3 jours légers, sinon c'est la blessure qui choisira pour toi.` },
          { titre: '🚨 Stop. Vraiment.', texte: `${signes}, avec une charge ${r}× ta moyenne. C'est pas la motivation qui manque, c'est la récup. Mobilité et technique.` },
        ], 'surcharge-stop') : varier([
          { titre: '⚠️ Ça commence à tirer', texte: `Charge ${r}× ton mois et ${signes}. Séance courte, zéro record aujourd'hui. On regarde demain matin.` },
          { titre: '⚠️ Ton corps chuchote', texte: `${signes} pendant que ta charge grimpe (${r}×). Écoute-le maintenant, avant qu'il crie.` },
        ], 'surcharge-attention')) })
      }
    }

    // ⚠️ Synchro en panne depuis 12 h
    const derniereSynchro = Number(await coffre('derniere_maj')) * 1000
    const heuresSansSynchro = derniereSynchro ? (maintenant.getTime() - derniereSynchro) / 3600000 : 0
    if (heuresSansSynchro >= 12 && hm >= 450 && hm < 1380) {
      const h = Math.floor(heuresSansSynchro)
      ajouter({ cle: `panne_${jour}`, type: 'panne', prio: 80, urgent: true, onglet: 'jour', ...varier([
        { titre: '⚠️ Garmin m\'a ghosté', texte: `Aucune synchro depuis ${h} h. La session a sûrement expiré : lance « Mettre à jour Garmin Coach » sur le PC (1 min).` },
        { titre: `⚠️ ${h} h sans nouvelles de ta montre`, texte: 'Je bosse avec des données périmées. Double-clique « Mettre à jour Garmin Coach » sur le PC pour me reconnecter.' },
      ], 'panne') })
    }

    // 🎬 Wrapped du dimanche soir
    if (jsem === 0 && hm >= 1140 && hm < 1380) {
      const w = wrapped(d, l)
      const bouts = [
        w.recup.moy != null && `récup ${Math.round(w.recup.moy)} %`,
        w.sport.seances + w.sport.courses > 0 && `${w.sport.seances + w.sport.courses} séance${s(w.sport.seances + w.sport.courses)}`,
        w.records.length > 0 && `${w.records.length} record${s(w.records.length)} 🏆`,
      ].filter(Boolean).join(', ')
      ajouter({ cle: `wrapped_${l}`, type: 'wrapped', prio: 70, urgent: true, onglet: 'wrapped', ...varier([
        { titre: '🎬 Ton Wrapped est prêt', texte: `${bouts ? `${maj(bouts)}… ` : ''}et ton titre de la semaine t'attend. Spoiler : ${w.titre.emoji}` },
        { titre: `🎬 Semaine bouclée : ${w.titre.emoji} ${w.titre.nom}`, texte: `${bouts ? `${maj(bouts)}. ` : ''}Viens voir le reste, 30 secondes chrono.` },
      ], 'wrapped') })
    }
  }

  // --- Choix du message : le plus prioritaire, dans les limites d'intensité
  const regle = REGLES[intensite]
  const minutesDepuis = dernier ? (maintenant.getTime() - dernier) / 60000 : Infinity
  const nbDuJour = duJour.length
  messages.sort((x, y) => y.prio - x.prio)
  const voulu = (m: Message) => m.type === 'test' || abonnes.some((ab) => ab.prefs[m.type] !== false)   // types coupés dans l'app : ignorés
  const permis = messages.filter(voulu)
    .filter((m) => m.type === 'test' || (m.urgent ? nbDuJour < regle.max + 3 : nbDuJour < regle.max && minutesDepuis >= regle.ecart))
  const choisi = permis[0]

  if (simulation) {
    console.log(`Intensité ${intensite} · ${nbDuJour} envoi(s) aujourd'hui · candidats : ${messages.map((m) => m.cle || m.type).join(', ') || 'aucun'}`)
    for (const m of process.env.NOTIF_TOUT ? messages : choisi ? [choisi] : []) console.log(`[${m.type}] ${m.titre}\n    ${m.texte}`)
    if (choisi && AVEC_BOUTONS.has(choisi.cle.split('_')[0]) && restantes.length) console.log(`    boutons : ${restantes.slice(0, 2).map((m) => `[✓ ${m.emoji} ${m.titre}]`).join(' ')}`)
    return
  }
  if (!choisi) { console.log(`::notice::Rien à envoyer (${messages.length} en attente)`); return }

  // Boutons « ✓ » (Android : jusqu'à 2 ; iPhone n'affiche pas les boutons, toucher la notif ouvre l'app)
  let boutons: { action: string; title: string }[] = [], sigs: Record<string, string> = {}
  if (AVEC_BOUTONS.has(choisi.cle.split('_')[0]) && restantes.length) {
    const cle = await cleSecrete(sql, true)
    const court = (t: string) => (t.length > 22 ? `${t.slice(0, 21)}…` : t)
    const choix = restantes.slice(0, 2)
    boutons = choix.map((m) => ({ action: `m:${m.id}`, title: `✓ ${m.emoji} ${court(m.titre)}` }))
    sigs = Object.fromEntries(choix.map((m) => [m.id, signer(cle!, m.id, jour)]))
  }

  let envoyes = 0, retires = 0
  for (const ab of abonnes) {
    if (choisi.type !== 'test' && ab.prefs[choisi.type] === false) continue
    try {
      await webpush.sendNotification({ endpoint: ab.endpoint, keys: { p256dh: ab.p256dh, auth: ab.auth } },
        JSON.stringify({ titre: choisi.titre, texte: choisi.texte, onglet: choisi.onglet, tag: choisi.type, actions: boutons, jour, sigs }), { TTL: 3 * 3600 })
      envoyes++
    } catch (e: any) {
      if (e?.statusCode === 404 || e?.statusCode === 410) { await sql`DELETE FROM notif_abonnements WHERE id = ${ab.id}`; retires++ }
      else console.log(`::warning::Envoi refusé (code ${e?.statusCode ?? '?'})`)
    }
  }
  if (choisi.cle) await sql`INSERT INTO notif_envois (cle) VALUES (${choisi.cle}) ON CONFLICT (cle) DO NOTHING`
  // ⌚ Le même rappel sur la montre : l'appli Garmin Coach le récupère (toutes les 10 min) et fait vibrer ton poignet
  try {
    await sql`CREATE TABLE IF NOT EXISTS montre_rappels (id BIGSERIAL PRIMARY KEY, titre TEXT, texte TEXT, onglet TEXT, cree TIMESTAMPTZ DEFAULT now())`
    await sql`ALTER TABLE montre_rappels ENABLE ROW LEVEL SECURITY`
    await sql`REVOKE ALL ON montre_rappels FROM anon, authenticated`
    await sql`INSERT INTO montre_rappels (titre, texte, onglet) VALUES (${choisi.titre}, ${choisi.texte}, ${choisi.onglet})`
    await sql`DELETE FROM montre_rappels WHERE cree < now() - interval '3 days'`
  } catch { console.log('::warning::Rappel montre non enregistré') }
  console.log(`::notice::${envoyes} notification(s) envoyée(s) · ${messages.length - 1} autre(s) en attente${retires ? ` · ${retires} abonnement(s) expiré(s) retiré(s)` : ''}`)
}

principal().catch((e) => { console.log(`::error::Erreur (${e?.name ?? 'inconnue'})`); process.exitCode = 1 }).finally(() => sql.end())
