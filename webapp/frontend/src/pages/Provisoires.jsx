// Pages remplies à l'étape 5.
import { BientotDisponible, EnTete } from "./Accueil";

function Provisoire({ titre, sousTitre }) {
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-7">
      <EnTete titre={titre} sousTitre={sousTitre} />
      <BientotDisponible titre={titre} />
    </div>
  );
}

export const Demandes = () => (
  <Provisoire titre="Demandes" sousTitre="Emails des clients, traités par l'agent et validés par vous." />
);
export const Catalogue = () => <Provisoire titre="Catalogue" sousTitre="Les biens que l'agent peut proposer." />;
export const Agenda = () => <Provisoire titre="Agenda" sousTitre="Les visites des conseillers." />;
