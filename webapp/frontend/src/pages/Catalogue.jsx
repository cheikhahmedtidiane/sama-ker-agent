// Catalogue : les biens que l'agent peut proposer. Ajout, modification, retrait.
import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BedDouble, Building, Building2, DoorOpen, Home, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { api } from "../api/client";
import { useSession } from "../auth/Session";
import { Alerte, Apparition, Compteur, Dialogue, Portail, Squelette, Vide, fcfa, useDonnees } from "../components/commun";
import { useNotifier } from "../components/Notifications";
import { Bouton, Accent } from "../components/ui";
import { EnTete } from "./Accueil";

const TYPES = ["appartement", "studio", "villa", "chambre"];
const VIERGE = { type: "appartement", quartier: "", adresse: "", pieces: 3, loyer: "", meuble: false, disponible: true, description: "" };

const ICONES = { appartement: Building, studio: DoorOpen, villa: Home, chambre: BedDouble };

const libelleBien = (b) =>
  b.type === "appartement" ? `F${b.pieces}${b.meuble ? " meublé" : ""}` : `${b.type[0].toUpperCase()}${b.type.slice(1)}${b.meuble ? " meublé" : ""}`;

const champClasse =
  "h-10 w-full rounded-lg border border-[#26262c] bg-champ px-3 text-sm text-texte outline-none transition focus:border-emeraude focus:shadow-[0_0_0_3px_rgba(16,185,129,0.14)]";

function Libelle({ texte, children }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold text-attenue">{texte}</span>
      {children}
    </label>
  );
}

