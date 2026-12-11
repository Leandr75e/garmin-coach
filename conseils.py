"""
Garmin Coach - les règles de conseils.

Chaque règle regarde tes chiffres (montre) et tes réponses au QCM du jour,
et ajoute un conseil si elle s'applique. Tout est écrit en clair ici :
tu peux modifier, ajouter ou supprimer une règle.

Ce sont des conseils de coach, pas un avis médical.
"""

# Les niveaux d'alerte, du plus important au moins important
STOP, ATTENTION, INFO, OK = "🛑", "⚠️", "💡", "✅"

EFFORT_CONSEILLE = {"🟢": (14, 18), "🟡": (10, 14), "🔴": (0, 10)}
ARTICULATIONS_CALI = {"poignets", "coudes", "épaules"}


def rapport_charge(charge):
    """charge : points d'effort des derniers jours (le plus récent en dernier, sans aujourd'hui).
    Renvoie (moyenne des 7 derniers jours) / (moyenne des 28 derniers jours), ou None."""
    charge = [c for c in charge[-28:] if c is not None]
    if len(charge) < 21:
        return None  # pas encore assez d'historique
    chronique = sum(charge) / len(charge)
    aigue = sum(charge[-7:]) / len(charge[-7:])
    return aigue / chronique if chronique else None


