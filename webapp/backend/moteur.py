"""Le moteur : fait tourner l'agent LangGraph pour le serveur web, en arrière-plan.

Une demande se traite en ~30 s (appels au modèle, au catalogue, à l'agenda) : la requête
HTTP ne l'attend pas. `lancer()` met le travail dans une file et répond tout de suite ;
l'interface suit l'état de la demande (nouveau -> en_cours -> pause / fini...).

Comme dans l'interface Streamlit :
  - quand l'agent veut agir (envoyer, créer une visite), le graphe se met en PAUSE
    (interrupt) ; l'action proposée est rangée dans la demande (colonne `pause`) ;
  - la décision du conseiller reprend le graphe avec Command(resume=...) ;
  - entre les deux, l'état du graphe est gardé par le checkpointer SQLite (memoire.db),
    même si le serveur redémarre.

Un seul fil de travail : les demandes passent l'une après l'autre (quota Groq, et la
mémoire SQLite n'aime pas les écritures simultanées).
"""

import asyncio
import json
import logging
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

RACINE = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(RACINE / "mcp_server"))

from groq import APIStatusError  # noqa: E402
from langchain_core.messages import AIMessage, HumanMessage, ToolMessage  # noqa: E402
from langgraph.checkpoint.sqlite.aio import AsyncSqliteSaver  # noqa: E402
from langgraph.errors import GraphRecursionError  # noqa: E402
from langgraph.types import Command  # noqa: E402

from agent import tools_calendar as cal  # noqa: E402
from agent import tools_gmail as gmail  # noqa: E402
from agent.graph import MAX_ETAPES, construire_graphe  # noqa: E402
from agent.main import MEMOIRE, message_pour  # noqa: E402
from agent.outils import charger_outils  # noqa: E402
from agent.traces import TraceurJSONL  # noqa: E402
from agent.validation import outils_langgraph  # noqa: E402
from webapp.backend import whatsapp  # noqa: E402

journal = logging.getLogger("sama_ker.moteur")

_file = ThreadPoolExecutor(max_workers=1, thread_name_prefix="agent")
_outils: list | None = None

QUOTA = ("Le service d'IA a atteint sa limite d'utilisation. Rien n'a été envoyé sans votre validation ; "
         "relancez le traitement dans quelques minutes.")
INTERNE = "Le traitement s'est arrêté sur une erreur technique. Rien n'a été envoyé ; relancez-le."


def _nouvelle_boucle():
    """Boucle asyncio du fil de travail. Sous Windows, il faut la boucle « Proactor » pour
    lancer le serveur MCP en sous-processus (stdio)."""
    return asyncio.ProactorEventLoop() if sys.platform == "win32" else asyncio.new_event_loop()


def _executer(coroutine):
    with asyncio.Runner(loop_factory=_nouvelle_boucle) as runner:
        return runner.run(coroutine)


def outils() -> list:
    """Outils de l'agent (catalogue via MCP, agenda, Gmail), chargés une seule fois."""
    global _outils
    if _outils is None:
        _outils = _executer(charger_outils())
    return _outils


# ---------------------------------------------------------------- canal WhatsApp
def creer_visite_whatsapp(debut: str, id_bien: str, adresse: str, client_nom: str,
                          conseiller: str | None = None) -> dict:
    """Inscrit une visite de 45 minutes dans l'agenda d'un conseiller.

    Action d'ÉCRITURE : elle n'est exécutée qu'après l'accord d'un conseiller.
    À utiliser uniquement quand le client a CONFIRMÉ un créneau proposé.
    Le numéro WhatsApp du client est ajouté automatiquement à la visite.

    Args:
        debut: Début de la visite, format AAAA-MM-JJTHH:MM (heure de Dakar), ex. "2026-11-19T16:30".
        id_bien: Référence du bien visité, ex. "SK-001".
        adresse: Adresse exacte du bien, telle que renvoyée par detail_bien.
        client_nom: Nom du client.
        conseiller: Nom du conseiller ; par défaut, le premier conseiller libre.
    """
    # Le client est fixé par le code (pour_le_client) : lister_visites le retrouvera ensuite.
    return cal.creer_visite(debut, id_bien, adresse, client_nom,
                            client_email=cal._client_courant.get(), conseiller=conseiller)


