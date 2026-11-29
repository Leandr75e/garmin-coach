"""
Garmin Coach - Étape 2 : le score de récupération (façon Whoop).

Idée : chaque matin, on compare TES chiffres de la nuit à TES habitudes
(ta "référence" = moyenne des 28 jours précédents). Pas de normes générales :
une VFC de 60 ms peut être excellente pour quelqu'un et basse pour toi.

Les 3 ingrédients (avec leur poids dans le score final) :
  - VFC de la nuit          50 %  -> plus haute que d'habitude = mieux récupéré
  - FC au repos             25 %  -> plus basse que d'habitude = mieux récupéré
  - Score de sommeil Garmin 25 %

Résultat : un score de 0 à 100 et une couleur
  🟢 67-100 : bien récupéré, tu peux pousser
  🟡 34-66  : moyen, entraînement modéré
  🔴 0-33   : mal récupéré, privilégie le repos

Utilisation seule :  .venv\\Scripts\\python recuperation.py
(Elle est aussi lancée automatiquement à la fin de recuperer_donnees.py.)
"""

import sqlite3
import statistics
import sys
from datetime import date, timedelta
from pathlib import Path

BASE_DE_DONNEES = Path(__file__).parent / "garmin.db"

JOURS_REFERENCE = 28   # on compare aux 28 jours précédents
JOURS_MINIMUM = 7      # il faut au moins 7 jours d'historique pour calculer
POIDS = {"vfc": 0.50, "fc": 0.25, "sommeil": 0.25}


def pourcentage(ecart):
    """Transforme un écart à l'habitude en note sur 100.
    0 écart = 50/100 ; +1 écart-type ≈ 84/100 ; -1 écart-type ≈ 16/100."""
    return 100 * statistics.NormalDist().cdf(ecart)


def ecart_normalise(valeur, historique, ecart_mini):
    """De combien la valeur s'éloigne de la moyenne, en "écarts-types"
    (l'écart-type mesure combien tes chiffres varient d'habitude)."""
    moyenne = statistics.mean(historique)
    variation = max(statistics.stdev(historique), ecart_mini)
    return (valeur - moyenne) / variation, moyenne


def couleur(score):
    if score >= 67:
        return "🟢"
    if score >= 34:
        return "🟡"
    return "🔴"


def calculer(con: sqlite3.Connection) -> None:
    con.execute(
        """
        CREATE TABLE IF NOT EXISTS recuperation (
            jour TEXT PRIMARY KEY,
            score INTEGER,
            couleur TEXT,
            vfc_ms REAL, vfc_reference_ms REAL, note_vfc INTEGER,
            fc_repos_bpm INTEGER, fc_reference_bpm REAL, note_fc INTEGER,
            note_sommeil INTEGER
        )
        """
    )

    # On rassemble les 3 chiffres de chaque jour
    lignes = con.execute(
        """
        SELECT s.jour, v.moyenne_nuit_ms, f.repos_bpm, s.score
        FROM sommeil s
        LEFT JOIN vfc v ON v.jour = s.jour
        LEFT JOIN frequence_cardiaque f ON f.jour = s.jour
        ORDER BY s.jour
        """
    ).fetchall()
    donnees = {jour: (vfc, fc, sommeil) for jour, vfc, fc, sommeil in lignes}

    for jour, (vfc, fc, sommeil) in donnees.items():
        if vfc is None or fc is None or sommeil is None:
            continue  # nuit incomplète : pas de score

        # Historique des 28 jours AVANT ce jour (le jour lui-même n'est pas inclus)
        j = date.fromisoformat(jour)
        avant = [
            donnees[d]
            for d in ((j - timedelta(days=k)).isoformat() for k in range(1, JOURS_REFERENCE + 1))
            if d in donnees
        ]
        hist_vfc = [x[0] for x in avant if x[0] is not None]
        hist_fc = [x[1] for x in avant if x[1] is not None]
        if len(hist_vfc) < JOURS_MINIMUM or len(hist_fc) < JOURS_MINIMUM:
            continue  # pas encore assez d'historique

        ecart_vfc, ref_vfc = ecart_normalise(vfc, hist_vfc, ecart_mini=3)
        ecart_fc, ref_fc = ecart_normalise(fc, hist_fc, ecart_mini=1)

        note_vfc = pourcentage(ecart_vfc)        # VFC plus haute = mieux
        note_fc = pourcentage(-ecart_fc)         # FC plus basse = mieux (d'où le "-")
        score = (
            POIDS["vfc"] * note_vfc + POIDS["fc"] * note_fc + POIDS["sommeil"] * sommeil
        )
        score = round(min(max(score, 1), 99))

        con.execute(
            "INSERT OR REPLACE INTO recuperation VALUES (?,?,?,?,?,?,?,?,?,?)",
            (jour, score, couleur(score), vfc, round(ref_vfc, 1), round(note_vfc),
             fc, round(ref_fc, 1), round(note_fc), sommeil),
        )
    con.commit()


def afficher(con: sqlite3.Connection, nb=10) -> None:
    print(f"\n=== Récupération ({nb} derniers jours) ===")
    print(f"{'Jour':<12}{'Score':>9}   {'VFC (réf.)':<16}{'FC repos (réf.)':<18}{'Sommeil':>7}")
    for jour, score, c, vfc, rvfc, fc, rfc, so in con.execute(
        """SELECT jour, score, couleur, vfc_ms, vfc_reference_ms, fc_repos_bpm,
                  fc_reference_bpm, note_sommeil
           FROM recuperation ORDER BY jour DESC LIMIT ?""",
        (nb,),
    ):
        print(f"{jour:<12}{c} {score:>4}%   {vfc:>3.0f} ({rvfc:.0f}) ms{'':<5}"
              f"{fc:>3} ({rfc:.0f}) bpm{'':<6}{so:>5}")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    con = sqlite3.connect(BASE_DE_DONNEES)
    calculer(con)
    afficher(con)
    con.close()
