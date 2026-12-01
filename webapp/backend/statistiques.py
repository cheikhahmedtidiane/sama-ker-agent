"""Tableau de bord : GET /api/statistiques.

Tout est calculé à partir des bases locales (demandes, journal, catalogue) : la page
s'affiche même si Google est injoignable. Seul le nombre de visites à venir interroge
Google Calendar ; s'il ne répond pas, ce chiffre vaut null.
"""

from datetime import datetime, timedelta, timezone
from typing import Annotated

from fastapi import APIRouter, Depends
from pydantic import BaseModel

from webapp.backend import db, moteur
from webapp.backend.auth import Conseiller, conseiller_connecte
from webapp.backend.catalogue import _cnx as connexion_catalogue

routeur = APIRouter(prefix="/api/statistiques", tags=["Tableau de bord"])
ETATS = ("nouveau", "en_cours", "pause", "fini", "transmis", "erreur")


class Jour(BaseModel):
    jour: str
    recues: int


class Quartier(BaseModel):
    quartier: str
    biens: int
    disponibles: int


class Statistiques(BaseModel):
    demandes_par_etat: dict[str, int]
    demandes_total: int
    recues_aujourdhui: int
    a_valider: int
    validees: int
    refusees: int
    taux_validation: float | None       # part des actions de l'agent acceptées par les conseillers
    activite_7_jours: list[Jour]
    biens_total: int
    biens_disponibles: int
    loyer_moyen_disponibles: int | None
    par_quartier: list[Quartier]
    visites_7_jours: int | None


def _visites_a_venir() -> int | None:
    aujourd_hui = moteur.cal.maintenant().date()
    r = moteur.cal.lister_visites(aujourd_hui.isoformat(), (aujourd_hui + timedelta(days=6)).isoformat())
    return r["nb_visites"] if r.get("ok") else None


@routeur.get("", response_model=Statistiques, summary="Chiffres du tableau de bord")
def statistiques(_moi: Annotated[Conseiller, Depends(conseiller_connecte)]):
    aujourd_hui = datetime.now(timezone.utc).date()      # Dakar est à UTC+0 toute l'année
    jours = [aujourd_hui - timedelta(days=i) for i in range(6, -1, -1)]
    with db.connexion() as cnx:
        par_etat = dict(cnx.execute("SELECT etat, COUNT(*) FROM demandes GROUP BY etat").fetchall())
        par_jour = dict(cnx.execute("SELECT SUBSTR(recue_le, 1, 10), COUNT(*) FROM demandes "
                                    "WHERE recue_le >= ? GROUP BY 1", (jours[0].isoformat(),)).fetchall())
        decisions = dict(cnx.execute("SELECT decision, COUNT(*) FROM journal WHERE decision IN "
                                     "('validee', 'refusee') GROUP BY decision").fetchall())
    with connexion_catalogue() as cnx:
        total, dispo, moyenne = cnx.execute(
            "SELECT COUNT(*), SUM(disponible), AVG(CASE WHEN disponible = 1 THEN loyer END) FROM biens").fetchone()
        quartiers = [Quartier(quartier=q, biens=n, disponibles=d) for q, n, d in cnx.execute(
            "SELECT quartier, COUNT(*), SUM(disponible) FROM biens GROUP BY quartier ORDER BY COUNT(*) DESC, quartier")]

    validees, refusees = decisions.get("validee", 0), decisions.get("refusee", 0)
    return Statistiques(
        demandes_par_etat={e: par_etat.get(e, 0) for e in ETATS},
        demandes_total=sum(par_etat.values()),
        recues_aujourdhui=par_jour.get(aujourd_hui.isoformat(), 0),
        a_valider=par_etat.get("pause", 0),
        validees=validees, refusees=refusees,
        taux_validation=round(validees / (validees + refusees), 3) if validees + refusees else None,
        activite_7_jours=[Jour(jour=j.isoformat(), recues=par_jour.get(j.isoformat(), 0)) for j in jours],
        biens_total=total or 0, biens_disponibles=dispo or 0,
        loyer_moyen_disponibles=round(moyenne) if moyenne else None,
        par_quartier=quartiers,
        visites_7_jours=_visites_a_venir(),
    )

