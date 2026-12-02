import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";
import { Building2, CalendarDays, Inbox, LayoutDashboard, LogOut, Menu, ScrollText, Users, X } from "lucide-react";
import { useSession } from "../auth/Session";
import { useDonnees } from "./commun";
import { Logo } from "./ui";

const LIENS = [
  { vers: "/", libelle: "Tableau de bord", icone: LayoutDashboard },
  { vers: "/demandes", libelle: "Demandes", icone: Inbox },
  { vers: "/catalogue", libelle: "Catalogue", icone: Building2 },
  { vers: "/agenda", libelle: "Agenda", icone: CalendarDays },
];
const LIENS_ADMIN = [
  { vers: "/equipe", libelle: "Équipe", icone: Users },
  { vers: "/journal", libelle: "Journal", icone: ScrollText },
];

function Lien({ vers, libelle, icone: Icone, fermer }) {
  return (
    <NavLink
      to={vers}
      end={vers === "/"}
      onClick={fermer}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-sm font-semibold transition ${
          isActive ? "bg-emeraude/10 text-texte" : "text-attenue hover:bg-white/5 hover:text-texte"
        }`
      }
    >
      {({ isActive }) => (
        <>
          <Icone size={18} className={isActive ? "text-emeraude-clair" : ""} aria-hidden />
          {libelle}
        </>
      )}
    </NavLink>
  );
}

function initiales(nom) {
  return nom.split(/\s+/).filter(Boolean).slice(0, 2).map((m) => m[0].toUpperCase()).join("");
}

function Canaux() {
  const { donnees } = useDonnees("/whatsapp/etat");
  const lignes = [
    { nom: "Gmail", actif: true, texte: "relève manuelle" },
    { nom: "WhatsApp", actif: !!donnees?.actif, texte: donnees?.actif ? "réception auto" : "non configuré" },
  ];
  return (
    <div className="flex flex-col gap-2.5 px-3">
      <span className="text-[11px] font-bold uppercase tracking-[0.1em] text-discret">Canaux</span>
      {lignes.map((c) => (
        <div key={c.nom} className="flex items-center gap-2.5 text-sm text-zinc-300">
          <span className={`h-2 w-2 rounded-full ${c.actif ? "bg-emeraude shadow-[0_0_8px_#10b981]" : "bg-zinc-600"}`} />
          {c.nom}
          <span className="ml-auto text-xs text-discret">{c.texte}</span>
        </div>
      ))}
    </div>
  );
}

function Navigation({ fermer }) {
  const { conseiller, deconnecter } = useSession();
  return (
    <nav className="flex h-full flex-col gap-7 overflow-y-auto p-5">
      <div className="flex items-center gap-3 px-1">
        <Logo taille={34} />
        <span className="text-[17px] font-extrabold tracking-tight">Sama Kër</span>
      </div>

      <div className="flex flex-col gap-1">
        {LIENS.map((l) => <Lien key={l.vers} {...l} fermer={fermer} />)}
        {conseiller.role === "admin" && (
          <>
            <span className="mt-4 px-3 pb-1 text-[11px] font-bold uppercase tracking-[0.1em] text-discret">Administration</span>
            {LIENS_ADMIN.map((l) => <Lien key={l.vers} {...l} fermer={fermer} />)}
          </>
        )}
      </div>

      <Canaux />

      <div className="mt-auto flex flex-col gap-3">
        <div className="flex flex-col gap-1 rounded-2xl border border-[#2a2540] bg-lavande/7 p-3.5">
          <span className="flex items-center gap-2 text-[13px] font-bold text-lavande-clair">
            <span className="h-[7px] w-[7px] rounded-full bg-lavande" /> Agent Sama Kër
          </span>
          <span className="text-xs text-attenue">Rien ne part sans votre validation.</span>
        </div>
        <div className="flex items-center gap-2.5 rounded-xl p-2">
          <NavLink to="/compte" onClick={fermer} title="Mon compte"
                   className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg transition hover:opacity-80">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#2d3748] bg-[#1f2937] text-[13px] font-bold text-zinc-200">
            {initiales(conseiller.nom)}
          </div>
          <div className="flex min-w-0 flex-col">
            <span className="truncate text-sm font-semibold">{conseiller.nom}</span>
            <span className="text-xs text-discret">{conseiller.role === "admin" ? "Administrateur" : "Conseiller"}</span>
          </div>
          </NavLink>
          <button
            onClick={deconnecter}
            title="Se déconnecter"
            aria-label="Se déconnecter"
            className="ml-auto rounded-lg p-2 text-discret transition hover:bg-white/5 hover:text-texte"
          >
            <LogOut size={17} />
          </button>
        </div>
      </div>
    </nav>
  );
}

export default function MiseEnPage() {
  const [menuOuvert, setMenuOuvert] = useState(false);
  return (
    <div className="flex min-h-screen bg-onyx">
      {/* Barre latérale (écran large) */}
      <aside className="sticky top-0 hidden h-screen w-64 shrink-0 border-r border-trait-doux bg-[#0c0c0e] lg:block">
        <Navigation />
      </aside>

      {/* Menu mobile */}
      {menuOuvert && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/60" onClick={() => setMenuOuvert(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 border-r border-trait-doux bg-[#0c0c0e]">
            <button onClick={() => setMenuOuvert(false)} aria-label="Fermer le menu"
                    className="absolute right-3 top-4 rounded-lg p-2 text-attenue hover:text-texte">
              <X size={20} />
            </button>
            <Navigation fermer={() => setMenuOuvert(false)} />
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center gap-3 border-b border-trait-doux px-4 py-3 lg:hidden">
          <button onClick={() => setMenuOuvert(true)} aria-label="Ouvrir le menu"
                  className="rounded-lg p-2 text-attenue hover:text-texte">
            <Menu size={22} />
          </button>
          <Logo taille={28} />
          <span className="font-extrabold tracking-tight">Sama Kër</span>
        </header>
        <main className="flex-1 px-4 py-6 sm:px-10 sm:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
