// Présentation des biens : couverture (photo ou illustration), fiche en carte, mini-fiche.
import { useId } from "react";
import { Bot, ImagePlus, MapPin, Sofa, BedDouble } from "lucide-react";
import { fcfa } from "./commun";

export const libelleBien = (b) =>
  b.type === "appartement"
    ? `F${b.pieces}${b.meuble ? " meublé" : ""}`
    : `${b.type[0].toUpperCase()}${b.type.slice(1)}${b.meuble ? " meublé" : ""}`;

const TEINTES = {
  emeraude: ["#0B2A22", "#0F3D30", "#34D399"],
  lavande: ["#1C1730", "#2A2147", "#C4B5FD"],
  ambre: ["#2A1E0B", "#3B2A10", "#FCD34D"],
  ciel: ["#0B1F2A", "#0F2F40", "#7DD3FC"],
};
const ORDRE = Object.keys(TEINTES);
const teinteDe = (id = "") => ORDRE[[...id].reduce((s, c) => s + c.charCodeAt(0), 0) % ORDRE.length];

function Silhouette({ type, c1, t }) {
  if (type === "villa") {
    return (
      <>
        <path d="M80 140V96l50-32 50 32v44z" fill={c1} stroke={t} strokeOpacity=".55" />
        <rect x="118" y="110" width="24" height="30" rx="2" fill={t} fillOpacity=".25" />
        <rect x="94" y="104" width="16" height="14" rx="2" fill={t} fillOpacity=".7" />
        <rect x="150" y="104" width="16" height="14" rx="2" fill={t} fillOpacity=".7" />
        <ellipse cx="214" cy="132" rx="26" ry="5" fill={t} fillOpacity=".25" />
        <path d="M214 132v-34m0 0c-10-2-16 4-18 10m18-10c10-2 16 4 18 10m-18-10c-4-8 0-14 6-16" stroke={t} strokeOpacity=".7" fill="none" strokeWidth="2" />
      </>
    );
  }
  if (type === "studio") {
    return (
      <>
        <rect x="104" y="58" width="92" height="82" rx="4" fill={c1} stroke={t} strokeOpacity=".55" />
        <rect x="118" y="72" width="64" height="40" rx="3" fill={t} fillOpacity=".2" />
        <path d="M150 72v40M118 92h64" stroke={t} strokeOpacity=".5" />
        <rect x="138" y="118" width="24" height="22" rx="2" fill={t} fillOpacity=".55" />
      </>
    );
  }
  if (type === "chambre") {
    return (
      <>
        <rect x="92" y="96" width="116" height="34" rx="6" fill={c1} stroke={t} strokeOpacity=".55" />
        <rect x="100" y="84" width="34" height="18" rx="5" fill={t} fillOpacity=".45" />
        <path d="M92 130v12M208 130v12" stroke={t} strokeOpacity=".6" strokeWidth="3" strokeLinecap="round" />
        <circle cx="196" cy="62" r="12" fill={t} fillOpacity=".3" />
      </>
    );
  }
  return (
    <>
      <rect x="96" y="44" width="70" height="96" rx="4" fill={c1} stroke={t} strokeOpacity=".55" />
      {Array.from({ length: 12 }, (_, i) => (
        <rect key={i} x={106 + (i % 3) * 18} y={56 + Math.floor(i / 3) * 18} width="10" height="10" rx="1.5"
              fill={t} fillOpacity={(i * 7) % 5 ? 0.75 : 0.18} />
      ))}
      <rect x="168" y="78" width="46" height="62" rx="3" fill={c1} stroke={t} strokeOpacity=".35" />
      {Array.from({ length: 6 }, (_, i) => (
        <rect key={i} x={176 + (i % 2) * 18} y={88 + Math.floor(i / 2) * 16} width="9" height="8" rx="1.5"
              fill={t} fillOpacity={i % 3 ? 0.6 : 0.15} />
      ))}
    </>
  );
}

