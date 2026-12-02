// Briques partagées par les pages : chargement des données, badges d'état, cartes, dialogue.
import { useCallback, useEffect, useRef, useState } from "react";
import { AlertTriangle, Inbox, Mail, MessageCircle, X } from "lucide-react";
import { api } from "../api/client";
import { Bouton } from "./ui";

// ---------------------------------------------------------------- données
/** Charge `chemin` (ex. "/biens") ; `recharger()` relance la requête. null = ne rien charger. */
export function useDonnees(chemin) {
  const [etat, setEtat] = useState({ donnees: null, erreur: null, chargement: !!chemin });
  const version = useRef(0);

  const recharger = useCallback(async () => {
    if (!chemin) return;
    const v = ++version.current;
    setEtat((e) => ({ ...e, chargement: true }));
    try {
      const donnees = await api(chemin);
      if (v === version.current) setEtat({ donnees, erreur: null, chargement: false });
    } catch (err) {
      if (v === version.current) setEtat((e) => ({ ...e, erreur: err.message, chargement: false }));
    }
  }, [chemin]);

  useEffect(() => {
    recharger();
  }, [recharger]);

  return { ...etat, recharger };
}

/** Appelle `fonction` toutes les `ms` millisecondes tant que `actif` est vrai. */
export function useIntervalle(fonction, ms, actif) {
  const ref = useRef(fonction);
  ref.current = fonction;
  useEffect(() => {
    if (!actif) return undefined;
    const id = setInterval(() => ref.current(), ms);
    return () => clearInterval(id);
  }, [ms, actif]);
}

// ---------------------------------------------------------------- formats
const TZ = "Africa/Dakar";
export const fcfa = (n) => (n == null ? "—" : `${new Intl.NumberFormat("fr-FR").format(n)} F`);
export const heure = (iso) =>
  new Intl.DateTimeFormat("fr-FR", { hour: "2-digit", minute: "2-digit", timeZone: TZ }).format(new Date(iso));
export const jourCourt = (iso) =>
  new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: TZ }).format(new Date(iso));

export function ilYa(iso) {
  const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (minutes < 1) return "à l'instant";
  if (minutes < 60) return `il y a ${minutes} min`;
  const heures = Math.round(minutes / 60);
  if (heures < 24) return `il y a ${heures} h`;
  return jourCourt(iso);
}

export const initiales = (nom = "") =>
  nom.split(/\s+/).filter(Boolean).slice(0, 2).map((m) => m[0].toUpperCase()).join("") || "?";

// ---------------------------------------------------------------- états des demandes
export const ETATS = {
  nouveau: { libelle: "Nouvelle", classe: "bg-ciel/12 text-sky-300 border-ciel/25" },
  en_cours: { libelle: "L'agent travaille", classe: "bg-lavande/12 text-lavande-clair border-lavande/25", pulse: true },
  pause: { libelle: "À valider", classe: "bg-ambre/12 text-amber-300 border-ambre/25" },
  fini: { libelle: "Traitée", classe: "bg-emeraude/12 text-emeraude-clair border-emeraude/25" },
  transmis: { libelle: "Transmise au conseiller", classe: "bg-zinc-500/12 text-zinc-300 border-zinc-500/25" },
  erreur: { libelle: "Interrompue", classe: "bg-corail/12 text-rose-300 border-corail/25" },
};

