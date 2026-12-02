"""Gestion de l'équipe et journal (administrateurs seulement).

- GET   /api/equipe                    : les comptes ;
- POST  /api/equipe                    : créer un compte (mot de passe provisoire) ;
- PATCH /api/equipe/{id}               : changer le rôle ou désactiver / réactiver ;
- POST  /api/equipe/{id}/mot-de-passe  : réinitialiser le mot de passe ;
- GET   /api/journal                   : qui a validé, refusé, annulé... et quand.

Garde-fous : un administrateur ne peut ni se désactiver ni se retirer le rôle, et l'agence
garde toujours au moins un administrateur actif. Désactiver un compte ou changer son mot
de passe ferme immédiatement toutes ses sessions.
"""

from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field

from webapp.backend import db, securite
from webapp.backend.auth import Conseiller, admin_connecte

Admin = Annotated[Conseiller, Depends(admin_connecte)]
routeur = APIRouter(prefix="/api/equipe", tags=["Équipe (admin)"])
routeur_journal = APIRouter(prefix="/api/journal", tags=["Équipe (admin)"])


class NouveauCompte(BaseModel):
    email: str = Field(max_length=120, pattern=r"^[^@\s<>]+@[^@\s<>]+\.[A-Za-z]{2,}$")
    nom: str = Field(min_length=2, max_length=60)
    role: Literal["admin", "conseiller"] = "conseiller"
    mot_de_passe: str = Field(max_length=200, description="provisoire, à changer par le conseiller")


class Modification(BaseModel):
    role: Literal["admin", "conseiller"] | None = None
    actif: bool | None = None


class NouveauMdp(BaseModel):
    mot_de_passe: str = Field(max_length=200)


class Evenement(BaseModel):
    id: int
    le: str
    action: str
    cible: str | None = None
    decision: str
    commentaire: str | None = None
    conseiller: str | None = None


def _compte(ident: int) -> dict:
    compte = db.conseiller_par_id(ident)
    if not compte:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Compte introuvable.")
    return compte


def _verifier_mdp(mdp: str) -> None:
    if raison := securite.probleme_mdp(mdp):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Mot de passe refusé : {raison}.")


@routeur.get("", response_model=list[Conseiller], summary="Comptes de l'équipe")
def lister(_admin: Admin):
    return [Conseiller(**c) for c in db.lister_conseillers()]


@routeur.post("", response_model=Conseiller, status_code=status.HTTP_201_CREATED, summary="Créer un compte")
def creer(saisie: NouveauCompte, admin: Admin):
    _verifier_mdp(saisie.mot_de_passe)
    if db.conseiller_par_email(saisie.email):
        raise HTTPException(status.HTTP_409_CONFLICT, "Un compte existe déjà pour cette adresse.")
    compte = db.creer_conseiller(saisie.email, saisie.nom, securite.hacher(saisie.mot_de_passe), saisie.role)
    db.journaliser(admin.id, "creer_compte", compte["email"], "faite", f"rôle {compte['role']}")
    return Conseiller(**compte)


@routeur.patch("/{ident}", response_model=Conseiller, summary="Rôle ou activation")
def modifier(ident: int, modif: Modification, admin: Admin):
    compte = _compte(ident)
    retire_admin = compte["role"] == "admin" and compte["actif"] and (
        modif.role == "conseiller" or modif.actif is False)
    if ident == admin.id and retire_admin:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Vous ne pouvez pas retirer vos propres droits.")
    if retire_admin and db.nombre_admins_actifs() <= 1:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "L'agence doit garder au moins un administrateur actif.")
    db.modifier_conseiller(ident, role=modif.role, actif=modif.actif,
                           revoquer=modif.actif is False or modif.role is not None)
    details = ", ".join(filter(None, [
        {True: "compte réactivé", False: "compte désactivé"}.get(modif.actif),
        {"admin": "rôle administrateur", "conseiller": "rôle conseiller"}.get(modif.role)]))
    db.journaliser(admin.id, "modifier_compte", compte["email"], "faite", details)
    return Conseiller(**_compte(ident))


@routeur.post("/{ident}/mot-de-passe", status_code=status.HTTP_204_NO_CONTENT, summary="Réinitialiser le mot de passe")
def reinitialiser(ident: int, saisie: NouveauMdp, admin: Admin):
    compte = _compte(ident)
    _verifier_mdp(saisie.mot_de_passe)
    db.modifier_conseiller(ident, hash_mdp=securite.hacher(saisie.mot_de_passe), revoquer=True)
    db.journaliser(admin.id, "reinitialiser_mot_de_passe", compte["email"], "faite")


@routeur_journal.get("", response_model=list[Evenement], summary="Journal des décisions")
def journal(_admin: Admin, limite: Annotated[int, Query(ge=1, le=500)] = 200):
    return [Evenement(**e) for e in db.lire_journal(limite)]
