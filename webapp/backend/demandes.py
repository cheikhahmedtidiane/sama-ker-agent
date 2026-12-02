"""Demandes des clients : relever la boîte, lancer l'agent, valider ou refuser ses actions.

- POST /api/demandes/relever            : lit les nouveaux emails (Gmail) et les enregistre ;
- GET  /api/demandes                    : liste (filtre par état) ;
- GET  /api/demandes/{id}               : détail, avec l'action en attente et le brouillon ;
- POST /api/demandes/{id}/traiter       : l'agent traite la demande en arrière-plan (202) ;
- POST /api/demandes/{id}/decision      : le conseiller valide ou refuse l'action proposée (202) ;
- PUT  /api/demandes/{id}/brouillon     : le conseiller corrige le texte de la réponse avant de valider.

Garanties :
  - l'action à valider est rangée côté serveur au moment de la pause : le navigateur
    envoie seulement « oui » ou « non », il ne peut pas modifier ce qui sera exécuté ;
  - une demande ne peut pas être lancée deux fois en même temps (changement d'état atomique) ;
  - chaque décision est inscrite au journal avec le nom du conseiller ;
  - l'adresse email du client n'est pas renvoyée à l'interface : seulement son nom.
"""

import json
import re
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from webapp.backend import db, moteur
from webapp.backend.auth import Conseiller, conseiller_connecte

Etat = Literal["nouveau", "en_cours", "pause", "fini", "transmis", "erreur"]
LIBELLES_ACTIONS = {
    "creer_visite": "Créer une visite dans l'agenda",
    "deplacer_visite": "Déplacer une visite",
    "annuler_visite": "Annuler une visite",
    "envoyer_brouillon": "Envoyer la réponse au client",
    "repondre_whatsapp": "Envoyer la réponse sur WhatsApp",
}

routeur = APIRouter(prefix="/api/demandes", tags=["Demandes"])
Connecte = Annotated[Conseiller, Depends(conseiller_connecte)]


# ---------------------------------------------------------------- modèles
class Etape(BaseModel):
    outil: str
    issue: Literal["ok", "echec", "refusee", "en_attente"]


class Resume(BaseModel):
    message_id: str
    client: str
    objet: str
    extrait: str
    canal: str
    etat: Etat
    action_en_attente: str | None = None
    recue_le: str
    maj_le: str


class Brouillon(BaseModel):
    destinataire: str
    objet: str
    corps: str


class ActionEnAttente(BaseModel):
    action: str
    libelle: str
    details: dict[str, str]
    brouillon: Brouillon | None = None
    modifiable: bool = False            # le conseiller peut corriger le texte
    modifie: bool = False               # ... et il l'a fait


class Creneau(BaseModel):
    debut: str
    libelle: str


class Contexte(BaseModel):
    biens: list[dict] = []              # fiches à jour (disponibilité, photo) des biens trouvés
    creneaux: list[Creneau] = []


class Detail(Resume):
    corps: str
    action: ActionEnAttente | None = None
    contexte: Contexte | None = None
    etapes: list[Etape] = []
    final: str | None = None


class Correction(BaseModel):
    corps: str = Field(min_length=1, max_length=6000)


class Decision(BaseModel):
    ok: bool
    commentaire: str = Field(default="", max_length=300, description="motif du refus (facultatif)")


# ---------------------------------------------------------------- utilitaires
def nom_seul(adresse: str | None) -> str:
    """« Awa Ndiaye <awa@...> » -> « Awa Ndiaye » : pas d'adresse email à l'écran."""
    if not adresse:
        return "—"
    nom = re.sub(r"\s*<[^>]*>", "", adresse).strip().strip('"')
    return nom if nom and "@" not in nom else (nom or adresse).split("@")[0]


def _ligne(message_id: str) -> dict:
    with db.connexion() as cnx:
        ligne = cnx.execute("SELECT * FROM demandes WHERE message_id = ?", (message_id,)).fetchone()
    if ligne is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Demande introuvable.")
    return dict(ligne)


def _resume(d: dict) -> Resume:
    corps = (d["corps"] or "").strip()
    pause = json.loads(d["pause"]) if d["pause"] else None
    return Resume(message_id=d["message_id"], client=nom_seul(d["expediteur"]), objet=d["objet"] or "(sans objet)",
                  extrait=corps[:260] + ("…" if len(corps) > 260 else ""), canal=d["canal"], etat=d["etat"],
                  action_en_attente=LIBELLES_ACTIONS.get(pause["action"], pause["action"]) if pause else None,
                  recue_le=d["recue_le"], maj_le=d["maj_le"])


