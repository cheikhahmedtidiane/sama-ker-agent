import { useState } from "react";
import { NavLink, useLocation, useOutlet } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import { Building2, CalendarDays, Inbox, LayoutDashboard, LogOut, Menu, ScrollText, Users, X } from "lucide-react";
import { useSession } from "../auth/Session";
import { Avatar, useDonnees, useIntervalle } from "./commun";
import { Logo } from "./ui";

const LIENS = [
  { vers: "/", libelle: "Tableau de bord", icone: LayoutDashboard },
  { vers: "/demandes", libelle: "Demandes", icone: Inbox, compteur: true },
  { vers: "/catalogue", libelle: "Catalogue", icone: Building2 },
  { vers: "/agenda", libelle: "Agenda", icone: CalendarDays },
];
const LIENS_ADMIN = [
  { vers: "/equipe", libelle: "Équipe", icone: Users },
  { vers: "/journal", libelle: "Journal", icone: ScrollText },
];

function Lien({ vers, libelle, icone: Icone, fermer, groupe, badge }) {
  return (
    <NavLink to={vers} end={vers === "/"} onClick={fermer}
             className={({ isActive }) => `group relative flex items-center gap-3 rounded-[10px] px-3 py-2.5 text-sm font-semibold transition-colors ${
               isActive ? "text-texte" : "text-attenue hover:text-texte"}`}>
      {({ isActive }) => (
        <>
          {isActive && (
            <motion.span layoutId={`actif-${groupe}`} transition={{ type: "spring", stiffness: 500, damping: 38 }}
                         className="absolute inset-0 rounded-[10px] border border-emeraude/20 bg-gradient-to-r from-emeraude/15 to-emeraude/[0.03]">
              <span className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-emeraude shadow-[0_0_12px_#10b981]" />
            </motion.span>
          )}
          {!isActive && <span className="absolute inset-0 rounded-[10px] bg-white/0 transition group-hover:bg-white/[0.04]" />}
          <Icone size={18} className={`relative ${isActive ? "text-emeraude-clair" : ""}`} aria-hidden />
          <span className="relative flex-1">{libelle}</span>
          {badge > 0 && (
            <span className="relative min-w-[22px] rounded-full bg-ambre px-1.5 py-px text-center text-[11px] font-bold text-[#1f1300]"
                  title={`${badge} à valider`}>{badge}</span>
          )}
        </>
      )}
    </NavLink>
  );
}

function Canaux() {
  const { donnees } = useDonnees("/whatsapp/etat");
  const lignes = [
    { nom: "Gmail", actif: true, texte: "relève manuelle" },
    { nom: "WhatsApp", actif: !!donnees?.actif, texte: donnees?.actif ? "réception auto" : "non configuré" },
  ];
  return (
    <div className="flex flex-col gap-2.5 px-3">
      <span className="text-[11px] font-bold uppercase tracking-[0.12em] text-discret">Canaux</span>
      {lignes.map((c) => (
        <div key={c.nom} className="flex items-center gap-2.5 text-sm text-zinc-300">
          <span className="relative flex h-2 w-2">
            {c.actif && <span className="onde absolute inset-0 rounded-full bg-emeraude" />}
            <span className={`relative h-2 w-2 rounded-full ${c.actif ? "bg-emeraude" : "bg-zinc-600"}`} />
          </span>
          {c.nom}
          <span className="ml-auto text-xs text-discret">{c.texte}</span>
        </div>
      ))}
    </div>
  );
}

function Navigation({ fermer, groupe }) {
  const { conseiller, deconnecter } = useSession();
  const aValider = useDonnees("/demandes?etat=pause");
  useIntervalle(aValider.recharger, 30000, true);
  const badge = aValider.donnees?.length || 0;

  return (
    <nav className="flex h-full flex-col gap-7 overflow-y-auto p-5">
      <div className="flex items-center gap-3 px-1">
        <Logo taille={34} />
        <div className="flex flex-col leading-tight">
          <span className="text-[17px] font-extrabold tracking-tight">Sama Kër</span>
          <span className="text-[10px] font-semibold uppercase tracking-[0.14em] text-discret">Espace conseiller</span>
        </div>
      </div>

      <div className="flex flex-col gap-1">
        {LIENS.map((l) => <Lien key={l.vers} {...l} fermer={fermer} groupe={groupe} badge={l.compteur ? badge : 0} />)}
        {conseiller.role === "admin" && (
          <>
            <span className="mt-4 px-3 pb-1 text-[11px] font-bold uppercase tracking-[0.12em] text-discret">Administration</span>
            {LIENS_ADMIN.map((l) => <Lien key={l.vers} {...l} fermer={fermer} groupe={groupe} />)}
          </>
        )}
      </div>

      <Canaux />

      <div className="mt-auto flex flex-col gap-3">
        <div className="relative overflow-hidden rounded-2xl border border-lavande/20 bg-gradient-to-br from-lavande/[0.12] via-lavande/[0.04] to-transparent p-3.5">
          <div aria-hidden className="absolute -right-6 -top-6 h-20 w-20 rounded-full bg-lavande/20 blur-2xl" />
          <span className="relative flex items-center gap-2 text-[13px] font-bold text-lavande-clair">
            <span className="relative flex h-2 w-2">
              <span className="onde absolute inset-0 rounded-full bg-lavande" />
              <span className="relative h-2 w-2 rounded-full bg-lavande" />
            </span>
            Agent actif
          </span>
          <span className="relative mt-1 block text-xs text-attenue">Rien ne part sans votre validation.</span>
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-transparent p-1.5 transition hover:border-trait hover:bg-white/[0.02]">
          <NavLink to="/compte" onClick={fermer} title="Mon compte" className="flex min-w-0 flex-1 items-center gap-2.5 rounded-lg">
            <Avatar nom={conseiller.nom} taille={36} />
            <div className="flex min-w-0 flex-col">
              <span className="truncate text-sm font-semibold">{conseiller.nom}</span>
              <span className="text-xs text-discret">{conseiller.role === "admin" ? "Administrateur" : "Conseiller"}</span>
            </div>
          </NavLink>
          <button onClick={deconnecter} title="Se déconnecter" aria-label="Se déconnecter"
                  className="rounded-lg p-2 text-discret transition hover:bg-white/5 hover:text-rose-300">
            <LogOut size={17} />
          </button>
        </div>
      </div>
    </nav>
  );
}

export default function MiseEnPage() {
  const [menuOuvert, setMenuOuvert] = useState(false);
  const lieu = useLocation();
  const page = useOutlet();

  return (
    <div className="flex min-h-screen">
      {/* Barre latérale (écran large) */}
      <aside className="verre sticky top-0 hidden h-screen w-64 shrink-0 border-r border-white/[0.06] lg:block">
        <Navigation groupe="bureau" />
      </aside>

      {/* Menu mobile */}
      <AnimatePresence>
        {menuOuvert && (
          <div className="fixed inset-0 z-40 lg:hidden">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                        className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setMenuOuvert(false)} />
            <motion.aside initial={{ x: -300 }} animate={{ x: 0 }} exit={{ x: -300 }}
                          transition={{ type: "spring", stiffness: 400, damping: 40 }}
                          className="absolute inset-y-0 left-0 w-72 border-r border-white/[0.06] bg-[#0c0c0e]">
              <button onClick={() => setMenuOuvert(false)} aria-label="Fermer le menu"
                      className="absolute right-3 top-4 z-10 rounded-lg p-2 text-attenue hover:text-texte">
                <X size={20} />
              </button>
              <Navigation fermer={() => setMenuOuvert(false)} groupe="mobile" />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="verre sticky top-0 z-30 flex items-center gap-3 border-b border-white/[0.06] px-4 py-3 lg:hidden">
          <button onClick={() => setMenuOuvert(true)} aria-label="Ouvrir le menu"
                  className="rounded-lg p-2 text-attenue hover:text-texte">
            <Menu size={22} />
          </button>
          <Logo taille={28} />
          <span className="font-extrabold tracking-tight">Sama Kër</span>
        </header>
        <main className="flex-1 px-4 py-6 sm:px-10 sm:py-9">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={lieu.pathname}
                        initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }}
                        transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}>
              {page}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
    </div>
  );
}