creer_visite_whatsapp.__name__ = "creer_visite"


def outils_whatsapp(tous: list) -> list:
    """Mêmes biens et même agenda que pour les emails, mais sans Gmail : la réponse part
    par repondre_whatsapp. Les écritures restent derrière la validation du conseiller."""
    catalogue = [o for o in tous if o.name in ("rechercher_biens", "detail_bien")]
    return catalogue + outils_langgraph(
        [cal.lister_creneaux_libres, cal.lister_visites_du_client, whatsapp.transmettre_conseiller_whatsapp],
        [creer_visite_whatsapp, cal.deplacer_visite, cal.annuler_visite, whatsapp.repondre_whatsapp])


def est_whatsapp(d: dict) -> bool:
    return d.get("canal") == "whatsapp"


# ---------------------------------------------------------------- une étape du graphe
def trace_de(messages: list) -> list[dict]:
    """Étapes de l'échange en cours : un élément par appel d'outil, avec son issue."""
    dernier = max((i for i, m in enumerate(messages) if isinstance(m, HumanMessage)), default=0)
    resultats = {m.tool_call_id: str(m.content) for m in messages[dernier:] if isinstance(m, ToolMessage)}
    etapes = []
    for m in messages[dernier:]:
        if isinstance(m, AIMessage):
            for appel in m.tool_calls:
                r = resultats.get(appel["id"])
                if r is None:
                    issue = "en_attente"
                elif "refus_conseiller" in r:
                    issue = "refusee"
                elif '"ok": false' in r.lower() or "'ok': False" in r:
                    issue = "echec"
                else:
                    issue = "ok"
                etapes.append({"outil": appel["name"], "issue": issue})
    return etapes


def _contenu_json(contenu) -> dict | list | None:
    """Résultat d'un outil : texte JSON, ou liste de blocs (outils MCP) dont le texte est du JSON."""
    if isinstance(contenu, list):
        contenu = "".join(b.get("text", "") if isinstance(b, dict) else str(b) for b in contenu)
    try:
        return json.loads(contenu)
    except (TypeError, ValueError):
        return None


def contexte_de(messages: list) -> dict:
    """Ce que les OUTILS ont réellement renvoyé pendant l'échange en cours : biens du catalogue
    et créneaux libres. Montré au conseiller à côté de la réponse proposée (rien d'inventé)."""
    dernier = max((i for i, m in enumerate(messages) if isinstance(m, HumanMessage)), default=0)
    biens, creneaux, texte = {}, {}, ""
    for m in messages[dernier:]:
        if isinstance(m, AIMessage):
            for appel in m.tool_calls:
                if appel["name"] in ("creer_brouillon", "repondre_whatsapp"):
                    texte = str(appel["args"].get("corps") or appel["args"].get("texte") or "")
        if not isinstance(m, ToolMessage):
            continue
        r = _contenu_json(m.content)
        if not isinstance(r, dict) or not r.get("ok"):
            continue
        for b in r.get("biens", []) + ([r["bien"]] if isinstance(r.get("bien"), dict) else []):
            if isinstance(b, dict) and b.get("id"):
                biens[b["id"]] = b
        for c in r.get("creneaux", []):
            if isinstance(c, dict) and c.get("debut"):
                creneaux[c["debut"]] = {"debut": c["debut"], "libelle": c.get("libelle", "")}
    cites = [b for i, b in biens.items() if i in texte]      # les biens que la réponse cite vraiment
    return {"biens": (cites or list(biens.values()))[:4], "creneaux": list(creneaux.values())[:8]}


