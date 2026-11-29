"""
Garmin Coach - les autres signaux de la nuit : respiration, SpO2, Body Battery.

Pas besoin de redemander quoi que ce soit à Garmin : ces chiffres sont déjà
inclus dans les données de sommeil enregistrées (colonne "brut" du tableau sommeil).
On les range simplement dans un tableau à part, plus facile à lire :

  - respiration_nuit : respirations par minute pendant le sommeil. Si elle monte
                       nettement au-dessus de ton habitude, c'est souvent le
                       premier signe d'une maladie qui arrive (ou d'une grosse fatigue).
  - spo2_nuit / spo2_min : oxygène dans le sang pendant la nuit (en %).
  - bb_reveil        : ta Body Battery au réveil (0-100).
  - bb_recharge      : combien la nuit a rechargé ta Body Battery.
  - stress_nuit      : stress moyen pendant le sommeil (plus bas = mieux).
"""

import json
import sqlite3


def calculer(con: sqlite3.Connection) -> None:
    con.execute(
        """
        CREATE TABLE IF NOT EXISTS corps (
            jour TEXT PRIMARY KEY,
            respiration_nuit REAL,
            respiration_min REAL,
            respiration_max REAL,
            spo2_nuit REAL,
            spo2_min REAL,
            bb_reveil INTEGER,
            bb_recharge INTEGER,
            stress_nuit REAL
        )
        """
    )
    for jour, brut in con.execute("SELECT jour, brut FROM sommeil").fetchall():
        s = json.loads(brut or "{}")
        d = s.get("dailySleepDTO") or {}
        bb = [x.get("value") for x in s.get("sleepBodyBattery") or [] if x.get("value") is not None]
        con.execute(
            "INSERT OR REPLACE INTO corps VALUES (?,?,?,?,?,?,?,?,?)",
            (
                jour,
                d.get("averageRespirationValue"),
                d.get("lowestRespirationValue"),
                d.get("highestRespirationValue"),
                d.get("averageSpO2Value"),
                d.get("lowestSpO2Value"),
                bb[-1] if bb else None,
                s.get("bodyBatteryChange"),
                d.get("avgSleepStress"),
            ),
        )
    con.commit()
