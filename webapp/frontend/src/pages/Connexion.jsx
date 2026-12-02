import { useState } from "react";
import { Navigate, useLocation } from "react-router-dom";
import { ArrowRight, CalendarCheck, Check, Lock, ShieldCheck, Sparkles } from "lucide-react";
import { useSession } from "../auth/Session";
import { Apparition } from "../components/commun";
import { Bouton, Champ, Logo } from "../components/ui";

const ATOUTS = [
  { icone: Check, texte: "Uniquement des biens réels de votre catalogue" },
  { icone: CalendarCheck, texte: "Des créneaux vraiment libres, sans double réservation" },
  { icone: ShieldCheck, texte: "Chaque envoi validé par un conseiller" },
];

export default function Connexion() {
  const { conseiller, connecter } = useSession();
  const destination = useLocation().state?.depuis || "/";
  const [email, setEmail] = useState("");
  const [motDePasse, setMotDePasse] = useState("");
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);

  if (conseiller) return <Navigate to={destination} replace />;

  async function envoyer(e) {
    e.preventDefault();
    setErreur("");
    setEnvoi(true);
    try {
      await connecter(email.trim(), motDePasse);
    } catch (err) {
      setErreur(err.message);
      setMotDePasse("");
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-wrap bg-onyx">
      {/* Présentation */}
      <section className="relative flex min-w-0 flex-[1_1_520px] flex-col justify-between gap-12 overflow-hidden border-trait-doux px-6 py-10 sm:px-16 sm:py-14 lg:border-r">
        <div aria-hidden className="grille pointer-events-none absolute inset-0" />
        <div aria-hidden className="flotte pointer-events-none absolute -left-56 -top-64 h-[760px] w-[760px] rounded-full bg-[radial-gradient(circle,rgba(16,185,129,0.22)_0%,rgba(16,185,129,0.06)_38%,transparent_66%)]" />
        <div aria-hidden className="flotte pointer-events-none absolute -bottom-44 -right-52 h-[520px] w-[520px] rounded-full bg-[radial-gradient(circle,rgba(167,139,250,0.16)_0%,transparent_65%)] [animation-delay:-8s]" />

        <div className="relative flex items-center gap-3">
          <Logo />
          <div className="flex flex-col">
            <span className="text-lg font-extrabold tracking-tight">Sama Kër</span>
            <span className="text-xs uppercase tracking-[0.08em] text-attenue">Immobilier · Dakar</span>
          </div>
        </div>

        <Apparition className="relative flex max-w-xl flex-col gap-7">
          <span className="inline-flex items-center gap-2 self-start rounded-full border border-[#2e2a44] bg-lavande/10 px-3 py-1.5 text-[13px] font-semibold text-lavande-clair">
            <Sparkles size={14} aria-hidden /> Assistant IA pour conseillers immobiliers
          </span>
          <h1 className="text-4xl font-extrabold leading-[1.05] tracking-[-0.035em] sm:text-[56px]">
            L'agent prépare vos réponses.
            <br />
            <span className="texte-degrade">Vous gardez le <span className="serif text-[1.1em] italic">dernier mot.</span></span>
          </h1>
          <p className="text-lg leading-relaxed text-attenue">
            Demandes des clients lues, biens trouvés dans votre catalogue, créneaux vérifiés dans vos agendas.
            Rien ne part sans votre validation.
          </p>
          <ul className="flex flex-col gap-3.5">
            {ATOUTS.map(({ icone: Icone, texte }) => (
              <li key={texte} className="flex items-center gap-3 text-[15px] text-zinc-300">
                <span className="flex h-8 w-8 items-center justify-center rounded-[10px] border border-emeraude/20 bg-emeraude/10 shadow-[inset_0_1px_0_rgba(255,255,255,0.06)]">
                  <Icone size={16} className="text-emeraude-clair" aria-hidden />
                </span>
                {texte}
              </li>
            ))}
          </ul>
        </Apparition>

        <p className="relative text-[13px] text-zinc-500">Version de démonstration · données fictives</p>
      </section>

      {/* Formulaire */}
      <section className="flex min-w-0 flex-[1_1_480px] items-center justify-center px-4 py-10 sm:px-8 sm:py-14">
        <Apparition rang={2} className="w-full max-w-[420px]">
        <form
          onSubmit={envoyer}
          className="surface flex w-full flex-col gap-5 rounded-3xl p-7 shadow-[0_30px_80px_-30px_rgba(0,0,0,0.9)] sm:p-10"
        >
          <div className="flex flex-col gap-1.5">
            <h2 className="text-[26px] font-bold tracking-tight">Connexion</h2>
            <p className="text-[15px] text-attenue">Accédez à l'espace conseiller de votre agence.</p>
          </div>

          <Champ id="email" libelle="Adresse email" type="email" autoComplete="username" required
                 placeholder="prenom.nom@agence.sn" value={email} onChange={(e) => setEmail(e.target.value)} />
          <Champ id="mdp" libelle="Mot de passe" type="password" autoComplete="current-password" required
                 value={motDePasse} onChange={(e) => setMotDePasse(e.target.value)} />

          {erreur && (
            <p role="alert" className="rounded-xl border border-corail/30 bg-corail/10 px-3.5 py-2.5 text-sm text-rose-300">
              {erreur}
            </p>
          )}

          <Bouton type="submit" chargement={envoi} className="h-[50px] text-base">
            Se connecter {!envoi && <ArrowRight size={18} strokeWidth={2.2} aria-hidden />}
          </Bouton>

          <div className="flex items-center gap-2.5 border-t border-[#1f1f24] pt-4 text-[13px] text-discret">
            <Lock size={16} aria-hidden /> Accès réservé aux conseillers de l'agence
          </div>
        </form>
        </Apparition>
      </section>
    </div>
  );
}