/** Couverture d'un bien : sa photo si l'agence en a mis une, sinon une illustration (jamais une fausse photo). */
export function Couverture({ bien, hauteur = 150, className = "" }) {
  const id = useId().replace(/:/g, "");
  if (bien.photo) {
    return (
      <img src={`/api/biens/${bien.id}/photo?v=${bien.photo}`} alt={`Photo de ${libelleBien(bien)}, ${bien.quartier}`}
           loading="lazy" className={`block w-full object-cover ${className}`} style={{ height: hauteur }} />
    );
  }
  const [c1, c2, t] = TEINTES[teinteDe(bien.id)];
  return (
    <svg aria-hidden="true" viewBox="0 0 300 150" preserveAspectRatio="xMidYMid slice"
         className={`block w-full ${className}`} style={{ height: hauteur }}>
      <defs>
        <linearGradient id={`c${id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={c2} /><stop offset="1" stopColor="#0D0D10" /></linearGradient>
        <radialGradient id={`h${id}`} cx=".75" cy=".15" r=".6"><stop offset="0" stopColor={t} stopOpacity=".35" /><stop offset="1" stopColor={t} stopOpacity="0" /></radialGradient>
      </defs>
      <rect width="300" height="150" fill={`url(#c${id})`} />
      <rect width="300" height="150" fill={`url(#h${id})`} />
      <path d="M0 140h300" stroke={t} strokeOpacity=".25" />
      <Silhouette type={bien.type} c1={c1} t={t} />
    </svg>
  );
}

export function PastilleDispo({ disponible }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border bg-black/60 px-2.5 py-0.5 text-[11px] font-bold backdrop-blur ${
      disponible ? "border-emeraude/35 text-emerald-300" : "border-zinc-500/30 text-zinc-400"}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${disponible ? "bg-emeraude-clair shadow-[0_0_8px_#34d399]" : "bg-zinc-500"}`} />
      {disponible ? "Disponible" : "Loué"}
    </span>
  );
}

/** Fiche d'un bien en carte (vue « Cartes » du catalogue). */
export function CarteBien({ bien, ouvrir, surligne }) {
  return (
    <button type="button" onClick={() => ouvrir(bien)} title={bien.description || undefined}
            className={`surface group flex w-full flex-col overflow-hidden rounded-2xl text-left transition duration-300 hover:-translate-y-1 hover:border-zinc-600 ${
              bien.disponible ? "" : "opacity-75"} ${surligne ? "ring-2 ring-emeraude/60" : ""}`}>
      <div className="relative overflow-hidden">
        <Couverture bien={bien} hauteur={150} className="transition duration-500 group-hover:scale-[1.04]" />
        <div className="absolute inset-x-3 top-3 flex items-center justify-between">
          <span className="rounded-lg border border-white/10 bg-black/60 px-2 py-0.5 font-mono text-[11px] font-semibold text-zinc-200 backdrop-blur">{bien.id}</span>
          <PastilleDispo disponible={bien.disponible} />
        </div>
        {!bien.photo && (
          <span className="absolute bottom-2.5 right-3 flex items-center gap-1 text-[10px] text-white/50 opacity-0 transition group-hover:opacity-100">
            <ImagePlus size={12} aria-hidden /> ajouter une photo
          </span>
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2.5 p-4">
        <div className="flex items-baseline justify-between gap-3">
          <h3 className="truncate text-[15px] font-bold tracking-tight">{libelleBien(bien)}</h3>
          <span className="whitespace-nowrap font-mono text-[15px] font-bold">
            {fcfa(bien.loyer)}<span className="font-sans text-[11px] font-medium text-discret">/mois</span>
          </span>
        </div>
        <p className="flex items-center gap-1.5 truncate text-[12.5px] text-attenue">
          <MapPin size={13} className="shrink-0 text-discret" aria-hidden /> {bien.quartier} · {bien.adresse}
        </p>
        <div className="mt-auto flex items-center gap-2 border-t border-white/[0.05] pt-2.5 text-xs text-zinc-300">
          <span className="flex items-center gap-1 whitespace-nowrap"><BedDouble size={13} className="text-discret" aria-hidden />{bien.pieces} pièce{bien.pieces > 1 ? "s" : ""}</span>
          <span className="text-zinc-600">·</span>
          <span className="flex items-center gap-1 whitespace-nowrap"><Sofa size={13} className="text-discret" aria-hidden />{bien.meuble ? "Meublé" : "Non meublé"}</span>
        </div>
      </div>
    </button>
  );
}

/** Mini-fiche (bloc de validation : biens proposés par l'agent). */
export function MiniFiche({ bien }) {
  return (
    <div className="flex gap-3 rounded-xl border border-white/[0.07] bg-white/[0.02] p-2">
      <div className="w-[76px] shrink-0 overflow-hidden rounded-lg sm:w-[104px]"><Couverture bien={bien} hauteur={78} /></div>
      <div className="flex min-w-0 flex-1 flex-col gap-0.5 py-0.5 pr-1">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-sm font-bold">{libelleBien(bien)}</span>
          <span className="shrink-0 whitespace-nowrap font-mono text-[11px] text-emeraude-clair">{bien.id}</span>
        </div>
        <span className="truncate text-xs text-attenue">{bien.quartier} · {bien.adresse}</span>
        <div className="mt-auto flex items-center justify-between gap-2">
          <span className="whitespace-nowrap font-mono text-sm font-bold">{fcfa(bien.loyer)}</span>
          {bien.disponible === false
            ? <span className="text-[11px] font-semibold text-rose-300">plus disponible</span>
            : <span className="text-[11px] text-discret">{bien.pieces} p. · {bien.meuble ? "meublé" : "non meublé"}</span>}
        </div>
      </div>
    </div>
  );
}

export const IconeAgent = Bot;
