"""
Garmin Coach - Étape 1 : récupérer les données de la montre.

Ce script :
  1. se connecte à Garmin Connect (mot de passe demandé la 1re fois seulement),
  2. récupère sommeil, VFC (HRV), stress et fréquence cardiaque,
  3. les enregistre dans une base de données locale : garmin.db

Utilisation (dans un terminal ouvert dans ce dossier) :
    .venv\\Scripts\\python recuperer_donnees.py        -> les 7 derniers jours
    .venv\\Scripts\\python recuperer_donnees.py 30     -> les 30 derniers jours
    .venv\\Scripts\\pythonw recuperer_donnees.py 3 --auto
        -> mode automatique (utilisé par la tâche planifiée) : aucune fenêtre,
           aucune question, tout est écrit dans journal.txt
"""

import getpass
import json
import os
import sqlite3
import sys
import time
from datetime import date, timedelta
from pathlib import Path

from garminconnect import (
    Garmin,
    GarminConnectAuthenticationError,
    GarminConnectConnectionError,
    GarminConnectTooManyRequestsError,
)

# --- Réglages -----------------------------------------------------------------
DOSSIER = Path(__file__).parent
BASE_DE_DONNEES = DOSSIER / "garmin.db"
# Les "jetons" de connexion sont rangés dans ton dossier utilisateur
# (C:\Users\<toi>\.garminconnect), PAS dans le projet. Ils évitent de retaper
# le mot de passe à chaque fois. Le mot de passe lui-même n'est jamais enregistré.
JETONS = Path.home() / ".garminconnect"
DERNIERE_MAJ = DOSSIER / ".derniere_maj"   # sa date = dernière mise à jour réussie


CAUSE = ""   # raison technique d'un échec de connexion (pour le diagnostic)


def propre(e: BaseException) -> str:
    """Message d'erreur sans rien de sensible : adresses, identifiants et textes entre guillemets masqués."""
    import re
    texte = str(e).splitlines()[0] if str(e) else ""
    texte = re.sub(r"\S+://\S+", "<adresse>", texte)
    texte = re.sub(r"[\"'][^\"']*[\"']", "<…>", texte)
    texte = re.sub(r"[\w.-]+@[\w.-]+", "<…>", texte)
    texte = re.sub(r"\d{1,3}(\.\d{1,3}){3}", "<ip>", texte)
    return f"{type(e).__name__}: {texte[:140]}"


# --- 1. Connexion -------------------------------------------------------------
def se_connecter(auto: bool = False) -> Garmin:
    # Essai 1 : réutiliser une connexion déjà enregistrée
    if (JETONS / "garmin_tokens.json").exists():
        try:
            client = Garmin()
            client.login(str(JETONS))
            print("Connecté grâce à la session enregistrée.")
            return client
        except Exception as e:
            print("Session expirée, il faut se reconnecter.")
            # Un blocage de Garmin (429/403) n'est PAS une session expirée : on le signale tel quel
            if any(code in str(e) for code in ("429", "403", "Too Many")):
                raise GarminConnectConnectionError(f"{type(e).__name__} 429/403") from e
            global CAUSE
            CAUSE = propre(e)

    # En mode automatique, personne n'est là pour taper le mot de passe
    if auto:
        raise GarminConnectAuthenticationError(
            "Session expirée : relance le script à la main une fois pour te reconnecter."
        )

    # Essai 2 : demander e-mail + mot de passe
    print("\n=== Connexion à Garmin Connect ===")
    email = input("Ton e-mail Garmin : ").strip()
    mot_de_passe = getpass.getpass("Ton mot de passe (rien ne s'affiche, c'est normal) : ")

    client = Garmin(
        email=email,
        password=mot_de_passe,
        prompt_mfa=lambda: input("Code de vérification reçu par e-mail/SMS : ").strip(),
    )
    client.login(str(JETONS))
    print("Connexion réussie ! Session enregistrée pour les prochaines fois.")
    return client