export function BadgeEtat({ etat }) {
  const e = ETATS[etat] || ETATS.nouveau;
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${e.classe}`}>
      <span className={`h-1.5 w-1.5 rounded-full bg-current ${e.pulse ? "animate-pulse" : ""}`} />
      {e.libelle}
    </span>
  );
}

export function IconeCanal({ canal, taille = 14 }) {
  const Icone = canal === "whatsapp" ? MessageCircle : Mail;
  return <Icone size={taille} aria-label={canal === "whatsapp" ? "WhatsApp" : "Email"} />;
}

// ---------------------------------------------------------------- mise en forme
export function Carte({ titre, sousTitre, action, className = "", children }) {
  return (
    <section className={`rounded-2xl border border-trait bg-carte ${className}`}>
      {(titre || action) && (
        <header className="flex items-start justify-between gap-3 px-5 pb-1 pt-5">
          <div>
            <h2 className="text-[15px] font-bold">{titre}</h2>
            {sousTitre && <p className="mt-0.5 text-[13px] text-discret">{sousTitre}</p>}
          </div>
          {action}
        </header>
      )}
      <div className="p-5">{children}</div>
    </section>
  );
}

export function Vide({ icone: Icone = Inbox, titre, texte }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-10 text-center">
      <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-white/5">
        <Icone size={20} className="text-discret" aria-hidden />
      </span>
      <p className="font-semibold">{titre}</p>
      {texte && <p className="max-w-sm text-sm text-attenue">{texte}</p>}
    </div>
  );
}

export function Alerte({ children }) {
  if (!children) return null;
  return (
    <p role="alert" className="flex items-start gap-2 rounded-xl border border-corail/30 bg-corail/10 px-3.5 py-2.5 text-sm text-rose-300">
      <AlertTriangle size={16} className="mt-0.5 shrink-0" aria-hidden /> {children}
    </p>
  );
}

export function Squelette({ className = "" }) {
  return <div className={`animate-pulse rounded-xl bg-white/[0.04] ${className}`} />;
}

// ---------------------------------------------------------------- dialogue de confirmation
export function Dialogue({ ouvert, titre, texte, confirmer, libelleConfirmer = "Confirmer", danger, fermer, chargement }) {
  useEffect(() => {
    if (!ouvert) return undefined;
    const echap = (e) => e.key === "Escape" && fermer();
    window.addEventListener("keydown", echap);
    return () => window.removeEventListener("keydown", echap);
  }, [ouvert, fermer]);
  if (!ouvert) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label={titre}>
      <div className="absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={fermer} />
      <div className="relative w-full max-w-md rounded-2xl border border-trait bg-carte p-6 shadow-2xl">
        <button onClick={fermer} aria-label="Fermer" className="absolute right-3 top-3 rounded-lg p-1.5 text-discret hover:text-texte">
          <X size={18} />
        </button>
        <h2 className="pr-6 text-lg font-bold">{titre}</h2>
        <p className="mt-2 text-sm leading-relaxed text-attenue">{texte}</p>
        <div className="mt-6 flex justify-end gap-2">
          <Bouton variante="secondaire" className="h-10" onClick={fermer}>Annuler</Bouton>
          <Bouton
            className={`h-10 ${danger ? "!bg-corail !text-[#2a0710] hover:!bg-rose-300 !shadow-none" : ""}`}
            onClick={confirmer}
            chargement={chargement}
          >
            {libelleConfirmer}
          </Bouton>
        </div>
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- relève de la boîte
/** Bouton « Relever les messages » : lit Gmail puis appelle `apres(resultat)`. */
export function BoutonRelever({ apres }) {
  const [envoi, setEnvoi] = useState(false);
  const [message, setMessage] = useState("");
  async function relever() {
    setEnvoi(true);
    setMessage("");
    try {
      const r = await api("/demandes/relever", { methode: "POST" });
      setMessage(r.nouvelles ? `${r.nouvelles} nouvelle(s) demande(s)` : "Aucune nouvelle demande");
      apres?.(r);
    } catch (err) {
      setMessage(err.message);
    } finally {
      setEnvoi(false);
    }
  }
  return (
    <div className="flex flex-col items-end gap-1">
      <Bouton className="h-11" onClick={relever} chargement={envoi}>
        {!envoi && <Inbox size={18} aria-hidden />} Relever les messages
      </Bouton>
      {message && <span className="text-xs text-attenue" role="status">{message}</span>}
    </div>
  );
}
