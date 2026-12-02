// Tableau de bord : l'activité de l'agence en un coup d'œil.
import { useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "motion/react";
import {
  ArrowRight, ArrowUpRight, Building2, CalendarDays, CheckCircle2, Clock, Inbox, MessageCircle, Send, Sparkles, UserRound,
} from "lucide-react";
import { useSession } from "../auth/Session";
import {
  Apparition, Avatar, BoutonRelever, Carte, Compteur, IconeCanal, Squelette, Vide, fcfa, heure, ilYa, jourCourt, useDonnees,
} from "../components/commun";
import { Accent } from "../components/ui";

const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août",
              "septembre", "octobre", "novembre", "décembre"];

export function dateDuJour(d = new Date()) {
  const jour = d.getDate() === 1 ? "1er" : d.getDate();
  const texte = `${JOURS[d.getDay()]} ${jour} ${MOIS[d.getMonth()]} ${d.getFullYear()}`;
  return texte[0].toUpperCase() + texte.slice(1);
}

function salutation(d = new Date()) {
  const h = d.getHours();
  return h < 5 || h >= 18 ? "Bonsoir" : "Bonjour";
}

export function EnTete({ surtitre, titre, sousTitre, actions }) {
  return (
    <Apparition>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1.5">
          {surtitre && <span className="font-mono text-[12px] uppercase tracking-[0.14em] text-discret">{surtitre}</span>}
          <h1 className="text-[28px] font-extrabold tracking-[-0.035em] sm:text-[34px]">{titre}</h1>
          {sousTitre && <p className="text-[15px] text-attenue">{sousTitre}</p>}
        </div>
        {actions}
      </header>
    </Apparition>
  );
}

// ---------------------------------------------------------------- indicateurs
const TONS = {
  ciel: { puce: "from-sky-400/25 to-sky-500/5 text-sky-300 border-sky-400/20", ligne: "via-sky-400/60" },
  ambre: { puce: "from-amber-400/25 to-amber-500/5 text-amber-300 border-amber-400/20", ligne: "via-amber-400/60" },
  emeraude: { puce: "from-emerald-400/25 to-emerald-500/5 text-emerald-300 border-emerald-400/20", ligne: "via-emerald-400/60" },
  lavande: { puce: "from-violet-400/25 to-violet-500/5 text-violet-300 border-violet-400/20", ligne: "via-violet-400/60" },
};

function Indicateur({ libelle, valeur, detail, icone: Icone, ton, vers, rang }) {
  const t = TONS[ton];
  return (
    <Apparition rang={rang}>
      <Link to={vers} className="surface group relative flex h-full flex-col gap-3 overflow-hidden rounded-2xl p-4 transition sm:gap-4 sm:p-5 duration-300 hover:-translate-y-0.5 hover:border-zinc-700">
        <span className={`absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent ${t.ligne} to-transparent opacity-70`} />
        <div className="flex items-center justify-between">
          <span className="text-[13px] font-semibold text-attenue">{libelle}</span>
          <span className={`flex h-9 w-9 items-center justify-center rounded-xl border bg-gradient-to-br ${t.puce}`}>
            <Icone size={17} aria-hidden />
          </span>
        </div>
        <Compteur valeur={valeur} className="text-[30px] font-extrabold leading-none tracking-tight sm:text-[38px]" />
        <span className="flex items-center justify-between gap-2 text-xs text-discret sm:text-[13px]">
          {detail}
          <ArrowUpRight size={15} className="shrink-0 opacity-0 transition group-hover:opacity-100" aria-hidden />
        </span>
      </Link>
    </Apparition>
  );
}