function Interrupteur({ texte, valeur, changer }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 text-sm">
      {texte}
      <button type="button" role="switch" aria-checked={valeur} onClick={() => changer(!valeur)}
              className={`relative h-6 w-11 rounded-full transition ${valeur ? "bg-emeraude shadow-[0_0_12px_rgba(16,185,129,0.5)]" : "bg-zinc-700"}`}>
        <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${valeur ? "left-[22px]" : "left-0.5"}`} />
      </button>
    </label>
  );
}

function Formulaire({ bien, quartiers, fermer, apres, estAdmin }) {
  const nouveau = !bien.id;
  const [f, setF] = useState({ ...VIERGE, ...bien, description: bien.description || "" });
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  const [confirmer, setConfirmer] = useState(false);
  const maj = (cle) => (valeur) => setF((x) => ({ ...x, [cle]: valeur }));

  async function enregistrer(e) {
    e.preventDefault();
    setEnvoi(true);
    setErreur("");
    const corps = { ...f, pieces: Number(f.pieces), loyer: Number(f.loyer), description: f.description.trim() || null };
    delete corps.id;
    try {
      const r = await api(nouveau ? "/biens" : `/biens/${bien.id}`, { methode: nouveau ? "POST" : "PATCH", json: corps });
      apres(r.id);
    } catch (err) {
      setErreur(err.message);
    } finally {
      setEnvoi(false);
    }
  }

  async function retirer() {
    setEnvoi(true);
    try {
      await api(`/biens/${bien.id}`, { methode: "DELETE" });
      apres(null);
    } catch (err) {
      setErreur(err.message);
      setConfirmer(false);
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <form onSubmit={enregistrer} className="flex h-full flex-col gap-4 overflow-y-auto p-6">
      <header className="flex items-center justify-between">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.14em] text-discret">{nouveau ? "Nouveau bien" : bien.id}</p>
          <h2 className="text-lg font-bold tracking-tight">{nouveau ? "Ajouter un bien" : `Modifier ${libelleBien(bien)}`}</h2>
        </div>
        <button type="button" onClick={fermer} aria-label="Fermer" className="rounded-lg p-1.5 text-discret hover:text-texte"><X size={18} /></button>
      </header>

      <div className="grid grid-cols-2 gap-3">
        <Libelle texte="Type">
          <select className={champClasse} value={f.type} onChange={(e) => maj("type")(e.target.value)}>
            {TYPES.map((t) => <option key={t} value={t}>{t[0].toUpperCase() + t.slice(1)}</option>)}
          </select>
        </Libelle>
        <Libelle texte="Pièces">
          <input className={champClasse} type="number" min={1} max={20} required value={f.pieces}
                 onChange={(e) => maj("pieces")(e.target.value)} />
        </Libelle>
      </div>
      <Libelle texte="Quartier">
        <input className={champClasse} list="quartiers" required minLength={2} maxLength={40} value={f.quartier}
               onChange={(e) => maj("quartier")(e.target.value)} placeholder="ex. Mermoz" />
        <datalist id="quartiers">{quartiers.map((q) => <option key={q} value={q} />)}</datalist>
      </Libelle>
      <Libelle texte="Adresse">
        <input className={champClasse} required minLength={3} maxLength={120} value={f.adresse}
               onChange={(e) => maj("adresse")(e.target.value)} placeholder="ex. Rue MZ-12, Mermoz" />
      </Libelle>
      <Libelle texte="Loyer (F CFA / mois)">
        <input className={`${champClasse} font-mono`} type="number" min={1} required value={f.loyer}
               onChange={(e) => maj("loyer")(e.target.value)} placeholder="350000" />
      </Libelle>
      <div className="flex flex-col gap-3 rounded-xl bg-white/[0.025] p-3.5">
        <Interrupteur texte="Meublé" valeur={f.meuble} changer={maj("meuble")} />
        <Interrupteur texte="Disponible à la location" valeur={f.disponible} changer={maj("disponible")} />
      </div>
      <Libelle texte="Description">
        <textarea className={`${champClasse} h-24 resize-none py-2`} maxLength={500} value={f.description}
                  onChange={(e) => maj("description")(e.target.value)} />
      </Libelle>

      <Alerte>{erreur}</Alerte>

      <div className="mt-auto flex flex-wrap gap-2 border-t border-white/[0.06] pt-4">
        <Bouton type="submit" className="h-10" chargement={envoi && !confirmer}>Enregistrer</Bouton>
        <Bouton type="button" variante="secondaire" className="h-10" onClick={fermer}>Annuler</Bouton>
        {!nouveau && estAdmin && (
          <Bouton type="button" variante="fantome" className="ml-auto h-10 !text-rose-300" onClick={() => setConfirmer(true)}>
            <Trash2 size={16} aria-hidden /> Retirer
          </Bouton>
        )}
      </div>

      <Dialogue ouvert={confirmer} fermer={() => setConfirmer(false)} confirmer={retirer} chargement={envoi} danger
                titre={`Retirer ${bien.id} du catalogue ?`} libelleConfirmer="Retirer définitivement"
                texte="Le bien sera supprimé et l'agent ne pourra plus le proposer. Pour une simple location, préférez « Disponible : non »." />
    </form>
  );
}

export default function Catalogue() {
  const { conseiller } = useSession();
  const biens = useDonnees("/biens");
  const quartiers = useDonnees("/biens/quartiers");
  const [filtres, setFiltres] = useState({ texte: "", quartier: "", type: "", loyerMax: "", dispo: false });
  const [edition, setEdition] = useState(null);       // null, {} (nouveau) ou un bien
  const [surligne, setSurligne] = useState(null);
  const notifier = useNotifier();

  useEffect(() => {
    if (!surligne) return undefined;
    const t = setTimeout(() => setSurligne(null), 2500);
    return () => clearTimeout(t);
  }, [surligne]);

  const liste = useMemo(() => {
    const t = filtres.texte.trim().toLowerCase();
    return (biens.donnees || []).filter((b) =>
      (!t || [b.id, b.quartier, b.adresse, b.description].some((v) => v?.toLowerCase().includes(t)))
      && (!filtres.quartier || b.quartier === filtres.quartier)
      && (!filtres.type || b.type === filtres.type)
      && (!filtres.loyerMax || b.loyer <= Number(filtres.loyerMax))
      && (!filtres.dispo || b.disponible));
  }, [biens.donnees, filtres]);

  const total = biens.donnees?.length ?? 0;
  const dispo = biens.donnees?.filter((b) => b.disponible).length ?? 0;
  const maj = (cle) => (e) => setFiltres((f) => ({ ...f, [cle]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  function apresEnregistrement(id) {
    notifier(id ? `${id} enregistré : l'agent voit déjà la mise à jour.` : "Bien retiré du catalogue.");
    setEdition(null);
    setSurligne(id);
    biens.recharger();
    quartiers.recharger();
  }

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6">
      <EnTete titre={<>Catalogue <Accent>de l'agence</Accent></>}
              sousTitre="Les biens que l'agent peut proposer : seuls les biens disponibles sont cités aux clients."
              actions={<Bouton className="h-11" onClick={() => setEdition({})}><Plus size={18} aria-hidden /> Ajouter un bien</Bouton>} />

      <Apparition rang={1} className="grid grid-cols-3 gap-3 sm:max-w-xl">
        {[["Biens", total, "text-texte"], ["Disponibles", dispo, "text-emeraude-clair"], ["Loués", total - dispo, "text-zinc-400"]].map(([l, v, c]) => (
          <div key={l} className="surface rounded-xl px-4 py-3">
            <p className="text-xs font-semibold text-discret">{l}</p>
            <Compteur valeur={biens.donnees ? v : null} className={`text-2xl font-extrabold ${c}`} />
          </div>
        ))}
      </Apparition>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-discret" aria-hidden />
          <input className={`${champClasse} pl-9`} placeholder="Rechercher (réf., adresse, description…)"
                 value={filtres.texte} onChange={maj("texte")} aria-label="Rechercher" />
        </div>
        <select className={`${champClasse} !w-auto`} value={filtres.quartier} onChange={maj("quartier")} aria-label="Quartier">
          <option value="">Quartier : tous</option>
          {(quartiers.donnees || []).map((q) => <option key={q} value={q}>{q}</option>)}
        </select>
        <select className={`${champClasse} !w-auto`} value={filtres.type} onChange={maj("type")} aria-label="Type">
          <option value="">Type : tous</option>
          {TYPES.map((t) => <option key={t} value={t}>{t[0].toUpperCase() + t.slice(1)}</option>)}
        </select>
        <input className={`${champClasse} !w-36 font-mono`} type="number" min={0} step={10000} placeholder="Loyer max"
               value={filtres.loyerMax} onChange={maj("loyerMax")} aria-label="Loyer maximal" />
        <label className="flex h-10 items-center gap-2 rounded-lg border border-[#26262c] px-3 text-sm text-attenue">
          <input type="checkbox" className="accent-emerald-500" checked={filtres.dispo} onChange={maj("dispo")} />
          Disponibles uniquement
        </label>
      </div>

      <div>
        <div className="surface @container overflow-hidden rounded-2xl">
          <div className="hidden grid-cols-[70px_1.7fr_0.9fr_108px_100px_36px] gap-3 border-b border-white/[0.06] bg-white/[0.015] px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.1em] text-discret @xl:grid">
            <span>Réf.</span><span>Bien</span><span>Quartier</span><span className="text-right">Loyer</span><span>Statut</span><span />
          </div>
          {biens.erreur && <div className="p-4"><Alerte>{biens.erreur}</Alerte></div>}
          {biens.chargement && !biens.donnees && <div className="flex flex-col gap-2 p-4">{[1, 2, 3, 4].map((i) => <Squelette key={i} className="h-12" />)}</div>}
          {biens.donnees && !liste.length && <Vide icone={Building2} dessin="bien" titre="Aucun bien" texte="Aucun bien ne correspond à ces filtres." />}
          <ul className="divide-y divide-white/[0.04]">
            {liste.map((b) => (
              <li key={b.id}
                  className={`grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 px-5 py-3 transition @xl:grid-cols-[70px_1.7fr_0.9fr_108px_100px_36px] ${
                    edition?.id === b.id ? "bg-emeraude/[0.06]" : surligne === b.id ? "bg-emeraude/10" : "hover:bg-white/[0.02]"
                  }`}>
                <span className="font-mono text-[13px] text-emeraude-clair">{b.id}</span>
                <div className="col-span-2 flex min-w-0 items-center gap-3 @xl:col-span-1">
                  {(() => {
                    const Icone = ICONES[b.type] || Building2;
                    return (
                      <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                        b.disponible ? "border-emeraude/20 bg-emeraude/[0.08] text-emeraude-clair" : "border-trait bg-white/[0.02] text-zinc-500"}`}>
                        <Icone size={16} aria-hidden />
                      </span>
                    );
                  })()}
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{libelleBien(b)}</p>
                    <p className="truncate text-xs text-discret">{b.adresse}</p>
                  </div>
                </div>
                <span className="text-sm text-zinc-300">{b.quartier}</span>
                <span className="font-mono text-sm @xl:text-right">{fcfa(b.loyer)}</span>
                <span>
                  <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                    b.disponible ? "border-emeraude/25 bg-emeraude/12 text-emeraude-clair" : "border-zinc-500/25 bg-zinc-500/12 text-zinc-400"
                  }`}>
                    <span className="h-1.5 w-1.5 rounded-full bg-current" /> {b.disponible ? "Disponible" : "Loué"}
                  </span>
                </span>
                <button onClick={() => setEdition(b)} aria-label={`Modifier ${b.id}`}
                        className="justify-self-end rounded-lg p-2 text-discret transition hover:bg-white/5 hover:text-texte">
                  <Pencil size={16} />
                </button>
              </li>
            ))}
          </ul>
        </div>

      </div>

      {/* Tiroir d'édition (glisse depuis la droite) */}
      <Portail>
      <AnimatePresence>
        {edition && (
          <div className="fixed inset-0 z-40" role="dialog" aria-modal="true" aria-label="Édition d'un bien">
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                        className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setEdition(null)} />
            <motion.aside initial={{ x: 480 }} animate={{ x: 0 }} exit={{ x: 480 }}
                          transition={{ type: "spring", stiffness: 380, damping: 40 }}
                          className="surface absolute inset-y-0 right-0 w-full max-w-md rounded-l-2xl border-r-0">
              <Formulaire key={edition.id || "nouveau"} bien={edition} quartiers={quartiers.donnees || []}
                          fermer={() => setEdition(null)} apres={apresEnregistrement} estAdmin={conseiller.role === "admin"} />
            </motion.aside>
          </div>
        )}
      </AnimatePresence>
      </Portail>
    </div>
  );
}
