// Agenda : les visites de la semaine (lundi-samedi), par jour, et les créneaux libres.
import { useMemo, useState } from "react";
import { CalendarDays, ChevronLeft, ChevronRight, Clock, MapPin, Trash2, UserRound } from "lucide-react";
import { api } from "../api/client";
import { Alerte, Carte, Dialogue, Squelette, Vide, heure, useDonnees } from "../components/commun";
import { Bouton } from "../components/ui";
import { EnTete } from "./Accueil";

const JOURS = ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam"];
const COULEURS = ["bg-emeraude", "bg-lavande", "bg-ciel", "bg-ambre", "bg-corail"];

const isoJour = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const ajouter = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
function lundiDe(d) {
  const decalage = (d.getDay() + 6) % 7;          // lundi = 0
  return ajouter(d, -decalage);
}
const court = (d, options) => new Intl.DateTimeFormat("fr-FR", options).format(d);

export default function Agenda() {
  const aujourdHui = new Date();
  const [lundi, setLundi] = useState(lundiDe(aujourdHui));
  const jours = JOURS.map((_, i) => ajouter(lundi, i));
  const samedi = jours[5];
  const visites = useDonnees(`/agenda/visites?debut=${isoJour(lundi)}&fin=${isoJour(samedi)}`);
  const demain = ajouter(aujourdHui, aujourdHui.getDay() === 6 ? 2 : 1);   // pas de visite le dimanche
  const creneaux = useDonnees(`/agenda/creneaux?debut=${isoJour(demain)}&fin=${isoJour(demain)}&nombre=12`);
  const [aAnnuler, setAAnnuler] = useState(null);
  const [annulation, setAnnulation] = useState(false);
  const [erreur, setErreur] = useState("");

  const parJour = useMemo(() => {
    const groupes = {};
    for (const v of visites.donnees || []) (groupes[v.debut.slice(0, 10)] ||= []).push(v);
    return groupes;
  }, [visites.donnees]);

  const conseillers = useMemo(() => {
    const noms = {};
    for (const v of visites.donnees || []) noms[v.conseiller] = (noms[v.conseiller] || 0) + 1;
    return Object.entries(noms).sort((a, b) => b[1] - a[1]);
  }, [visites.donnees]);
  const couleurDe = (nom) => COULEURS[Math.max(0, conseillers.findIndex(([n]) => n === nom)) % COULEURS.length];

  async function annuler() {
    setAnnulation(true);
    setErreur("");
    try {
      await api(`/agenda/visites/${encodeURIComponent(aAnnuler.event_id)}`, { methode: "DELETE" });
      setAAnnuler(null);
      visites.recharger();
      creneaux.recharger();
    } catch (err) {
      setErreur(err.message);
      setAAnnuler(null);
    } finally {
      setAnnulation(false);
    }
  }

  const periode = `${court(lundi, { day: "numeric", month: "short" })} – ${court(samedi, { day: "numeric", month: "short", year: "numeric" })}`;

  return (
    <div className="mx-auto flex max-w-7xl flex-col gap-6">
      <EnTete titre="Agenda des visites" sousTitre="Visites de 45 minutes, du lundi au samedi, 9 h – 18 h (heure de Dakar)."
              actions={
                <div className="flex items-center gap-2">
                  <Bouton variante="secondaire" className="h-10 w-10 !px-0" onClick={() => setLundi(ajouter(lundi, -7))} aria-label="Semaine précédente">
                    <ChevronLeft size={18} />
                  </Bouton>
                  <span className="min-w-44 text-center font-mono text-sm text-zinc-300">{periode}</span>
                  <Bouton variante="secondaire" className="h-10 w-10 !px-0" onClick={() => setLundi(ajouter(lundi, 7))} aria-label="Semaine suivante">
                    <ChevronRight size={18} />
                  </Bouton>
                  <Bouton variante="secondaire" className="h-10" onClick={() => setLundi(lundiDe(new Date()))}>Aujourd'hui</Bouton>
                </div>
              } />

      <Alerte>{erreur || visites.erreur}</Alerte>

      <div className="grid grid-cols-1 items-start gap-4 xl:grid-cols-[1fr_300px]">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
          {jours.map((j, i) => {
            const cle = isoJour(j);
            const estAujourdhui = cle === isoJour(aujourdHui);
            const liste = parJour[cle] || [];
            return (
              <section key={cle} className={`flex min-h-48 flex-col rounded-2xl border bg-carte ${estAujourdhui ? "border-emeraude/45" : "border-trait"}`}>
                <header className="flex items-baseline justify-between border-b border-trait-doux px-4 py-3">
                  <span className={`text-sm font-bold ${estAujourdhui ? "text-emeraude-clair" : ""}`}>{JOURS[i]}</span>
                  <span className={`font-mono text-lg font-semibold ${estAujourdhui ? "text-emeraude-clair" : "text-zinc-300"}`}>{j.getDate()}</span>
                </header>
                <div className="flex flex-1 flex-col gap-2 p-2.5">
                  {visites.chargement && !visites.donnees && <Squelette className="h-16" />}
                  {visites.donnees && !liste.length && <p className="m-auto text-xs text-zinc-600">Aucune visite</p>}
                  {liste.map((v) => (
                    <article key={v.event_id} className="group relative flex flex-col gap-1 rounded-xl border border-white/5 bg-white/[0.03] p-3 pl-4">
                      <span className={`absolute inset-y-2 left-1.5 w-1 rounded-full ${couleurDe(v.conseiller)}`} />
                      <span className="font-mono text-xs font-semibold text-emeraude-clair">{heure(v.debut)} · {v.id_bien || "—"}</span>
                      <span className="truncate text-sm font-semibold">{v.client || "Client"}</span>
                      <span className="flex items-center gap-1 truncate text-xs text-discret"><MapPin size={11} aria-hidden /> {v.adresse || "—"}</span>
                      <span className="flex items-center gap-1 text-xs text-discret"><UserRound size={11} aria-hidden /> {v.conseiller}</span>
                      <button onClick={() => setAAnnuler(v)} aria-label={`Annuler la visite de ${heure(v.debut)}`}
                              className="absolute right-2 top-2 rounded-md p-1 text-discret opacity-0 transition hover:bg-corail/15 hover:text-rose-300 focus:opacity-100 group-hover:opacity-100">
                        <Trash2 size={14} />
                      </button>
                    </article>
                  ))}
                </div>
              </section>
            );
          })}
        </div>

        <div className="flex flex-col gap-4">
          <Carte titre="Conseillers" sousTitre="Visites cette semaine">
            {conseillers.length ? (
              <ul className="flex flex-col gap-2.5">
                {conseillers.map(([nom, nb]) => (
                  <li key={nom} className="flex items-center gap-2.5 text-sm">
                    <span className={`h-2.5 w-2.5 rounded-full ${couleurDe(nom)}`} />
                    <span className="flex-1">{nom}</span>
                    <span className="font-mono text-xs text-discret">{nb} visite{nb > 1 ? "s" : ""}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-discret">Aucune visite cette semaine.</p>
            )}
          </Carte>

          <Carte titre={`Créneaux libres ${court(demain, { weekday: "long", day: "numeric", month: "long" })}`}
                 sousTitre="Ceux que l'agent peut proposer">
            {creneaux.erreur ? (
              <p className="text-sm text-attenue">{creneaux.erreur}</p>
            ) : creneaux.donnees?.length ? (
              <div className="flex flex-wrap gap-2">
                {creneaux.donnees.map((c) => (
                  <span key={c.debut} title={`Libres : ${c.conseillers.join(", ")}`}
                        className="inline-flex items-center gap-1 rounded-lg border border-emeraude/25 bg-emeraude/[0.07] px-2.5 py-1 font-mono text-xs text-emeraude-clair">
                    <Clock size={11} aria-hidden /> {heure(c.debut)}
                  </span>
                ))}
              </div>
            ) : creneaux.chargement ? (
              <Squelette className="h-16" />
            ) : (
              <Vide icone={CalendarDays} titre="Aucun créneau libre" />
            )}
          </Carte>
        </div>
      </div>

      <Dialogue ouvert={!!aAnnuler} fermer={() => setAAnnuler(null)} confirmer={annuler} chargement={annulation} danger
                titre="Annuler cette visite ?" libelleConfirmer="Annuler la visite"
                texte={aAnnuler ? `${aAnnuler.client || "Client"} · ${aAnnuler.id_bien || ""} · ${heure(aAnnuler.debut)} avec ${aAnnuler.conseiller}. La visite sera retirée de Google Agenda ; pensez à prévenir le client.` : ""} />
    </div>
  );
}
