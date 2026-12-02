"""Base SQLite du serveur web : comptes des conseillers, demandes suivies, journal.

Le catalogue des biens reste dans mcp_server/catalogue.db (lu par le serveur MCP) et
la conversation de l'agent dans memoire.db (checkpointer LangGraph) ; cette base-ci ne
contient que ce qui est propre à l'application web.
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

-- Une ligne par email client relevé. L'état suit le graphe de l'agent :
-- nouveau -> en_cours -> pause (validation) -> en_cours -> fini | transmis | erreur
CREATE TABLE IF NOT EXISTS demandes (
    message_id     TEXT PRIMARY KEY,
    thread_id      TEXT NOT NULL,
    expediteur     TEXT,
    objet          TEXT,
    rfc_message_id TEXT,
    corps          TEXT,
    canal          TEXT NOT NULL DEFAULT 'email',
    etat           TEXT NOT NULL DEFAULT 'nouveau'
                   CHECK (etat IN ('nouveau', 'en_cours', 'pause', 'fini', 'transmis', 'erreur')),
    pause          TEXT,      -- JSON : action proposée par l'agent, en attente de décision
    trace          TEXT,      -- JSON : étapes de l'agent
    final          TEXT,      -- dernier message de l'agent ou explication de l'erreur
    recue_le       TEXT NOT NULL,
    maj_le         TEXT NOT NULL,
    traitee_par    INTEGER REFERENCES conseillers(id)
);
CREATE INDEX IF NOT EXISTS demandes_etat ON demandes(etat);

-- Identifiants des messages WhatsApp déjà reçus : Meta peut renvoyer deux fois le même.
CREATE TABLE IF NOT EXISTS messages_whatsapp (
    id      TEXT PRIMARY KEY,
    recu_le TEXT NOT NULL
);

-- Qui a décidé quoi, et quand : chaque validation, refus ou action manuelle.
CREATE TABLE IF NOT EXISTS journal (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    le            TEXT    NOT NULL,
    conseiller_id INTEGER REFERENCES conseillers(id),
    action        TEXT    NOT NULL,
    cible         TEXT,
    decision      TEXT    NOT NULL CHECK (decision IN ('validee', 'refusee', 'faite')),
    commentaire   TEXT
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


def journaliser(conseiller_id: int, action: str, cible: str | None, decision: str, commentaire: str = "") -> None:
    with connexion() as cnx:
        cnx.execute("INSERT INTO journal (le, conseiller_id, action, cible, decision, commentaire) "
                    "VALUES (?, ?, ?, ?, ?, ?)", (maintenant(), conseiller_id, action, cible, decision, commentaire))
