"""Tests : révocation des sessions, mot de passe, gestion de l'équipe, journal."""

from webapp.backend import db
from webapp.backend.tests.conftest import ADMIN, CONSEILLER, MDP, se_connecter

NOUVEAU_MDP = "Dakar-Plateau-42"


def entete(jeton):
    return {"Authorization": f"Bearer {jeton}"}


def test_deconnexion_revoque_le_jeton_copie(client):
    jeton = se_connecter(client).json()["access_token"]
    client.post("/api/auth/deconnexion")
    client.cookies.clear()
    assert client.get("/api/auth/moi", headers=entete(jeton)).status_code == 401   # copie volée inutilisable


def test_changement_de_mot_de_passe(client):
    ancien = se_connecter(client).json()["access_token"]
    assert client.post("/api/auth/mot-de-passe", json={"actuel": "faux-mdp-123", "nouveau": NOUVEAU_MDP}).status_code == 400
    assert client.post("/api/auth/mot-de-passe", json={"actuel": MDP, "nouveau": "court"}).status_code == 400
    r = client.post("/api/auth/mot-de-passe", json={"actuel": MDP, "nouveau": NOUVEAU_MDP})
    assert r.status_code == 200
    assert client.get("/api/auth/moi").status_code == 200                           # nouvelle session ici
    client.cookies.clear()
    assert client.get("/api/auth/moi", headers=entete(ancien)).status_code == 401    # anciennes fermées
    assert se_connecter(client, mdp=MDP).status_code == 401
    assert se_connecter(client, mdp=NOUVEAU_MDP).status_code == 200


def test_equipe_reservee_aux_admins(client):
    se_connecter(client, email=CONSEILLER)
    assert client.get("/api/equipe").status_code == 403
    assert client.get("/api/journal").status_code == 403


def test_creation_de_compte(client):
    se_connecter(client)
    nouveau = {"email": "fatou.sarr@agence.sn", "nom": "Fatou Sarr", "mot_de_passe": NOUVEAU_MDP}
    r = client.post("/api/equipe", json=nouveau)
    assert r.status_code == 201 and r.json()["role"] == "conseiller" and "hash_mdp" not in r.json()
    assert client.post("/api/equipe", json=nouveau).status_code == 409
    assert client.post("/api/equipe", json={**nouveau, "email": "pas-une-adresse"}).status_code == 422
    assert client.post("/api/equipe", json={**nouveau, "email": "b@agence.sn", "mot_de_passe": "123"}).status_code == 400
    assert len(client.get("/api/equipe").json()) == 3


def test_desactivation_ferme_les_sessions(client):
    jeton = se_connecter(client, email=CONSEILLER).json()["access_token"]
    client.cookies.clear()
    se_connecter(client)
    ident = next(c["id"] for c in client.get("/api/equipe").json() if c["email"] == CONSEILLER)
    assert client.patch(f"/api/equipe/{ident}", json={"actif": False}).json()["actif"] is False
    client.cookies.clear()
    assert client.get("/api/auth/moi", headers=entete(jeton)).status_code == 401
    assert se_connecter(client, email=CONSEILLER).status_code == 401


def test_garde_fous_administrateur(client):
    se_connecter(client)
    moi = client.get("/api/auth/moi").json()["id"]
    assert client.patch(f"/api/equipe/{moi}", json={"actif": False}).status_code == 400
    assert client.patch(f"/api/equipe/{moi}", json={"role": "conseiller"}).status_code == 400


def test_reinitialisation_et_journal(client):
    se_connecter(client)
    ident = next(c["id"] for c in client.get("/api/equipe").json() if c["email"] == CONSEILLER)
    assert client.post(f"/api/equipe/{ident}/mot-de-passe", json={"mot_de_passe": NOUVEAU_MDP}).status_code == 204
    actions = [e["action"] for e in client.get("/api/journal").json()]
    assert "reinitialiser_mot_de_passe" in actions
    assert client.get("/api/journal").json()[0]["conseiller"] == "Aminata Fall"


def test_ancienne_base_migree(tmp_path, monkeypatch):
    """Une base créée avant l'étape 7 (sans version_session) est complétée au démarrage."""
    import sqlite3
    monkeypatch.setenv("SAMA_KER_DONNEES", str(tmp_path))
    cnx = sqlite3.connect(tmp_path / "webapp.db")
    cnx.execute("CREATE TABLE conseillers (id INTEGER PRIMARY KEY AUTOINCREMENT, email TEXT NOT NULL UNIQUE "
                "COLLATE NOCASE, nom TEXT NOT NULL, hash_mdp TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'conseiller', "
                "actif INTEGER NOT NULL DEFAULT 1, cree_le TEXT NOT NULL, derniere_connexion TEXT)")
    cnx.execute("INSERT INTO conseillers (email, nom, hash_mdp, role, cree_le) VALUES (?, 'A', 'x', 'admin', 'hier')", (ADMIN,))
    cnx.commit()
    cnx.close()
    db.initialiser()
    assert db.conseiller_par_email(ADMIN)["version_session"] == 0
