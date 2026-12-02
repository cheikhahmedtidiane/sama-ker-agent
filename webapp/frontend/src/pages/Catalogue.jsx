// Catalogue : les biens que l'agent peut proposer. Trois vues (cartes, tableau, carte de Dakar),
// ajout, modification, photo, retrait.
import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  BedDouble, Building, Building2, DoorOpen, Home, ImagePlus, LayoutGrid, List, Map as IconeCarte, Pencil, Plus, Search, Trash2, X,
} from "lucide-react";
import { api } from "../api/client";
import { useSession } from "../auth/Session";
import { CarteBien, Couverture, libelleBien } from "../components/Biens";
import CarteDakar, { QUARTIERS } from "../components/CarteDakar";
import { Alerte, Apparition, Compteur, Dialogue, Portail, Squelette, Vide, fcfa, useDonnees } from "../components/commun";
import { useNotifier } from "../components/Notifications";
import { Accent, Bouton } from "../components/ui";
import { EnTete } from "./Accueil";

const TYPES = ["appartement", "studio", "villa", "chambre"];
const PLURIELS = { appartement: "Appartements", studio: "Studios", villa: "Villas", chambre: "Chambres" };
const VIERGE = { type: "appartement", quartier: "", adresse: "", pieces: 3, loyer: "", meuble: false, disponible: true, description: "" };
const ICONES = { appartement: Building, studio: DoorOpen, villa: Home, chambre: BedDouble };
const VUES = [
  { cle: "cartes", libelle: "Cartes", icone: LayoutGrid },
  { cle: "tableau", libelle: "Tableau", icone: List },
  { cle: "carte", libelle: "Carte", icone: IconeCarte },
];

const champClasse =
  "h-10 w-full rounded-lg border border-[#26262c] bg-champ px-3 text-sm text-texte outline-none transition focus:border-emeraude focus:shadow-[0_0_0_3px_rgba(16,185,129,0.14)]";

// La vue choisie est mémorisée dans ce navigateur (simple confort, rien de sensible).
function vueMemorisee() {
  try { return localStorage.getItem("sk-vue-catalogue") || "cartes"; } catch { return "cartes"; }
}
function memoriserVue(v) {
  try { localStorage.setItem("sk-vue-catalogue", v); } catch { /* navigation privée : sans importance */ }
}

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

