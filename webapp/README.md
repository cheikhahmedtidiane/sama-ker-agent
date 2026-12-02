# Sama Kër · application web

Application conseiller de l'agent Sama Kër : un serveur **FastAPI** (`backend/`) qui expose
l'agent, et une interface **React** (`frontend/`). Tout tourne en local.

## Avancement

| Étape | État |
|---|---|
| 1. Maquette (« Onyx & Émeraude », mode sombre) | ✅ |
| 2. Serveur : socle et connexion des conseillers | ✅ |
| 3. Serveur : demandes, validation, catalogue, agenda, statistiques | ✅ |
| 4. Interface React : socle et connexion | ✅ |
| 5. Interface React : pages | ✅ |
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

Tests : `python -m pytest webapp/backend/tests -q` (Gmail, Agenda et l'agent y sont simulés : aucun appel réel).

## Lancer l'interface

Dans un **second terminal** (le serveur ci-dessus doit tourner) :

```powershell
cd webapp/frontend
npm install        # la première fois seulement
npm run dev
```

Puis ouvrir <http://localhost:5173> et se connecter avec le compte créé par `creer_compte`.

Pages :

- **Tableau de bord** : demandes par état, actions à valider, activité des 7 derniers jours, prochaines visites, état du catalogue ;
- **Demandes** : relève de la boîte, traitement par l'agent (suivi en direct), relecture du brouillon ou de la visite proposée, **Valider / Refuser** avec motif, étapes de l'agent ;
- **Catalogue** : recherche et filtres, ajout et modification d'un bien (loyer, disponibilité…), retrait (administrateurs) ;
- **Agenda** : visites de la semaine par jour et par conseiller, créneaux libres du lendemain, annulation d'une visite.

Interface : React 19 + Vite + Tailwind CSS 4 + icônes Lucide. Le thème « Onyx & Émeraude » est
défini dans `frontend/src/index.css`. En développement, Vite relaie `/api` vers le serveur
(port 8001) : interface et API ont la même origine, le cookie de session circule sans réglage CORS.

## Routes de l'API

Toutes exigent une session, sauf `/api/sante` et `/api/auth/connexion`.

| Domaine | Routes |
|---|---|
| Connexion | `POST /api/auth/connexion` · `POST /api/auth/deconnexion` · `GET /api/auth/moi` |
| Demandes | `POST /api/demandes/relever` · `GET /api/demandes` · `GET /api/demandes/{id}` · `POST /api/demandes/{id}/traiter` · `POST /api/demandes/{id}/decision` |
| Catalogue | `GET/POST /api/biens` · `GET /api/biens/quartiers` · `GET/PATCH/DELETE /api/biens/{id}` (suppression : admin) |
| Agenda | `GET /api/agenda/visites` · `GET /api/agenda/creneaux` · `DELETE /api/agenda/visites/{event_id}` |
| Tableau de bord | `GET /api/statistiques` |

**Parcours d'une demande** : *relever* (Gmail) → *traiter* (l'agent tourne en arrière-plan, ~30 s ;
l'état passe à `en_cours`) → `pause` quand l'agent veut envoyer ou créer une visite → *decision*
(valider ou refuser) → `fini` ou `transmis`. L'interface interroge `GET /api/demandes/{id}` pour
suivre l'état. C'est le même agent, la même mémoire (`memoire.db`) et le même catalogue
(`mcp_server/catalogue.db`) que l'interface Streamlit : un bien marqué loué ici disparaît
aussitôt des recherches de l'agent.

## Sécurité

- Mots de passe hachés avec **bcrypt** (jamais stockés en clair) ; 10 caractères minimum, lettres et chiffres ou symboles.
- Session dans un cookie **HttpOnly, SameSite=Strict** (inaccessible au JavaScript), valable 8 h ; jeton signé (JWT HS256).
- **5 échecs de connexion en 15 minutes** bloquent l'adresse ; même message que le compte existe ou non.
- Comptes et clé de signature rangés dans `~/.sama-ker/` (`webapp.db`, `webapp_cle.txt`), hors du dépôt et du cloud.
- Le serveur n'écoute que sur `127.0.0.1` ; en-têtes de sécurité (`nosniff`, `X-Frame-Options`, `no-store`).
- **Validation côté serveur** : l'action proposée par l'agent est rangée par le serveur au moment de la
  pause ; le navigateur n'envoie que « valider » ou « refuser » et ne peut pas changer ce qui sera exécuté.
  Une demande ne peut pas être lancée ou validée deux fois en même temps.
- **Journal** : chaque validation, refus ou annulation de visite est inscrit avec le nom du conseiller.
- L'adresse email des clients n'est jamais renvoyée à l'interface (seulement leur nom) ; les erreurs
  techniques restent dans la console du serveur.
- Requêtes SQL toujours paramétrées ; saisies vérifiées (types, bornes, longueurs).
- Côté interface : aucun jeton dans `localStorage` (le cookie HttpOnly est invisible au JavaScript) ;
  session expirée -> retour automatique à la page de connexion.