# --- 2. Base de données -------------------------------------------------------
def preparer_base(con: sqlite3.Connection) -> None:
    """Crée les tableaux (une ligne = un jour). `brut` garde toutes les données
    reçues de Garmin, au cas où on en aurait besoin plus tard."""
    con.executescript(
        """
        CREATE TABLE IF NOT EXISTS sommeil (
            jour TEXT PRIMARY KEY,
            score INTEGER,
            duree_totale_min INTEGER,
            profond_min INTEGER,
            leger_min INTEGER,
            paradoxal_min INTEGER,
            eveille_min INTEGER,
            coucher TEXT,
            lever TEXT,
            brut TEXT
        );
        CREATE TABLE IF NOT EXISTS vfc (
            jour TEXT PRIMARY KEY,
            moyenne_nuit_ms REAL,
            moyenne_7j_ms REAL,
            pic_5min_ms REAL,
            statut TEXT,
            zone_basse_ms REAL,
            zone_haute_ms REAL,
            brut TEXT
        );
        CREATE TABLE IF NOT EXISTS stress (
            jour TEXT PRIMARY KEY,
            moyen INTEGER,
            max INTEGER,
            brut TEXT
        );
        CREATE TABLE IF NOT EXISTS frequence_cardiaque (
            jour TEXT PRIMARY KEY,
            repos_bpm INTEGER,
            min_bpm INTEGER,
            max_bpm INTEGER,
            repos_moyenne_7j_bpm INTEGER,
            brut TEXT
        );
        CREATE TABLE IF NOT EXISTS activites (
            id INTEGER PRIMARY KEY,      -- numéro unique Garmin de l'activité
            jour TEXT,
            debut TEXT,
            type TEXT,                   -- running, strength_training, soccer...
            nom TEXT,
            duree_min REAL,
            distance_km REAL,
            fc_moy INTEGER,
            fc_max INTEGER,
            calories INTEGER,
            effet_aerobie REAL,          -- "Training Effect" de 0 à 5
            effet_anaerobie REAL,
            charge REAL,                 -- charge d'entraînement Garmin
            zone1_min REAL, zone2_min REAL, zone3_min REAL, zone4_min REAL, zone5_min REAL,
            series INTEGER,              -- musculation
            repetitions INTEGER,
            body_battery_diff INTEGER,   -- énergie dépensée selon Garmin
            brut TEXT
        );
        CREATE TABLE IF NOT EXISTS forme (
            jour TEXT PRIMARY KEY,
            vo2max REAL,                 -- VO2max estimé par Garmin (mesuré après une course en extérieur)
            brut TEXT
        );
        CREATE TABLE IF NOT EXISTS profil (
            cle TEXT PRIMARY KEY,        -- sexe, annee_naissance (pour se comparer à sa tranche d'âge)
            valeur TEXT
        );
        CREATE TABLE IF NOT EXISTS activite_jour (
            jour TEXT PRIMARY KEY,
            pas INTEGER,
            distance_km REAL,
            minutes_moderees INTEGER,    -- minutes d'intensité modérée (marche rapide...)
            minutes_intenses INTEGER,
            calories_actives INTEGER,
            brut TEXT
        );
        CREATE TABLE IF NOT EXISTS energie (
            jour TEXT PRIMARY KEY,
            bb_actuel INTEGER,           -- dernière Body Battery connue
            bb_heure TEXT,               -- son heure (AAAA-MM-JJ HH:MM)
            bb_charge INTEGER,           -- rechargé dans la journée
            bb_drain INTEGER,            -- dépensé dans la journée
            brut TEXT
        );
        """
    )


