// Petit client de l'API FastAPI.
// Le jeton de session est dans un cookie HttpOnly posé par le serveur : le JavaScript
// ne le voit jamais (protection contre le vol de session). On ne stocke donc rien
// dans localStorage : le navigateur renvoie le cookie tout seul à chaque requête.

export class ErreurApi extends Error {
  constructor(statut, message) {
    super(message);
    this.statut = statut;
  }
}

// Prévenu quand la session expire (401), pour renvoyer vers la page de connexion.
let surSessionExpiree = () => {};
export function quandSessionExpiree(fonction) {
  surSessionExpiree = fonction;
}

function messageDe(corps, statut) {
  const detail = corps?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) return "Certains champs sont invalides.";   // erreurs de validation 422
  if (statut >= 500) return "Le serveur ne répond pas correctement. Réessayez dans un instant.";
  return "La requête a échoué.";
}

export async function api(chemin, { methode = "GET", json, formulaire, fichiers, silencieux401 = false } = {}) {
  const options = { method: methode, credentials: "same-origin", headers: {} };
  if (json !== undefined) {
    options.headers["Content-Type"] = "application/json";
    options.body = JSON.stringify(json);
  } else if (formulaire) {
    options.body = new URLSearchParams(formulaire);   // format attendu par /api/auth/connexion
  } else if (fichiers) {
    options.body = fichiers;                           // FormData : le navigateur fixe l'en-tête multipart
  }

  let reponse;
  try {
    reponse = await fetch(`/api${chemin}`, options);
  } catch {
    throw new ErreurApi(0, "Serveur injoignable : vérifiez qu'il est lancé (port 8001).");
  }

  if (reponse.status === 204) return null;
  const corps = await reponse.json().catch(() => null);
  if (!reponse.ok) {
    if (reponse.status === 401 && !silencieux401) surSessionExpiree();
    throw new ErreurApi(reponse.status, messageDe(corps, reponse.status));
  }
  return corps;
}
