"""
Garmin Coach - synchronisation avec la base en ligne (Supabase).

  - ENVOIE les données de la montre et les scores (garmin.db -> en ligne)
    pour que l'application sur ton téléphone les affiche.
  - RAPATRIE tes réponses au QCM (en ligne -> garmin.db) pour les garder aussi sur le PC.

L'adresse de la base en ligne se met dans .streamlit/secrets.toml :
    [en_ligne]
    url = "postgresql://..."
Tant qu'elle n'y est pas, ce script ne fait rien.

Lancé automatiquement à la fin de recuperer_donnees.py.
Utilisation seule :  .venv\\Scripts\\python envoyer_en_ligne.py
"""

import sqlite3
import sys
import tomllib
from pathlib import Path

import pandas as pd
from sqlalchemy import create_engine, inspect, text

DOSSIER = Path(__file__).parent
BASE_LOCALE = DOSSIER / "garmin.db"
SECRETS = DOSSIER / ".streamlit" / "secrets.toml"

# Les tableaux envoyés en ligne (sans la colonne "brut", trop lourde et inutile pour l'app)
TABLEAUX = ["sommeil", "vfc", "stress", "frequence_cardiaque", "activites", "recuperation", "effort", "corps"]
# Les tableaux remplis depuis l'application (QCM, carnet de progression) : on les rapatrie
TABLEAUX_APP = ["journal", "progression"]


def adresse_en_ligne():
    if not SECRETS.exists():
        return None
    secrets = tomllib.loads(SECRETS.read_text(encoding="utf-8"))
    url = secrets.get("en_ligne", {}).get("url", "")
    if not url:
        # Sinon : l'adresse de l'application, si c'est déjà la base en ligne
        url = secrets.get("connections", {}).get("garmin", {}).get("url", "")
        if not url.startswith("postgres"):
            url = ""
    return url.strip() or None


def rapatrier(con: sqlite3.Connection) -> None:
    """Copie sur le PC ce que tu as rempli dans l'application (QCM, carnet)."""
    url = adresse_en_ligne()
    if not url:
        return
    en_ligne = create_engine(url)
    for nom in TABLEAUX_APP:
        if inspect(en_ligne).has_table(nom):
            df = pd.read_sql(f"SELECT * FROM {nom}", en_ligne)
            df.to_sql(nom, con, if_exists="replace", index=False)
            print(f"En ligne : {len(df)} ligne(s) de « {nom} » rapatriée(s) ✓")
    en_ligne.dispose()


def synchroniser(con: sqlite3.Connection) -> None:
    url = adresse_en_ligne()
    if not url:
        print("\nEn ligne : pas encore configuré (rien envoyé).")
        return

    en_ligne = create_engine(url)

    # 1) Envoi des données de la montre et des scores
    for nom in TABLEAUX:
        colonnes = [c[1] for c in con.execute(f"PRAGMA table_info({nom})") if c[1] != "brut"]
        df = pd.read_sql(f"SELECT {', '.join(colonnes)} FROM {nom}", con)
        df.to_sql(nom, en_ligne, if_exists="replace", index=False)

    # Verrouillage : personne ne peut lire ces tableaux via l'API publique de Supabase.
    # (L'application et ce script passent par l'accès "propriétaire", qui n'est pas concerné.)
    with en_ligne.begin() as c:
        for nom in TABLEAUX + [n for n in TABLEAUX_APP if inspect(en_ligne).has_table(n)]:
            c.execute(text(f"ALTER TABLE {nom} ENABLE ROW LEVEL SECURITY"))
    print(f"\nEn ligne : {len(TABLEAUX)} tableaux envoyés et verrouillés ✓")

    en_ligne.dispose()

    # 2) Rapatriement de ce que tu as rempli dans l'application
    rapatrier(con)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    con = sqlite3.connect(BASE_LOCALE)
    synchroniser(con)
    con.close()
