// Tableau de bord : l'activité de l'agence en un coup d'œil.
import { Link } from "react-router-dom";
import { ArrowRight, Building2, CalendarDays, CheckCircle2, Clock, Inbox, Send, UserRound } from "lucide-react";
import { useSession } from "../auth/Session";
import {
  BoutonRelever, Carte, Squelette, Vide, fcfa, heure, ilYa, jourCourt, useDonnees,
} from "../components/commun";

const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const MOIS = ["janvier", "février", "mars", "avril", "mai", "juin", "juillet", "août",
              "septembre", "octobre", "novembre", "décembre"];

export function dateDuJour(d = new Date()) {
  const jour = d.getDate() === 1 ? "1er" : d.getDate();
  const texte = `${JOURS[d.getDay()]} ${jour} ${MOIS[d.getMonth()]} ${d.getFullYear()}`;
  return texte[0].toUpperCase() + texte.slice(1);
}

export function EnTete({ surtitre, titre, sousTitre, actions }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1.5">
        {surtitre && <span className="font-mono text-[13px] text-discret">{surtitre}</span>}
        <h1 className="text-[28px] font-extrabold tracking-[-0.03em] sm:text-[32px]">{titre}</h1>
        {sousTitre && <p className="text-[15px] text-attenue">{sousTitre}</p>}
      </div>
      {actions}
    </header>
  );
}

function Indicateur({ libelle, valeur, detail, icone: Icone, couleur }) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-trait bg-carte p-5">
      <div className="flex items-center justify-between">
        <span className="text-[13px] font-semibold text-attenue">{libelle}</span>
        <span className={`flex h-8 w-8 items-center justify-center rounded-[10px] ${couleur}`}>
          <Icone size={16} aria-hidden />
        </span>
      </div>
      <span className="text-[34px] font-extrabold leading-none tracking-tight">{valeur ?? "—"}</span>
      <span className="text-[13px] text-discret">{detail}</span>
    </div>
  );
}

