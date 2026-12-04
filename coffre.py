"""
Garmin Coach - le "coffre" : une copie privée, en ligne, de ta base garmin.db
et de ta session Garmin (jetons).

Pourquoi ? Pour que la mise à jour puisse tourner SANS ton PC (sur les serveurs
de GitHub), et que PC et serveurs partagent toujours la même base et la même session.

Le coffre est un tableau de la base Supabase, verrouillé : personne ne peut le lire
via l'API publique, même connecté. Seul l'accès "propriétaire" (le PC, GitHub) y a accès.

La base est rangée COMPRESSÉE (gzip, ~6 à 8 fois plus petite : les données brutes de
fréquence cardiaque sont du texte très répétitif). L'empreinte gardée est celle du fichier
non compressé : on ne télécharge / n'envoie que si le contenu a vraiment changé.
"""

import gzip
import hashlib
from pathlib import Path

from sqlalchemy import create_engine, text

DOSSIER = Path(__file__).parent
BASE_LOCALE = DOSSIER / "garmin.db"
JETONS = Path.home() / ".garminconnect" / "garmin_tokens.json"

# nom dans le coffre -> (fichier sur la machine, compressé ?)
FICHIERS = {"garmin.db.gz": (BASE_LOCALE, True), "garmin_tokens.json": (JETONS, False)}
ANCIENS_NOMS = {"garmin.db.gz": "garmin.db"}   # avant la compression : encore lisible si besoin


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
        for nom, (chemin, compresse) in FICHIERS.items():
            lire = lambda n: c.execute(text("SELECT contenu, empreinte FROM coffre WHERE nom = :n"), {"n": n}).fetchone()
            # On compare d'abord les empreintes (sans télécharger le contenu)
            emp = c.execute(text("SELECT empreinte FROM coffre WHERE nom = :n"), {"n": nom}).scalar()
            nom_lu, est_compresse = nom, compresse
            if emp is None and nom in ANCIENS_NOMS:
                nom_lu, est_compresse = ANCIENS_NOMS[nom], False
                emp = c.execute(text("SELECT empreinte FROM coffre WHERE nom = :n"), {"n": nom_lu}).scalar()
            if emp is None:
                continue
            if chemin.exists() and empreinte(chemin.read_bytes()) == emp:
                continue
            ligne = lire(nom_lu)
            contenu = bytes(ligne.contenu)
            if est_compresse:
                contenu = gzip.decompress(contenu)
            if empreinte(contenu) != emp:
                raise ValueError(f"{nom_lu} abîmé dans le coffre (empreinte différente)")
            chemin.parent.mkdir(parents=True, exist_ok=True)
            temporaire = chemin.with_suffix(chemin.suffix + ".tmp")
            temporaire.write_bytes(contenu)
            temporaire.replace(chemin)               # remplacement d'un coup : jamais de fichier à moitié écrit
            recus.append(nom_lu)
    moteur.dispose()
    return recus


def deposer(url: str) -> list[str]:
    """Envoie les fichiers locaux dans le coffre (seulement ceux qui ont changé)."""
    moteur = _moteur(url)
    envoyes = []
    with moteur.begin() as c:
        for nom, (chemin, compresse) in FICHIERS.items():
            if not chemin.exists():
                continue
            brut = chemin.read_bytes()
            e = empreinte(brut)
            actuelle = c.execute(text("SELECT empreinte FROM coffre WHERE nom = :n"), {"n": nom}).scalar()
            if actuelle != e:
                contenu = gzip.compress(brut, compresslevel=6) if compresse else brut
                c.execute(text("""INSERT INTO coffre (nom, contenu, empreinte, maj) VALUES (:n, :c, :e, now())
                                  ON CONFLICT (nom) DO UPDATE SET contenu = excluded.contenu,
                                  empreinte = excluded.empreinte, maj = now()"""), {"n": nom, "c": contenu, "e": e})
                envoyes.append(f"{nom} ({len(contenu) / 1e6:.1f} Mo)" if compresse else nom)
            # L'ancienne copie non compressée ne sert plus : on libère la place
            if nom in ANCIENS_NOMS:
                c.execute(text("DELETE FROM coffre WHERE nom = :n"), {"n": ANCIENS_NOMS[nom]})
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
