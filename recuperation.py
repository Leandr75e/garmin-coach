"""
Garmin Coach - Étape 2 : le score de récupération.

Un seul score par jour, qui répond à « combien d'énergie j'ai aujourd'hui ? » :
  - 65 % ta Body Battery au réveil (l'énergie disponible vue par Garmin)
  - 35 % tes chiffres au repos (ci-dessous)
Si la Body Battery manque, il ne reste que les chiffres au repos.

Les chiffres au repos : chaque matin, on compare TES chiffres de la nuit à TES habitudes
(ta "référence" = moyenne des 28 jours précédents). Pas de normes générales :
une VFC de 60 ms peut être excellente pour quelqu'un et basse pour toi.

Leurs 4 ingrédients (avec leur poids) :
  - VFC de la nuit          45 %  -> plus haute que d'habitude = mieux récupéré
  - FC au repos             20 %  -> plus basse que d'habitude = mieux récupéré
  - Score de sommeil Garmin 20 %
  - Respiration de la nuit  15 %  -> plus haute que d'habitude = moins bien récupéré
    (si la respiration manque, les 3 autres se partagent son poids)

Résultat : un score de 0 à 100 et une couleur
  🟢 80-100 : bien récupéré, tu peux pousser
  🟡 50-79  : moyen, entraînement modéré
  🔴 0-49   : mal récupéré, privilégie le repos
(Seuils plus hauts que pour les chiffres au repos seuls (67 et 34) : une bonne nuit
remonte souvent la Body Battery vers 100, presque tous les jours seraient verts sinon.)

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
POIDS = {"vfc": 0.45, "fc": 0.20, "sommeil": 0.20, "respiration": 0.15}
POIDS_BATTERIE = 0.65  # part de la Body Battery dans le score final (le reste : les chiffres au repos)
# ⚠️ Garder les mêmes valeurs que dans web/src/lib/recup.ts
SEUILS = (80, 50)         # vert, jaune
SEUILS_REPOS = (67, 34)   # quand la Body Battery manque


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


def couleur(score, seuils=SEUILS):
    if score >= seuils[0]:
        return "🟢"
    if score >= seuils[1]:
        return "🟡"
    return "🔴"


def fusionner(repos, batterie):
    """Le score final et sa couleur, à partir du score au repos et de la Body Battery au réveil."""
    if batterie is None:
        return repos, couleur(repos, SEUILS_REPOS)
    score = round(POIDS_BATTERIE * batterie + (1 - POIDS_BATTERIE) * repos)
    score = min(max(score, 1), 99)
    return score, couleur(score)


def calculer(con: sqlite3.Connection) -> None:
    # Tout est recalculé à chaque fois : on repart d'un tableau neuf
    con.execute("DROP TABLE IF EXISTS recuperation")
    con.execute(
        """
        CREATE TABLE recuperation (
            jour TEXT PRIMARY KEY,
            score INTEGER,
            couleur TEXT,
            vfc_ms REAL, vfc_reference_ms REAL, note_vfc INTEGER,
            fc_repos_bpm INTEGER, fc_reference_bpm REAL, note_fc INTEGER,
            note_sommeil INTEGER,
            respiration REAL, respiration_reference REAL, note_respiration INTEGER,
            body_battery INTEGER,   -- au réveil
            score_repos INTEGER     -- les chiffres au repos seuls (avant la fusion)
        )
        """
    )

    # On rassemble les chiffres de chaque jour
    lignes = con.execute(
        """
        SELECT s.jour, v.moyenne_nuit_ms, f.repos_bpm, s.score, c.respiration_nuit, c.bb_reveil
        FROM sommeil s
        LEFT JOIN vfc v ON v.jour = s.jour
        LEFT JOIN frequence_cardiaque f ON f.jour = s.jour
        LEFT JOIN corps c ON c.jour = s.jour
        ORDER BY s.jour
        """
    ).fetchall()
    donnees = {jour: tuple(chiffres) for jour, *chiffres in lignes}

    for jour, (vfc, fc, sommeil, resp, batterie) in donnees.items():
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

        notes = {
            "vfc": pourcentage(ecart_vfc),       # VFC plus haute = mieux
            "fc": pourcentage(-ecart_fc),        # FC plus basse = mieux (d'où le "-")
            "sommeil": sommeil,
        }

        # Respiration : seulement si on a la mesure et assez d'historique
        hist_resp = [x[3] for x in avant if x[3] is not None]
        ref_resp = None
        if resp is not None and len(hist_resp) >= JOURS_MINIMUM:
            # Garmin arrondit la respiration à 1 près : écart mini de 1 respiration/min
            ecart_resp, ref_resp = ecart_normalise(resp, hist_resp, ecart_mini=1)
            notes["respiration"] = pourcentage(-ecart_resp)   # plus haute = moins bien

        total_poids = sum(POIDS[k] for k in notes)
        repos = sum(POIDS[k] * n for k, n in notes.items()) / total_poids
        repos = round(min(max(repos, 1), 99))
        score, c = fusionner(repos, batterie)

        con.execute(
            "INSERT OR REPLACE INTO recuperation VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
            (jour, score, c, vfc, round(ref_vfc, 1), round(notes["vfc"]),
             fc, round(ref_fc, 1), round(notes["fc"]), sommeil,
             resp, round(ref_resp, 1) if ref_resp is not None else None,
             round(notes["respiration"]) if "respiration" in notes else None,
             batterie, repos),
        )
    con.commit()


def afficher(con: sqlite3.Connection, nb=10) -> None:
    print(f"\n=== Récupération ({nb} derniers jours) ===")
    print(f"{'Jour':<12}{'Score':>9}{'Body B.':>9}{'Repos':>7}   {'VFC (réf.)':<16}{'FC repos (réf.)':<18}{'Sommeil':>7}")
    for jour, score, c, vfc, rvfc, fc, rfc, so, bb, repos in con.execute(
        """SELECT jour, score, couleur, vfc_ms, vfc_reference_ms, fc_repos_bpm,
                  fc_reference_bpm, note_sommeil, body_battery, score_repos
           FROM recuperation ORDER BY jour DESC LIMIT ?""",
        (nb,),
    ):
        print(f"{jour:<12}{c} {score:>4}%{bb if bb is not None else '-':>9}{repos:>7}   {vfc:>3.0f} ({rvfc:.0f}) ms{'':<5}"
              f"{fc:>3} ({rfc:.0f}) bpm{'':<6}{so:>5}")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    con = sqlite3.connect(BASE_DE_DONNEES)
    import corps
    corps.calculer(con)
    calculer(con)
    afficher(con)
    con.close()
