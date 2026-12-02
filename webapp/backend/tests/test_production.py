"""Mode production : le serveur sert l'interface React construite (dossier dist)."""

import pytest

from webapp.backend import main


@pytest.fixture()
def interface(tmp_path, monkeypatch):
    dist = tmp_path / "dist"
    dist.mkdir()
    (dist / "index.html").write_text("<!doctype html><title>Sama Kër</title>", encoding="utf-8")
    (dist / "logo.svg").write_text("<svg/>", encoding="utf-8")
    (tmp_path / "secret.txt").write_text("ne doit pas sortir", encoding="utf-8")
    monkeypatch.setattr(main, "INTERFACE", dist)
    return dist


def test_racine_et_pages_servent_l_interface(client, interface):
    for chemin in ("/", "/demandes", "/catalogue"):
        r = client.get(chemin)
        assert r.status_code == 200 and "Sama Kër" in r.text
        assert "script-src 'self'" in r.headers["content-security-policy"]
        assert "frame-ancestors 'none'" in r.headers["content-security-policy"]
        assert r.headers["cache-control"] == "no-cache"          # nouvelle version visible dès la mise à jour
    assert client.get("/logo.svg").text == "<svg/>"


def test_pas_de_sortie_du_dossier(client, interface):
    for chemin in ("/../secret.txt", "/%2e%2e/secret.txt", "/..%2fsecret.txt"):
        assert "ne doit pas sortir" not in client.get(chemin).text


def test_route_api_inconnue_reste_404(client, interface):
    assert client.get("/api/nexiste-pas").status_code == 404


def test_sans_interface_la_racine_mene_a_la_doc(client, tmp_path, monkeypatch):
    monkeypatch.setattr(main, "INTERFACE", tmp_path / "absent")
    assert client.get("/", follow_redirects=False).headers["location"] == "/docs"