def _action(pause: dict, nom_client: str = "") -> ActionEnAttente:
    """Ce que le conseiller doit voir pour décider. Les adresses email ne sont pas montrées."""
    action, args = pause["action"], pause.get("arguments") or {}
    details = {cle: str(v).replace("T", " à ") if cle in ("debut", "nouveau_debut") else str(v)
               for cle, v in args.items() if v not in (None, "") and "email" not in cle
               and cle not in ("draft_id", "message_id", "thread_id", "texte")}
    brouillon = None
    if action == "repondre_whatsapp":
        brouillon = Brouillon(destinataire=nom_client, objet="", corps=str(args.get("texte", "")).strip())
    elif action == "envoyer_brouillon":
        a = moteur.gmail.apercu_brouillon(args.get("draft_id", ""))
        if a.get("ok"):
            brouillon = Brouillon(destinataire=nom_seul(a["a"]), objet=a["objet"] or "", corps=(a["corps"] or "").strip())
    return ActionEnAttente(action=action, libelle=LIBELLES_ACTIONS.get(action, action), details=details,
                           brouillon=brouillon, modifiable=action in MODIFIABLES, modifie=bool(pause.get("modifie")))


MODIFIABLES = ("envoyer_brouillon", "repondre_whatsapp")


def _contexte(brut: str | None) -> Contexte | None:
    """Biens et créneaux de l'agent, avec les fiches relues dans le catalogue (photo, disponibilité)."""
    if not brut:
        return None
    from webapp.backend import catalogue
    c = json.loads(brut)
    biens = []
    for b in c.get("biens", []):
        try:
            with catalogue._cnx() as cnx:
                biens.append(catalogue._lire(cnx, catalogue._reference(b["id"])).model_dump())
        except HTTPException:
            biens.append({**b, "photo": None})       # bien retiré du catalogue depuis : on garde la copie
    return Contexte(biens=biens, creneaux=c.get("creneaux", []))


def _passer_en_cours(message_id: str, depuis: tuple[str, ...], conseiller_id: int) -> str:
    """Change l'état en « en_cours » seulement s'il est encore dans `depuis` (une seule requête
    gagne si deux clics arrivent en même temps). Renvoie l'état précédent."""
    d = _ligne(message_id)
    with db.connexion() as cnx:
        marques = ",".join("?" * len(depuis))
        curseur = cnx.execute(
            f"UPDATE demandes SET etat = 'en_cours', maj_le = ?, traitee_par = ? "
            f"WHERE message_id = ? AND etat IN ({marques})",
            (db.maintenant(), conseiller_id, message_id, *depuis))
    if curseur.rowcount == 0:
        raise HTTPException(status.HTTP_409_CONFLICT,
                            f"Action impossible : la demande est dans l'état « {d['etat']} ».")
    return d["etat"]


def _verifier_fil_libre(message_id: str) -> None:
    """Une conversation (fil Gmail ou numéro WhatsApp) ne traite qu'une demande à la fois :
    si une autre attend une validation, on la termine d'abord (sinon la mémoire de l'agent
    recevrait un nouveau message au milieu d'une pause)."""
    d = _ligne(message_id)
    with db.connexion() as cnx:
        autre = cnx.execute("SELECT 1 FROM demandes WHERE thread_id = ? AND message_id != ? "
                            "AND etat IN ('en_cours', 'pause')", (d["thread_id"], message_id)).fetchone()
    if autre:
        raise HTTPException(status.HTTP_409_CONFLICT,
                            "Une autre demande de ce client attend une décision : traitez-la d'abord.")


def _enregistrer(message_id: str, resultat: dict) -> None:
    with db.connexion() as cnx:
        cnx.execute("UPDATE demandes SET etat = ?, pause = ?, trace = ?, final = ?, contexte = COALESCE(?, contexte), "
                    "maj_le = ? WHERE message_id = ?",
                    (resultat["etat"], moteur.en_json(resultat["pause"]), moteur.en_json(resultat["trace"]),
                     resultat["final"], moteur.en_json(resultat.get("contexte")), db.maintenant(), message_id))


def _tache(d: dict, decision: dict | None) -> None:
    """Exécutée dans la file du moteur : fait tourner l'agent puis range le résultat."""
    try:
        resultat = moteur.executer(d, decision)
    except Exception:  # noqa: BLE001 - ne jamais laisser une demande bloquée « en cours »
        moteur.journal.exception("Tâche interrompue")
        resultat = {"etat": "erreur", "pause": None, "trace": [], "final": moteur.INTERNE}
    if not resultat["trace"]:                 # garder les étapes déjà connues en cas d'erreur
        resultat["trace"] = json.loads(_ligne(d["message_id"])["trace"] or "[]")
    _enregistrer(d["message_id"], resultat)


def reprendre_apres_arret() -> int:
    """Au démarrage : une demande restée « en cours » a été coupée par l'arrêt du serveur."""
    with db.connexion() as cnx:
        return cnx.execute("UPDATE demandes SET etat = 'erreur', final = ?, maj_le = ? WHERE etat = 'en_cours'",
                           ("Traitement interrompu par l'arrêt du serveur. Rien n'a été envoyé ; relancez-le.",
                            db.maintenant())).rowcount


