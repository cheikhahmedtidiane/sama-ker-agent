// Demandes : liste à gauche, détail à droite. L'agent traite, le conseiller valide ou refuse.
import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft, Bot, Building2, CalendarCheck, Check, CheckCheck, CheckCircle2, CircleAlert, CircleDashed, Clock, Eye, Inbox, Mail,
  Pencil, Send, ShieldCheck, Sparkles, X, XCircle,
} from "lucide-react";
import { api } from "../api/client";
import {
  Alerte, Avatar, BadgeEtat, BoutonRelever, IconeCanal, Squelette, Vide, ilYa, useDonnees, useIntervalle,
} from "../components/commun";
import { MiniFiche } from "../components/Biens";
import { useNotifier } from "../components/Notifications";
import { Bouton, Accent } from "../components/ui";
import { EnTete } from "./Accueil";

const FILTRES = [
  { cle: "", libelle: "Toutes" },
  { cle: "pause", libelle: "À valider" },
  { cle: "nouveau", libelle: "Nouvelles" },
  { cle: "fini", libelle: "Traitées" },
  { cle: "transmis", libelle: "Transmises" },
];

const OUTILS = {
  rechercher_biens: "Recherche dans le catalogue",
  detail_bien: "Fiche d'un bien",
  lister_creneaux_libres: "Créneaux libres dans l'agenda",
  lister_visites: "Visites existantes du client",
  creer_brouillon: "Rédaction du brouillon (Gmail)",
  transmettre_conseiller: "Transmission à un conseiller",
  envoyer_brouillon: "Envoi de la réponse",
  repondre_whatsapp: "Réponse WhatsApp",
  creer_visite: "Création de la visite",
  deplacer_visite: "Déplacement de la visite",
  annuler_visite: "Annulation de la visite",
};

const ISSUES = {
  ok: { icone: CheckCircle2, classe: "text-emeraude-clair", noeud: "border-emeraude/40 bg-emeraude/15", texte: "fait" },
  en_attente: { icone: CircleDashed, classe: "text-amber-300", noeud: "border-ambre/50 bg-ambre/15", texte: "attend votre accord" },
  refusee: { icone: XCircle, classe: "text-rose-300", noeud: "border-corail/40 bg-corail/15", texte: "refusé" },
  echec: { icone: CircleAlert, classe: "text-rose-300", noeud: "border-corail/40 bg-corail/15", texte: "échec" },
};

const CHAMPS = {
  debut: "Date", nouveau_debut: "Nouvelle date", id_bien: "Bien", adresse: "Adresse",
  client_nom: "Client", conseiller: "Conseiller", event_id: "Visite", motif: "Motif",
};

