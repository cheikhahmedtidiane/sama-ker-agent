// Mon compte : informations et changement du mot de passe.
import { useState } from "react";
import { KeyRound } from "lucide-react";
import { api } from "../api/client";
import { useSession } from "../auth/Session";
import { Alerte, Carte } from "../components/commun";
import { Bouton, Champ, Accent } from "../components/ui";
import { EnTete } from "./Accueil";

export default function MonCompte() {
  const { conseiller } = useSession();
  const [f, setF] = useState({ actuel: "", nouveau: "", confirmation: "" });
  const [erreur, setErreur] = useState("");
  const [succes, setSucces] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const maj = (cle) => (e) => setF((x) => ({ ...x, [cle]: e.target.value }));

  async function envoyer(e) {
    e.preventDefault();
    setErreur("");
    setSucces("");
    if (f.nouveau !== f.confirmation) {
      setErreur("Les deux saisies du nouveau mot de passe diffèrent.");
      return;
    }
    setEnvoi(true);
    try {
      await api("/auth/mot-de-passe", { methode: "POST", json: { actuel: f.actuel, nouveau: f.nouveau } });
      setSucces("Mot de passe changé. Vos autres sessions (autres navigateurs, autres appareils) sont fermées.");
      setF({ actuel: "", nouveau: "", confirmation: "" });
    } catch (err) {
      setErreur(err.message);
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <EnTete titre={<>Mon <Accent>compte</Accent></>} sousTitre={`${conseiller.nom} · ${conseiller.email} · ${conseiller.role === "admin" ? "Administrateur" : "Conseiller"}`} />
      <Carte titre="Changer de mot de passe" sousTitre="10 caractères minimum, lettres et chiffres ou symboles.">
        <form onSubmit={envoyer} className="flex max-w-md flex-col gap-4">
          <Champ id="actuel" libelle="Mot de passe actuel" type="password" required autoComplete="current-password"
                 value={f.actuel} onChange={maj("actuel")} />
          <Champ id="nouveau" libelle="Nouveau mot de passe" type="password" required autoComplete="new-password"
                 value={f.nouveau} onChange={maj("nouveau")} />
          <Champ id="confirmation" libelle="Confirmer le nouveau mot de passe" type="password" required autoComplete="new-password"
                 value={f.confirmation} onChange={maj("confirmation")} />
          <Alerte>{erreur}</Alerte>
          {succes && <p role="status" className="rounded-xl border border-emeraude/25 bg-emeraude/[0.07] px-3.5 py-2.5 text-sm text-emeraude-clair">{succes}</p>}
          <Bouton type="submit" className="h-11 self-start" chargement={envoi}>
            {!envoi && <KeyRound size={17} aria-hidden />} Changer le mot de passe
          </Bouton>
        </form>
      </Carte>
    </div>
  );
}
