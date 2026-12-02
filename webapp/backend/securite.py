"""Mots de passe, jetons de session et limitation des tentatives de connexion."""

import time
from collections import defaultdict, deque
from datetime import datetime, timezone

import bcrypt
import jwt

from webapp.backend import config

ALGORITHME = "HS256"
# Hash factice : on vérifie un mot de passe même quand l'adresse n'existe pas,
# pour que le temps de réponse ne révèle pas quels comptes existent.
_HASH_FACTICE = bcrypt.hashpw(b"mot-de-passe-factice", bcrypt.gensalt()).decode()


# ---------------------------------------------------------------- mots de passe
def hacher(mdp: str) -> str:
    return bcrypt.hashpw(mdp.encode("utf-8"), bcrypt.gensalt(rounds=12)).decode()


def verifier(mdp: str, hash_mdp: str | None) -> bool:
    try:
        return bcrypt.checkpw(mdp.encode("utf-8"), (hash_mdp or _HASH_FACTICE).encode()) and hash_mdp is not None
    except ValueError:
        return False


def probleme_mdp(mdp: str) -> str | None:
    """Raison pour laquelle un mot de passe est refusé, ou None s'il convient."""
    if len(mdp) < config.LONGUEUR_MIN_MDP:
        return f"au moins {config.LONGUEUR_MIN_MDP} caractères"
    if mdp.isdigit() or mdp.isalpha():
        return "mélanger des lettres et des chiffres ou symboles"
    if len(mdp.encode("utf-8")) > 72:
        return "72 octets au maximum"
    return None


# ---------------------------------------------------------------- jetons de session
def creer_jeton(ident: int, role: str, version: int = 0) -> str:
    """`ver` = version de session du compte : si elle change (déconnexion, nouveau mot de passe,
    compte désactivé), tous les jetons déjà émis deviennent invalides."""
    expire = datetime.now(timezone.utc) + config.DUREE_SESSION
    return jwt.encode({"sub": str(ident), "role": role, "ver": version, "exp": expire},
                      config.cle_secrete(), algorithm=ALGORITHME)


def lire_jeton(jeton: str) -> dict | None:
    """Contenu du jeton s'il est authentique et non expiré, sinon None."""
    try:
        return jwt.decode(jeton, config.cle_secrete(), algorithms=[ALGORITHME], options={"require": ["sub", "exp"]})
    except jwt.PyJWTError:
        return None


# ---------------------------------------------------------------- limitation des essais
_echecs: dict[str, deque] = defaultdict(deque)


def _purger(cle: str) -> deque:
    fenetre = config.FENETRE_ESSAIS.total_seconds()
    essais = _echecs[cle]
    while essais and time.monotonic() - essais[0] > fenetre:
        essais.popleft()
    return essais


def trop_d_essais(cle: str) -> bool:
    return len(_purger(cle)) >= config.ESSAIS_MAX


def noter_echec(cle: str) -> None:
    _purger(cle).append(time.monotonic())


def effacer_echecs(cle: str) -> None:
    _echecs.pop(cle, None)
