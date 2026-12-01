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


# ---------------------------------------------------------------- Google et agent simulés
EMAIL = {"message_id": "m1", "thread_id": "t1", "expediteur": "Awa Ndiaye <awa.ndiaye@exemple.sn>",
         "objet": "Visite F3 Mermoz", "rfc_message_id": "<r1@exemple.sn>",
         "corps": "Bonjour, je cherche un F3 à Mermoz à moins de 400 000 F. Visite jeudi après-midi ?"}
PAUSE_ENVOI = {"action": "envoyer_brouillon", "arguments": {"draft_id": "d1", "message_id": "m1"}}


class FauxAgent:
    """Remplace moteur.executer : renvoie les résultats prévus, dans l'ordre, et note les appels."""

    def __init__(self, *resultats):
        self.resultats, self.appels = list(resultats), []

    def __call__(self, d, decision):
        self.appels.append((d["message_id"], decision))
        return self.resultats.pop(0)


@pytest.fixture()
def google(monkeypatch):
    from webapp.backend import moteur
    monkeypatch.setattr(moteur, "soumettre", lambda fonction, *args: fonction(*args))   # pas de file : direct
    monkeypatch.setattr(moteur.gmail, "lire_demandes_non_traitees",
                        lambda n=10: {"ok": True, "nb_demandes": 1, "demandes": [dict(EMAIL)]})
    monkeypatch.setattr(moteur.gmail, "apercu_brouillon", lambda draft_id: {
        "ok": True, "a": EMAIL["expediteur"], "objet": "Re: Visite F3 Mermoz", "corps": "Bonjour Awa, ..."})
    monkeypatch.setattr(moteur.cal, "lister_visites", lambda debut, fin=None, client_email=None: {
        "ok": True, "nb_visites": 1, "visites": [{
            "event_id": "skabc123", "conseiller": "Moussa", "debut": "2026-12-03T16:00:00+00:00",
            "fin": "2026-12-03T16:45:00+00:00", "libelle": "jeudi 3 décembre à 16 h", "titre": "Visite SK-001",
            "adresse": "Rue MZ-12, Mermoz", "id_bien": "SK-001", "client_nom": "Awa Ndiaye",
            "client_email": "awa.ndiaye@exemple.sn"}]})
    return moteur
