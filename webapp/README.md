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
| 6. WhatsApp (API officielle Meta) | ✅ (code prêt ; configuration Meta à faire, voir plus bas) |
| 7. Sécurité, tests et finitions | ✅ |

## Démarrage rapide (mode production, un seul serveur)

Depuis la racine du dépôt, une fois les dépendances installées et le premier compte créé (voir plus bas) :

```powershell
powershell -ExecutionPolicy Bypass -File webapp\lancer.ps1
```

Le script construit l'interface si besoin, puis démarre le serveur : tout est sur <http://localhost:8001>
(interface, API et documentation `/docs`). Ajouter `-Construire` après une modification de l'interface.

## Lancer le serveur (développement)

Depuis la racine du dépôt, venv activé :

```powershell
pip install -r requirements.txt -r webapp/requirements.txt
python -m webapp.backend.creer_compte --admin       # premier compte (mot de passe demandé au clavier)
uvicorn webapp.backend.main:app --reload --port 8001
```

Documentation interactive : <http://localhost:8001/docs>. Pour tester une route protégée :
bouton **Authorize**, adresse email dans `username`, mot de passe dans `password`.

Tests : `python -m pytest webapp/backend/tests -q` (Gmail, Agenda et l'agent y sont simulés : aucun appel réel).

## Lancer l'interface (développement, rechargement à chaud)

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
- **Agenda** : visites de la semaine par jour et par conseiller, créneaux libres du lendemain, annulation d'une visite ;
- **Mon compte** (clic sur son nom) : changer son mot de passe ;
- **Équipe** (administrateurs) : créer un compte, changer un rôle, désactiver, réinitialiser un mot de passe ;
- **Journal** (administrateurs) : chaque validation, refus et action sensible, avec le nom du conseiller.

Interface : React 19 + Vite + Tailwind CSS 4 + icônes Lucide. Le thème « Onyx & Émeraude » est
défini dans `frontend/src/index.css`. En développement, Vite relaie `/api` vers le serveur
(port 8001) : interface et API ont la même origine, le cookie de session circule sans réglage CORS.

## Brancher WhatsApp (gratuit, numéro de test Meta)

Le canal WhatsApp utilise l'**API officielle WhatsApp Cloud** de Meta. Le numéro de test fourni
par Meta est gratuit et peut écrire à **5 numéros vérifiés** au plus. Règle WhatsApp : on ne peut répondre
librement à un client que dans les **24 h** qui suivent son dernier message.

**1. Créer l'application Meta** (une seule fois)
1. <https://developers.facebook.com> → *Mes applications* → *Créer une application* → cas d'usage
   **« Se connecter avec les clients via WhatsApp »**.
2. Menu *WhatsApp* → *Configuration de l'API* : noter l'**identifiant du numéro de téléphone** et
   générer un **jeton d'accès** temporaire (24 h). Ajouter son propre numéro dans les destinataires
   autorisés (code reçu par WhatsApp).
3. *Paramètres de l'application* → *Général* : noter la **clé secrète de l'application**.

**2. Ranger les secrets dans `~/.sama-ker/.env`** (jamais dans le dépôt) :

```
WHATSAPP_TOKEN=...                 # jeton d'accès
WHATSAPP_PHONE_NUMBER_ID=...       # identifiant du numéro de téléphone
WHATSAPP_APP_SECRET=...            # clé secrète de l'application (vérifie les signatures)
WHATSAPP_VERIFY_TOKEN=...          # phrase de votre choix, longue et aléatoire
```

Puis relancer le serveur : la barre latérale affiche « WhatsApp · réception auto ».

**3. Ouvrir un tunnel pour que Meta joigne le webhook** (le serveur reste sur `127.0.0.1`) :

```powershell
winget install --id Cloudflare.cloudflared
cloudflared tunnel --url http://127.0.0.1:8001
```

`cloudflared` affiche une adresse `https://xxxx.trycloudflare.com` (elle change à chaque lancement).
À travers ce tunnel, **seul le webhook répond** : la connexion, les demandes et le catalogue
renvoient 404 depuis Internet.

**4. Déclarer le webhook chez Meta** : *WhatsApp* → *Configuration* → *Webhook* :
- URL de rappel : `https://xxxx.trycloudflare.com/api/whatsapp/webhook`
- Jeton de vérification : la valeur de `WHATSAPP_VERIFY_TOKEN`
- Puis *Gérer* → s'abonner au champ **messages**.

**5. Tester** : écrire au numéro de test depuis un numéro autorisé. Le message apparaît dans
*Demandes* (badge WhatsApp, mise à jour toutes les 20 s) ; *Traiter avec l'agent* → l'agent
prépare la réponse → *Valider* l'envoie sur WhatsApp.

## Routes de l'API

Toutes exigent une session, sauf `/api/sante` et `/api/auth/connexion`.

| Domaine | Routes |
|---|---|
| Connexion | `POST /api/auth/connexion` · `POST /api/auth/deconnexion` · `GET /api/auth/moi` · `POST /api/auth/mot-de-passe` |
| Équipe (admin) | `GET/POST /api/equipe` · `PATCH /api/equipe/{id}` · `POST /api/equipe/{id}/mot-de-passe` · `GET /api/journal` |
| Demandes | `POST /api/demandes/relever` · `GET /api/demandes` · `GET /api/demandes/{id}` · `POST /api/demandes/{id}/traiter` · `POST /api/demandes/{id}/decision` |
| Catalogue | `GET/POST /api/biens` · `GET /api/biens/quartiers` · `GET/PATCH/DELETE /api/biens/{id}` (suppression : admin) |
| Agenda | `GET /api/agenda/visites` · `GET /api/agenda/creneaux` · `DELETE /api/agenda/visites/{event_id}` |
| Tableau de bord | `GET /api/statistiques` |
| WhatsApp | `GET/POST /api/whatsapp/webhook` (Meta, signé) · `GET /api/whatsapp/etat` |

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
- **WhatsApp** : chaque appel de Meta est vérifié par sa signature HMAC-SHA256 (faux messages refusés) ;
  le destinataire d'une réponse est fixé par le code (le client qui a écrit), jamais par le modèle ;
  chaque réponse passe par la validation du conseiller ; le numéro du client n'est pas affiché ;
  messages dupliqués ignorés ; une seule demande en cours par client ; à travers le tunnel, seul
  le webhook est joignable.
- L'adresse email des clients n'est jamais renvoyée à l'interface (seulement leur nom) ; les erreurs
  techniques restent dans la console du serveur.
- Requêtes SQL toujours paramétrées ; saisies vérifiées (types, bornes, longueurs).
- Côté interface : aucun jeton dans `localStorage` (le cookie HttpOnly est invisible au JavaScript) ;
  session expirée -> retour automatique à la page de connexion.
- **Sessions révocables** : se déconnecter, changer son mot de passe ou être désactivé invalide aussitôt
  tous les jetons déjà émis (même copiés ailleurs).
- **Garde-fous administrateur** : impossible de se retirer ses propres droits ; l'agence garde toujours
  au moins un administrateur actif.
- **Mode production** : politique de sécurité du contenu (CSP) stricte, seuls les scripts du serveur
  s'exécutent ; la page ne peut pas être affichée dans un cadre ; les fichiers servis ne peuvent pas
  sortir du dossier de l'interface.
- **Dépendances auditées** (`npm audit`, `pip-audit`) : aucune faille connue au 2 décembre 2026.

## Tests

`python -m pytest webapp/backend/tests -q` : **47 tests** (connexion, sessions, équipe, catalogue,
demandes et validation, agenda, tableau de bord, WhatsApp, mode production). Gmail, Google Agenda,
Meta et le modèle sont simulés : aucun appel réel, aucune donnée réelle touchée.