def enregistrer_activites(client: Garmin, con: sqlite3.Connection, debut: str, fin: str) -> int:
    activites = client.get_activities_by_date(debut, fin) or []
    for a in activites:
        distance = a.get("distance")
        con.execute(
            "INSERT OR REPLACE INTO activites VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (
                a.get("activityId"),
                (a.get("startTimeLocal") or "")[:10],
                a.get("startTimeLocal"),
                (a.get("activityType") or {}).get("typeKey"),
                a.get("activityName"),
                round(a["duration"] / 60, 1) if a.get("duration") else None,
                round(distance / 1000, 2) if distance else None,
                a.get("averageHR"),
                a.get("maxHR"),
                a.get("calories"),
                a.get("aerobicTrainingEffect"),
                a.get("anaerobicTrainingEffect"),
                a.get("activityTrainingLoad"),
                *[
                    round(a[f"hrTimeInZone_{z}"] / 60, 1) if a.get(f"hrTimeInZone_{z}") else None
                    for z in range(1, 6)
                ],
                a.get("totalSets"),
                a.get("totalReps"),
                a.get("differenceBodyBattery"),
                json.dumps(a),
            ),
        )
    con.commit()
    return len(activites)


def minutes(secondes):
    return round(secondes / 60) if secondes is not None else None


def heure_locale(timestamp_ms):
    """Garmin donne l'heure en millisecondes -> on la convertit en texte lisible."""
    if timestamp_ms is None:
        return None
    from datetime import datetime, timezone
    return datetime.fromtimestamp(timestamp_ms / 1000, tz=timezone.utc).strftime("%Y-%m-%d %H:%M")


def enregistrer_jour(client: Garmin, con: sqlite3.Connection, jour: str) -> None:
    # Sommeil
    s = client.get_sleep_data(jour) or {}
    d = s.get("dailySleepDTO") or {}
    if d.get("sleepTimeSeconds"):
        con.execute(
            "INSERT OR REPLACE INTO sommeil VALUES (?,?,?,?,?,?,?,?,?,?)",
            (
                jour,
                ((d.get("sleepScores") or {}).get("overall") or {}).get("value"),
                minutes(d.get("sleepTimeSeconds")),
                minutes(d.get("deepSleepSeconds")),
                minutes(d.get("lightSleepSeconds")),
                minutes(d.get("remSleepSeconds")),
                minutes(d.get("awakeSleepSeconds")),
                heure_locale(d.get("sleepStartTimestampLocal")),
                heure_locale(d.get("sleepEndTimestampLocal")),
                json.dumps(s),
            ),
        )

    # VFC (variabilité de la fréquence cardiaque = HRV)
    h = client.get_hrv_data(jour) or {}
    r = h.get("hrvSummary") or {}
    if r:
        base = r.get("baseline") or {}
        con.execute(
            "INSERT OR REPLACE INTO vfc VALUES (?,?,?,?,?,?,?,?)",
            (
                jour,
                r.get("lastNightAvg"),
                r.get("weeklyAvg"),
                r.get("lastNight5MinHigh"),
                r.get("status"),
                base.get("balancedLow"),
                base.get("balancedUpper"),
                json.dumps(h),
            ),
        )

    # Stress
    st = client.get_stress_data(jour) or {}
    if st.get("avgStressLevel") is not None:
        con.execute(
            "INSERT OR REPLACE INTO stress VALUES (?,?,?,?)",
            (jour, st.get("avgStressLevel"), st.get("maxStressLevel"), json.dumps(st)),
        )

    # Body Battery de la journée (la dernière valeur sert de point de départ à l'estimation en direct de l'app)
    try:
        bb = (client.get_body_battery(jour, jour) or [{}])[0]
        valeurs = [v for v in bb.get("bodyBatteryValuesArray") or [] if v and v[1] is not None]
        if valeurs:
            from datetime import datetime
            ts, niveau = valeurs[-1][0], valeurs[-1][1]
            con.execute(
                "INSERT OR REPLACE INTO energie VALUES (?,?,?,?,?,?)",
                (jour, niveau, datetime.fromtimestamp(ts / 1000).strftime("%Y-%m-%d %H:%M"),
                 bb.get("charged"), bb.get("drained"), json.dumps(bb)),
            )
    except Exception as e:
        print(f"  Body Battery {jour} ✗ ({type(e).__name__})")

    # VO2max du jour (Garmin ne le met à jour qu'après une course en extérieur : souvent vide)
    enregistrer_vo2max(client, con, jour)

    # Pas et minutes actives de la journée (servent à valider des missions toutes seules)
    try:
        st = client.get_stats(jour) or {}
        if st.get("totalSteps") is not None:
            con.execute(
                "INSERT OR REPLACE INTO activite_jour VALUES (?,?,?,?,?,?,?)",
                (jour, st.get("totalSteps"),
                 round(st["totalDistanceMeters"] / 1000, 2) if st.get("totalDistanceMeters") else None,
                 st.get("moderateIntensityMinutes"), st.get("vigorousIntensityMinutes"),
                 st.get("activeKilocalories"), json.dumps(st)),
            )
    except Exception as e:
        print(f"  Pas {jour} ✗ ({type(e).__name__})")

    # Fréquence cardiaque
    fc = client.get_heart_rates(jour) or {}
    if fc.get("restingHeartRate") or fc.get("maxHeartRate"):
        con.execute(
            "INSERT OR REPLACE INTO frequence_cardiaque VALUES (?,?,?,?,?,?)",
            (
                jour,
                fc.get("restingHeartRate"),
                fc.get("minHeartRate"),
                fc.get("maxHeartRate"),
                fc.get("lastSevenDaysAvgRestingHeartRate"),
                json.dumps(fc),
            ),
        )
    con.commit()