// ---------------------------------------------------------------- photo
function SectionPhoto({ bien, apres }) {
  const entree = useRef(null);
  const notifier = useNotifier();
  const [envoi, setEnvoi] = useState(false);

  async function envoyer(fichier) {
    if (!fichier) return;
    if (fichier.size > 8 * 1024 * 1024) {
      notifier("Photo trop lourde : 8 Mo au maximum.", "erreur");
      return;
    }
    const donnees = new FormData();
    donnees.append("fichier", fichier);
    setEnvoi(true);
    try {
      const r = await api(`/biens/${bien.id}/photo`, { methode: "PUT", fichiers: donnees });
      notifier("Photo enregistrée.");
      apres(r);
    } catch (err) {
      notifier(err.message, "erreur");
    } finally {
      setEnvoi(false);
      if (entree.current) entree.current.value = "";
    }
  }

  async function retirer() {
    try {
      await api(`/biens/${bien.id}/photo`, { methode: "DELETE" });
      notifier("Photo retirée.", "info");
      apres({ ...bien, photo: null });
    } catch (err) {
      notifier(err.message, "erreur");
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <span className="text-xs font-semibold text-attenue">Photo de couverture</span>
      <div className="relative overflow-hidden rounded-xl border border-white/[0.07]">
        <Couverture bien={bien} hauteur={160} />
        <div className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-gradient-to-t from-black/80 to-transparent p-3 pt-8">
          <Bouton type="button" variante="secondaire" className="h-9 !bg-black/50 text-xs backdrop-blur" chargement={envoi}
                  onClick={() => entree.current?.click()}>
            {!envoi && <ImagePlus size={15} aria-hidden />} {bien.photo ? "Remplacer" : "Ajouter une photo"}
          </Bouton>
          {bien.photo && (
            <Bouton type="button" variante="fantome" className="h-9 text-xs !text-rose-300" onClick={retirer}>Retirer</Bouton>
          )}
          <span className="ml-auto text-[10px] text-white/50">JPEG, PNG, WebP · 8 Mo</span>
        </div>
      </div>
      <input ref={entree} type="file" accept="image/jpeg,image/png,image/webp" className="hidden"
             onChange={(e) => envoyer(e.target.files?.[0])} aria-label="Choisir une photo" />
    </div>
  );
}

// ---------------------------------------------------------------- formulaire (tiroir)
function Formulaire({ bien: depart, quartiers, fermer, apres, majPhoto, estAdmin }) {
  const [bien, setBien] = useState(depart);
  const nouveau = !bien.id;
  const [f, setF] = useState({ ...VIERGE, ...depart, description: depart.description || "" });
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");
  const [confirmer, setConfirmer] = useState(false);
  const maj = (cle) => (valeur) => setF((x) => ({ ...x, [cle]: valeur }));

  async function enregistrer(e) {
    e.preventDefault();
    setEnvoi(true);
    setErreur("");
    const { id: _id, photo: _photo, ...reste } = f;
    const corps = { ...reste, pieces: Number(f.pieces), loyer: Number(f.loyer), description: f.description.trim() || null };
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

      {nouveau ? (
        <p className="rounded-xl border border-dashed border-trait px-3.5 py-3 text-xs text-discret">
          Enregistrez d'abord le bien : vous pourrez ensuite lui ajouter une photo.
        </p>
      ) : (
        <SectionPhoto bien={bien} apres={(b) => { setBien((x) => ({ ...x, photo: b.photo })); majPhoto(); }} />
      )}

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

// ---------------------------------------------------------------- vue tableau
function Tableau({ liste, edition, surligne, ouvrir }) {
  return (
    <div className="surface @container overflow-hidden rounded-2xl">
      <div className="hidden grid-cols-[70px_1.7fr_0.9fr_108px_100px_36px] gap-3 border-b border-white/[0.06] bg-white/[0.015] px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.1em] text-discret @xl:grid">
        <span>Réf.</span><span>Bien</span><span>Quartier</span><span className="text-right">Loyer</span><span>Statut</span><span />
      </div>
      <ul className="divide-y divide-white/[0.04]">
        {liste.map((b) => {
          const Icone = ICONES[b.type] || Building2;
          return (
            <li key={b.id}
                className={`grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 px-5 py-3 transition @xl:grid-cols-[70px_1.7fr_0.9fr_108px_100px_36px] ${
                  edition?.id === b.id ? "bg-emeraude/[0.06]" : surligne === b.id ? "bg-emeraude/10" : "hover:bg-white/[0.02]"}`}>
              <span className="font-mono text-[13px] text-emeraude-clair">{b.id}</span>
              <div className="col-span-2 flex min-w-0 items-center gap-3 @xl:col-span-1">
                {b.photo ? (
                  <span className="h-9 w-9 shrink-0 overflow-hidden rounded-xl border border-white/10"><Couverture bien={b} hauteur={36} /></span>
                ) : (
                  <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${
                    b.disponible ? "border-emeraude/20 bg-emeraude/[0.08] text-emeraude-clair" : "border-trait bg-white/[0.02] text-zinc-500"}`}>
                    <Icone size={16} aria-hidden />
                  </span>
                )}
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold">{libelleBien(b)}</p>
                  <p className="truncate text-xs text-discret">{b.adresse}</p>
                </div>
              </div>
              <span className="text-sm text-zinc-300">{b.quartier}</span>
              <span className="font-mono text-sm @xl:text-right">{fcfa(b.loyer)}</span>
              <span>
                <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                  b.disponible ? "border-emeraude/25 bg-emeraude/12 text-emeraude-clair" : "border-zinc-500/25 bg-zinc-500/12 text-zinc-400"}`}>
                  <span className="h-1.5 w-1.5 rounded-full bg-current" /> {b.disponible ? "Disponible" : "Loué"}
                </span>
              </span>
              <button onClick={() => ouvrir(b)} aria-label={`Modifier ${b.id}`}
                      className="justify-self-end rounded-lg p-2 text-discret transition hover:bg-white/5 hover:text-texte">
                <Pencil size={16} />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------- classement par quartier
function ParQuartier({ biens, actif, choisir }) {
  const lignes = useMemo(() => {
    const m = {};
    for (const b of biens) {
      const q = (m[b.quartier] ||= { nom: b.quartier, total: 0, dispo: 0 });
      q.total += 1;
      q.dispo += b.disponible ? 1 : 0;
    }
    return Object.values(m).sort((a, b) => b.total - a.total);
  }, [biens]);
  return (
    <ul className="flex flex-col gap-1">
      {lignes.map((q) => (
        <li key={q.nom}>
          <button type="button" onClick={() => choisir(actif === q.nom ? "" : q.nom)}
                  className={`flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-sm transition ${
                    actif === q.nom ? "bg-emeraude/10" : "hover:bg-white/[0.03]"}`}>
            <span className={`w-24 shrink-0 truncate ${actif === q.nom ? "font-semibold text-texte" : "text-zinc-300"}`}>{q.nom}</span>
            <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/5">
              <span className="block h-full rounded-full bg-gradient-to-r from-emeraude/50 to-emeraude-clair" style={{ width: `${(q.dispo / q.total) * 100}%` }} />
            </span>
            <span className="w-9 text-right font-mono text-[11px] text-discret">{q.dispo}/{q.total}</span>
            {!QUARTIERS[q.nom] && <span className="text-[10px] text-zinc-600" title="Quartier non placé sur la carte">hors carte</span>}
          </button>
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------- page
export default function Catalogue() {
  const { conseiller } = useSession();
  const biens = useDonnees("/biens");
  const quartiers = useDonnees("/biens/quartiers");
  const [filtres, setFiltres] = useState({ texte: "", quartier: "", type: "", loyerMax: "", dispo: false });
  const [vue, setVue] = useState(vueMemorisee);
  const [edition, setEdition] = useState(null);       // null, {} (nouveau) ou un bien
  const [surligne, setSurligne] = useState(null);
  const notifier = useNotifier();

  useEffect(() => {
    if (!surligne) return undefined;
    const t = setTimeout(() => setSurligne(null), 2500);
    return () => clearTimeout(t);
  }, [surligne]);

  useEffect(() => {
    if (!edition) return undefined;
    const echap = (e) => e.key === "Escape" && setEdition(null);
    window.addEventListener("keydown", echap);
    return () => window.removeEventListener("keydown", echap);
  }, [edition]);

  // Tous les filtres sauf le quartier (la carte montre les autres quartiers pour pouvoir changer)
  const sansQuartier = useMemo(() => {
    const t = filtres.texte.trim().toLowerCase();
    return (biens.donnees || []).filter((b) =>
      (!t || [b.id, b.quartier, b.adresse, b.description].some((v) => v?.toLowerCase().includes(t)))
      && (!filtres.type || b.type === filtres.type)
      && (!filtres.loyerMax || b.loyer <= Number(filtres.loyerMax))
      && (!filtres.dispo || b.disponible));
  }, [biens.donnees, filtres.texte, filtres.type, filtres.loyerMax, filtres.dispo]);
  const liste = useMemo(() => sansQuartier.filter((b) => !filtres.quartier || b.quartier === filtres.quartier),
                        [sansQuartier, filtres.quartier]);

  const total = biens.donnees?.length ?? 0;
  const dispo = biens.donnees?.filter((b) => b.disponible).length ?? 0;
  const maj = (cle) => (e) => setFiltres((f) => ({ ...f, [cle]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
  const choisirQuartier = (q) => setFiltres((f) => ({ ...f, quartier: q }));
  const changerVue = (v) => { setVue(v); memoriserVue(v); };

  function apresEnregistrement(id) {
    notifier(id ? `${id} enregistré : l'agent voit déjà la mise à jour.` : "Bien retiré du catalogue.");
    setEdition(null);
    setSurligne(id);
    biens.recharger();
    quartiers.recharger();
  }

  const puce = (actif) => `rounded-full px-3 py-1.5 text-[12.5px] font-semibold transition ${
    actif ? "bg-texte text-onyx" : "border border-[#26262c] bg-white/[0.02] text-zinc-300 hover:border-zinc-600"}`;

  const vide = biens.donnees && !liste.length && (
    <Vide icone={Building2} dessin="bien" titre="Aucun bien" texte="Aucun bien ne correspond à ces filtres." />
  );
  const chargement = biens.chargement && !biens.donnees && (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3">{[1, 2, 3].map((i) => <Squelette key={i} className="h-72 rounded-2xl" />)}</div>
  );

  return (
    <div className="mx-auto flex max-w-[1400px] flex-col gap-6">
      <EnTete titre={<>Catalogue <Accent>de l'agence</Accent></>}
              sousTitre="Les biens que l'agent peut proposer : seuls les biens disponibles sont cités aux clients."
              actions={<Bouton className="h-11" onClick={() => setEdition({})}><Plus size={18} aria-hidden /> Ajouter un bien</Bouton>} />

      <Apparition rang={1} className="flex flex-wrap items-center justify-between gap-3">
        <div className="grid grid-cols-3 gap-3 sm:w-[460px]">
          {[["Biens", total, "text-texte"], ["Disponibles", dispo, "text-emeraude-clair"], ["Loués", total - dispo, "text-zinc-400"]].map(([l, v, c]) => (
            <div key={l} className="surface rounded-xl px-4 py-3">
              <p className="text-xs font-semibold text-discret">{l}</p>
              <Compteur valeur={biens.donnees ? v : null} className={`text-2xl font-extrabold ${c}`} />
            </div>
          ))}
        </div>
        <div className="flex gap-1 rounded-xl border border-trait bg-white/[0.02] p-1" role="tablist" aria-label="Vue du catalogue">
          {VUES.map(({ cle, libelle, icone: Icone }) => (
            <button key={cle} role="tab" aria-selected={vue === cle} onClick={() => changerVue(cle)}
                    className={`relative flex items-center gap-2 rounded-lg px-3 py-1.5 text-[13px] font-semibold transition ${
                      vue === cle ? "text-texte" : "text-attenue hover:text-texte"}`}>
              {vue === cle && <motion.span layoutId="vue-catalogue" className="absolute inset-0 rounded-lg border border-emeraude/25 bg-emeraude/12"
                                           transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
              <Icone size={15} className={`relative ${vue === cle ? "text-emeraude-clair" : ""}`} aria-hidden />
              <span className="relative">{libelle}</span>
            </button>
          ))}
        </div>
      </Apparition>

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[220px] flex-[0_1_320px]">
          <Search size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-discret" aria-hidden />
          <input className={`${champClasse} pl-9`} placeholder="Rechercher un bien, une adresse…"
                 value={filtres.texte} onChange={maj("texte")} aria-label="Rechercher" />
        </div>
        <button type="button" className={puce(!filtres.type)} onClick={() => setFiltres((f) => ({ ...f, type: "" }))}>Tous</button>
        {TYPES.map((t) => (
          <button key={t} type="button" className={puce(filtres.type === t)}
                  onClick={() => setFiltres((f) => ({ ...f, type: f.type === t ? "" : t }))}>{PLURIELS[t]}</button>
        ))}
        <span className="mx-1 hidden h-6 w-px bg-trait sm:block" />
        <select className={`${champClasse} !w-auto`} value={filtres.quartier} onChange={maj("quartier")} aria-label="Quartier">
          <option value="">Quartier : tous</option>
          {(quartiers.donnees || []).map((q) => <option key={q} value={q}>{q}</option>)}
        </select>
        <input className={`${champClasse} !w-32 font-mono`} type="number" min={0} step={10000} placeholder="Loyer max"
               value={filtres.loyerMax} onChange={maj("loyerMax")} aria-label="Loyer maximal" />
        <label className="flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-[#26262c] px-3 text-sm text-attenue">
          <input type="checkbox" className="accent-emerald-500" checked={filtres.dispo} onChange={maj("dispo")} />
          Disponibles
        </label>
        {filtres.quartier && (
          <button type="button" onClick={() => choisirQuartier("")}
                  className="flex items-center gap-1.5 rounded-full border border-emeraude/30 bg-emeraude/10 px-3 py-1.5 text-xs font-semibold text-emerald-200">
            {filtres.quartier} <X size={13} aria-hidden />
          </button>
        )}
      </div>

      {biens.erreur && <Alerte>{biens.erreur}</Alerte>}

      {vue === "cartes" && (
        <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
          <div>
            {chargement}{vide}
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 2xl:grid-cols-3">
              <AnimatePresence initial={false}>
                {liste.map((b) => (
                  <motion.div key={b.id} layout initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}
                              exit={{ opacity: 0, scale: 0.97 }} transition={{ duration: 0.25 }}>
                    <CarteBien bien={b} ouvrir={setEdition} surligne={surligne === b.id} />
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          </div>
          <aside className="surface hidden overflow-hidden rounded-2xl xl:sticky xl:top-6 xl:block">
            <header className="flex items-start justify-between px-4 pb-3 pt-4">
              <div>
                <h2 className="text-[15px] font-bold">Biens par quartier</h2>
                <p className="text-xs text-discret">Cliquez une bulle pour filtrer</p>
              </div>
              <button type="button" onClick={() => changerVue("carte")} className="text-xs font-semibold text-emeraude-clair hover:text-emeraude">Agrandir</button>
            </header>
            <div className="mx-3"><CarteDakar biens={sansQuartier} actif={filtres.quartier} choisir={choisirQuartier} hauteur={300} /></div>
            <div className="p-3"><ParQuartier biens={sansQuartier} actif={filtres.quartier} choisir={choisirQuartier} /></div>
          </aside>
        </div>
      )}

      {vue === "tableau" && (chargement || vide || <Tableau liste={liste} edition={edition} surligne={surligne} ouvrir={setEdition} />)}

      {vue === "carte" && (
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
          <div className="surface overflow-hidden rounded-2xl p-2">
            <CarteDakar biens={sansQuartier} actif={filtres.quartier} choisir={choisirQuartier} hauteur={560} />
          </div>
          <div className="surface flex flex-col gap-3 rounded-2xl p-4">
            <h2 className="text-[15px] font-bold">Quartiers</h2>
            <ParQuartier biens={sansQuartier} actif={filtres.quartier} choisir={choisirQuartier} />
            {filtres.quartier && (
              <div className="flex flex-col gap-2 border-t border-white/[0.06] pt-3">
                <p className="text-xs font-semibold text-discret">{liste.length} bien(s) à {filtres.quartier}</p>
                {liste.slice(0, 6).map((b) => (
                  <button key={b.id} type="button" onClick={() => setEdition(b)}
                          className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-white/[0.03]">
                    <span className="truncate"><span className="font-mono text-xs text-emeraude-clair">{b.id}</span> {libelleBien(b)}</span>
                    <span className="font-mono text-xs">{fcfa(b.loyer)}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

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
                            fermer={() => setEdition(null)} apres={apresEnregistrement} majPhoto={biens.recharger}
                            estAdmin={conseiller.role === "admin"} />
              </motion.aside>
            </div>
          )}
        </AnimatePresence>
      </Portail>
    </div>
  );
}