function Activite({ jours }) {
  const max = Math.max(1, ...jours.map((j) => j.recues));
  return (
    <div className="flex h-44 items-end gap-2 sm:gap-3">
      {jours.map((j) => {
        const nom = new Intl.DateTimeFormat("fr-FR", { weekday: "short" }).format(new Date(`${j.jour}T12:00:00`));
        return (
          <div key={j.jour} className="flex flex-1 flex-col items-center gap-2">
            <span className="font-mono text-xs text-attenue">{j.recues}</span>
            <div className="flex h-32 w-full items-end">
              <div
                className="w-full rounded-t-lg bg-gradient-to-t from-emeraude/40 to-emeraude transition-all duration-700"
                style={{ height: `${Math.max(4, (j.recues / max) * 100)}%`, opacity: j.recues ? 1 : 0.25 }}
                title={`${j.recues} demande(s) le ${j.jour}`}
              />
            </div>
            <span className="text-xs capitalize text-discret">{nom.replace(".", "")}</span>
          </div>
        );
      })}
    </div>
  );
}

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
    ? `${s.recues_aujourdhui} demande(s) reçue(s) aujourd'hui, ${s.a_valider} réponse(s) prête(s) à valider.`
    : "Chargement de l'activité…";

  return (
    <div className="mx-auto flex max-w-6xl flex-col gap-7">
      <EnTete surtitre={dateDuJour()} titre={`Bonjour ${prenom}`} sousTitre={resume}
              actions={<BoutonRelever apres={rafraichir} />} />

      {stats.erreur && <p className="text-sm text-rose-300">{stats.erreur}</p>}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {s ? (
          <>
            <Indicateur libelle="À traiter" valeur={s.demandes_par_etat.nouveau} icone={Inbox}
                        couleur="bg-ciel/12 text-sky-300" detail="demandes pas encore vues par l'agent" />
            <Indicateur libelle="En attente de validation" valeur={s.a_valider} icone={Clock}
                        couleur="bg-ambre/12 text-amber-300" detail="rien ne part sans votre accord" />
            <Indicateur libelle="Traitées" valeur={s.demandes_par_etat.fini} icone={CheckCircle2}
                        couleur="bg-emeraude/12 text-emeraude-clair"
                        detail={s.taux_validation != null
                          ? `${Math.round(s.taux_validation * 100)} % des propositions validées`
                          : "aucune décision pour l'instant"} />
            <Indicateur libelle="Transmises au conseiller" valeur={s.demandes_par_etat.transmis} icone={UserRound}
                        couleur="bg-lavande/12 text-lavande-clair" detail="hors du périmètre de l'agent" />
          </>
        ) : (
          [1, 2, 3, 4].map((i) => <Squelette key={i} className="h-36" />)
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Carte className="lg:col-span-3" titre="À valider maintenant" sousTitre="Rien ne part sans votre accord"
               action={<Link to="/demandes" className="text-[13px] font-semibold text-emeraude-clair hover:text-emeraude">Toutes les demandes</Link>}>
          {aValider.donnees?.length ? (
            <ul className="flex flex-col gap-2">
              {aValider.donnees.slice(0, 5).map((d) => (
                <li key={d.message_id}>
                  <Link to={`/demandes?id=${encodeURIComponent(d.message_id)}`}
                        className="group flex items-center gap-3 rounded-xl border border-ambre/20 bg-ambre/[0.05] px-4 py-3 transition hover:border-ambre/45">
                    <Send size={16} className="shrink-0 text-amber-300" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold">{d.client} · {d.objet}</p>
                      <p className="truncate text-xs text-attenue">{d.action_en_attente} · {ilYa(d.maj_le)}</p>
                    </div>
                    <span className="flex items-center gap-1 text-[13px] font-semibold text-amber-300">
                      Relire <ArrowRight size={14} className="transition group-hover:translate-x-0.5" aria-hidden />
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : aValider.chargement ? (
            <Squelette className="h-24" />
          ) : (
            <Vide icone={CheckCircle2} titre="Tout est à jour" texte="Aucune action de l'agent n'attend votre validation." />
          )}
        </Carte>

        <Carte className="lg:col-span-2" titre="Demandes reçues" sousTitre="Sept derniers jours">
          {s ? <Activite jours={s.activite_7_jours} /> : <Squelette className="h-44" />}
        </Carte>
      </div>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
        <Carte className="lg:col-span-3" titre="Prochaines visites"
               sousTitre={s?.visites_7_jours != null ? `${s.visites_7_jours} visite(s) dans les 7 prochains jours` : "Google Agenda"}
               action={<Link to="/agenda" className="text-[13px] font-semibold text-emeraude-clair hover:text-emeraude">Tout l'agenda</Link>}>
          {visites.erreur ? (
            <p className="text-sm text-attenue">{visites.erreur}</p>
          ) : visites.donnees?.length ? (
            <ul className="divide-y divide-trait-doux">
              {visites.donnees.slice(0, 5).map((v) => (
                <li key={v.event_id} className="flex items-center gap-4 py-3">
                  <div className="w-16 shrink-0">
                    <p className="font-mono text-base font-semibold text-emeraude-clair">{heure(v.debut)}</p>
                    <p className="text-xs capitalize text-discret">{jourCourt(v.debut)}</p>
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{v.client || "Client"}</p>
                    <p className="truncate text-xs text-attenue">{v.id_bien || "—"} · {v.adresse || "adresse à préciser"}</p>
                  </div>
                  <span className="hidden text-xs text-discret sm:block">{v.conseiller}</span>
                </li>
              ))}
            </ul>
          ) : visites.chargement ? (
            <Squelette className="h-32" />
          ) : (
            <Vide icone={CalendarDays} titre="Aucune visite prévue" texte="Les visites validées apparaîtront ici." />
          )}
        </Carte>

        <Carte className="lg:col-span-2" titre="Catalogue" sousTitre="Biens que l'agent peut proposer"
               action={<Link to="/catalogue" className="text-[13px] font-semibold text-emeraude-clair hover:text-emeraude">Gérer</Link>}>
          {s ? (
            <div className="flex flex-col gap-4">
              <div className="flex items-baseline gap-2">
                <Building2 size={18} className="self-center text-emeraude-clair" aria-hidden />
                <span className="text-3xl font-extrabold">{s.biens_disponibles}</span>
                <span className="text-sm text-attenue">disponibles sur {s.biens_total}</span>
              </div>
              <p className="text-sm text-attenue">Loyer moyen : <span className="font-mono text-texte">{fcfa(s.loyer_moyen_disponibles)}</span></p>
              <ul className="flex flex-col gap-2">
                {s.par_quartier.slice(0, 5).map((q) => (
                  <li key={q.quartier} className="flex items-center gap-3 text-sm">
                    <span className="w-24 shrink-0 truncate text-zinc-300">{q.quartier}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-white/5">
                      <div className="h-full rounded-full bg-lavande/70" style={{ width: `${(q.disponibles / q.biens) * 100}%` }} />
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
      </div>
    </div>
  );
}
