import { Construction } from "lucide-react";
import { useSession } from "../auth/Session";

const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août",
              "septembre", "octobre", "novembre", "décembre"];

export function dateDuJour(d = new Date()) {
  const jour = d.getDate() === 1 ? "1er" : d.getDate();
  const texte = `${JOURS[d.getDay()]} ${jour} ${MOIS[d.getMonth()]} ${d.getFullYear()}`;
  return texte[0].toUpperCase() + texte.slice(1);
}

export function EnTete({ surtitre, titre, sousTitre, actions }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1.5">
        {surtitre && <span className="font-mono text-[13px] text-discret">{surtitre}</span>}
        <h1 className="text-[28px] font-extrabold tracking-[-0.03em] sm:text-[32px]">{titre}</h1>
        {sousTitre && <p className="text-[15px] text-attenue">{sousTitre}</p>}
      </div>
      {actions}
    </header>
  );
}

export function BientotDisponible({ titre }) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-trait bg-carte/60 px-6 py-16 text-center">
      <Construction className="text-lavande" aria-hidden />
      <p className="font-semibold">{titre}</p>
      <p className="max-w-md text-sm text-attenue">Cette page arrive à l'étape 5 : le serveur est déjà prêt.</p>
    </div>
  );
}

export default function Accueil() {
  const { conseiller } = useSession();
  const prenom = conseiller.nom.split(/\s+/)[0];
  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-7">
      <EnTete surtitre={dateDuJour()} titre={`Bonjour ${prenom}`} sousTitre="Voici l'activité de l'agence." />
      <BientotDisponible titre="Tableau de bord" />
    </div>
  );
}
