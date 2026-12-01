"""
Garmin Coach - le "coffre" : une copie privée, en ligne, de ta base garmin.db
et de ta session Garmin (jetons).

Pourquoi ? Pour que la mise à jour puisse tourner SANS ton PC (sur les serveurs
de GitHub), et que PC et serveurs partagent toujours la même base et la même session.

Le coffre est un tableau de la base Supabase, verrouillé : personne ne peut le lire
via l'API publique, même connecté. Seul l'accès "propriétaire" (le PC, GitHub) y a accès.
"""

import hashlib
from pathlib import Path

from sqlalchemy import create_engine, text

DOSSIER = Path(__file__).parent
BASE_LOCALE = DOSSIER / "garmin.db"
JETONS = Path.home() / ".garminconnect" / "garmin_tokens.json"

# nom dans le coffre -> fichier sur la machine
FICHIERS = {"garmin.db": BASE_LOCALE, "garmin_tokens.json": JETONS}


def _moteur(url: str):
    moteur = create_engine(url)
    with moteur.begin() as c:
        c.execute(text("""CREATE TABLE IF NOT EXISTS coffre (
            nom TEXT PRIMARY KEY, contenu BYTEA, empreinte TEXT, maj TIMESTAMPTZ DEFAULT now())"""))
        c.execute(text("ALTER TABLE coffre ENABLE ROW LEVEL SECURITY"))
        c.execute(text("REVOKE ALL ON coffre FROM anon, authenticated"))
    return moteur


def empreinte(contenu: bytes) -> str:
    return hashlib.sha256(contenu).hexdigest()


def recuperer(url: str) -> list[str]:
    """Remplace les fichiers locaux par ceux du coffre s'ils sont différents."""
    moteur = _moteur(url)
    recus = []
    with moteur.connect() as c:
        for nom, chemin in FICHIERS.items():
            ligne = c.execute(text("SELECT contenu, empreinte FROM coffre WHERE nom = :n"), {"n": nom}).fetchone()
            if not ligne:
                continue
            if chemin.exists() and empreinte(chemin.read_bytes()) == ligne.empreinte:
                continue
            chemin.parent.mkdir(parents=True, exist_ok=True)
            chemin.write_bytes(bytes(ligne.contenu))
            recus.append(nom)
    moteur.dispose()
    return recus


def deposer(url: str) -> list[str]:
    """Envoie les fichiers locaux dans le coffre (seulement ceux qui ont changé)."""
    moteur = _moteur(url)
    envoyes = []
    with moteur.begin() as c:
        for nom, chemin in FICHIERS.items():
            if not chemin.exists():
                continue
            contenu = chemin.read_bytes()
            e = empreinte(contenu)
            actuelle = c.execute(text("SELECT empreinte FROM coffre WHERE nom = :n"), {"n": nom}).scalar()
            if actuelle == e:
                continue
            c.execute(text("""INSERT INTO coffre (nom, contenu, empreinte, maj) VALUES (:n, :c, :e, now())
                              ON CONFLICT (nom) DO UPDATE SET contenu = excluded.contenu,
                              empreinte = excluded.empreinte, maj = now()"""), {"n": nom, "c": contenu, "e": e})
            envoyes.append(nom)
    moteur.dispose()
    return envoyes


def lire_valeur(url: str, nom: str) -> str | None:
    moteur = _moteur(url)
    with moteur.connect() as c:
        v = c.execute(text("SELECT contenu FROM coffre WHERE nom = :n"), {"n": nom}).scalar()
    moteur.dispose()
    return bytes(v).decode() if v is not None else None


def ecrire_valeur(url: str, nom: str, valeur: str) -> None:
    moteur = _moteur(url)
    with moteur.begin() as c:
        c.execute(text("""INSERT INTO coffre (nom, contenu, empreinte, maj) VALUES (:n, :c, :e, now())
                          ON CONFLICT (nom) DO UPDATE SET contenu = excluded.contenu, empreinte = excluded.empreinte, maj = now()"""),
                  {"n": nom, "c": valeur.encode(), "e": empreinte(valeur.encode())})
    moteur.dispose()