// ---------------------------------------------------------------- courbe d'activité
function Activite({ jours }) {
  const [survol, setSurvol] = useState(null);
  const L = 560, H = 170, M = 14;
  const max = Math.max(4, ...jours.map((j) => j.recues));
  const pas = (L - 2 * M) / (jours.length - 1);
  const points = jours.map((j, i) => [M + i * pas, H - M - (j.recues / max) * (H - 2 * M)]);
  // Courbe lissée (Catmull-Rom -> Bézier), bornée pour ne jamais passer sous zéro.
  const borne = (v) => Math.min(H - M, Math.max(M, v));
  const trace = points.reduce((acc, [x, y], i, p) => {
    if (i === 0) return `M${x},${y}`;
    const [x0, y0] = p[i - 2] || p[i - 1];
    const [x1, y1] = p[i - 1];
    const [x3, y3] = p[i + 1] || [x, y];
    return `${acc} C${x1 + (x - x0) / 6},${borne(y1 + (y - y0) / 6)} ${x - (x3 - x1) / 6},${borne(y - (y3 - y1) / 6)} ${x},${y}`;
  }, "");
  const aire = `${trace} L${points.at(-1)[0]},${H} L${points[0][0]},${H} Z`;
  const total = jours.reduce((s, j) => s + j.recues, 0);

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-baseline gap-2">
        <Compteur valeur={total} className="text-3xl font-extrabold tracking-tight" />
        <span className="text-sm text-attenue">demande{total > 1 ? "s" : ""} en 7 jours</span>
      </div>
      <div className="relative">
        <svg viewBox={`0 0 ${L} ${H}`} className="h-44 w-full overflow-visible" preserveAspectRatio="none" role="img"
             aria-label={`Demandes reçues : ${jours.map((j) => j.recues).join(", ")}`}>
          <defs>
            <linearGradient id="aire-activite" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.35" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0" />
            </linearGradient>
          </defs>
          {[0.25, 0.5, 0.75].map((f) => (
            <line key={f} x1="0" x2={L} y1={M + f * (H - 2 * M)} y2={M + f * (H - 2 * M)} stroke="#ffffff" strokeOpacity="0.05" strokeDasharray="3 5" />
          ))}
          <motion.path d={aire} fill="url(#aire-activite)" initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.8, delay: 0.3 }} />
          <motion.path d={trace} fill="none" stroke="#34d399" strokeWidth="2.5" strokeLinecap="round" vectorEffect="non-scaling-stroke"
                       initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 1.1, ease: [0.22, 1, 0.36, 1] }} />
          {survol != null && (
            <line x1={points[survol][0]} x2={points[survol][0]} y1={M} y2={H} stroke="#34d399" strokeOpacity="0.3" vectorEffect="non-scaling-stroke" />
          )}
        </svg>
        {/* points et zones de survol en HTML : restent ronds quelle que soit la largeur */}
        <div className="absolute inset-0">
          {points.map(([x, y], i) => (
            <button key={jours[i].jour} type="button"
                    className="absolute top-0 h-full -translate-x-1/2" style={{ left: `${(x / L) * 100}%`, width: `${100 / jours.length}%` }}
                    onMouseEnter={() => setSurvol(i)} onMouseLeave={() => setSurvol(null)} onFocus={() => setSurvol(i)} onBlur={() => setSurvol(null)}
                    aria-label={`${jours[i].jour} : ${jours[i].recues} demande(s)`}>
              <span className={`absolute left-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#111113] transition ${
                survol === i ? "scale-150 bg-emeraude-clair shadow-[0_0_12px_#34d399]" : "bg-emeraude"}`} style={{ top: `${(y / H) * 100}%` }} />
              {survol === i && (
                <span className="surface absolute left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-lg px-2.5 py-1.5 text-xs" style={{ top: `calc(${(y / H) * 100}% - 46px)` }}>
                  <span className="font-mono font-semibold text-emeraude-clair">{jours[i].recues}</span> le {jourCourt(`${jours[i].jour}T12:00:00`)}
                </span>
              )}
            </button>
          ))}
        </div>
      </div>
      <div className="flex justify-between px-1">
        {jours.map((j) => (
          <span key={j.jour} className="text-[11px] font-medium capitalize text-discret">
            {new Intl.DateTimeFormat("fr-FR", { weekday: "short" }).format(new Date(`${j.jour}T12:00:00`)).replace(".", "")}
          </span>
        ))}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- répartition
const PARTS = [
  { cle: "nouveau", libelle: "Nouvelles", couleur: "bg-ciel" },
  { cle: "pause", libelle: "À valider", couleur: "bg-ambre" },
  { cle: "fini", libelle: "Traitées", couleur: "bg-emeraude" },
  { cle: "transmis", libelle: "Transmises", couleur: "bg-lavande" },
  { cle: "erreur", libelle: "Interrompues", couleur: "bg-corail" },
];

function Repartition({ parEtat, total }) {
  if (!total) return null;
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex h-2.5 overflow-hidden rounded-full bg-white/5">
        {PARTS.map((p, i) => parEtat[p.cle] > 0 && (
          <motion.span key={p.cle} className={`${p.couleur} h-full`} title={`${p.libelle} : ${parEtat[p.cle]}`}
                       initial={{ width: 0 }} animate={{ width: `${(parEtat[p.cle] / total) * 100}%` }}
                       transition={{ duration: 0.8, delay: 0.2 + i * 0.08, ease: [0.22, 1, 0.36, 1] }} />
        ))}
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1">
        {PARTS.filter((p) => parEtat[p.cle] > 0).map((p) => (
          <span key={p.cle} className="flex items-center gap-1.5 text-xs text-attenue">
            <span className={`h-2 w-2 rounded-full ${p.couleur}`} /> {p.libelle} <span className="font-mono text-zinc-300">{parEtat[p.cle]}</span>
          </span>
        ))}
      </div>
    </div>
  );
}

