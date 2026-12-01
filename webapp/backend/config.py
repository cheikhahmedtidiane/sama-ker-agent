"""Configuration du serveur web.

Les données du serveur (comptes des conseillers, clé de signature des sessions) sont
rangées avec les secrets de l'agent, hors du dépôt et hors du dossier synchronisé :
~/.sama-ker/ (voir agent/coffre.py), ou le dossier indiqué par SAMA_KER_DONNEES.
Les valeurs sont lues à chaque appel : les tests peuvent changer de dossier.
"""

import os
import secrets
from datetime import timedelta
from pathlib import Path

from agent.coffre import DOSSIER_SECRETS, charger_env

charger_env()

DUREE_SESSION = timedelta(hours=8)          # une journée de travail
NOM_COOKIE = "sk_session"
LONGUEUR_MIN_MDP = 10
ESSAIS_MAX = 5                              # échecs de connexion tolérés...
FENETRE_ESSAIS = timedelta(minutes=15)      # ... sur cette durée, par adresse
ORIGINES_AUTORISEES = ["http://localhost:5173", "http://127.0.0.1:5173"]   # interface React (Vite)


def dossier_donnees() -> Path:
    dossier = Path(os.getenv("SAMA_KER_DONNEES") or DOSSIER_SECRETS).expanduser()
    dossier.mkdir(parents=True, exist_ok=True)
    return dossier


def chemin_base() -> Path:
    return dossier_donnees() / "webapp.db"


def cle_secrete() -> str:
    """Clé qui signe les jetons de session : variable WEBAPP_SECRET, sinon un fichier créé au besoin."""
    if cle := os.getenv("WEBAPP_SECRET"):
        return cle
    fichier = dossier_donnees() / "webapp_cle.txt"
    if not fichier.exists():
        fichier.write_text(secrets.token_urlsafe(48), encoding="utf-8")
    return fichier.read_text(encoding="utf-8").strip()
