import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { api, quandSessionExpiree } from "../api/client";

// Qui est connecté ? Partagé par toute l'application.
const Contexte = createContext(null);

export function SessionProvider({ children }) {
  const [conseiller, setConseiller] = useState(null);
  const [verification, setVerification] = useState(true);   // tant qu'on interroge /moi

  // Au chargement : une session (cookie) existe-t-elle déjà ?
  useEffect(() => {
    api("/auth/moi", { silencieux401: true })
      .then(setConseiller)
      .catch(() => setConseiller(null))
      .finally(() => setVerification(false));
  }, []);

  // Session expirée pendant l'utilisation : retour à la connexion.
  useEffect(() => quandSessionExpiree(() => setConseiller(null)), []);

  const connecter = useCallback(async (email, motDePasse) => {
    const r = await api("/auth/connexion", {
      methode: "POST",
      formulaire: { username: email, password: motDePasse },
      silencieux401: true,
    });
    setConseiller(r.conseiller);
  }, []);

  const deconnecter = useCallback(async () => {
    await api("/auth/deconnexion", { methode: "POST" }).catch(() => {});
    setConseiller(null);
  }, []);

  const valeur = useMemo(
    () => ({ conseiller, verification, connecter, deconnecter }),
    [conseiller, verification, connecter, deconnecter],
  );
  return <Contexte.Provider value={valeur}>{children}</Contexte.Provider>;
}

export function useSession() {
  return useContext(Contexte);
}
