"""Serveur web Sama Kër (FastAPI).

Lancement (depuis la racine du dépôt, venv activé) :
    uvicorn webapp.backend.main:app --reload --port 8001

Documentation interactive : http://localhost:8001/docs
Le port 8001 laisse le 8000 au serveur MCP en mode HTTP.

Mode production : après  npm run build  (dans webapp/frontend), ce serveur sert aussi
l'interface React (dossier dist) : un seul serveur, une seule adresse, http://localhost:8001.
"""

from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles

from webapp.backend import agenda, auth, catalogue, config, db, demandes, equipe, statistiques, whatsapp


@asynccontextmanager
async def demarrage(app: FastAPI):
    db.initialiser()
    if n := demandes.reprendre_apres_arret():
        print(f"{n} demande(s) coupée(s) par le dernier arrêt du serveur : à relancer.")
    if db.nombre_conseillers() == 0:
        print("Aucun compte : créez le premier avec  python -m webapp.backend.creer_compte --admin")
    yield


app = FastAPI(
    title="Sama Kër · API",
    version="0.3.0",
    summary="Serveur de l'application conseiller : demandes, validation, catalogue, agenda.",
    lifespan=demarrage,
)

# L'interface React (Vite, port 5173) appelle l'API avec le cookie de session.
app.add_middleware(CORSMiddleware, allow_origins=config.ORIGINES_AUTORISEES, allow_credentials=True,
                   allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"], allow_headers=["Content-Type", "Authorization"])


CHEMIN_WEBHOOK = "/api/whatsapp/webhook"
INTERFACE = Path(__file__).resolve().parents[1] / "frontend" / "dist"
CSP = ("default-src 'self'; script-src 'self'; style-src 'self' https://fonts.googleapis.com; "
       "font-src https://fonts.gstatic.com; img-src 'self' data: https://tile.openstreetmap.org; connect-src 'self'; "
       "frame-ancestors 'none'; base-uri 'self'; form-action 'self'; object-src 'none'")


@app.middleware("http")
async def entetes_securite(request: Request, appel_suivant):
    # Le tunnel Cloudflare (pour que Meta joigne le webhook) ajoute l'en-tête cf-ray.
    # Depuis Internet, SEUL le webhook WhatsApp est joignable ; le reste de l'API
    # (connexion, demandes, catalogue...) ne répond qu'en local.
    if ("cf-ray" in request.headers or "cf-connecting-ip" in request.headers) \
            and request.url.path != CHEMIN_WEBHOOK:
        return JSONResponse({"detail": "Introuvable."}, status_code=404)
    reponse = await appel_suivant(request)
    reponse.headers.setdefault("X-Content-Type-Options", "nosniff")
    reponse.headers.setdefault("X-Frame-Options", "DENY")
    reponse.headers.setdefault("Referrer-Policy", "same-origin")
    if request.url.path.startswith("/api/"):
        reponse.headers.setdefault("Cache-Control", "no-store")
    elif not request.url.path.startswith(("/docs", "/redoc", "/openapi.json")):
        # Interface React : seuls nos propres scripts s'exécutent (protection contre l'injection
        # de code), polices Google autorisées, page impossible à afficher dans un cadre.
        reponse.headers.setdefault("Content-Security-Policy", CSP)
    return reponse


app.include_router(auth.routeur)
app.include_router(catalogue.routeur)
app.include_router(demandes.routeur)
app.include_router(agenda.routeur)
app.include_router(statistiques.routeur)
app.include_router(whatsapp.routeur)
app.include_router(equipe.routeur)
app.include_router(equipe.routeur_journal)


def _page_interface() -> FileResponse:
    """index.html n'est jamais mis en cache : après une mise à jour, le navigateur charge
    aussitôt la nouvelle version (les fichiers de /assets changent de nom à chaque construction)."""
    return FileResponse(INTERFACE / "index.html", headers={"Cache-Control": "no-cache"})


if (INTERFACE / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=INTERFACE / "assets"), name="assets")


@app.get("/", include_in_schema=False)
def accueil():
    """L'interface si elle a été construite (npm run build), sinon la documentation."""
    return _page_interface() if (INTERFACE / "index.html").is_file() else RedirectResponse("/docs")


@app.get("/api/sante", tags=["Système"], summary="Le serveur répond-il ?")
def sante():
    return {"ok": True, "version": app.version}


@app.get("/{chemin:path}", include_in_schema=False)
def interface(chemin: str):
    """Pages de l'interface (/demandes, /catalogue...) : React gère la navigation."""
    if chemin.startswith("api/") or not (INTERFACE / "index.html").is_file():
        return JSONResponse({"detail": "Introuvable."}, status_code=404)
    fichier = (INTERFACE / chemin).resolve()
    if fichier.is_file() and INTERFACE in fichier.parents:      # logo.svg... jamais hors de dist
        return FileResponse(fichier)
    return _page_interface()