const lienCarte = "flex shrink-0 items-center gap-1 whitespace-nowrap text-[13px] font-semibold text-emeraude-clair transition hover:gap-1.5 hover:text-emeraude";

// ---------------------------------------------------------------- page
export default function Accueil() {
  const { conseiller } = useSession();
  const prenom = conseiller.nom.split(/\s+/)[0];
  const stats = useDonnees("/statistiques");
  const aValider = useDonnees("/demandes?etat=pause");
  const visites = useDonnees("/agenda/visites");
  const s = stats.donnees;

  function rafraichir() {
    stats.recharger();
    aValider.recharger();
  }

  const resume = s
    ? s.a_valider
      ? `${s.recues_aujourdhui} demande(s) reçue(s) aujourd'hui · ${s.a_valider} réponse(s) prête(s) à valider.`
      : `${s.recues_aujourdhui} demande(s) reçue(s) aujourd'hui · tout est à jour.`
    : "Chargement de l'activité…";

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-7">
      <EnTete surtitre={dateDuJour()} titre={<>{salutation()} <Accent>{prenom}</Accent></>}
              sousTitre={resume} actions={<BoutonRelever apres={rafraichir} />} />

      {stats.erreur && <p className="text-sm text-rose-300">{stats.erreur}</p>}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {s ? (
          <>
            <Indicateur rang={1} libelle="À traiter" valeur={s.demandes_par_etat.nouveau} icone={Inbox} ton="ciel" vers="/demandes"
                        detail="pas encore vues par l'agent" />
            <Indicateur rang={2} libelle="À valider" valeur={s.a_valider} icone={Clock} ton="ambre" vers="/demandes"
                        detail="rien ne part sans votre accord" />
            <Indicateur rang={3} libelle="Traitées" valeur={s.demandes_par_etat.fini} icone={CheckCircle2} ton="emeraude" vers="/demandes"
                        detail={s.taux_validation != null ? `${Math.round(s.taux_validation * 100)} % des propositions validées` : "aucune décision encore"} />
            <Indicateur rang={4} libelle="Transmises" valeur={s.demandes_par_etat.transmis} icone={UserRound} ton="lavande" vers="/demandes"
                        detail="hors du périmètre de l'agent" />
          </>
        ) : (
          [1, 2, 3, 4].map((i) => <Squelette key={i} className="h-[150px] rounded-2xl" />)
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Apparition rang={5} className="lg:col-span-3">
          <Carte className="h-full" titre="À valider maintenant" sousTitre="L'agent a préparé ces actions ; elles attendent votre décision."
                 action={<Link to="/demandes" className={lienCarte}>Tout voir <ArrowRight size={14} aria-hidden /></Link>}>
            {aValider.donnees?.length ? (
              <ul className="flex flex-col gap-2">
                {aValider.donnees.slice(0, 4).map((d) => (
                  <li key={d.message_id}>
                    <Link to={`/demandes?id=${encodeURIComponent(d.message_id)}`}
                          className="group flex items-center gap-3 rounded-xl border border-white/[0.05] bg-white/[0.02] px-3.5 py-3 transition hover:border-ambre/35 hover:bg-ambre/[0.04]">
                      <span className="relative">
                        <Avatar nom={d.client} taille={38} />
                        <span className={`absolute -bottom-0.5 -right-0.5 flex h-[18px] w-[18px] items-center justify-center rounded-full border-2 border-[#111113] ${
                          d.canal === "whatsapp" ? "bg-emerald-500 text-emerald-950" : "bg-sky-400 text-sky-950"}`}>
                          <IconeCanal canal={d.canal} taille={9} />
                        </span>
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{d.client} <span className="font-normal text-discret">· {d.objet}</span></p>
                        <p className="flex items-center gap-1.5 truncate text-xs text-amber-300/90">
                          <Send size={11} aria-hidden /> {d.action_en_attente} <span className="text-discret">· {ilYa(d.maj_le)}</span>
                        </p>
                      </div>
                      <span className="flex items-center gap-1 rounded-lg border border-ambre/25 bg-ambre/10 px-2.5 py-1 text-xs font-semibold text-amber-300 transition group-hover:bg-ambre/20">
                        Relire <ArrowRight size={13} className="transition group-hover:translate-x-0.5" aria-hidden />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : aValider.chargement ? (
              <Squelette className="h-28" />
            ) : (
              <Vide icone={Sparkles} dessin="ajour" titre="Tout est à jour" texte="Aucune action de l'agent n'attend votre validation." />
            )}
          </Carte>
        </Apparition>

        <Apparition rang={6} className="lg:col-span-2">
          <Carte className="h-full" titre="Demandes reçues" sousTitre="Sept derniers jours">
            {s ? (
              <div className="flex flex-col gap-5">
                <Activite jours={s.activite_7_jours} />
                <Repartition parEtat={s.demandes_par_etat} total={s.demandes_total} />
              </div>
            ) : <Squelette className="h-52" />}
          </Carte>
        </Apparition>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Apparition rang={7} className="lg:col-span-3">
          <Carte className="h-full" titre="Prochaines visites"
                 sousTitre={s?.visites_7_jours != null ? `${s.visites_7_jours} visite(s) dans les 7 prochains jours` : "Google Agenda"}
                 action={<Link to="/agenda" className={lienCarte}>Agenda <ArrowRight size={14} aria-hidden /></Link>}>
            {visites.erreur ? (
              <p className="text-sm text-attenue">{visites.erreur}</p>
            ) : visites.donnees?.length ? (
              <ol className="relative flex flex-col gap-1 before:absolute before:bottom-3 before:left-[27px] before:top-3 before:w-px before:bg-gradient-to-b before:from-emeraude/40 before:to-transparent">
                {visites.donnees.slice(0, 5).map((v) => (
                  <li key={v.event_id} className="relative flex items-center gap-4 rounded-xl px-2 py-2.5 transition hover:bg-white/[0.02]">
                    <div className="relative z-10 flex w-[42px] shrink-0 flex-col items-center rounded-lg border border-emeraude/25 bg-[#0f1a16] py-1">
                      <span className="text-[10px] font-semibold uppercase text-emeraude-clair">{jourCourt(v.debut).split(" ")[0].replace(".", "")}</span>
                      <span className="font-mono text-base font-bold leading-tight">{new Date(v.debut).getUTCDate()}</span>
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{v.client || "Client"}</p>
                      <p className="truncate text-xs text-attenue">{v.id_bien || "—"} · {v.adresse || "adresse à préciser"}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-mono text-sm font-semibold text-emeraude-clair">{heure(v.debut)}</p>
                      <p className="hidden text-xs text-discret sm:block">{v.conseiller}</p>
                    </div>
                  </li>
                ))}
              </ol>
            ) : visites.chargement ? (
              <Squelette className="h-36" />
            ) : (
              <Vide icone={CalendarDays} dessin="visite" titre="Aucune visite prévue" texte="Les visites validées apparaîtront ici." />
            )}
          </Carte>
        </Apparition>

        <Apparition rang={8} className="lg:col-span-2">
          <Carte className="h-full" titre="Catalogue" sousTitre="Biens que l'agent peut proposer"
                 action={<Link to="/catalogue" className={lienCarte}>Gérer <ArrowRight size={14} aria-hidden /></Link>}>
            {s ? (
              <div className="flex flex-col gap-5">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="flex items-baseline gap-2 whitespace-nowrap">
                    <Compteur valeur={s.biens_disponibles} className="text-4xl font-extrabold tracking-tight" />
                    <span className="text-sm text-attenue">/ {s.biens_total} disponibles</span>
                  </div>
                  <span className="flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-trait bg-white/[0.03] px-2.5 py-1 text-xs text-attenue">
                    <Building2 size={13} className="text-emeraude-clair" aria-hidden />
                    moy. <span className="font-mono text-zinc-200">{fcfa(s.loyer_moyen_disponibles)}</span>
                  </span>
                </div>
                <ul className="flex flex-col gap-2.5">
                  {s.par_quartier.slice(0, 5).map((q, i) => (
                    <li key={q.quartier} className="flex items-center gap-3 text-sm">
                      <span className="w-24 shrink-0 truncate text-zinc-300">{q.quartier}</span>
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/5">
                        <motion.div className="h-full rounded-full bg-gradient-to-r from-lavande/60 to-lavande"
                                    initial={{ width: 0 }} animate={{ width: `${(q.disponibles / q.biens) * 100}%` }}
                                    transition={{ duration: 0.8, delay: 0.3 + i * 0.07, ease: [0.22, 1, 0.36, 1] }} />
                      </div>
                      <span className="w-10 text-right font-mono text-xs text-discret">{q.disponibles}/{q.biens}</span>
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <Squelette className="h-40" />
            )}
          </Carte>
        </Apparition>
      </div>

      <p className="flex items-center justify-center gap-1.5 pb-2 text-xs text-zinc-600">
        <MessageCircle size={12} aria-hidden /> Emails et WhatsApp · catalogue via MCP · Google Agenda
      </p>
    </div>
  );
}
