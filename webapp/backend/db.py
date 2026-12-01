"""Base SQLite du serveur web : les comptes des conseillers.

Le catalogue des biens reste dans mcp_server/catalogue.db (lu par le serveur MCP) ;
cette base-ci ne contient que ce qui est propre à l'application web.
"""

import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone

from webapp.backend.config import chemin_base

SCHEMA = """
CREATE TABLE IF NOT EXISTS conseillers (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    email         TEXT    NOT NULL UNIQUE COLLATE NOCASE,
    nom           TEXT    NOT NULL,
    hash_mdp      TEXT    NOT NULL,
    role          TEXT    NOT NULL DEFAULT 'conseiller' CHECK (role IN ('admin', 'conseiller')),
    actif         INTEGER NOT NULL DEFAULT 1,
    cree_le       TEXT    NOT NULL,
    derniere_connexion TEXT
);
"""

COLONNES_PUBLIQUES = "id, email, nom, role, actif, cree_le, derniere_connexion"


def maintenant() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


@contextmanager
def connexion():
    cnx = sqlite3.connect(chemin_base())
    cnx.row_factory = sqlite3.Row
    try:
        yield cnx
        cnx.commit()
    finally:
        cnx.close()


def initialiser() -> None:
    with connexion() as cnx:
        cnx.executescript(SCHEMA)


def conseiller_par_email(email: str) -> dict | None:
    """Compte complet, hash du mot de passe compris (usage interne : connexion)."""
    with connexion() as cnx:
        ligne = cnx.execute("SELECT * FROM conseillers WHERE email = ?", (email.strip(),)).fetchone()
    return dict(ligne) if ligne else None


def conseiller_par_id(ident: int) -> dict | None:
    """Compte sans le hash du mot de passe (peut être renvoyé à l'interface)."""
    with connexion() as cnx:
        ligne = cnx.execute(f"SELECT {COLONNES_PUBLIQUES} FROM conseillers WHERE id = ?", (ident,)).fetchone()
    return dict(ligne) if ligne else None


def creer_conseiller(email: str, nom: str, hash_mdp: str, role: str = "conseiller") -> dict:
    with connexion() as cnx:
        curseur = cnx.execute(
            "INSERT INTO conseillers (email, nom, hash_mdp, role, cree_le) VALUES (?, ?, ?, ?, ?)",
            (email.strip().lower(), nom.strip(), hash_mdp, role, maintenant()))
        ident = curseur.lastrowid
    return conseiller_par_id(ident)


def noter_connexion(ident: int) -> None:
    with connexion() as cnx:
        cnx.execute("UPDATE conseillers SET derniere_connexion = ? WHERE id = ?", (maintenant(), ident))


def nombre_conseillers() -> int:
    with connexion() as cnx:
        return cnx.execute("SELECT COUNT(*) FROM conseillers").fetchone()[0]
