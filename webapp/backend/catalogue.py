"""Gestion du catalogue des biens par les conseillers.

- GET    /api/biens            : tous les biens (disponibles ou non), avec filtres ;
- GET    /api/biens/quartiers  : quartiers présents ;
- GET    /api/biens/{id}       : un bien ;
- POST   /api/biens            : ajouter un bien (référence SK-NNN attribuée par le serveur) ;
- PATCH  /api/biens/{id}       : modifier un bien (loyer, disponibilité...) ;
- DELETE /api/biens/{id}       : supprimer un bien (administrateurs seulement) ;
- GET/PUT/DELETE /api/biens/{id}/photo : photo de couverture du bien.

Photos : rangées dans ~/.sama-ker/photos (hors du dépôt), servies seulement aux conseillers
connectés. Chaque image envoyée est OUVERTE puis RÉENCODÉE en JPEG (Pillow) : un fichier
qui n'est pas une vraie image est refusé, et les métadonnées (position GPS de l'appareil,
etc.) disparaissent.

C'est la MÊME base que celle du serveur MCP (mcp_server/catalogue.db) : un bien ajouté
ou marqué « loué » ici est aussitôt vu (ou ignoré) par l'agent.
Toutes les requêtes SQL sont paramétrées : aucun texte saisi n'est concaténé.
"""

import io
import os
import re
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from fastapi.responses import FileResponse
from PIL import Image, ImageOps, UnidentifiedImageError
from pydantic import BaseModel, Field

from webapp.backend import config, db
from webapp.backend.auth import Conseiller, admin_connecte, conseiller_connecte

RACINE = Path(__file__).resolve().parents[2]
TypeBien = Literal["appartement", "studio", "villa", "chambre"]

routeur = APIRouter(prefix="/api/biens", tags=["Catalogue"], dependencies=[Depends(conseiller_connecte)])
TAILLE_MAX_PHOTO = 8 * 1024 * 1024          # 8 Mo envoyés au plus
COTE_MAX_PHOTO = 1600                        # pixels, après réencodage
Image.MAX_IMAGE_PIXELS = 40_000_000          # refuse les « bombes » de décompression


def chemin_catalogue() -> Path:
    return Path(os.getenv("SAMA_KER_CATALOGUE") or RACINE / "mcp_server" / "catalogue.db")


@contextmanager
def _cnx():
    chemin = chemin_catalogue()
    if not chemin.exists():
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE,
                            "Catalogue introuvable : lancez  python mcp_server/create_db.py")
    cnx = sqlite3.connect(chemin)
    cnx.row_factory = sqlite3.Row
    try:
        yield cnx
        cnx.commit()
    finally:
        cnx.close()


# ---------------------------------------------------------------- modèles
class BienSaisie(BaseModel):
    type: TypeBien
    quartier: str = Field(min_length=2, max_length=40)
    loyer: int = Field(gt=0, le=100_000_000, description="F CFA par mois")
    pieces: int = Field(ge=1, le=20, description="F3 = 3 pièces")
    adresse: str = Field(min_length=3, max_length=120)
    disponible: bool = True
    meuble: bool = False
    description: str | None = Field(default=None, max_length=500)


class BienModif(BaseModel):
    """Seuls les champs envoyés sont modifiés."""
    type: TypeBien | None = None
    quartier: str | None = Field(default=None, min_length=2, max_length=40)
    loyer: int | None = Field(default=None, gt=0, le=100_000_000)
    pieces: int | None = Field(default=None, ge=1, le=20)
    adresse: str | None = Field(default=None, min_length=3, max_length=120)
    disponible: bool | None = None
    meuble: bool | None = None
    description: str | None = Field(default=None, max_length=500)


class Bien(BienSaisie):
    id: str
    photo: int | None = Field(default=None, description="date de la photo (sert à rafraîchir le cache), ou null")


def dossier_photos() -> Path:
    dossier = config.dossier_donnees() / "photos"
    dossier.mkdir(parents=True, exist_ok=True)
    return dossier


def _fichier_photo(ident: str) -> Path:
    return dossier_photos() / f"{ident}.jpg"        # ident déjà normalisé (SK-001) : pas de chemin piégé


def _bien(ligne: sqlite3.Row) -> Bien:
    d = dict(ligne)
    photo = _fichier_photo(d["id"])
    return Bien(**{**d, "disponible": bool(d["disponible"]), "meuble": bool(d["meuble"]),
                   "photo": int(photo.stat().st_mtime) if photo.exists() else None})


def _reference(id_bien: str) -> str:
    """« sk-3 », « SK3 », « 3 » -> « SK-003 » (même tolérance que l'outil detail_bien)."""
    m = re.fullmatch(r"(?:SK)?-?\s*(\d{1,4})", id_bien.strip().upper())
    if not m:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"Référence « {id_bien} » mal formée (attendu : SK-001).")
    return f"SK-{int(m.group(1)):03d}"


def _lire(cnx, ident: str) -> Bien:
    ligne = cnx.execute("SELECT * FROM biens WHERE id = ?", (ident,)).fetchone()
    if ligne is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, f"Aucun bien {ident} dans le catalogue.")
    return _bien(ligne)


def _nettoyer(champs: dict) -> dict:
    for cle in ("quartier", "adresse", "description"):
        if isinstance(champs.get(cle), str):
            champs[cle] = champs[cle].strip() or None
    return {k: int(v) if isinstance(v, bool) else v for k, v in champs.items()}


