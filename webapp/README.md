# Sama Kër · application web

Application conseiller de l'agent Sama Kër : un serveur **FastAPI** (`backend/`) qui expose
l'agent, et une interface **React** (`frontend/`, à venir). Tout tourne en local.

## Avancement

| Étape | État |
|---|---|
| 1. Maquette (« Onyx & Émeraude », mode sombre) | ✅ |
| 2. Serveur : socle et connexion des conseillers | ✅ |
| 3. Serveur : demandes, validation, catalogue, agenda, statistiques | ⏳ |
| 4. Interface React : socle et connexion | ⏳ |
| 5. Interface React : pages | ⏳ |
| 6. WhatsApp (API officielle Meta) | ⏳ |
| 7. Sécurité, tests et finitions | ⏳ |

## Lancer le serveur

Depuis la racine du dépôt, venv activé :

```powershell
pip install -r requirements.txt -r webapp/requirements.txt
python -m webapp.backend.creer_compte --admin       # premier compte (mot de passe demandé au clavier)
uvicorn webapp.backend.main:app --reload --port 8001
```

Documentation interactive : <http://localhost:8001/docs>. Pour tester une route protégée :
bouton **Authorize**, adresse email dans `username`, mot de passe dans `password`.

Tests : `python -m pytest webapp/backend/tests -q`

## Sécurité

- Mots de passe hachés avec **bcrypt** (jamais stockés en clair) ; 10 caractères minimum, lettres et chiffres ou symboles.
- Session dans un cookie **HttpOnly, SameSite=Strict** (inaccessible au JavaScript), valable 8 h ; jeton signé (JWT HS256).
- **5 échecs de connexion en 15 minutes** bloquent l'adresse ; même message que le compte existe ou non.
- Comptes et clé de signature rangés dans `~/.sama-ker/` (`webapp.db`, `webapp_cle.txt`), hors du dépôt et du cloud.
- Le serveur n'écoute que sur `127.0.0.1` ; en-têtes de sécurité (`nosniff`, `X-Frame-Options`, `no-store`).