async def _etape(outils_agent: list, d: dict, entree, reprise_apres_erreur: bool = False) -> dict:
    """Fait tourner le graphe jusqu'à la prochaine pause ou la fin. Renvoie le nouvel état."""
    async with AsyncSqliteSaver.from_conn_string(str(MEMOIRE)) as memoire:
        app = construire_graphe(outils_agent, checkpointer=memoire,
                                consignes=whatsapp.CONSIGNES if est_whatsapp(d) else "")
        config = {"configurable": {"thread_id": d["thread_id"]}, "recursion_limit": MAX_ETAPES,
                  "callbacks": [TraceurJSONL()]}
        if reprise_apres_erreur:
            # Après une erreur (quota, arrêt du serveur), on repart du dernier point sauvegardé
            # au lieu de renvoyer l'email : pas de doublon dans la mémoire du fil.
            sauvegarde = await app.aget_state(config)
            if sauvegarde.interrupts:
                return {"etat": "pause", "pause": sauvegarde.interrupts[0].value,
                        "trace": trace_de(sauvegarde.values.get("messages", [])), "final": None,
                        "contexte": contexte_de(sauvegarde.values.get("messages", []))}
            if sauvegarde.next:
                entree = None
        # Le client en cours est fixé par le code : l'agent ne voit que SES visites et ne
        # peut répondre sur WhatsApp qu'à SON numéro.
        numero = whatsapp.numero_de(d["expediteur"]) if est_whatsapp(d) else None
        with cal.pour_le_client(d["expediteur"]), whatsapp.pour_le_numero(numero):
            res = await app.ainvoke(entree, config)
    trace = trace_de(res["messages"])
    if pauses := res.get("__interrupt__"):
        return {"etat": "pause", "pause": pauses[0].value, "trace": trace, "final": None,
                "contexte": contexte_de(res["messages"])}
    transmis = any(e["outil"] == "transmettre_conseiller" for e in trace)
    return {"etat": "transmis" if transmis else "fini", "pause": None, "trace": trace,
            "final": res["messages"][-1].content}


def executer(d: dict, decision: dict | None) -> dict:
    """Premier passage (decision=None) ou reprise après la décision du conseiller."""
    try:
        outils_agent = outils()            # chargés AVANT la boucle du graphe (une boucle à la fois)
        if est_whatsapp(d):
            outils_agent = outils_whatsapp(outils_agent)
        if decision is not None:
            return _executer(_etape(outils_agent, d, Command(resume=decision)))
        reprise = d.get("etat_precedent") == "erreur"
        message = whatsapp.message_pour(d) if est_whatsapp(d) else message_pour(d)
        return _executer(_etape(outils_agent, d, {"messages": [("user", message)]},
                                reprise_apres_erreur=reprise))
    except GraphRecursionError:
        if not est_whatsapp(d):
            gmail.transmettre_conseiller(d["message_id"], "demande trop complexe pour l'agent")
        return {"etat": "transmis", "pause": None, "trace": [],
                "final": "Demande trop complexe pour l'agent : transmise à un conseiller."}
    except APIStatusError as e:
        if e.status_code in (413, 429):
            return {"etat": "erreur", "pause": None, "trace": [], "final": QUOTA}
        journal.exception("Erreur du service d'IA")
        return {"etat": "erreur", "pause": None, "trace": [], "final": INTERNE}
    except Exception:  # noqa: BLE001 - le détail va dans la console du serveur, pas à l'écran
        journal.exception("Erreur pendant le traitement de %s", d["message_id"])
        return {"etat": "erreur", "pause": None, "trace": [], "final": INTERNE}


# ---------------------------------------------------------------- file de travail
def soumettre(fonction, *args):
    """Met un travail dans la file (remplacé par un appel direct dans les tests)."""
    return _file.submit(fonction, *args)


def en_json(valeur) -> str | None:
    return None if valeur is None else json.dumps(valeur, ensure_ascii=False, default=str)
