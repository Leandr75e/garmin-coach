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

import os
import sqlite3
import sys
import tomllib
from pathlib import Path
from uuid import UUID

import pandas as pd
from sqlalchemy import create_engine, inspect, text

DOSSIER = Path(__file__).parent
BASE_LOCALE = DOSSIER / "garmin.db"
SECRETS = DOSSIER / ".streamlit" / "secrets.toml"

# Les tableaux envoyés en ligne (sans la colonne "brut", trop lourde et inutile pour l'app)
TABLEAUX = ["sommeil", "vfc", "stress", "frequence_cardiaque", "activites", "recuperation", "effort", "corps", "energie", "activite_jour", "forme", "profil"]
# Les tableaux remplis depuis l'application (QCM, carnet, séances faites) : on les rapatrie
TABLEAUX_APP = ["journal", "progression", "seances", "vie_objectifs", "vie_suivi", "notif_abonnements", "deblocages"]


def adresse_en_ligne():
    # Sur les serveurs GitHub (synchro sans PC), l'adresse arrive par une variable secrète
    if os.getenv("GARMIN_COACH_DB_URL"):
        # Tolérant : accepte aussi la ligne copiée telle quelle (url = "postgresql://..."), guillemets compris
        import re
        brut = os.environ["GARMIN_COACH_DB_URL"]
        trouve = re.search(r"postgres(?:ql)?(?:\+\w+)?://[^\s\"']+", brut)
        return trouve.group(0) if trouve else brut.strip()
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


def proprietaire():
    """L'identifiant de TON compte de connexion Supabase (rangé dans secrets.toml)."""
    valeur = None
    if SECRETS.exists():
        secrets = tomllib.loads(SECRETS.read_text(encoding="utf-8"))
        valeur = secrets.get("en_ligne", {}).get("proprietaire")
    if not valeur and adresse_en_ligne():
        # Sur les serveurs GitHub : rangé dans le coffre privé
        import coffre
        valeur = coffre.lire_valeur(adresse_en_ligne(), "proprietaire")
    return str(UUID(valeur)) if valeur else None   # UUID() vérifie que c'est bien un identifiant


def securiser(c, uid: str | None) -> None:
    """Verrouille les tableaux en ligne. À appeler DANS la transaction d'envoi (c = connexion).

    - Personne d'anonyme ne peut rien lire (RLS activé, aucun droit pour "anon").
    - Seul TON compte (connecté dans l'application téléphone) peut lire les données
      de la montre, et lire/écrire le QCM et le carnet.
    Le PC, lui, utilise l'accès "propriétaire" de la base, qui n'est pas concerné.
    """
    for nom in TABLEAUX + TABLEAUX_APP:
        if not inspect(c).has_table(nom):
            continue
        ecriture = nom in TABLEAUX_APP
        c.execute(text(f"ALTER TABLE {nom} ENABLE ROW LEVEL SECURITY"))
        c.execute(text(f"REVOKE ALL ON {nom} FROM anon"))
        c.execute(text(f"DROP POLICY IF EXISTS proprietaire ON {nom}"))
        if not uid:
            c.execute(text(f"REVOKE ALL ON {nom} FROM authenticated"))
            continue  # pas encore de compte : tout reste fermé
        c.execute(text(f"GRANT {'SELECT, INSERT, UPDATE' if ecriture else 'SELECT'} ON {nom} TO authenticated"))
        condition = f"(auth.uid() = '{uid}'::uuid)"
        c.execute(text(
            f"CREATE POLICY proprietaire ON {nom} FOR {'ALL' if ecriture else 'SELECT'} TO authenticated "
            f"USING {condition}" + (f" WITH CHECK {condition}" if ecriture else "")))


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
    uid = proprietaire()

    # 1) Envoi des données de la montre et des scores, en UNE SEULE transaction :
    #    les tableaux sont recréés ET verrouillés avant que quiconque puisse les voir.
    #    Pendant l'envoi, l'app lit encore l'ancienne version : jamais de tableau vide ni ouvert.
    with en_ligne.begin() as c:
        for nom in TABLEAUX:
            colonnes = [x[1] for x in con.execute(f"PRAGMA table_info({nom})") if x[1] != "brut"]
            if not colonnes:
                continue
            df = pd.read_sql(f"SELECT {', '.join(colonnes)} FROM {nom}", con)
            df.to_sql(nom, c, if_exists="replace", index=False)
        # Tableaux remplis par l'app qui doivent exister avant qu'elle écrive dedans
        c.execute(text("CREATE TABLE IF NOT EXISTS deblocages (id TEXT PRIMARY KEY, jour TEXT)"))   # dates des badges / trophées
        # Questions ajoutées au QCM (11/12/2026) : stress et jeûne de la journée d'hier
        if inspect(c).has_table("journal"):
            for colonne in ("stress_hier", "jeune_hier"):
                c.execute(text(f"ALTER TABLE journal ADD COLUMN IF NOT EXISTS {colonne} INTEGER"))
            c.execute(text("NOTIFY pgrst, 'reload schema'"))   # l'app voit les nouvelles colonnes tout de suite
        securiser(c, uid)
    print(f"\nEn ligne : {len(TABLEAUX)} tableaux envoyés et verrouillés en une seule transaction ✓")

    en_ligne.dispose()

    # 2) Rapatriement de ce que tu as rempli dans l'application
    rapatrier(con)


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    con = sqlite3.connect(BASE_LOCALE)
    synchroniser(con)
    con.close()
