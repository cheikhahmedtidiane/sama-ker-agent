// Composants de base du thème Onyx & Émeraude.
import { useId } from "react";
import { LoaderCircle } from "lucide-react";

/** Logo Sama Kër : monogramme « toit + S » sur fond émeraude. */
export function Logo({ taille = 40 }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg aria-hidden="true" width={taille} height={taille} viewBox="0 0 48 48"
         className="shrink-0 drop-shadow-[0_0_16px_rgba(16,185,129,0.4)]">
      <defs>
        <linearGradient id={`logo${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#34D399" />
          <stop offset="1" stopColor="#059669" />
        </linearGradient>
      </defs>
      <rect width="48" height="48" rx="13" fill={`url(#logo${id})`} />
      <path d="M11 23.5 24 13l13 10.5" fill="none" stroke="#04130D" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M28.5 26.5c-1.2-1.4-3-2.1-4.9-2.1-2.6 0-4.4 1.3-4.4 3.2 0 4.4 9.8 2.6 9.8 7.4 0 2-2 3.6-5 3.6-2.2 0-4.2-.9-5.4-2.4"
            fill="none" stroke="#04130D" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="34" cy="34.5" r="2.6" fill="#04130D" />
    </svg>
  );
}

/** Mot d'accent des titres, en serif italique (« Bonjour *Aminata* »). */
export function Accent({ children, className = "" }) {
  return <span className={`serif text-[1.12em] italic text-emerald-200 ${className}`}>{children}</span>;
}

export function Bouton({ variante = "principal", chargement = false, className = "", children, ...props }) {
  const styles = {
    principal:
      "bg-gradient-to-b from-emeraude-clair to-emeraude text-emeraude-encre "
      + "shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_10px_28px_-12px_rgba(16,185,129,0.75)] "
      + "hover:brightness-110 hover:shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_14px_34px_-12px_rgba(16,185,129,0.9)]",
    secondaire:
      "border border-trait bg-white/[0.03] text-texte shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] "
      + "hover:border-zinc-600 hover:bg-white/[0.06]",
    fantome: "text-attenue hover:bg-white/5 hover:text-texte",
  };
  return (
    <button
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 font-semibold transition duration-200
        active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-60 disabled:active:scale-100
        ${styles[variante]} ${className}`}
      disabled={chargement || props.disabled}
      {...props}
    >
      {chargement && <LoaderCircle size={18} className="animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export function Champ({ id, libelle, action, ...props }) {
  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between">
        <label htmlFor={id} className="text-[13px] font-semibold text-zinc-300">{libelle}</label>
        {action}
      </div>
      <input
        id={id}
        className="h-12 rounded-xl border border-[#26262c] bg-champ px-3.5 text-[15px] text-texte outline-none transition
          placeholder:text-zinc-600 focus:border-emeraude focus:shadow-[0_0_0_4px_rgba(16,185,129,0.14)]"
        {...props}
      />
    </div>
  );
}

export function Chargement({ texte = "Chargement…" }) {
  return (
    <div className="flex min-h-[40vh] items-center justify-center gap-3 text-attenue">
      <LoaderCircle className="animate-spin text-emeraude" aria-hidden />
      {texte}
    </div>
  );
}