def generer_conseils(recup, qcm, historique):
    """
    recup      : dict du jour {score, couleur, vfc_ms, vfc_reference_ms, ...} ou None
    qcm        : dict des réponses du jour, ou None si pas encore rempli
    historique : dict avec des listes des derniers jours (le plus récent en dernier) :
                 'vfc', 'vfc_ref', 'rpe', 'douleurs', 'sommeil_min',
                 'charge' (points d'effort par jour), et 'spo2_min' (un nombre ou None)
    Renvoie (effort_min, effort_max, liste de (niveau, texte)).
    """
    conseils = []
    couleur = recup["couleur"] if recup else "🟡"
    effort_min, effort_max = EFFORT_CONSEILLE[couleur]

    def plafonner(maxi):
        nonlocal effort_min, effort_max
        effort_max = min(effort_max, maxi)
        effort_min = min(effort_min, max(0, effort_max - 4))

    # --- Base : la récupération du matin
    if recup is None:
        conseils.append((INFO, "Pas encore de score de récupération pour aujourd'hui (la montre n'a peut-être pas synchronisé)."))
    elif couleur == "🟢":
        conseils.append((OK, f"Récupération {recup['score']} % : ton corps est prêt. Bonne journée pour une séance exigeante (planche, OAHS, volume)."))
    elif couleur == "🟡":
        conseils.append((INFO, f"Récupération {recup['score']} % : séance technique ou volume modéré, garde de la marge."))
    else:
        conseils.append((ATTENTION, f"Récupération {recup['score']} % : privilégie repos, mobilité ou une séance très légère."))

    q = qcm or {}

    # --- Maladie : prioritaire sur tout le reste
    if q.get("malade"):
        plafonner(4)
        conseils.append((STOP, "Tu te sens malade : repos complet. S'entraîner malade retarde la guérison et peut être risqué pour le cœur (surtout avec de la fièvre)."))

    # --- Soirée, alcool, nuit blanche
    verres = q.get("alcool_verres") or 0
    if q.get("nuit_blanche"):
        plafonner(8)
        conseils.append((STOP, "Nuit blanche : pas d'effort intense aujourd'hui. Coordination et force sont en baisse, le risque de blessure augmente (chutes en handstand notamment)."))
    if verres >= 3:
        plafonner(10)
        conseils.append((ATTENTION, f"{verres} verres hier : l'alcool fait chuter la VFC pendant 1 à 3 jours chez beaucoup de gens. Hydrate-toi et reste sur du léger."))
    elif verres > 0:
        conseils.append((INFO, "Un peu d'alcool hier : surveille ta VFC des prochains jours, l'outil apprendra ton profil."))
    if q.get("boisson_energisante") and (verres > 0 or q.get("nuit_blanche")):
        conseils.append((ATTENTION, "Alcool + boisson énergisante : un mélange qui fatigue le cœur et masque la fatigue. Évite tout effort intense tant que tu ne te sens pas parfaitement bien."))

    # --- Jeûne en cours ce matin (heures depuis le dernier repas), puis jeûne de la journée d'hier
    jeune = q.get("jeune_heures") or 0
    if jeune >= 16:
        plafonner(13)
        conseils.append((ATTENTION, f"En jeûne depuis {jeune} h : pas d'effort long ou intense à jeun. Mange au moins 2 h avant une grosse séance."))
    elif (q.get("jeune_hier") or 0) >= 16:
        conseils.append((INFO, f"{q.get('jeune_hier')} h de jeûne hier : recharge bien (protéines et glucides) avant de forcer aujourd'hui."))

    # --- Stress de la journée d'hier (1 à 5)
    stress = q.get("stress_hier") or 0
    if stress >= 5:
        plafonner(13)
        conseils.append((ATTENTION, "Journée de stress énorme hier : ton corps l'encaisse comme une grosse séance. Garde de la marge aujourd'hui, et soigne ta nuit."))
    elif stress >= 4:
        conseils.append((INFO, "Grosse journée de stress hier : si la séance ne vient pas, allège sans culpabiliser. 10 min de marche ou de respiration aident à redescendre."))

    # --- Douleurs (très important en calisthénie)
    douleurs = set(q.get("douleurs") or [])
    intensite = q.get("douleur_intensite") or 0
    if douleurs and intensite > 0:
        zones = ", ".join(sorted(douleurs))
        if intensite >= 7:
            plafonner(8)
            conseils.append((STOP, f"Douleur forte ({intensite}/10 : {zones}) : ne charge pas cette zone aujourd'hui. Si ça dure plus de quelques jours, consulte un médecin ou un kiné."))
        elif intensite >= 4:
            cali = douleurs & ARTICULATIONS_CALI
            if cali:
                conseils.append((ATTENTION, f"Gêne aux {', '.join(sorted(cali))} ({intensite}/10) : pas de planche ni de handstand en charge maximale. Fais de la mobilité et du travail léger."))
            else:
                conseils.append((ATTENTION, f"Gêne ({zones}, {intensite}/10) : adapte ta séance pour ménager cette zone."))
        # Douleur qui revient plusieurs jours de suite
        for zone in douleurs:
            jours = sum(1 for d in historique.get("douleurs", [])[-4:] if zone in (d or []))
            if jours >= 3:
                conseils.append((STOP, f"Douleur aux {zone} signalée {jours + 1} jours de suite : ce n'est plus de la simple courbature. Allège nettement et consulte si ça ne passe pas."))

    # --- Énergie et moral
    energie = q.get("energie")
    if energie is not None and energie <= 2 and couleur == "🟢":
        conseils.append((INFO, "La montre dit « vert » mais tu te sens à plat : écoute ton ressenti, commence la séance et arrête-toi si ça ne vient pas."))
    if q.get("moral") is not None and q["moral"] <= 2:
        conseils.append((INFO, "Moral bas ce matin : une séance courte et agréable peut aider, mais ne te force pas sur les records."))

    # --- Charge des derniers jours (effort ressenti des séances)
    rpe = [r for r in historique.get("rpe", [])[-3:] if r]
    if len(rpe) >= 2 and all(r >= 8 for r in rpe[-2:]):
        plafonner(12)
        conseils.append((ATTENTION, "Deux séances très dures d'affilée (effort ressenti ≥ 8/10) : place une séance légère ou technique aujourd'hui."))

    # --- VFC sous ton habitude plusieurs jours de suite = fatigue accumulée
    vfc, ref = historique.get("vfc", []), historique.get("vfc_ref", [])
    sous = 0
    for v, r in zip(reversed(vfc), reversed(ref)):
        if v is None or r is None or v >= r:
            break
        sous += 1
    if sous >= 5:
        conseils.append((ATTENTION, f"Ta VFC est sous ton habitude depuis {sous} jours : fatigue accumulée. Une semaine plus légère t'aiderait à repartir."))

    # --- Charge d'entraînement : 7 derniers jours comparés aux 4 dernières semaines
    #     (rapport "charge aiguë / charge chronique"). Monter trop vite = risque de blessure,
    #     surtout pour les tendons (poignets, coudes) qui s'adaptent plus lentement que les muscles.
    ratio = rapport_charge(historique.get("charge", []))
    if ratio is not None:
        if ratio >= 1.5:
            plafonner(12)
            conseils.append((ATTENTION, f"Charge de la semaine {ratio:.1f}× plus élevée que ta moyenne du mois : tu montes trop vite. Allège quelques jours, tes tendons ont besoin de suivre."))
        elif ratio >= 1.3:
            conseils.append((INFO, f"Charge de la semaine en hausse ({ratio:.1f}× ta moyenne du mois) : ok ponctuellement, mais pas plusieurs semaines de suite."))
        elif ratio <= 0.6:
            conseils.append((INFO, f"Semaine bien plus légère que d'habitude ({ratio:.1f}×) : parfait pour récupérer, reprends ensuite progressivement."))

    # --- Respiration de la nuit au-dessus de l'habitude (souvent le 1er signe d'une maladie)
    if recup and recup.get("respiration") is not None and recup.get("respiration_reference") is not None:
        hausse = recup["respiration"] - recup["respiration_reference"]
        if hausse >= 1.5:
            conseils.append((ATTENTION, f"Respiration de la nuit plus rapide que d'habitude (+{hausse:.1f}/min) : possible début de maladie ou grosse fatigue. Surveille comment tu te sens et reste léger."))

    # --- Oxygène bas pendant la nuit
    spo2 = historique.get("spo2_min")
    if spo2 is not None and spo2 < 85:
        conseils.append((INFO, f"Ton oxygène est descendu à {spo2:.0f} % cette nuit. Si ça se répète souvent, parles-en à un médecin (ronflements, apnées...)."))

    # --- Sommeil court
    sommeil = historique.get("sommeil_min", [])
    if sommeil and sommeil[-1] is not None and sommeil[-1] < 6 * 60:
        plafonner(12)
        conseils.append((ATTENTION, f"Nuit courte ({sommeil[-1] // 60}h{sommeil[-1] % 60:02d}) : séance raccourcie, et une sieste de 20 min si possible."))

    if qcm is None:
        conseils.append((INFO, "Remplis le QCM du jour pour des conseils plus précis."))

    ordre = {STOP: 0, ATTENTION: 1, INFO: 2, OK: 3}
    conseils.sort(key=lambda c: ordre[c[0]])
    return effort_min, effort_max, conseils