# ---------------------------------------------------------------- routes
@routeur.get("", response_model=list[Bien], summary="Lister les biens")
def lister(quartier: str | None = None, type: TypeBien | None = None, disponible: bool | None = None,
           recherche: Annotated[str | None, Query(max_length=60, description="texte libre")] = None):
    conditions, params = [], []
    if quartier:
        conditions.append("quartier = ? COLLATE NOCASE")
        params.append(quartier.strip())
    if type:
        conditions.append("type = ?")
        params.append(type)
    if disponible is not None:
        conditions.append("disponible = ?")
        params.append(int(disponible))
    if recherche:
        conditions.append("(id LIKE ? OR quartier LIKE ? OR adresse LIKE ? OR description LIKE ?)")
        params += [f"%{recherche.strip()}%"] * 4
    where = f"WHERE {' AND '.join(conditions)}" if conditions else ""
    with _cnx() as cnx:
        return [_bien(l) for l in cnx.execute(f"SELECT * FROM biens {where} ORDER BY id", params)]


@routeur.get("/quartiers", response_model=list[str], summary="Quartiers du catalogue")
def quartiers():
    with _cnx() as cnx:
        return [r[0] for r in cnx.execute("SELECT DISTINCT quartier FROM biens ORDER BY quartier")]


@routeur.get("/{id_bien}", response_model=Bien, summary="Détail d'un bien")
def detail(id_bien: str):
    with _cnx() as cnx:
        return _lire(cnx, _reference(id_bien))


@routeur.post("", response_model=Bien, status_code=status.HTTP_201_CREATED, summary="Ajouter un bien")
def ajouter(saisie: BienSaisie):
    champs = _nettoyer(saisie.model_dump())
    with _cnx() as cnx:
        dernier = cnx.execute("SELECT MAX(CAST(SUBSTR(id, 4) AS INTEGER)) FROM biens").fetchone()[0] or 0
        ident = f"SK-{dernier + 1:03d}"
        cnx.execute("INSERT INTO biens (id, type, quartier, loyer, pieces, adresse, disponible, meuble, description) "
                    "VALUES (:id, :type, :quartier, :loyer, :pieces, :adresse, :disponible, :meuble, :description)",
                    {"id": ident, **champs})
        return _lire(cnx, ident)


@routeur.patch("/{id_bien}", response_model=Bien, summary="Modifier un bien")
def modifier(id_bien: str, modif: BienModif):
    ident = _reference(id_bien)
    champs = _nettoyer(modif.model_dump(exclude_unset=True))
    if None in (champs.get(k, 0) for k in ("type", "quartier", "loyer", "pieces", "adresse", "disponible", "meuble")):
        raise HTTPException(422, "Ces champs ne peuvent pas être vidés.")
    with _cnx() as cnx:
        _lire(cnx, ident)
        if champs:
            # Les noms de colonnes viennent du modèle Pydantic (liste fermée), jamais de la requête.
            affectations = ", ".join(f"{cle} = :{cle}" for cle in champs)
            cnx.execute(f"UPDATE biens SET {affectations} WHERE id = :id", {**champs, "id": ident})
        return _lire(cnx, ident)


@routeur.delete("/{id_bien}", status_code=status.HTTP_204_NO_CONTENT, summary="Supprimer un bien (admin)")
def supprimer(id_bien: str, _admin: Annotated[Conseiller, Depends(admin_connecte)]):
    ident = _reference(id_bien)
    with _cnx() as cnx:
        _lire(cnx, ident)
        cnx.execute("DELETE FROM biens WHERE id = ?", (ident,))
    _fichier_photo(ident).unlink(missing_ok=True)


# ---------------------------------------------------------------- photo
@routeur.get("/{id_bien}/photo", summary="Photo du bien", response_class=FileResponse)
def photo(id_bien: str):
    fichier = _fichier_photo(_reference(id_bien))
    if not fichier.exists():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Pas de photo pour ce bien.")
    return FileResponse(fichier, media_type="image/jpeg", headers={"Cache-Control": "private, max-age=86400"})


@routeur.put("/{id_bien}/photo", response_model=Bien, summary="Envoyer la photo du bien")
async def envoyer_photo(id_bien: str, fichier: Annotated[UploadFile, File(description="JPEG, PNG ou WebP, 8 Mo au plus")],
                        moi: Annotated[Conseiller, Depends(conseiller_connecte)]):
    ident = _reference(id_bien)
    with _cnx() as cnx:
        _lire(cnx, ident)
    contenu = await fichier.read(TAILLE_MAX_PHOTO + 1)
    if len(contenu) > TAILLE_MAX_PHOTO:
        raise HTTPException(413, "Photo trop lourde : 8 Mo au maximum.")
    try:
        with Image.open(io.BytesIO(contenu)) as image:
            if image.format not in ("JPEG", "PNG", "WEBP"):
                raise HTTPException(415, "Format refusé : envoyez une photo JPEG, PNG ou WebP.")
            image = ImageOps.exif_transpose(image)              # remet la photo à l'endroit
            image.thumbnail((COTE_MAX_PHOTO, COTE_MAX_PHOTO))
            sortie = io.BytesIO()
            image.convert("RGB").save(sortie, "JPEG", quality=85, optimize=True)   # sans métadonnées
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        raise HTTPException(415, "Ce fichier n'est pas une image lisible.") from None
    _fichier_photo(ident).write_bytes(sortie.getvalue())
    db.journaliser(moi.id, "photo_bien", ident, "faite")
    with _cnx() as cnx:
        return _lire(cnx, ident)


@routeur.delete("/{id_bien}/photo", status_code=status.HTTP_204_NO_CONTENT, summary="Retirer la photo du bien")
def retirer_photo(id_bien: str, moi: Annotated[Conseiller, Depends(conseiller_connecte)]):
    ident = _reference(id_bien)
    _fichier_photo(ident).unlink(missing_ok=True)
    db.journaliser(moi.id, "photo_bien", ident, "faite", "photo retirée")
