"""
Garmin Coach - Étape 3 : l'effort du jour (équivalent du "Strain" Whoop).

Idée : plus ton cœur passe de temps à battre vite, plus la journée a été
exigeante pour ton corps. On compte donc les minutes passées dans chaque
zone cardiaque, en donnant plus de poids aux zones hautes :

    zone 1 (50-60 % de ta FC max) : 1 point par minute
    zone 2 (60-70 %)              : 2 points par minute
    zone 3 (70-80 %)              : 3 points par minute
    zone 4 (80-90 %)              : 4 points par minute
    zone 5 (90-100 %)             : 5 points par minute

  - Pendant tes activités : on prend les zones calculées par Garmin (précises).
  - Le reste de la journée : on utilise la FC relevée toutes les 2 minutes
    (marche, vélo pour aller au travail, sport non enregistré...).

Les points sont ensuite convertis sur une échelle de 0 à 21, comme Whoop.
L'échelle "se tasse" vers le haut : passer de 18 à 20 demande beaucoup plus
d'effort que passer de 4 à 6.

    0-9   : effort léger
    10-13 : effort modéré
    14-17 : effort élevé
    18-21 : effort très intense

Utilisation seule :  .venv\\Scripts\\python effort.py
(Elle est aussi lancée automatiquement à la fin de recuperer_donnees.py.)
"""

import json
import math
import sqlite3
import sys
from datetime import date, datetime, timedelta
from pathlib import Path

BASE_DE_DONNEES = Path(__file__).parent / "garmin.db"

FC_MAX = None    # None = on prend la FC la plus haute vue pendant tes activités
ECHELLE = 175    # règle la conversion points -> 0-21 (plus grand = plus dur d'avoir un gros score)

# Calisthénie (enregistrée "Musculation" sur la montre) : le cœur monte peu,
# mais l'effort musculaire et tendineux est intense (planche, HSPU, OAHS...).
#  - Si tu as noté l'effort ressenti (RPE, 1 à 10) dans le QCM du lendemain :
#    points = minutes x RPE x POINTS_PAR_RPE  (méthode "session-RPE" de Foster,
#    utilisée par les préparateurs physiques). RPE 6 = 3 points/min = zone 3.
#  - Sinon : au minimum POINTS_MIN_CALISTHENIE points par minute (estimation).
POINTS_PAR_RPE = 0.5
POINTS_MIN_CALISTHENIE = 3

# Effort conseillé selon ta récupération du matin (même principe que Whoop)
CONSEIL = {"🟢": "14 à 18 (tu peux pousser)", "🟡": "10 à 14 (modéré)", "🔴": "0 à 10 (récupération)"}


def zone(bpm, fc_max):
    pourcent = bpm / fc_max
    if pourcent < 0.5:
        return 0
    return min(5, int((pourcent - 0.5) / 0.1) + 1)


def nom_activite(a):
    if (a.get("activityType") or {}).get("typeKey") == "strength_training":
        return "Calisthénie"
    return a.get("activityName") or "Activité"


def vers_21(points):
    return round(21 * (1 - math.exp(-points / ECHELLE)), 1)


def niveau(score):
    if score >= 18:
        return "très intense"
    if score >= 14:
        return "élevé"
    if score >= 10:
        return "modéré"
    return "léger"