/** « 2026-12-03 à 15:00 » -> « jeudi 3 décembre à 15 h 00 » (les autres valeurs restent telles quelles). */
function lisible(valeur) {
  const m = /^(\d{4})-(\d{2})-(\d{2}) à (\d{2}):(\d{2})/.exec(valeur);
  if (!m) return valeur;
  const jour = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long" })
    .format(new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return `${jour} à ${Number(m[4])} h ${m[5]}`;
}

function AvatarCanal({ nom, canal, taille = 40 }) {
  return (
    <span className="relative shrink-0">
      <Avatar nom={nom} taille={taille} />
      <span className={`absolute -bottom-0.5 -right-0.5 flex h-[18px] w-[18px] items-center justify-center rounded-full border-2 border-[#111113] ${
        canal === "whatsapp" ? "bg-emerald-500 text-emerald-950" : "bg-sky-400 text-sky-950"}`}>
        <IconeCanal canal={canal} taille={9} />
      </span>
    </span>
  );
}

// ---------------------------------------------------------------- liste
function Ligne({ d, active, choisir }) {
  return (
    <button onClick={() => choisir(d.message_id)}
            className={`group relative flex w-full gap-3 rounded-xl px-3 py-3 text-left transition ${
              active ? "bg-gradient-to-r from-emeraude/[0.12] to-transparent" : "hover:bg-white/[0.03]"}`}>
      {active && <motion.span layoutId="demande-active" className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-emeraude shadow-[0_0_10px_#10b981]" />}
      <AvatarCanal nom={d.client} canal={d.canal} />
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2">
          <span className={`flex-1 truncate text-sm ${d.etat === "nouveau" ? "font-bold" : "font-semibold"}`}>{d.client}</span>
          {d.etat === "nouveau" && <span className="h-2 w-2 shrink-0 rounded-full bg-ciel shadow-[0_0_8px_#38bdf8]" aria-label="non traitée" />}
          <span className="shrink-0 font-mono text-[11px] text-discret">{ilYa(d.recue_le)}</span>
        </div>
        <p className="truncate text-[13px] text-zinc-300">{d.objet}</p>
        <div className="mt-1.5 flex items-center justify-between gap-2">
          <p className="truncate text-xs text-discret">{d.extrait}</p>
          <BadgeEtat etat={d.etat} />
        </div>
      </div>
    </button>
  );
}

// ---------------------------------------------------------------- détail
function Etapes({ etapes }) {
  if (!etapes.length) return null;
  return (
    <section className="flex flex-col gap-3">
      <h3 className="flex items-center gap-2 text-[12px] font-bold uppercase tracking-[0.12em] text-lavande-clair">
        <Bot size={15} aria-hidden /> Ce que l'agent a fait
      </h3>
      <ol className="relative ml-1 flex flex-col">
        {etapes.map((e, i) => {
          const issue = ISSUES[e.issue] || ISSUES.ok;
          const Icone = issue.icone;
          return (
            <motion.li key={`${e.outil}-${i}`} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }}
                       transition={{ delay: i * 0.07 }} className="relative flex items-center gap-3 pb-3 last:pb-0">
              {i < etapes.length - 1 && <span className="absolute left-[13px] top-7 h-[calc(100%-20px)] w-px bg-gradient-to-b from-white/15 to-white/5" />}
              <span className={`relative z-10 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border ${issue.noeud}`}>
                <Icone size={14} className={issue.classe} aria-hidden />
              </span>
              <span className="flex-1 text-sm text-zinc-200">{OUTILS[e.outil] || e.outil}</span>
              <span className={`text-xs ${issue.classe}`}>{issue.texte}</span>
            </motion.li>
          );
        })}
      </ol>
    </section>
  );
}

// Raccourcis clavier : la page diffuse la touche, le bloc de validation l'écoute.
const RACCOURCI = "sk-raccourci";

function Touche({ children }) {
  return (
    <kbd className="inline-flex h-5 min-w-5 items-center justify-center rounded-md border border-b-2 border-zinc-600 px-1 font-mono text-[10.5px] text-zinc-300">
      {children}
    </kbd>
  );
}

function Brouillon({ brouillon, edition, texte, setTexte }) {
  const whatsapp = !brouillon.objet;
  if (edition) {
    return (
      <div className="overflow-hidden rounded-xl border border-ambre/40 bg-[#0d0d10] shadow-[0_0_0_3px_rgba(251,191,36,0.08)]">
        {!whatsapp && (
          <div className="flex flex-wrap gap-x-5 gap-y-1 border-b border-white/[0.06] bg-white/[0.02] px-4 py-2.5 text-xs text-discret">
            <span>À <span className="ml-1.5 text-zinc-200">{brouillon.destinataire}</span></span>
            <span>Objet <span className="ml-1.5 font-semibold text-zinc-100">{brouillon.objet}</span></span>
          </div>
        )}
        <textarea value={texte} onChange={(e) => setTexte(e.target.value)} maxLength={6000} autoFocus
                  aria-label="Texte de la réponse"
                  className="block min-h-64 w-full resize-y bg-transparent px-4 py-3.5 text-sm leading-relaxed text-zinc-100 outline-none" />
        <p className="border-t border-white/[0.06] px-4 py-2 text-[11px] text-discret">
          Seul le texte change : le destinataire reste le client qui a écrit.
        </p>
      </div>
    );
  }
  if (whatsapp) {
    return (
      <div className="rounded-xl bg-[#0b1411] p-4 [background-image:radial-gradient(rgb(16_185_129/0.06)_1px,transparent_1px)] [background-size:14px_14px]">
        <div className="relative ml-auto max-w-[92%] rounded-2xl rounded-tr-sm bg-[#0f3d30] px-4 py-3 text-sm leading-relaxed text-emerald-50 shadow-[0_8px_24px_-12px_rgba(0,0,0,0.8)]">
          <p className="whitespace-pre-wrap">{brouillon.corps}</p>
          <span className="mt-1.5 flex items-center justify-end gap-1 text-[10px] text-emerald-200/60">
            après votre validation <CheckCheck size={12} aria-hidden />
          </span>
        </div>
      </div>
    );
  }
  return (
    <div className="overflow-hidden rounded-xl border border-white/[0.07] bg-[#0d0d10]">
      <div className="flex flex-wrap gap-x-5 gap-y-1 border-b border-white/[0.06] bg-white/[0.02] px-4 py-2.5 text-xs text-discret">
        <span>À <span className="ml-1.5 text-zinc-200">{brouillon.destinataire}</span></span>
        <span>Objet <span className="ml-1.5 font-semibold text-zinc-100">{brouillon.objet}</span></span>
      </div>
      <p className="max-h-80 overflow-auto whitespace-pre-wrap px-4 py-3.5 text-sm leading-relaxed text-zinc-200">{brouillon.corps}</p>
    </div>
  );
}

function heureCreneau(iso) {
  return new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Africa/Dakar" })
    .format(new Date(iso)).replace(".", "");
}

/** Ce que l'agent a trouvé avec ses outils : biens du catalogue et créneaux libres. */
function ContexteAgent({ contexte, texte }) {
  if (!contexte || (!contexte.biens.length && !contexte.creneaux.length)) return null;
  const titre = "flex items-center gap-2 text-[11.5px] font-extrabold uppercase tracking-[0.12em] text-lavande-clair";
  const cites = (c) => texte && texte.includes(c.libelle?.split(" à ").pop()?.replace(" h", " h") || "§");
  return (
    <section className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      {contexte.biens.length > 0 && (
        <div className="flex flex-col gap-2.5">
          <h3 className={titre}><Building2 size={14} aria-hidden /> Biens proposés · {contexte.biens.length}</h3>
          {contexte.biens.map((b) => <MiniFiche key={b.id} bien={b} />)}
        </div>
      )}
      <div className="flex flex-col gap-2.5">
        {contexte.creneaux.length > 0 && (
          <>
            <h3 className={titre}><CalendarCheck size={14} aria-hidden /> Créneaux vérifiés · {contexte.creneaux.length}</h3>
            <div className="flex flex-wrap gap-2">
              {contexte.creneaux.map((c) => (
                <span key={c.debut} className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono text-xs font-semibold ${
                  cites(c) ? "border-emeraude bg-emeraude text-emeraude-encre shadow-[0_0_18px_-4px_rgba(16,185,129,0.7)]"
                           : "border-emeraude/25 bg-emeraude/[0.07] text-emerald-300"}`}>
                  <Clock size={12} aria-hidden /> {heureCreneau(c.debut)}
                </span>
              ))}
            </div>
          </>
        )}
        <ul className="mt-1 flex flex-col gap-2 rounded-xl border border-white/[0.06] bg-white/[0.02] p-3.5 text-[12.5px] text-zinc-300">
          {contexte.biens.length > 0 && (
            <li className="flex items-center gap-2"><Check size={14} strokeWidth={2.6} className="text-emeraude-clair" aria-hidden />
              {contexte.biens.length} bien(s) vérifié(s) dans le catalogue</li>
          )}
          {contexte.biens.some((b) => b.disponible === false) && (
            <li className="flex items-center gap-2 text-rose-300"><CircleAlert size={14} aria-hidden />Un bien proposé n'est plus disponible : corrigez ou refusez</li>
          )}
          {contexte.creneaux.length > 0 && (
            <li className="flex items-center gap-2"><Check size={14} strokeWidth={2.6} className="text-emeraude-clair" aria-hidden />Créneaux libres vérifiés dans l'agenda</li>
          )}
          <li className="flex items-center gap-2"><Check size={14} strokeWidth={2.6} className="text-emeraude-clair" aria-hidden />Destinataire fixé par le serveur, pas par l'agent</li>
        </ul>
      </div>
    </section>
  );
}

function Validation({ demande, apres }) {
  const { action } = demande;
  const notifier = useNotifier();
  const [motif, setMotif] = useState("");
  const [envoi, setEnvoi] = useState(null);
  const [erreur, setErreur] = useState("");
  const [edition, setEdition] = useState(false);
  const [texte, setTexte] = useState(action.brouillon?.corps || "");
  const modifiable = action.modifiable && action.brouillon;

  async function decider(ok) {
    if (envoi) return;
    if (edition && texte.trim() !== (action.brouillon?.corps || "").trim()) {
      setErreur("Enregistrez ou annulez votre correction avant de décider.");
      return;
    }
    setEnvoi(ok ? "ok" : "non");
    setErreur("");
    try {
      await api(`/demandes/${encodeURIComponent(demande.message_id)}/decision`, {
        methode: "POST", json: { ok, commentaire: ok ? "" : motif },
      });
      notifier(ok ? "Validé : l'agent exécute l'action." : "Refusé : l'agent s'arrête, rien n'est envoyé.", ok ? "succes" : "info");
      apres();
    } catch (err) {
      setErreur(err.message);
    } finally {
      setEnvoi(null);
    }
  }

  async function enregistrer() {
    setEnvoi("texte");
    setErreur("");
    try {
      await api(`/demandes/${encodeURIComponent(demande.message_id)}/brouillon`, { methode: "PUT", json: { corps: texte } });
      notifier("Correction enregistrée : c'est ce texte qui partira après validation.");
      setEdition(false);
      apres();
    } catch (err) {
      setErreur(err.message);
    } finally {
      setEnvoi(null);
    }
  }

  // Raccourcis V (valider), R (refuser), E (modifier)
  useEffect(() => {
    const ecouter = (e) => {
      if (e.detail === "v") decider(true);
      if (e.detail === "r") decider(false);
      if (e.detail === "e" && modifiable) setEdition(true);
    };
    window.addEventListener(RACCOURCI, ecouter);
    return () => window.removeEventListener(RACCOURCI, ecouter);
  });

  const details = Object.entries(action.details);
  return (
    <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}
                    className="bord-degrade relative flex flex-col gap-4 overflow-hidden rounded-2xl p-5 shadow-[0_0_60px_-20px_rgba(251,191,36,0.35)]">
      <div aria-hidden className="pointer-events-none absolute -right-10 -top-10 h-32 w-32 rounded-full bg-ambre/15 blur-3xl" />
      <header className="relative flex flex-wrap items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-ambre/30 bg-ambre/10">
          <Send size={16} className="text-amber-300" aria-hidden />
        </span>
        <div className="flex-1">
          <h3 className="font-bold text-amber-200">{action.libelle}</h3>
          <p className="text-xs text-attenue">
            Rédigé par l'agent{action.modifie && <span className="text-lavande-clair"> · corrigé par vous</span>} · en attente de votre décision
          </p>
        </div>
        {modifiable && (
          <div className="flex gap-1 rounded-lg border border-white/10 p-0.5" role="tablist" aria-label="Mode du texte">
            <button type="button" role="tab" aria-selected={!edition} onClick={() => { setEdition(false); setTexte(action.brouillon.corps); }}
                    className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition ${!edition ? "bg-white/10 text-texte" : "text-attenue hover:text-texte"}`}>
              <Eye size={12} aria-hidden /> Aperçu
            </button>
            <button type="button" role="tab" aria-selected={edition} onClick={() => setEdition(true)}
                    className={`flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition ${edition ? "bg-ambre/15 text-amber-200" : "text-attenue hover:text-texte"}`}>
              <Pencil size={12} aria-hidden /> Modifier
            </button>
          </div>
        )}
      </header>

      {action.brouillon && <Brouillon brouillon={action.brouillon} edition={edition} texte={texte} setTexte={setTexte} />}

      {edition && (
        <div className="relative flex flex-wrap gap-2">
          <Bouton className="h-10" onClick={enregistrer} chargement={envoi === "texte"} disabled={!texte.trim()}>
            {envoi !== "texte" && <Check size={16} aria-hidden />} Enregistrer la correction
          </Bouton>
          <Bouton variante="secondaire" className="h-10" onClick={() => { setEdition(false); setTexte(action.brouillon.corps); }}>
            Annuler
          </Bouton>
        </div>
      )}

      {details.length > 0 && !action.brouillon && (
        <dl className="relative grid grid-cols-[auto_1fr] gap-x-5 gap-y-2 rounded-xl border border-white/[0.06] bg-black/20 p-4 text-sm">
          {details.map(([cle, valeur]) => (
            <div key={cle} className="contents">
              <dt className="text-discret">{CHAMPS[cle] || cle}</dt>
              <dd className="font-medium text-zinc-100">{lisible(valeur)}</dd>
            </div>
          ))}
        </dl>
      )}

      {!edition && (
        <label className="relative flex flex-col gap-1.5">
          <span className="text-xs font-semibold text-attenue">Motif en cas de refus (facultatif)</span>
          <input value={motif} onChange={(e) => setMotif(e.target.value)} maxLength={300}
                 placeholder="ex. ton à revoir, créneau à confirmer…"
                 className="h-10 rounded-lg border border-[#26262c] bg-champ px-3 text-sm outline-none transition focus:border-ambre/60 focus:shadow-[0_0_0_3px_rgba(251,191,36,0.12)]" />
        </label>
      )}

      <Alerte>{erreur}</Alerte>

      {!edition && (
        <div className="relative flex flex-wrap items-center gap-2">
          <Bouton className="h-11 px-5" onClick={() => decider(true)} chargement={envoi === "ok"} disabled={!!envoi}>
            {envoi !== "ok" && <Check size={18} aria-hidden />} {action.brouillon ? "Valider et envoyer" : "Valider"} <Touche>V</Touche>
          </Bouton>
          <Bouton variante="secondaire" className="h-11" onClick={() => decider(false)} chargement={envoi === "non"} disabled={!!envoi}>
            {envoi !== "non" && <X size={18} aria-hidden />} Refuser <Touche>R</Touche>
          </Bouton>
          <span className="ml-auto flex items-center gap-1.5 text-xs text-discret">
            <ShieldCheck size={13} className="text-emeraude-clair" aria-hidden /> Exécuté seulement après votre clic · journalisé
          </span>
        </div>
      )}
    </motion.section>
  );
}

function AgentAuTravail() {
  return (
    <div className="relative flex items-center gap-4 overflow-hidden rounded-2xl border border-lavande/25 bg-gradient-to-r from-lavande/[0.1] to-transparent p-5">
      <span className="relative flex h-10 w-10 shrink-0 items-center justify-center">
        <span className="onde absolute inset-0 rounded-full bg-lavande/40" />
        <span className="relative flex h-10 w-10 items-center justify-center rounded-full bg-lavande/20">
          <Bot size={20} className="text-lavande-clair" aria-hidden />
        </span>
      </span>
      <div>
        <p className="font-semibold text-lavande-clair">L'agent travaille…</p>
        <p className="text-sm text-attenue">Il consulte le catalogue et l'agenda, puis rédige la réponse (environ 30 secondes).</p>
      </div>
    </div>
  );
}

function Detail({ id, fermer, apresAction }) {
  const { donnees: d, erreur, recharger } = useDonnees(`/demandes/${encodeURIComponent(id)}`);
  const notifier = useNotifier();
  const [lancement, setLancement] = useState(false);
  const [erreurAction, setErreurAction] = useState("");

  const actualiser = useCallback(() => {
    recharger();
    apresAction();
  }, [recharger, apresAction]);

  // Pendant que l'agent travaille (~30 s), on suit l'état toutes les 2,5 s.
  useIntervalle(actualiser, 2500, d?.etat === "en_cours");

  async function traiter() {
    setLancement(true);
    setErreurAction("");
    try {
      await api(`/demandes/${encodeURIComponent(id)}/traiter`, { methode: "POST" });
      notifier("L'agent a commencé le traitement.", "info");
      actualiser();
    } catch (err) {
      setErreurAction(err.message);
    } finally {
      setLancement(false);
    }
  }

  if (erreur) return <div className="p-6"><Alerte>{erreur}</Alerte></div>;
  if (!d) return <div className="flex flex-col gap-4 p-6"><Squelette className="h-16" /><Squelette className="h-48" /></div>;

  return (
    <motion.article initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="flex flex-col gap-6 p-5 sm:p-7">
      <button onClick={fermer} className="flex items-center gap-1.5 self-start text-sm text-attenue hover:text-texte xl:hidden">
        <ArrowLeft size={16} aria-hidden /> Retour à la liste
      </button>

      <header className="flex flex-wrap items-center gap-3.5">
        <AvatarCanal nom={d.client} canal={d.canal} taille={48} />
        <div className="min-w-0 flex-1">
          <p className="text-lg font-bold tracking-tight">{d.client}</p>
          <p className="flex items-center gap-1.5 text-xs text-discret">
            {d.canal === "whatsapp" ? "WhatsApp" : "Email"} · reçue {ilYa(d.recue_le)}
          </p>
        </div>
        <BadgeEtat etat={d.etat} />
      </header>

      <section className="flex flex-col gap-2.5">
        <h2 className="flex items-center gap-2 text-[15px] font-bold">
          {d.canal === "whatsapp" ? null : <Mail size={15} className="text-discret" aria-hidden />} {d.objet}
        </h2>
        <div className="relative max-w-[95%] rounded-2xl rounded-tl-sm border border-white/[0.06] bg-white/[0.035] px-4 py-3.5">
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-200">{d.corps}</p>
        </div>
      </section>

      {(d.etat === "nouveau" || d.etat === "erreur") && (
        <div className="flex flex-col gap-3 rounded-2xl border border-lavande/25 bg-gradient-to-br from-lavande/[0.09] to-transparent p-5">
          <p className="flex items-start gap-2 text-sm text-lavande-clair">
            <Sparkles size={16} className="mt-0.5 shrink-0" aria-hidden />
            {d.etat === "erreur"
              ? "Le traitement s'est arrêté. Vous pouvez le relancer : il reprend là où il s'était arrêté."
              : "L'agent va chercher les biens, vérifier l'agenda et préparer une réponse. Rien ne part sans vous."}
          </p>
          <Alerte>{erreurAction}</Alerte>
          <Bouton className="h-11 self-start" onClick={traiter} chargement={lancement}>
            {!lancement && <Bot size={18} aria-hidden />} {d.etat === "erreur" ? "Relancer l'agent" : "Traiter avec l'agent"}
          </Bouton>
        </div>
      )}

      {d.etat === "en_cours" && <AgentAuTravail />}

      {d.etat === "pause" && <ContexteAgent contexte={d.contexte} texte={d.action?.brouillon?.corps} />}

      {d.etat === "pause" && d.action && <Validation key={`${d.maj_le}`} demande={d} apres={actualiser} />}

      {d.final && d.etat !== "pause" && (
        <p className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-sm ${
          d.etat === "erreur" ? "border-corail/30 bg-corail/10 text-rose-300" : "border-emeraude/25 bg-emeraude/[0.06] text-zinc-200"}`}>
          {d.etat !== "erreur" && <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emeraude-clair" aria-hidden />}
          {d.final}
        </p>
      )}

      <Etapes etapes={d.etapes} />
    </motion.article>
  );
}

// ---------------------------------------------------------------- page
export default function Demandes() {
  const [params, setParams] = useSearchParams();
  const [filtre, setFiltre] = useState("");
  const id = params.get("id");
  const toutes = useDonnees("/demandes");
  const demandes = useMemo(
    () => (toutes.donnees || []).filter((d) => !filtre || d.etat === filtre), [toutes.donnees, filtre]);
  const compte = (cle) => (toutes.donnees || []).filter((d) => !cle || d.etat === cle).length;
  const enCours = (toutes.donnees || []).some((d) => d.etat === "en_cours");
  useIntervalle(toutes.recharger, 4000, enCours);
  useIntervalle(toutes.recharger, 20000, !enCours);   // les messages WhatsApp arrivent seuls

  const choisir = useCallback((ident) => setParams(ident ? { id: ident } : {}), [setParams]);

  // J / K : demande suivante / précédente ; V, R, E : transmis au bloc de validation.
  useEffect(() => {
    const touche = (e) => {
      const cible = e.target;
      if (e.ctrlKey || e.metaKey || e.altKey || cible.closest?.("input, textarea, select, [contenteditable]")) return;
      const k = e.key.toLowerCase();
      if (k === "j" || k === "k") {
        if (!demandes.length) return;
        const i = demandes.findIndex((d) => d.message_id === id);
        const suivant = k === "j" ? Math.min(demandes.length - 1, i + 1) : Math.max(0, i === -1 ? 0 : i - 1);
        choisir(demandes[suivant].message_id);
      } else if (["v", "r", "e"].includes(k) && id) {
        window.dispatchEvent(new CustomEvent(RACCOURCI, { detail: k }));
      }
    };
    window.addEventListener("keydown", touche);
    return () => window.removeEventListener("keydown", touche);
  }, [demandes, id, choisir]);

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6">
      <EnTete titre={<>Demandes <Accent>des clients</Accent></>} sousTitre="Emails et messages WhatsApp : l'agent prépare, vous décidez."
              actions={<BoutonRelever apres={toutes.recharger} />} />

      <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex flex-wrap gap-1.5 rounded-xl border border-trait bg-white/[0.02] p-1" role="tablist">
        {FILTRES.map((f) => (
          <button key={f.cle} role="tab" aria-selected={filtre === f.cle} onClick={() => setFiltre(f.cle)}
                  className={`relative rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition ${
                    filtre === f.cle ? "text-texte" : "text-attenue hover:text-texte"}`}>
            {filtre === f.cle && (
              <motion.span layoutId="filtre-actif" transition={{ type: "spring", stiffness: 500, damping: 38 }}
                           className="absolute inset-0 rounded-lg border border-emeraude/25 bg-emeraude/12" />
            )}
            <span className="relative">{f.libelle}</span>
            {toutes.donnees && (
              <span className={`relative ml-1.5 font-mono text-[11px] ${filtre === f.cle ? "text-emeraude-clair" : "text-discret"}`}>
                {compte(f.cle)}
              </span>
            )}
          </button>
        ))}
      </div>

        <span className="hidden items-center gap-1.5 text-xs text-discret lg:flex">
          <Touche>J</Touche><Touche>K</Touche> naviguer · <Touche>V</Touche> valider · <Touche>R</Touche> refuser · <Touche>E</Touche> modifier
        </span>
      </div>

      <div className="surface grid min-h-[62vh] grid-cols-1 overflow-hidden rounded-2xl xl:grid-cols-[370px_1fr]">
        <div className={`flex flex-col gap-0.5 border-white/[0.06] p-2 xl:max-h-[76vh] xl:overflow-auto xl:border-r ${id ? "hidden xl:flex" : ""}`}>
          {toutes.erreur && <div className="p-3"><Alerte>{toutes.erreur}</Alerte></div>}
          {toutes.chargement && !toutes.donnees && [1, 2, 3].map((i) => <Squelette key={i} className="m-2 h-20" />)}
          {toutes.donnees && !demandes.length && (
            <Vide icone={Inbox} dessin="boite" titre="Aucune demande"
                  texte={filtre ? "Aucune demande dans cette catégorie." : "Cliquez sur « Relever les messages » pour lire les nouveaux emails des clients."} />
          )}
          <AnimatePresence initial={false}>
            {demandes.map((d) => (
              <motion.div key={d.message_id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                <Ligne d={d} active={d.message_id === id} choisir={choisir} />
              </motion.div>
            ))}
          </AnimatePresence>
        </div>

        <div className={`min-w-0 bg-black/[0.15] xl:max-h-[76vh] xl:overflow-auto ${id ? "" : "hidden xl:block"}`}>
          {id ? (
            <Detail key={id} id={id} fermer={() => choisir(null)} apresAction={toutes.recharger} />
          ) : (
            <Vide icone={Inbox} dessin="boite" titre="Choisissez une demande" texte="Son contenu, le travail de l'agent et la réponse proposée s'afficheront ici." />
          )}
        </div>
      </div>
    </div>
  );
}
