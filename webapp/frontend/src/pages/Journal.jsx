// Journal (administrateurs) : qui a validé, refusé, annulé, créé un compte... et quand.
import { Check, ScrollText, Wrench, X } from "lucide-react";
import { Alerte, Squelette, Vide, ilYa, useDonnees } from "../components/commun";
import { EnTete } from "./Accueil";
import { Accent } from "../components/ui";

const ACTIONS = {
  envoyer_brouillon: "Réponse email",
  repondre_whatsapp: "Réponse WhatsApp",
  creer_visite: "Création de visite",
  deplacer_visite: "Déplacement de visite",
  annuler_visite: "Annulation de visite",
  creer_compte: "Création de compte",
  modifier_compte: "Modification de compte",
  reinitialiser_mot_de_passe: "Réinitialisation de mot de passe",
  changer_mot_de_passe: "Changement de mot de passe",
};

const DECISIONS = {
  validee: { libelle: "Validée", icone: Check, classe: "border-emeraude/25 bg-emeraude/12 text-emeraude-clair" },
  refusee: { libelle: "Refusée", icone: X, classe: "border-corail/25 bg-corail/12 text-rose-300" },
  faite: { libelle: "Faite", icone: Wrench, classe: "border-trait text-attenue" },
};

export default function Journal() {
  const journal = useDonnees("/journal?limite=300");
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <EnTete titre={<>Journal <Accent>des décisions</Accent></>} sousTitre="Chaque décision et chaque action sensible, avec le nom du conseiller." />
      <Alerte>{journal.erreur}</Alerte>
      <div className="overflow-hidden surface rounded-2xl">
        {!journal.donnees && !journal.erreur && <div className="p-5"><Squelette className="h-32" /></div>}
        {journal.donnees && !journal.donnees.length && (
          <Vide icone={ScrollText} dessin="boite" titre="Journal vide" texte="Les validations, refus et actions des conseillers apparaîtront ici." />
        )}
        <ul className="divide-y divide-trait-doux">
          {(journal.donnees || []).map((e) => {
            const d = DECISIONS[e.decision] || DECISIONS.faite;
            const Icone = d.icone;
            return (
              <li key={e.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-3 text-sm">
                <span className={`inline-flex w-24 shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${d.classe}`}>
                  <Icone size={12} aria-hidden /> {d.libelle}
                </span>
                <span className="min-w-40 flex-1 font-semibold">{ACTIONS[e.action] || e.action}</span>
                <span className="text-attenue">{e.conseiller || "—"}</span>
                <span className="w-28 text-right font-mono text-xs text-discret" title={e.le}>{ilYa(e.le)}</span>
                {e.commentaire && <p className="w-full pl-28 text-xs text-discret">« {e.commentaire} »</p>}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
