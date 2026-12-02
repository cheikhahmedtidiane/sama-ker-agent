"""Tests du catalogue : python -m pytest webapp/backend/tests -q"""

from webapp.backend.tests.conftest import CONSEILLER, se_connecter

NOUVEAU = {"type": "appartement", "quartier": "Mermoz", "loyer": 390000, "pieces": 3,
           "adresse": "Rue MZ-99, Mermoz", "meuble": True, "description": "F3 neuf"}


def test_catalogue_exige_une_session(client):
    assert client.get("/api/biens").status_code == 401


def test_liste_complete_et_filtres(client):
    se_connecter(client)
    assert len(client.get("/api/biens").json()) == 30
    loues = client.get("/api/biens", params={"disponible": False}).json()
    assert {b["id"] for b in loues} == {"SK-005", "SK-013", "SK-023"}
    assert all(b["quartier"] == "Mermoz" for b in client.get("/api/biens", params={"quartier": "mermoz"}).json())
    assert [b["id"] for b in client.get("/api/biens", params={"recherche": "piscine"}).json()] == ["SK-008"]


def test_detail_reference_souple(client):
    se_connecter(client)
    assert client.get("/api/biens/sk-3").json()["id"] == "SK-003"
    assert client.get("/api/biens/SK-099").status_code == 404


def test_ajout_numerote_la_reference(client):
    se_connecter(client)
    r = client.post("/api/biens", json=NOUVEAU)
    assert r.status_code == 201 and r.json()["id"] == "SK-031"
    assert client.post("/api/biens", json={**NOUVEAU, "type": "duplex"}).status_code == 422
    assert client.post("/api/biens", json={**NOUVEAU, "loyer": -5}).status_code == 422


def test_modification_partielle(client):
    se_connecter(client)
    r = client.patch("/api/biens/SK-001", json={"disponible": False, "loyer": 360000})
    assert r.json()["disponible"] is False and r.json()["loyer"] == 360000
    assert r.json()["quartier"] == "Mermoz"                       # le reste est inchangé
    assert client.patch("/api/biens/SK-001", json={"quartier": None}).status_code == 422


def test_bien_loue_invisible_pour_l_agent(client, monkeypatch):
    """Un bien marqué loué dans l'application disparaît des recherches de l'agent (même base)."""
    import catalogue as outils_agent
    se_connecter(client)
    client.patch("/api/biens/SK-001", json={"disponible": False})
    from webapp.backend.catalogue import chemin_catalogue
    monkeypatch.setattr(outils_agent, "DB_PATH", chemin_catalogue())
    ids = {b["id"] for b in outils_agent.rechercher_biens(quartier="Mermoz", pieces=3)["biens"]}
    assert "SK-001" not in ids and "SK-003" in ids


def test_suppression_reservee_aux_admins(client):
    se_connecter(client, email=CONSEILLER)
    assert client.delete("/api/biens/SK-002").status_code == 403
    se_connecter(client)
    assert client.delete("/api/biens/SK-002").status_code == 204
    assert client.get("/api/biens/SK-002").status_code == 404


# ---------------------------------------------------------------- photos
def _image(format_="PNG", taille=(2400, 1200)):
    import io
    from PIL import Image
    tampon = io.BytesIO()
    image = Image.new("RGB", taille, (16, 185, 129))
    exif = Image.Exif()
    exif[0x8825] = {2: (14.0, 41.0, 0.0)}           # fausse position GPS dans les métadonnées
    image.save(tampon, format_, **({"exif": exif} if format_ == "JPEG" else {}))
    return tampon.getvalue()


def test_photo_reencodee_et_servie(client):
    se_connecter(client)
    assert client.get("/api/biens/SK-001").json()["photo"] is None
    r = client.put("/api/biens/SK-001/photo", files={"fichier": ("salon.jpg", _image("JPEG"), "image/jpeg")})
    assert r.status_code == 200 and r.json()["photo"]
    servie = client.get("/api/biens/SK-001/photo")
    assert servie.headers["content-type"] == "image/jpeg"
    from io import BytesIO
    from PIL import Image
    with Image.open(BytesIO(servie.content)) as image:
        assert max(image.size) == 1600                       # redimensionnée
        assert not image.getexif().get(0x8825)              # position GPS retirée


def test_faux_fichier_image_refuse(client):
    se_connecter(client)
    piege = b"<script>alert(1)</script>"
    assert client.put("/api/biens/SK-001/photo", files={"fichier": ("x.png", piege, "image/png")}).status_code == 415
    gif = _image("GIF", (10, 10))
    assert client.put("/api/biens/SK-001/photo", files={"fichier": ("x.gif", gif, "image/gif")}).status_code == 415


def test_photo_exige_une_session_et_se_retire(client):
    assert client.get("/api/biens/SK-001/photo").status_code == 401
    se_connecter(client)
    client.put("/api/biens/SK-002/photo", files={"fichier": ("a.png", _image(), "image/png")})
    assert client.delete("/api/biens/SK-002/photo").status_code == 204
    assert client.get("/api/biens/SK-002/photo").status_code == 404
    assert client.get("/api/biens/SK-002").json()["photo"] is None
