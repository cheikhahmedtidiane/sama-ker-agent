"""Validation enrichie : contexte de l'agent (biens, créneaux) et brouillon corrigé par le conseiller."""

import json

from langchain_core.messages import AIMessage, HumanMessage, ToolMessage

from agent.validation import avec_validation
from webapp.backend import db, moteur
from webapp.backend.tests.conftest import PAUSE_ENVOI, FauxAgent, se_connecter

CONTEXTE = {"biens": [{"id": "SK-001", "type": "appartement", "quartier": "Mermoz", "loyer": 350000, "pieces": 3,
                       "adresse": "Rue MZ-12, Mermoz", "disponible": True, "meuble": False}],
            "creneaux": [{"debut": "2026-12-03T15:00:00+00:00", "libelle": "jeudi 3 décembre à 15 h"}]}
PAUSE_WA = {"action": "repondre_whatsapp", "arguments": {"texte": "Bonjour, voici SK-001."}}
FINI = {"etat": "fini", "pause": None, "trace": [], "final": "Envoyé."}


def test_contexte_ne_garde_que_ce_que_les_outils_ont_renvoye():
    biens = {"ok": True, "biens": [{"id": "SK-001"}, {"id": "SK-003"}, {"id": "SK-004"}]}
    messages = [
        HumanMessage("Je cherche un F3 à Mermoz"),
        AIMessage("", tool_calls=[{"name": "rechercher_biens", "args": {}, "id": "a"}]),
        ToolMessage([{"type": "text", "text": json.dumps(biens)}], tool_call_id="a", name="rechercher_biens"),   # format MCP
        AIMessage("", tool_calls=[{"name": "lister_creneaux_libres", "args": {}, "id": "b"}]),
        ToolMessage(json.dumps({"ok": True, "creneaux": [{"debut": "2026-12-03T15:00", "libelle": "jeudi à 15 h"}]}),
                    tool_call_id="b", name="lister_creneaux_libres"),
        AIMessage("", tool_calls=[{"name": "creer_brouillon", "args": {"corps": "Nous proposons SK-001 et SK-003."}, "id": "c"}]),
    ]
    c = moteur.contexte_de(messages)
    assert [b["id"] for b in c["biens"]] == ["SK-001", "SK-003"]          # seulement ceux que la réponse cite
    assert c["creneaux"] == [{"debut": "2026-12-03T15:00", "libelle": "jeudi à 15 h"}]


def test_seul_le_texte_whatsapp_est_modifiable():
    recu = {}

    def repondre_whatsapp(texte: str, numero: str = "fixé-par-le-code"):
        recu.update(texte=texte, numero=numero)

    outil = avec_validation(repondre_whatsapp, demander=lambda a, args: {
        "ok": True, "modifications": {"texte": "Texte corrigé", "numero": "221700000000"}})
    outil(texte="Texte de l'agent")
    assert recu == {"texte": "Texte corrigé", "numero": "fixé-par-le-code"}       # le numéro n'a pas bougé


def test_detail_montre_les_biens_a_jour(client, google, monkeypatch):
    monkeypatch.setattr(google, "executer", FauxAgent({"etat": "pause", "pause": PAUSE_WA, "trace": [], "final": None,
                                                       "contexte": CONTEXTE}))
    se_connecter(client)
    client.post("/api/demandes/relever")
    client.patch("/api/biens/SK-001", json={"disponible": False})               # loué entre-temps
    client.post("/api/demandes/m1/traiter")
    d = client.get("/api/demandes/m1").json()
    assert d["contexte"]["biens"][0]["id"] == "SK-001" and d["contexte"]["biens"][0]["disponible"] is False
    assert d["contexte"]["creneaux"][0]["libelle"] == "jeudi 3 décembre à 15 h"
    assert d["action"]["modifiable"] is True and d["action"]["modifie"] is False


def test_correction_whatsapp_reprise_a_la_validation(client, google, monkeypatch):
    agent = FauxAgent({"etat": "pause", "pause": PAUSE_WA, "trace": [], "final": None, "contexte": CONTEXTE}, FINI)
    monkeypatch.setattr(google, "executer", agent)
    se_connecter(client)
    client.post("/api/demandes/relever")
    client.post("/api/demandes/m1/traiter")
    assert client.put("/api/demandes/m1/brouillon", json={"corps": "  Bonjour Awa, SK-001 est libre jeudi.  "}).status_code == 200
    d = client.get("/api/demandes/m1").json()
    assert d["action"]["modifie"] is True and d["action"]["brouillon"]["corps"] == "Bonjour Awa, SK-001 est libre jeudi."
    client.post("/api/demandes/m1/decision", json={"ok": True})
    assert agent.appels[-1][1] == {"ok": True, "commentaire": "", "modifications": {"texte": "Bonjour Awa, SK-001 est libre jeudi."}}
    with db.connexion() as cnx:
        assert "modifier_brouillon" in [r[0] for r in cnx.execute("SELECT action FROM journal")]


def test_correction_email_passe_par_gmail(client, google, monkeypatch):
    modifies = []
    monkeypatch.setattr(google.gmail, "modifier_brouillon", lambda draft_id, corps: modifies.append((draft_id, corps)) or {"ok": True})
    agent = FauxAgent({"etat": "pause", "pause": PAUSE_ENVOI, "trace": [], "final": None}, FINI)
    monkeypatch.setattr(google, "executer", agent)
    se_connecter(client)
    client.post("/api/demandes/relever")
    client.post("/api/demandes/m1/traiter")
    client.put("/api/demandes/m1/brouillon", json={"corps": "Nouveau texte"})
    assert modifies == [("d1", "Nouveau texte")]
    client.post("/api/demandes/m1/decision", json={"ok": True})
    assert "modifications" not in agent.appels[-1][1]                        # l'email corrigé est déjà dans Gmail


def test_correction_impossible_hors_pause(client, google):
    se_connecter(client)
    client.post("/api/demandes/relever")
    assert client.put("/api/demandes/m1/brouillon", json={"corps": "x"}).status_code == 409
