"""Tests des demandes, de l'agenda et du tableau de bord (Google et agent simulés)."""

from webapp.backend import db
from webapp.backend.tests.conftest import PAUSE_ENVOI, FauxAgent, se_connecter

FINI = {"etat": "fini", "pause": None, "trace": [{"outil": "envoyer_brouillon", "issue": "ok"}], "final": "Réponse envoyée."}
PAUSE = {"etat": "pause", "pause": PAUSE_ENVOI, "trace": [{"outil": "rechercher_biens", "issue": "ok"},
                                                          {"outil": "envoyer_brouillon", "issue": "en_attente"}],
         "final": None}


def relever(client):
    se_connecter(client)
    return client.post("/api/demandes/relever").json()


def test_releve_sans_doublon_et_sans_adresse(client, google):
    assert relever(client) == {"lues": 1, "nouvelles": 1}
    assert client.post("/api/demandes/relever").json()["nouvelles"] == 0
    liste = client.get("/api/demandes").json()
    assert len(liste) == 1 and liste[0]["client"] == "Awa Ndiaye" and liste[0]["etat"] == "nouveau"
    assert "awa.ndiaye@" not in client.get("/api/demandes/m1").text      # jamais l'adresse à l'écran


def test_traitement_pause_puis_validation(client, google, monkeypatch):
    agent = FauxAgent(PAUSE, FINI)
    monkeypatch.setattr(google, "executer", agent)
    relever(client)
    assert client.post("/api/demandes/m1/traiter").status_code == 202
    d = client.get("/api/demandes/m1").json()
    assert d["etat"] == "pause" and d["action"]["action"] == "envoyer_brouillon"
    assert d["action"]["brouillon"]["destinataire"] == "Awa Ndiaye"
    assert "draft_id" not in d["action"]["details"]
    assert client.post("/api/demandes/m1/decision", json={"ok": True}).status_code == 202
    assert client.get("/api/demandes/m1").json()["etat"] == "fini"
    assert agent.appels == [("m1", None), ("m1", {"ok": True, "commentaire": ""})]
    with db.connexion() as cnx:
        assert cnx.execute("SELECT action, decision FROM journal").fetchall()[0][:] == ("envoyer_brouillon", "validee")


def test_refus_transmet_le_motif(client, google, monkeypatch):
    agent = FauxAgent(PAUSE, {**FINI, "final": "D'accord, je m'arrête."})
    monkeypatch.setattr(google, "executer", agent)
    relever(client)
    client.post("/api/demandes/m1/traiter")
    client.post("/api/demandes/m1/decision", json={"ok": False, "commentaire": "ton à revoir"})
    assert agent.appels[-1] == ("m1", {"ok": False, "commentaire": "ton à revoir"})


def test_decision_impossible_hors_pause(client, google, monkeypatch):
    monkeypatch.setattr(google, "executer", FauxAgent(FINI))
    relever(client)
    assert client.post("/api/demandes/m1/decision", json={"ok": True}).status_code == 409   # rien à valider
    client.post("/api/demandes/m1/traiter")
    assert client.post("/api/demandes/m1/traiter").status_code == 409                        # déjà traitée


def test_erreur_puis_relance(client, google, monkeypatch):
    erreur = {"etat": "erreur", "pause": None, "trace": [], "final": "quota"}
    agent = FauxAgent(erreur, FINI)
    monkeypatch.setattr(google, "executer", agent)
    relever(client)
    client.post("/api/demandes/m1/traiter")
    assert client.get("/api/demandes/m1").json()["etat"] == "erreur"
    assert client.post("/api/demandes/m1/traiter").status_code == 202
    assert client.get("/api/demandes/m1").json()["etat"] == "fini"


def test_demande_coupee_par_un_arret(client, google):
    from webapp.backend import demandes
    relever(client)
    with db.connexion() as cnx:
        cnx.execute("UPDATE demandes SET etat = 'en_cours'")
    assert demandes.reprendre_apres_arret() == 1
    assert client.get("/api/demandes/m1").json()["etat"] == "erreur"


def test_demandes_exigent_une_session(client, google):
    assert client.get("/api/demandes").status_code == 401
    assert client.post("/api/demandes/relever").status_code == 401


def test_agenda_sans_adresse_client(client, google):
    se_connecter(client)
    visites = client.get("/api/agenda/visites").json()
    assert visites[0]["client"] == "Awa Ndiaye" and "client_email" not in visites[0]
    assert client.delete("/api/agenda/visites/x;drop").status_code == 422   # identifiant refusé


def test_tableau_de_bord(client, google, monkeypatch):
    monkeypatch.setattr(google, "executer", FauxAgent(PAUSE))
    relever(client)
    client.post("/api/demandes/m1/traiter")
    s = client.get("/api/statistiques").json()
    assert s["demandes_total"] == 1 and s["a_valider"] == 1 and s["recues_aujourdhui"] == 1
    assert s["biens_total"] == 30 and s["biens_disponibles"] == 27
    assert s["visites_7_jours"] == 1 and len(s["activite_7_jours"]) == 7
