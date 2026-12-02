// Demandes : liste à gauche, détail à droite. L'agent traite, le conseiller valide ou refuse.
import { useCallback, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  ArrowLeft, Bot, Check, CheckCircle2, CircleAlert, CircleDashed, Inbox, LoaderCircle, Send, Sparkles, X, XCircle,
} from "lucide-react";
import { api } from "../api/client";
import {
  Alerte, BadgeEtat, BoutonRelever, IconeCanal, Squelette, Vide, ilYa, initiales, useDonnees, useIntervalle,
} from "../components/commun";
import { Bouton } from "../components/ui";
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
  creer_visite: "Création de la visite",
  deplacer_visite: "Déplacement de la visite",
  annuler_visite: "Annulation de la visite",
};

const ISSUES = {
  ok: { icone: CheckCircle2, classe: "text-emeraude-clair", texte: "fait" },
  en_attente: { icone: CircleDashed, classe: "text-amber-300", texte: "attend votre accord" },
  refusee: { icone: XCircle, classe: "text-rose-300", texte: "refusé par le conseiller" },
  echec: { icone: CircleAlert, classe: "text-rose-300", texte: "échec" },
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

// ---------------------------------------------------------------- liste
function Ligne({ d, active, choisir }) {
  return (
    <button
      onClick={() => choisir(d.message_id)}
      className={`flex w-full flex-col gap-1.5 rounded-xl border px-4 py-3 text-left transition ${
        active ? "border-emeraude/40 bg-emeraude/[0.06]" : "border-transparent hover:bg-white/[0.03]"
      }`}
    >
      <div className="flex items-center gap-2">
        <span className="text-discret"><IconeCanal canal={d.canal} /></span>
        <span className="flex-1 truncate text-sm font-semibold">{d.client}</span>
        <span className="shrink-0 font-mono text-[11px] text-discret">{ilYa(d.recue_le)}</span>
      </div>
      <p className="truncate text-[13px] text-zinc-300">{d.objet}</p>
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-xs text-discret">{d.extrait}</p>
        <BadgeEtat etat={d.etat} />
      </div>
    </button>
  );
}

// ---------------------------------------------------------------- détail
function Etapes({ etapes }) {
  if (!etapes.length) return null;
  return (
    <section className="flex flex-col gap-3">
      <h3 className="flex items-center gap-2 text-[13px] font-bold uppercase tracking-[0.08em] text-lavande-clair">
        <Bot size={15} aria-hidden /> Ce que l'agent a fait
      </h3>
      <ol className="flex flex-col gap-1.5">
        {etapes.map((e, i) => {
          const issue = ISSUES[e.issue] || ISSUES.ok;
          const Icone = issue.icone;
          return (
            <li key={`${e.outil}-${i}`} className="flex items-center gap-3 rounded-lg bg-white/[0.025] px-3 py-2 text-sm">
              <Icone size={16} className={`shrink-0 ${issue.classe}`} aria-hidden />
              <span className="flex-1">{OUTILS[e.outil] || e.outil}</span>
              <span className={`text-xs ${issue.classe}`}>{issue.texte}</span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

function Validation({ demande, apres }) {
  const { action } = demande;
  const [motif, setMotif] = useState("");
  const [envoi, setEnvoi] = useState(null);
  const [erreur, setErreur] = useState("");

  async function decider(ok) {
    setEnvoi(ok ? "ok" : "non");
    setErreur("");
    try {
      await api(`/demandes/${encodeURIComponent(demande.message_id)}/decision`, {
        methode: "POST", json: { ok, commentaire: ok ? "" : motif },
      });
      apres();
    } catch (err) {
      setErreur(err.message);
    } finally {
      setEnvoi(null);
    }
  }

  const details = Object.entries(action.details);
  return (
    <section className="flex flex-col gap-4 rounded-2xl border border-ambre/35 bg-ambre/[0.05] p-5">
      <h3 className="flex items-center gap-2 font-bold text-amber-300">
        <Send size={17} aria-hidden /> {action.libelle}
      </h3>

      {action.brouillon && (
        <div className="flex flex-col gap-2">
          <p className="text-xs text-attenue">
            À : <span className="text-zinc-200">{action.brouillon.destinataire}</span>
            {action.brouillon.objet ? (
              <> · Objet : <span className="text-zinc-200">{action.brouillon.objet}</span></>
            ) : (
              <> · <span className="text-emeraude-clair">WhatsApp</span></>
            )}
          </p>
          <div className="max-h-80 overflow-auto whitespace-pre-wrap rounded-xl border border-white/5 bg-black/30 p-4 text-sm leading-relaxed text-zinc-200">
            {action.brouillon.corps}
          </div>
        </div>
      )}

      {details.length > 0 && !action.brouillon && (
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-sm">
          {details.map(([cle, valeur]) => (
            <div key={cle} className="contents">
              <dt className="text-attenue">{CHAMPS[cle] || cle}</dt>
              <dd className="text-zinc-100">{lisible(valeur)}</dd>
            </div>
          ))}
        </dl>
      )}

      <label className="flex flex-col gap-1.5">
        <span className="text-xs font-semibold text-attenue">Motif en cas de refus (facultatif)</span>
        <input
          value={motif}
          onChange={(e) => setMotif(e.target.value)}
          maxLength={300}
          placeholder="ex. ton à revoir, créneau à confirmer…"
          className="h-10 rounded-lg border border-[#26262c] bg-champ px-3 text-sm outline-none focus:border-ambre/60"
        />
      </label>

      <Alerte>{erreur}</Alerte>

      <div className="flex flex-wrap gap-2">
        <Bouton className="h-11" onClick={() => decider(true)} chargement={envoi === "ok"} disabled={!!envoi}>
          {envoi !== "ok" && <Check size={18} aria-hidden />} Valider
        </Bouton>
        <Bouton variante="secondaire" className="h-11" onClick={() => decider(false)} chargement={envoi === "non"} disabled={!!envoi}>
          {envoi !== "non" && <X size={18} aria-hidden />} Refuser
        </Bouton>
      </div>
    </section>
  );
}

function Detail({ id, fermer, apresAction }) {
  const { donnees: d, erreur, recharger } = useDonnees(`/demandes/${encodeURIComponent(id)}`);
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
    <article className="flex flex-col gap-6 p-5 sm:p-7">
      <button onClick={fermer} className="flex items-center gap-1.5 self-start text-sm text-attenue hover:text-texte xl:hidden">
        <ArrowLeft size={16} aria-hidden /> Retour à la liste
      </button>

      <header className="flex flex-wrap items-center gap-3">
        <div className="flex h-11 w-11 items-center justify-center rounded-full border border-[#2d3748] bg-[#1f2937] text-sm font-bold">
          {initiales(d.client)}
        </div>
        <div className="min-w-0 flex-1">
          <p className="font-bold">{d.client}</p>
          <p className="flex items-center gap-1.5 text-xs text-discret">
            <IconeCanal canal={d.canal} taille={12} /> {d.canal === "whatsapp" ? "WhatsApp" : "Email"} · reçue {ilYa(d.recue_le)}
          </p>
        </div>
        <BadgeEtat etat={d.etat} />
      </header>

      <section className="flex flex-col gap-2">
        <h2 className="text-lg font-bold">{d.objet}</h2>
        <p className="whitespace-pre-wrap text-sm leading-relaxed text-zinc-300">{d.corps}</p>
      </section>

      {(d.etat === "nouveau" || d.etat === "erreur") && (
        <div className="flex flex-col gap-3 rounded-2xl border border-lavande/25 bg-lavande/[0.05] p-5">
          <p className="flex items-center gap-2 text-sm text-lavande-clair">
            <Sparkles size={16} aria-hidden />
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

      {d.etat === "en_cours" && (
        <div className="flex items-center gap-3 rounded-2xl border border-lavande/25 bg-lavande/[0.05] p-5 text-sm text-lavande-clair">
          <LoaderCircle size={18} className="animate-spin" aria-hidden />
          L'agent consulte le catalogue et l'agenda, puis rédige la réponse… (environ 30 secondes)
        </div>
      )}

      {d.etat === "pause" && d.action && <Validation demande={d} apres={actualiser} />}

      {d.final && d.etat !== "pause" && (
        <p className={`rounded-xl border px-4 py-3 text-sm ${
          d.etat === "erreur" ? "border-corail/30 bg-corail/10 text-rose-300" : "border-emeraude/25 bg-emeraude/[0.06] text-zinc-200"
        }`}>
          {d.final}
        </p>
      )}

      <Etapes etapes={d.etapes} />
    </article>
  );
}

// ---------------------------------------------------------------- page
export default function Demandes() {
  const [params, setParams] = useSearchParams();
  const [filtre, setFiltre] = useState("");
  const id = params.get("id");
  const liste = useDonnees(`/demandes${filtre ? `?etat=${filtre}` : ""}`);
  const demandes = liste.donnees || [];
  const enCours = demandes.some((d) => d.etat === "en_cours");
  useIntervalle(liste.recharger, 4000, enCours);
  useIntervalle(liste.recharger, 20000, !enCours);   // les messages WhatsApp arrivent seuls

  const choisir = (ident) => setParams(ident ? { id: ident } : {});

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6">
      <EnTete titre="Demandes" sousTitre="Emails et messages WhatsApp des clients, préparés par l'agent et validés par vous."
              actions={<BoutonRelever apres={liste.recharger} />} />

      <div className="flex flex-wrap gap-2" role="tablist">
        {FILTRES.map((f) => (
          <button key={f.cle} role="tab" aria-selected={filtre === f.cle} onClick={() => setFiltre(f.cle)}
                  className={`rounded-full border px-3.5 py-1.5 text-[13px] font-semibold transition ${
                    filtre === f.cle ? "border-emeraude/40 bg-emeraude/10 text-texte" : "border-trait text-attenue hover:text-texte"
                  }`}>
            {f.libelle}
          </button>
        ))}
      </div>

      <div className="grid min-h-[60vh] grid-cols-1 overflow-hidden rounded-2xl border border-trait bg-carte xl:grid-cols-[360px_1fr]">
        <div className={`flex flex-col gap-1 border-trait p-2 xl:max-h-[75vh] xl:overflow-auto xl:border-r ${id ? "hidden xl:flex" : ""}`}>
          {liste.erreur && <div className="p-3"><Alerte>{liste.erreur}</Alerte></div>}
          {liste.chargement && !liste.donnees && [1, 2, 3].map((i) => <Squelette key={i} className="m-2 h-20" />)}
          {liste.donnees && !demandes.length && (
            <Vide icone={Inbox} titre="Aucune demande"
                  texte="Cliquez sur « Relever les messages » pour lire les nouveaux emails des clients." />
          )}
          {demandes.map((d) => (
            <Ligne key={d.message_id} d={d} active={d.message_id === id} choisir={choisir} />
          ))}
        </div>

        <div className={`min-w-0 xl:max-h-[75vh] xl:overflow-auto ${id ? "" : "hidden xl:block"}`}>
          {id ? (
            <Detail key={id} id={id} fermer={() => choisir(null)} apresAction={liste.recharger} />
          ) : (
            <Vide icone={Inbox} titre="Choisissez une demande" texte="Son contenu, le travail de l'agent et la réponse proposée s'afficheront ici." />
          )}
        </div>
      </div>
    </div>
  );
}