def calculer(con: sqlite3.Connection) -> None:
    # Tout est recalculé à chaque fois : on repart d'un tableau neuf
    con.execute("DROP TABLE IF EXISTS effort")
    con.execute(
        """
        CREATE TABLE effort (
            jour TEXT PRIMARY KEY,
            score REAL,                -- de 0 à 21
            niveau TEXT,
            points_total REAL,
            points_activites REAL,
            points_reste_journee REAL,
            activites TEXT,
            mesure_jusqua TEXT         -- heure de la dernière mesure de FC (au-delà, l'app estime)
        )
        """
    )

    fc_max = FC_MAX or con.execute("SELECT MAX(fc_max) FROM activites").fetchone()[0] or 190

    # Effort ressenti noté dans le QCM : la réponse du jour J parle de la séance du jour J-1
    rpe_du_jour = {}
    try:
        for jour_qcm, rpe in con.execute("SELECT jour, rpe_hier FROM journal WHERE rpe_hier IS NOT NULL"):
            veille = (date.fromisoformat(jour_qcm) - timedelta(days=1)).isoformat()
            rpe_du_jour[veille] = rpe
    except sqlite3.OperationalError:
        pass  # pas encore de QCM sur ce PC

    # Activités rangées par jour
    activites = {}
    for jour, brut in con.execute("SELECT jour, brut FROM activites"):
        activites.setdefault(jour, []).append(json.loads(brut))

    for jour, brut in con.execute("SELECT jour, brut FROM frequence_cardiaque").fetchall():
        acts = activites.get(jour, [])

        # 1) Points pendant les activités (zones Garmin, en secondes -> minutes)
        points_act = 0
        for a in acts:
            points_cardio = sum((a.get(f"hrTimeInZone_{z}") or 0) / 60 * z for z in range(1, 6))
            if (a.get("activityType") or {}).get("typeKey") == "strength_training":
                minutes_seance = (a.get("duration") or 0) / 60
                rpe = rpe_du_jour.get(jour)
                par_minute = rpe * POINTS_PAR_RPE if rpe else POINTS_MIN_CALISTHENIE
                points_cardio = max(points_cardio, minutes_seance * par_minute)
            points_act += points_cardio

        # 2) Points pendant le reste de la journée (relevés toutes les 2 minutes)
        periodes = [
            (a["beginTimestamp"], a["beginTimestamp"] + (a.get("duration") or 0) * 1000)
            for a in acts if a.get("beginTimestamp")
        ]
        points_reste = 0
        derniere = None
        for horodatage, bpm in json.loads(brut).get("heartRateValues") or []:
            if bpm:
                derniere = horodatage
            if not bpm or any(debut <= horodatage <= fin for debut, fin in periodes):
                continue  # pas de mesure, ou déjà compté dans une activité
            points_reste += 2 * zone(bpm, fc_max)
        mesure_jusqua = datetime.fromtimestamp(derniere / 1000).strftime("%Y-%m-%d %H:%M") if derniere else None

        total = points_act + points_reste
        score = vers_21(total)
        noms = ", ".join(
            f"{nom_activite(a)} ({round((a.get('duration') or 0) / 60)} min)" for a in acts
        )
        con.execute(
            "INSERT OR REPLACE INTO effort VALUES (?,?,?,?,?,?,?,?)",
            (jour, score, niveau(score), round(total), round(points_act), round(points_reste), noms, mesure_jusqua),
        )
    con.commit()


def afficher(con: sqlite3.Connection, nb=10) -> None:
    aujourd_hui = date.today().isoformat()
    print(f"\n=== Effort du jour ({nb} derniers jours, échelle 0-21) ===")
    print(f"{'Jour':<12}{'Effort':>7}  {'Niveau':<14}Activités")
    for jour, score, niv, acts in con.execute(
        "SELECT jour, score, niveau, activites FROM effort ORDER BY jour DESC LIMIT ?", (nb,)
    ):
        if jour == aujourd_hui:
            niv = "(en cours)"
        print(f"{jour:<12}{score:>7.1f}  {niv:<14}{acts or '-'}")

    # Conseil pour aujourd'hui, d'après la récupération du matin
    try:
        ligne = con.execute(
            "SELECT score, couleur FROM recuperation WHERE jour = ?", (aujourd_hui,)
        ).fetchone()
    except sqlite3.OperationalError:
        ligne = None
    if ligne:
        print(f"\nRécupération ce matin : {ligne[1]} {ligne[0]}%  ->  effort conseillé aujourd'hui : {CONSEIL[ligne[1]]}")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    con = sqlite3.connect(BASE_DE_DONNEES)
    calculer(con)
    afficher(con, nb=14)
    con.close()
