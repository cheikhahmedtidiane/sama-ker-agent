"""Agenda des visites (Google Calendar des conseillers).

- GET    /api/agenda/visites            : visites inscrites sur une période ;
- GET    /api/agenda/creneaux           : créneaux libres (mêmes règles que l'agent) ;
- DELETE /api/agenda/visites/{event_id} : annuler une visite (action d'un conseiller, journalisée).

Les règles de l'agence (45 min, lundi-samedi, 9 h-18 h, heure de Dakar, pas de doublon)
restent appliquées par agent/tools_calendar.py : le serveur web ne les recode pas.
"""

import re
from datetime import date
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path, Query, status
from pydantic import BaseModel

from webapp.backend import db, moteur
from webapp.backend.auth import Conseiller, conseiller_connecte

cal = moteur.cal
routeur = APIRouter(prefix="/api/agenda", tags=["Agenda"])
Connecte = Annotated[Conseiller, Depends(conseiller_connecte)]
INJOIGNABLE = "Google Calendar ne répond pas : vérifiez la connexion au compte Google."


class Visite(BaseModel):
    event_id: str
    conseiller: str
    debut: str
    fin: str
    libelle: str
    titre: str | None = None
    adresse: str | None = None
    id_bien: str | None = None
    client: str | None = None          # nom seulement, pas l'adresse email


class Creneau(BaseModel):
    debut: str
    libelle: str
    conseillers: list[str]


def _technique(erreur: str) -> bool:
    """Panne (Google, réseau, jeton) plutôt qu'erreur de saisie (date, conseiller inconnu...)."""
    return erreur.startswith("Google Calendar") or re.match(r"^\w+(Error|Exception)\b", erreur) is not None


def _verifier(r: dict) -> dict:
    if r.get("ok"):
        return r
    erreur = str(r.get("erreur", ""))
    if _technique(erreur):
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, INJOIGNABLE)   # le détail technique reste au serveur
    raise HTTPException(422, erreur)


@routeur.get("/visites", response_model=list[Visite], summary="Visites sur une période")
def visites(_moi: Connecte, debut: date | None = None,
            fin: Annotated[date | None, Query(description="dernier jour inclus (défaut : début + 14 jours)")] = None):
    debut = debut or cal.maintenant().date()
    r = _verifier(cal.lister_visites(debut.isoformat(), fin.isoformat() if fin else None))
    return [Visite(**{k: v for k, v in visite.items() if k in Visite.model_fields}, client=visite.get("client_nom"))
            for visite in r["visites"]]


@routeur.get("/creneaux", response_model=list[Creneau], summary="Créneaux libres")
def creneaux(_moi: Connecte, debut: date | None = None, fin: date | None = None, conseiller: str | None = None,
             nombre: Annotated[int, Query(ge=1, le=20)] = 10):
    debut = debut or cal.maintenant().date()
    r = _verifier(cal.lister_creneaux_libres(debut.isoformat(), fin.isoformat() if fin else None,
                                              conseiller=conseiller, nombre_max=nombre))
    return [Creneau(debut=c["debut"], libelle=c["libelle"], conseillers=c.get("conseillers_libres") or [])
            for c in r.get("creneaux", [])]


@routeur.delete("/visites/{event_id}", summary="Annuler une visite")
def annuler(event_id: Annotated[str, Path(pattern=r"^[A-Za-z0-9_-]{5,200}$")], moi: Connecte) -> dict:
    r = cal.annuler_visite(event_id)
    if not r.get("ok"):
        erreur = str(r.get("erreur", ""))
        if _technique(erreur):
            raise HTTPException(status.HTTP_502_BAD_GATEWAY, INJOIGNABLE)
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Aucune visite active avec cet identifiant.")
    db.journaliser(moi.id, "annuler_visite", event_id, "faite")
    return {"ok": True, "message": r.get("message")}