def enregistrer_vo2max(client: Garmin, con: sqlite3.Connection, jour: str) -> None:
    try:
        m = client.get_max_metrics(jour) or []
        g = ((m[0] if isinstance(m, list) and m else m) or {}).get("generic") or {}
        if g.get("vo2MaxPreciseValue") or g.get("vo2MaxValue"):
            con.execute("INSERT OR REPLACE INTO forme VALUES (?,?,?)",
                        (jour, g.get("vo2MaxPreciseValue") or g.get("vo2MaxValue"), json.dumps(g)))
    except Exception as e:
        print(f"  VO2max {jour} ✗ ({type(e).__name__})")


def enregistrer_profil(client: Garmin, con: sqlite3.Connection) -> None:
    """Sexe et année de naissance (pas la date complète) : pour te comparer aux gens de ton âge."""
    try:
        u = (client.get_user_profile() or {}).get("userData") or {}
        sexe = {"MALE": "homme", "FEMALE": "femme"}.get(str(u.get("gender") or "").upper())
        annee = str(u.get("birthDate") or "")[:4]
        for cle, valeur in (("sexe", sexe), ("annee_naissance", annee if annee.isdigit() else None)):
            if valeur:
                con.execute("INSERT OR REPLACE INTO profil VALUES (?,?)", (cle, valeur))
        con.commit()
    except Exception as e:
        print(f"  Profil ✗ ({type(e).__name__})")


def nuit_deja_recue() -> bool:
    """La nuit de cette nuit (sommeil daté d'aujourd'hui) est-elle déjà dans la base ?"""
    if not BASE_DE_DONNEES.exists():
        return False
    con = sqlite3.connect(BASE_DE_DONNEES)
    try:
        return con.execute("SELECT 1 FROM sommeil WHERE jour = ?", (date.today().isoformat(),)).fetchone() is not None
    except sqlite3.OperationalError:
        return False
    finally:
        con.close()