# ---------------------------------------------------------------- routes
@routeur.post("/relever", summary="Relever la boîte Gmail")
def relever(moi: Connecte) -> dict:
    r = moteur.gmail.lire_demandes_non_traitees(10)
    if not r.get("ok"):
        raise HTTPException(status.HTTP_502_BAD_GATEWAY,
                            "Lecture de la boîte Gmail impossible : vérifiez la connexion au compte Google.")
    nouvelles = 0
    with db.connexion() as cnx:
        for d in r["demandes"]:
            curseur = cnx.execute(
                "INSERT OR IGNORE INTO demandes (message_id, thread_id, expediteur, objet, rfc_message_id, corps, "
                "recue_le, maj_le) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
                (d["message_id"], d["thread_id"], d["expediteur"], d["objet"], d["rfc_message_id"], d["corps"],
                 db.maintenant(), db.maintenant()))
            nouvelles += curseur.rowcount
    return {"lues": r["nb_demandes"], "nouvelles": nouvelles}


@routeur.get("", response_model=list[Resume], summary="Lister les demandes")
def lister(_moi: Connecte, etat: Etat | None = None):
    sql, params = "SELECT * FROM demandes", []
    if etat:
        sql, params = sql + " WHERE etat = ?", [etat]
    with db.connexion() as cnx:
        lignes = cnx.execute(sql + " ORDER BY recue_le DESC, rowid DESC LIMIT 200", params).fetchall()
    return [_resume(dict(l)) for l in lignes]


@routeur.get("/{message_id}", response_model=Detail, summary="Détail d'une demande")
def detail(message_id: str, _moi: Connecte):
    d = _ligne(message_id)
    pause = json.loads(d["pause"]) if d["pause"] and d["etat"] == "pause" else None
    return Detail(**_resume(d).model_dump(), corps=(d["corps"] or "").strip(),
                  action=_action(pause, nom_seul(d["expediteur"])) if pause else None,
                  contexte=_contexte(d.get("contexte")),
                  etapes=json.loads(d["trace"] or "[]"), final=d["final"])


@routeur.put("/{message_id}/brouillon", summary="Corriger la réponse avant de valider")
def corriger(message_id: str, correction: Correction, moi: Connecte) -> dict:
    """Le texte corrigé remplace celui de l'agent. Le destinataire ne change jamais."""
    d = _ligne(message_id)
    pause = json.loads(d["pause"]) if d["pause"] else None
    if d["etat"] != "pause" or not pause or pause["action"] not in MODIFIABLES:
        raise HTTPException(status.HTTP_409_CONFLICT, "Aucune réponse à corriger pour cette demande.")
    corps = correction.corps.strip()
    if pause["action"] == "envoyer_brouillon":
        r = moteur.gmail.modifier_brouillon(pause["arguments"].get("draft_id", ""), corps)
        if not r.get("ok"):
            raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Gmail n'a pas accepté la correction : réessayez.")
    else:
        pause["arguments"]["texte"] = corps          # repris au moment de la validation (voir decider)
    pause["modifie"] = True
    with db.connexion() as cnx:
        cnx.execute("UPDATE demandes SET pause = ?, maj_le = ? WHERE message_id = ? AND etat = 'pause'",
                    (moteur.en_json(pause), db.maintenant(), message_id))
    db.journaliser(moi.id, "modifier_brouillon", message_id, "faite")
    return {"ok": True}


@routeur.post("/{message_id}/traiter", status_code=status.HTTP_202_ACCEPTED, summary="Traiter avec l'agent")
def traiter(message_id: str, moi: Connecte) -> dict:
    _verifier_fil_libre(message_id)
    precedent = _passer_en_cours(message_id, ("nouveau", "erreur"), moi.id)
    d = {**_ligne(message_id), "etat_precedent": precedent}
    moteur.soumettre(_tache, d, None)
    return {"etat": "en_cours"}


@routeur.post("/{message_id}/decision", status_code=status.HTTP_202_ACCEPTED, summary="Valider ou refuser")
def decider(message_id: str, decision: Decision, moi: Connecte) -> dict:
    avant = _ligne(message_id)
    _passer_en_cours(message_id, ("pause",), moi.id)
    pause = json.loads(avant["pause"]) if avant["pause"] else {}
    action = pause.get("action", "inconnue")
    commentaire = decision.commentaire.strip()
    db.journaliser(moi.id, action, message_id, "validee" if decision.ok else "refusee", commentaire)
    reponse = {"ok": decision.ok, "commentaire": "" if decision.ok else commentaire}
    if decision.ok and pause.get("modifie") and action == "repondre_whatsapp":
        # Texte corrigé par le conseiller, relu côté serveur (jamais envoyé par le navigateur ici).
        reponse["modifications"] = {"texte": pause["arguments"]["texte"]}
    moteur.soumettre(_tache, avant, reponse)
    return {"etat": "en_cours"}
