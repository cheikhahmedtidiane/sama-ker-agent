"""Tests de la connexion : python -m pytest webapp/backend/tests -q

Chaque test utilise une base et une clé temporaires (rien n'est écrit dans ~/.sama-ker).
"""

import secrets

import pytest
from fastapi.testclient import TestClient

from webapp.backend import config, db, securite
from webapp.backend.main import app

MDP = "Teranga2026!"


@pytest.fixture()
def client(tmp_path, monkeypatch):
    monkeypatch.setenv("SAMA_KER_DONNEES", str(tmp_path))
    monkeypatch.setenv("WEBAPP_SECRET", secrets.token_urlsafe(32))
    securite._echecs.clear()
    with TestClient(app) as c:
        db.creer_conseiller("aminata.fall@agence.sn", "Aminata Fall", securite.hacher(MDP), "admin")
        yield c


def se_connecter(client, email="aminata.fall@agence.sn", mdp=MDP):
    return client.post("/api/auth/connexion", data={"username": email, "password": mdp})


def test_sante_publique(client):
    assert client.get("/api/sante").json()["ok"] is True


def test_moi_refuse_sans_session(client):
    assert client.get("/api/auth/moi").status_code == 401


def test_connexion_pose_un_cookie_httponly(client):
    r = se_connecter(client)
    assert r.status_code == 200
    assert r.json()["conseiller"]["email"] == "aminata.fall@agence.sn"
    assert "hash_mdp" not in r.json()["conseiller"]
    cookie = r.headers["set-cookie"].lower()
    assert config.NOM_COOKIE in cookie and "httponly" in cookie and "samesite=strict" in cookie
    assert client.get("/api/auth/moi").json()["nom"] == "Aminata Fall"


def test_jeton_dans_l_entete(client):
    jeton = se_connecter(client).json()["access_token"]
    client.cookies.clear()
    assert client.get("/api/auth/moi", headers={"Authorization": f"Bearer {jeton}"}).status_code == 200


def test_mauvais_mot_de_passe_et_compte_inconnu_meme_message(client):
    a = se_connecter(client, mdp="mauvais-mdp-1")
    b = se_connecter(client, email="inconnu@agence.sn")
    assert a.status_code == b.status_code == 401
    assert a.json() == b.json()


def test_trop_de_tentatives_bloque(client):
    for _ in range(config.ESSAIS_MAX):
        se_connecter(client, mdp="mauvais-mdp-1")
    assert se_connecter(client).status_code == 429   # même le bon mot de passe est bloqué


def test_jeton_falsifie_refuse(client):
    faux = securite.jwt.encode({"sub": "1", "role": "admin", "exp": 9999999999}, "une-autre-cle-de-signature-de-32-octets-ou-plus", algorithm="HS256")
    assert client.get("/api/auth/moi", headers={"Authorization": f"Bearer {faux}"}).status_code == 401


def test_deconnexion(client):
    se_connecter(client)
    client.post("/api/auth/deconnexion")
    assert client.get("/api/auth/moi").status_code == 401


def test_regles_mot_de_passe():
    assert securite.probleme_mdp("court1") is not None
    assert securite.probleme_mdp("uniquementdeslettres") is not None
    assert securite.probleme_mdp(MDP) is None
