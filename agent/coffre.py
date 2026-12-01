"""Emplacement des secrets (.env, credentials.json, token.json).

Sécurité : ces fichiers donnent accès à la boîte Gmail et aux agendas de l'agence.
Ils ne doivent pas rester dans le dossier du dépôt quand celui-ci est synchronisé
dans le cloud (OneDrive, Google Drive, Dropbox...). On les range donc dans un
dossier local à la machine, dans le dossier personnel (jamais synchronisé) :

  Windows       : C:\\Users\\<nom>\\.sama-ker\\
  macOS / Linux : ~/.sama-ker/
  (ou le dossier indiqué par la variable d'environnement SAMA_KER_SECRETS)

Pas %LOCALAPPDATA% : le Python du Microsoft Store y voit une copie privée,
et ne trouverait pas les fichiers rangés là par l'explorateur.

Pour rester compatible, un fichier absent de ce dossier est encore cherché à la
racine du dépôt (ancien emplacement).
"""

import os
from pathlib import Path

from dotenv import load_dotenv

RACINE = Path(__file__).resolve().parents[1]


def _dossier_par_defaut() -> Path:
    if os.getenv("SAMA_KER_SECRETS"):
        return Path(os.environ["SAMA_KER_SECRETS"]).expanduser()
    return Path.home() / ".sama-ker"


DOSSIER_SECRETS = _dossier_par_defaut()


def charger_env() -> None:
    """Charge le .env du dossier des secrets, puis celui du dépôt (sans écraser)."""
    load_dotenv(DOSSIER_SECRETS / ".env")
    load_dotenv(RACINE / ".env")


def fichier_secret(nom: str) -> Path:
    """Chemin d'un fichier secret : dossier des secrets d'abord, puis racine du dépôt.

    Un fichier qui n'existe encore nulle part (jeton à créer) est placé dans le
    dossier des secrets s'il existe, sinon à la racine du dépôt.
    """
    chemin = Path(nom).expanduser()
    if chemin.is_absolute():
        return chemin
    for base in (DOSSIER_SECRETS, RACINE):
        if (base / chemin).exists():
            return base / chemin
    return (DOSSIER_SECRETS if DOSSIER_SECRETS.is_dir() else RACINE) / chemin


charger_env()