# --- 3. Programme principal ---------------------------------------------------
def main() -> None:
    # Mode automatique (tâche planifiée Windows) : "--auto" dans la commande.
    # Tout ce qui s'affiche normalement est alors écrit dans journal.txt.
    # "--cloud" : sur les serveurs GitHub (synchro sans PC). Les journaux GitHub sont PUBLICS :
    # on n'y écrit que des messages neutres, jamais tes données de santé.
    cloud = "--cloud" in sys.argv
    force = "--force" in sys.argv          # demandé depuis le bouton de l'app : on ne fait pas attendre
    auto = "--auto" in sys.argv or cloud
    vraie_sortie = sys.__stdout__
    if cloud:
        sys.stdout = sys.stderr = open(os.devnull, "w", encoding="utf-8")
    elif auto:
        journal = open(DOSSIER / "journal.txt", "a", encoding="utf-8")
        sys.stdout = sys.stderr = journal
        from datetime import datetime
        print(f"\n===== Mise à jour automatique du {datetime.now():%Y-%m-%d %H:%M} =====")
    else:
        sys.stdout.reconfigure(encoding="utf-8")  # pour bien afficher les accents sous Windows

    def annonce(message: str, erreur: bool = False) -> None:
        """Message affiché aussi dans le journal public de GitHub (jamais de données de santé)."""
        print(message)
        if cloud:
            # "::notice::" / "::error::" = annotation GitHub (visible dans le résumé de l'exécution)
            print(f"::{'error' if erreur else 'notice'}::{message}", file=vraie_sortie, flush=True)
            if erreur:
                sys.exit(1)

    import envoyer_en_ligne
    import coffre
    url = envoyer_en_ligne.adresse_en_ligne()

    # Pour ne pas solliciter Garmin sans arrêt :
    #   - la nuit de cette nuit est déjà là  -> au plus une mise à jour toutes les 4 heures
    #   - elle manque (montre pas encore synchronisée) -> on réessaie toutes les 25 minutes
    # On vérifie AVANT de télécharger la base : si rien à faire, on s'arrête sans rien télécharger.
    if auto and not force:
        derniere, nuit_ok = None, False
        if url:
            try:
                derniere = float(coffre.lire_valeur(url, "derniere_maj") or 0) or None
                nuit_ok = coffre.lire_valeur(url, "nuit_recue") == date.today().isoformat()
            except Exception:
                derniere = None
        if derniere is None and DERNIERE_MAJ.exists():
            derniere, nuit_ok = DERNIERE_MAJ.stat().st_mtime, nuit_deja_recue()
        attente = 4 * 3600 if nuit_ok else 25 * 60
        if derniere and time.time() - derniere < attente:
            annonce(f"Déjà à jour (prochain essai dans moins de {attente // 60} min).")
            return

    # Le coffre en ligne : la même base et la même session Garmin pour le PC et GitHub
    if url:
        try:
            recus = coffre.recuperer(url)
            if recus:
                print(f"Coffre : {', '.join(recus)} récupéré(s) ✓")
        except Exception as e:
            annonce(f"Coffre inaccessible ({propre(e)}).", erreur=True)
            url = None
    if cloud and not BASE_DE_DONNEES.exists():
        annonce("Le coffre est vide : lance d'abord une mise à jour depuis le PC.", erreur=True)

    nombres = [a for a in sys.argv[1:] if a.isdigit()]
    nb_jours = int(nombres[0]) if nombres else 7

    try:
        client = se_connecter(auto)
    except GarminConnectAuthenticationError:
        if auto:
            annonce("Session Garmin refusée : lance « Mettre à jour Garmin Coach » sur le PC pour te reconnecter."
                    + (f" [détail : {CAUSE}]" if CAUSE else ""), erreur=True)
        else:
            print("\nE-mail ou mot de passe incorrect. Relance le script pour réessayer.")
        return
    except GarminConnectTooManyRequestsError:
        annonce("Garmin bloque temporairement (trop d'essais). Nouvel essai plus tard.", erreur=True)
        return
    except GarminConnectConnectionError as e:
        if "429" in str(e) or "403" in str(e):
            annonce("Garmin bloque temporairement les connexions depuis ce réseau"
                    " (ce n'est PAS ton mot de passe). Nouvel essai plus tard.", erreur=True)
        else:
            annonce(f"Problème de connexion à Garmin ({propre(e)}).", erreur=True)
        return

    con = sqlite3.connect(BASE_DE_DONNEES)
    preparer_base(con)

    print(f"\nRécupération des {nb_jours} derniers jours...")
    for i in range(nb_jours):
        jour = (date.today() - timedelta(days=i)).isoformat()
        try:
            enregistrer_jour(client, con, jour)
            print(f"  {jour} ✓")
        except Exception as e:
            print(f"  {jour} ✗ ({e})")
        time.sleep(0.5)  # petite pause pour ne pas surcharger Garmin

    # Profil (sexe, année de naissance) et, la première fois, l'historique du VO2max sur 30 jours
    enregistrer_profil(client, con)
    if con.execute("SELECT COUNT(*) FROM forme").fetchone()[0] == 0:
        for k in range(nb_jours, 31):
            enregistrer_vo2max(client, con, (date.today() - timedelta(days=k)).isoformat())
            time.sleep(0.3)
        con.commit()

    # Activités / entraînements (une seule demande pour toute la période)
    try:
        debut = (date.today() - timedelta(days=nb_jours - 1)).isoformat()
        n = enregistrer_activites(client, con, debut, date.today().isoformat())
        print(f"  Activités : {n} enregistrée(s) ✓")
    except Exception as e:
        print(f"  Activités ✗ ({e})")

    # Petit résumé de ce qui est dans la base
    print("\n=== Résumé (5 derniers jours) ===")
    lignes = con.execute(
        """
        SELECT s.jour, s.score, s.duree_totale_min, v.moyenne_nuit_ms,
               st.moyen, f.repos_bpm
        FROM sommeil s
        LEFT JOIN vfc v ON v.jour = s.jour
        LEFT JOIN stress st ON st.jour = s.jour
        LEFT JOIN frequence_cardiaque f ON f.jour = s.jour
        ORDER BY s.jour DESC LIMIT 5
        """
    ).fetchall()
    print(f"{'Jour':<12}{'Sommeil':>9}{'Durée':>8}{'VFC':>6}{'Stress':>8}{'FC repos':>10}")
    for jour, score, duree, vfc, stress, repos in lignes:
        duree_txt = f"{duree // 60}h{duree % 60:02d}" if duree else "-"
        print(f"{jour:<12}{score or '-':>9}{duree_txt:>8}{vfc or '-':>6}{stress or '-':>8}{repos or '-':>10}")

    # Tes réponses au QCM (en ligne) servent au calcul de l'effort : on les récupère d'abord
    try:
        import envoyer_en_ligne
        envoyer_en_ligne.rapatrier(con)
    except Exception as e:
        print(f"\nRapatriement du QCM ✗ ({e})")

    # Respiration, SpO2 et Body Battery (déjà inclus dans les données de sommeil)
    import corps
    corps.calculer(con)

    # Étape 2 : mise à jour du score de récupération
    import recuperation
    recuperation.calculer(con)
    recuperation.afficher(con, nb=5)

    # Étape 3 : mise à jour de l'effort du jour
    import effort
    effort.calculer(con)
    effort.afficher(con, nb=5)

    # Étape 4 : mise à jour du tableau de bord (tableau_de_bord.html)
    import tableau_de_bord
    print(f"\nTableau de bord mis à jour : {tableau_de_bord.generer(con)}")

    # Étape 5 : envoi vers la base en ligne (pour l'application sur téléphone)
    try:
        import envoyer_en_ligne
        envoyer_en_ligne.synchroniser(con)
    except Exception as e:
        print(f"\nEn ligne ✗ ({e})")
    DERNIERE_MAJ.touch()
    con.close()
    print(f"\nDonnées enregistrées dans : {BASE_DE_DONNEES}")

    # Étape 6 : on range la base et la session Garmin (peut-être rafraîchie) dans le coffre
    if url:
        try:
            coffre.ecrire_valeur(url, "derniere_maj", str(time.time()))
            coffre.ecrire_valeur(url, "nuit_recue", date.today().isoformat() if nuit_deja_recue() else "")
            envoyes = coffre.deposer(url)
            print(f"Coffre : {', '.join(envoyes) or 'rien de nouveau'} ✓")
        except Exception as e:
            annonce(f"Coffre : envoi impossible ({propre(e)}).", erreur=True)
    annonce("Synchro terminée ✓ " + ("(nuit reçue)" if nuit_deja_recue() else "(nuit pas encore disponible chez Garmin)"))


if __name__ == "__main__":
    try:
        main()
    except SystemExit:
        raise
    except Exception as e:
        if "--cloud" in sys.argv:
            # Sur GitHub, les erreurs sont masquées : on affiche juste la cause, nettoyée
            print(f"::error::Erreur inattendue ({propre(e)})", file=sys.__stdout__, flush=True)
            sys.exit(1)
        raise
