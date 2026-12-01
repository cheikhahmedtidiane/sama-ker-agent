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


async def _etape(outils_agent: list, d: dict, entree, reprise_apres_erreur: bool = False) -> dict:
    """Fait tourner le graphe jusqu'à la prochaine pause ou la fin. Renvoie le nouvel état."""
    async with AsyncSqliteSaver.from_conn_string(str(MEMOIRE)) as memoire:
        app = construire_graphe(outils_agent, checkpointer=memoire)
        config = {"configurable": {"thread_id": d["thread_id"]}, "recursion_limit": MAX_ETAPES,
                  "callbacks": [TraceurJSONL()]}
        if reprise_apres_erreur:
            # Après une erreur (quota, arrêt du serveur), on repart du dernier point sauvegardé
            # au lieu de renvoyer l'email : pas de doublon dans la mémoire du fil.
            sauvegarde = await app.aget_state(config)
            if sauvegarde.interrupts:
                return {"etat": "pause", "pause": sauvegarde.interrupts[0].value,
                        "trace": trace_de(sauvegarde.values.get("messages", [])), "final": None}
            if sauvegarde.next:
                entree = None
        with cal.pour_le_client(d["expediteur"]):   # l'agent ne voit que les visites de cet expéditeur
            res = await app.ainvoke(entree, config)
    trace = trace_de(res["messages"])
    if pauses := res.get("__interrupt__"):
        return {"etat": "pause", "pause": pauses[0].value, "trace": trace, "final": None}
    transmis = any(e["outil"] == "transmettre_conseiller" for e in trace)
    return {"etat": "transmis" if transmis else "fini", "pause": None, "trace": trace,
            "final": res["messages"][-1].content}


def executer(d: dict, decision: dict | None) -> dict:
    """Premier passage (decision=None) ou reprise après la décision du conseiller."""
    try:
        outils_agent = outils()            # chargés AVANT la boucle du graphe (une boucle à la fois)
        if decision is not None:
            return _executer(_etape(outils_agent, d, Command(resume=decision)))
        reprise = d.get("etat_precedent") == "erreur"
        return _executer(_etape(outils_agent, d, {"messages": [("user", message_pour(d))]},
                                reprise_apres_erreur=reprise))
    except GraphRecursionError:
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
