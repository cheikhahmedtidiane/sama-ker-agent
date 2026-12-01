"""Connexion des conseillers.

- POST /api/auth/connexion   : email + mot de passe -> cookie de session (HttpOnly) et jeton ;
- POST /api/auth/deconnexion : efface le cookie ;
- GET  /api/auth/moi         : le conseiller connecté.

Toutes les autres routes de l'API exigent une session : dépendance `conseiller_connecte`.
Le jeton est lu dans le cookie (interface React) ou dans l'en-tête Authorization
(bouton « Authorize » de la documentation /docs).
"""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from pydantic import BaseModel

from webapp.backend import config, db, securite

routeur = APIRouter(prefix="/api/auth", tags=["Connexion"])
_porteur = OAuth2PasswordBearer(tokenUrl="/api/auth/connexion", auto_error=False)


class Conseiller(BaseModel):
    id: int
    email: str
    nom: str
    role: str
    derniere_connexion: str | None = None


class ReponseConnexion(BaseModel):
    access_token: str
    token_type: str = "bearer"
    conseiller: Conseiller


NON_CONNECTE = HTTPException(status.HTTP_401_UNAUTHORIZED, "Session absente ou expirée : reconnectez-vous.",
                             headers={"WWW-Authenticate": "Bearer"})


def conseiller_connecte(request: Request, jeton_entete: Annotated[str | None, Depends(_porteur)]) -> Conseiller:
    jeton = request.cookies.get(config.NOM_COOKIE) or jeton_entete
    contenu = securite.lire_jeton(jeton) if jeton else None
    compte = db.conseiller_par_id(int(contenu["sub"])) if contenu else None
    if not compte or not compte["actif"]:
        raise NON_CONNECTE
    return Conseiller(**compte)


def admin_connecte(moi: Annotated[Conseiller, Depends(conseiller_connecte)]) -> Conseiller:
    if moi.role != "admin":
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Réservé aux administrateurs.")
    return moi


@routeur.post("/connexion", response_model=ReponseConnexion, summary="Se connecter")
def connexion(formulaire: Annotated[OAuth2PasswordRequestForm, Depends()], response: Response):
    """`username` = adresse email du conseiller, `password` = son mot de passe."""
    email = formulaire.username.strip().lower()
    if securite.trop_d_essais(email):
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS,
                            "Trop de tentatives : réessayez dans quelques minutes.")
    compte = db.conseiller_par_email(email)
    if not securite.verifier(formulaire.password, compte["hash_mdp"] if compte else None) or not compte["actif"]:
        securite.noter_echec(email)
        # Même message que l'adresse existe ou non : on ne révèle pas les comptes.
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Adresse ou mot de passe incorrect.")
    securite.effacer_echecs(email)
    db.noter_connexion(compte["id"])
    jeton = securite.creer_jeton(compte["id"], compte["role"])
    response.set_cookie(config.NOM_COOKIE, jeton, httponly=True, samesite="strict", secure=False,
                        max_age=int(config.DUREE_SESSION.total_seconds()), path="/")
    return ReponseConnexion(access_token=jeton, conseiller=Conseiller(**db.conseiller_par_id(compte["id"])))


@routeur.post("/deconnexion", status_code=status.HTTP_204_NO_CONTENT, summary="Se déconnecter")
def deconnexion(response: Response):
    response.delete_cookie(config.NOM_COOKIE, path="/")


@routeur.get("/moi", response_model=Conseiller, summary="Conseiller connecté")
def moi(conseiller: Annotated[Conseiller, Depends(conseiller_connecte)]):
    return conseiller
