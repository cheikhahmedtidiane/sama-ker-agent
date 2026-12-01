"""Gestion du catalogue des biens par les conseillers.

- GET    /api/biens            : tous les biens (disponibles ou non), avec filtres ;
- GET    /api/biens/quartiers  : quartiers présents ;
- GET    /api/biens/{id}       : un bien ;
- POST   /api/biens            : ajouter un bien (référence SK-NNN attribuée par le serveur) ;
- PATCH  /api/biens/{id}       : modifier un bien (loyer, disponibilité...) ;
- DELETE /api/biens/{id}       : supprimer un bien (administrateurs seulement).

C'est la MÊME base que celle du serveur MCP (mcp_server/catalogue.db) : un bien ajouté
ou marqué « loué » ici est aussitôt vu (ou ignoré) par l'agent.
Toutes les requêtes SQL sont paramétrées : aucun texte saisi n'est concaténé.
"""

import os
import re
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field

from webapp.backend.auth import Conseiller, admin_connecte, conseiller_connecte

RACINE = Path(__file__).resolve().parents[2]
TypeBien = Literal["appartement", "studio", "villa", "chambre"]

routeur = APIRouter(prefix="/api/biens", tags=["Catalogue"], dependencies=[Depends(conseiller_connecte)])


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


def _bien(ligne: sqlite3.Row) -> Bien:
    d = dict(ligne)
    return Bien(**{**d, "disponible": bool(d["disponible"]), "meuble": bool(d["meuble"])})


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
