// Composants de base du thème Onyx & Émeraude.
import { Home, LoaderCircle } from "lucide-react";

export function Logo({ taille = 40 }) {
  return (
    <div
      className="flex shrink-0 items-center justify-center rounded-xl bg-emeraude shadow-[0_0_24px_rgba(16,185,129,0.45)]"
      style={{ width: taille, height: taille }}
    >
      <Home size={taille * 0.55} strokeWidth={2.2} className="text-emeraude-encre" aria-hidden />
    </div>
  );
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
