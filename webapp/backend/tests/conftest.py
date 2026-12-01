"""Fixtures communes : base des comptes, clé et catalogue temporaires (rien n'est écrit dans ~/.sama-ker)."""

import secrets
import sys
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from webapp.backend import db, securite
from webapp.backend.main import app

RACINE = Path(__file__).resolve().parents[3]
sys.path.insert(0, str(RACINE / "mcp_server"))
import create_db  # noqa: E402

MDP = "Teranga2026!"
ADMIN = "aminata.fall@agence.sn"
CONSEILLER = "moussa.diop@agence.sn"


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("SAMA_KER_DONNEES", str(tmp_path))
    monkeypatch.setenv("WEBAPP_SECRET", secrets.token_urlsafe(32))
    catalogue = tmp_path / "catalogue.db"
    monkeypatch.setattr(create_db, "DB_PATH", catalogue)
    create_db.main()
    monkeypatch.setenv("SAMA_KER_CATALOGUE", str(catalogue))
    securite._echecs.clear()
    with TestClient(app) as c:
        db.creer_conseiller(ADMIN, "Aminata Fall", securite.hacher(MDP), "admin")
        db.creer_conseiller(CONSEILLER, "Moussa Diop", securite.hacher(MDP), "conseiller")
        yield c


def se_connecter(client, email=ADMIN, mdp=MDP):
    return client.post("/api/auth/connexion", data={"username": email, "password": mdp})
