"""Tests du canal WhatsApp (aucun appel réel à Meta)."""

import hashlib
import hmac
import json

import pytest

from webapp.backend import db, moteur, whatsapp
from webapp.backend.tests.conftest import se_connecter

SECRET = "secret-de-test-application"
NUMERO = "221771234567"


@pytest.fixture()
def wa(monkeypatch):
    for nom, valeur in {"WHATSAPP_TOKEN": "jeton-test", "WHATSAPP_PHONE_NUMBER_ID": "123456",
                        "WHATSAPP_VERIFY_TOKEN": "verif-test", "WHATSAPP_APP_SECRET": SECRET}.items():
        monkeypatch.setenv(nom, valeur)


def charge(texte, wamid="wamid.1", numero=NUMERO, nom="Awa Ndiaye"):
    return {"object": "whatsapp_business_account", "entry": [{"changes": [{"value": {
        "contacts": [{"wa_id": numero, "profile": {"name": nom}}],
        "messages": [{"from": numero, "id": wamid, "type": "text", "text": {"body": texte}}]}}]}]}


def poster(client, donnees, secret=SECRET):
    corps = json.dumps(donnees).encode()
    signature = "sha256=" + hmac.new(secret.encode(), corps, hashlib.sha256).hexdigest()
    return client.post("/api/whatsapp/webhook", content=corps,
                       headers={"Content-Type": "application/json", "X-Hub-Signature-256": signature})


def test_verification_du_webhook(client, wa):
    ok = client.get("/api/whatsapp/webhook", params={"hub.mode": "subscribe", "hub.verify_token": "verif-test",
                                                     "hub.challenge": "1158201444"})
    assert ok.status_code == 200 and ok.text == "1158201444"
    assert client.get("/api/whatsapp/webhook", params={"hub.mode": "subscribe", "hub.verify_token": "faux",
                                                       "hub.challenge": "x"}).status_code == 403


def test_message_non_signe_refuse(client, wa):
    assert client.post("/api/whatsapp/webhook", json=charge("Bonjour")).status_code == 403
    assert poster(client, charge("Bonjour"), secret="un-autre-secret").status_code == 403
    with db.connexion() as cnx:
        assert cnx.execute("SELECT COUNT(*) FROM demandes").fetchone()[0] == 0


def test_message_signe_devient_une_demande(client, wa):
    assert poster(client, charge("Je cherche un F3 à Mermoz")).status_code == 200
    se_connecter(client)
    liste = client.get("/api/demandes").json()
    assert len(liste) == 1 and liste[0]["canal"] == "whatsapp" and liste[0]["client"] == "Awa Ndiaye"
    assert NUMERO not in client.get(f"/api/demandes/{liste[0]['message_id']}").text   # numéro jamais affiché


def test_doublon_ignore_et_messages_regroupes(client, wa):
    poster(client, charge("Bonjour", wamid="wamid.1"))
    poster(client, charge("Bonjour", wamid="wamid.1"))                 # Meta renvoie le même message
    poster(client, charge("F3 à Mermoz, 400 000 F max", wamid="wamid.2"))
    with db.connexion() as cnx:
        lignes = cnx.execute("SELECT corps FROM demandes").fetchall()
    assert len(lignes) == 1 and lignes[0][0] == "Bonjour\nF3 à Mermoz, 400 000 F max"


def test_reponse_va_seulement_au_client_en_cours(wa, monkeypatch):
    envoyes = []

    class Reponse:
        status_code, headers = 200, {"content-type": "application/json"}

        def json(self):
            return {"messages": [{"id": "wamid.out"}]}

    monkeypatch.setattr(whatsapp.httpx, "post", lambda url, **kw: envoyes.append(kw["json"]) or Reponse())
    assert whatsapp.repondre_whatsapp("Bonjour")["ok"] is False                     # aucun client en cours
    with whatsapp.pour_le_numero(NUMERO):
        assert whatsapp.repondre_whatsapp("Bonjour Awa")["ok"] is True
    assert envoyes == [{"messaging_product": "whatsapp", "to": NUMERO, "type": "text",
                        "text": {"preview_url": False, "body": "Bonjour Awa"}}]


def test_outils_whatsapp_sans_gmail_et_sans_choix_du_destinataire():
    class Faux:
        def __init__(self, nom):
            self.name = nom
    outils = moteur.outils_whatsapp([Faux("rechercher_biens"), Faux("detail_bien"), Faux("creer_brouillon")])
    noms = {o.name for o in outils}
    assert {"repondre_whatsapp", "creer_visite", "transmettre_conseiller", "rechercher_biens"} <= noms
    assert not noms & {"creer_brouillon", "envoyer_brouillon"}
    schemas = {o.name: o.args for o in outils if hasattr(o, "args")}
    assert "client_email" not in schemas["creer_visite"]          # le client est fixé par le code
    assert set(schemas["repondre_whatsapp"]) == {"texte"}         # pas de numéro à choisir


def test_validation_affiche_le_message_whatsapp(client, wa, monkeypatch):
    poster(client, charge("F3 à Mermoz ?"))
    pause = {"action": "repondre_whatsapp", "arguments": {"texte": "Bonjour Awa, voici deux F3…"}}
    monkeypatch.setattr(moteur, "soumettre", lambda f, *a: f(*a))
    monkeypatch.setattr(moteur, "executer", lambda d, decision: {"etat": "pause", "pause": pause, "trace": [], "final": None})
    se_connecter(client)
    client.post("/api/demandes/wamid.1/traiter")
    action = client.get("/api/demandes/wamid.1").json()["action"]
    assert action["libelle"] == "Envoyer la réponse sur WhatsApp"
    assert action["brouillon"]["corps"] == "Bonjour Awa, voici deux F3…" and "texte" not in action["details"]


def test_une_demande_a_la_fois_par_client(client, wa, monkeypatch):
    poster(client, charge("Bonjour", wamid="wamid.1"))
    with db.connexion() as cnx:
        cnx.execute("UPDATE demandes SET etat = 'pause'")
    poster(client, charge("Vous êtes là ?", wamid="wamid.2"))           # nouvelle demande, même client
    se_connecter(client)
    assert client.post("/api/demandes/wamid.2/traiter").status_code == 409


def test_etat_du_canal_sans_secret(client, wa):
    se_connecter(client)
    r = client.get("/api/whatsapp/etat")
    assert r.json() == {"actif": True} and "jeton-test" not in r.text


def test_tunnel_n_expose_que_le_webhook(client, wa):
    via_tunnel = {"cf-ray": "8f1e2d3c4b5a-CDG", "cf-connecting-ip": "203.0.113.7"}
    assert client.post("/api/auth/connexion", data={"username": "a", "password": "b"}, headers=via_tunnel).status_code == 404
    assert client.get("/docs", headers=via_tunnel).status_code == 404
    assert client.get("/api/whatsapp/webhook", headers=via_tunnel, params={
        "hub.mode": "subscribe", "hub.verify_token": "verif-test", "hub.challenge": "42"}).text == "42"
