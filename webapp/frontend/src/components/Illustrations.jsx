// Illustrations au trait (dégradé émeraude -> lavande) pour les pages vides.
import { useId } from "react";

const DESSINS = {
  // Tout est à jour : coche dans un cercle, étincelles
  ajour: (t) => (
    <>
      <circle cx="100" cy="88" r="38" stroke={t} />
      <path d="m84 88 11 11 21-22" stroke={t} strokeWidth="3" />
      <path d="M150 46l3 8 8 3-8 3-3 8-3-8-8-3 8-3zM46 120l2 5 5 2-5 2-2 5-2-5-5-2 5-2z" fill="#C4B5FD" fillOpacity=".8" stroke="none" />
      <path d="M60 150h80" stroke={t} strokeOpacity=".4" />
    </>
  ),
  // Aucune visite : calendrier et petit soleil
  visite: (t) => (
    <>
      <rect x="58" y="52" width="84" height="78" rx="10" stroke={t} />
      <path d="M58 74h84M80 42v18M120 42v18" stroke={t} />
      <circle cx="100" cy="102" r="12" stroke={t} />
      <path d="M100 82v-4M100 126v-4M80 102h-4M124 102h-4" stroke={t} strokeOpacity=".6" />
    </>
  ),
  // Aucun bien : maison et loupe
  bien: (t) => (
    <>
      <path d="M56 98 100 62l44 36v44H56z" stroke={t} />
      <path d="M88 142v-22h24v22" stroke={t} />
      <circle cx="136" cy="128" r="16" stroke={t} fill="#09090B" />
      <path d="m148 140 12 12" stroke={t} strokeWidth="3" />
    </>
  ),
  // Boîte vide : plateau de courrier et enveloppe qui flotte
  boite: (t) => (
    <>
      <path d="M50 112h28l8 12h28l8-12h28v26a8 8 0 0 1-8 8H58a8 8 0 0 1-8-8z" stroke={t} />
      <path d="M50 112l14-36h72l14 36" stroke={t} strokeOpacity=".7" />
      <rect x="78" y="40" width="44" height="30" rx="5" stroke={t} />
      <path d="m78 44 22 15 22-15" stroke={t} />
    </>
  ),
};

/** Illustration vectorielle : nom parmi « ajour », « visite », « bien », « boite ». */
export default function Illustration({ nom = "boite", taille = 150 }) {
  const id = useId().replace(/:/g, "");
  const trait = `url(#t${id})`;
  return (
    <svg aria-hidden="true" viewBox="0 0 200 170" width={taille} height={taille * 0.85}
         fill="none" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <defs>
        <linearGradient id={`t${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#34D399" />
          <stop offset="1" stopColor="#A78BFA" />
        </linearGradient>
        <radialGradient id={`g${id}`} cx=".5" cy=".55" r=".5">
          <stop offset="0" stopColor="#10B981" stopOpacity=".18" />
          <stop offset="1" stopColor="#10B981" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="100" cy="92" rx="90" ry="70" fill={`url(#g${id})`} stroke="none" />
      {(DESSINS[nom] || DESSINS.boite)(trait)}
    </svg>
  );
}
