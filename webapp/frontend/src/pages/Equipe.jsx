// Équipe (administrateurs) : comptes des conseillers, création, rôle, activation, mot de passe.
import { useState } from "react";
import { KeyRound, Plus, ShieldCheck, UserRound, UserX, X } from "lucide-react";
import { api } from "../api/client";
import { useSession } from "../auth/Session";
import { Alerte, Carte, Squelette, ilYa, initiales, useDonnees } from "../components/commun";
import { Bouton, Accent } from "../components/ui";
import { EnTete } from "./Accueil";

const champ =
  "h-10 w-full rounded-lg border border-[#26262c] bg-champ px-3 text-sm text-texte outline-none transition focus:border-emeraude focus:shadow-[0_0_0_3px_rgba(16,185,129,0.14)]";

function Formulaire({ fermer, apres }) {
  const [f, setF] = useState({ email: "", nom: "", role: "conseiller", mot_de_passe: "" });
  const [erreur, setErreur] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const maj = (cle) => (e) => setF((x) => ({ ...x, [cle]: e.target.value }));

  async function envoyer(e) {
    e.preventDefault();
    setEnvoi(true);
    setErreur("");
    try {
      await api("/equipe", { methode: "POST", json: { ...f, email: f.email.trim(), nom: f.nom.trim() } });
      apres();
    } catch (err) {
      setErreur(err.message);
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <form onSubmit={envoyer} className="flex flex-col gap-4 surface rounded-2xl p-5">
      <header className="flex items-center justify-between">
        <h2 className="font-bold">Nouveau compte</h2>
        <button type="button" onClick={fermer} aria-label="Fermer" className="rounded-lg p-1.5 text-discret hover:text-texte"><X size={18} /></button>
      </header>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-xs font-semibold text-attenue">Nom
          <input className={champ} required minLength={2} maxLength={60} value={f.nom} onChange={maj("nom")} placeholder="Fatou Sarr" />
        </label>
        <label className="flex flex-col gap-1.5 text-xs font-semibold text-attenue">Adresse email
          <input className={champ} type="email" required value={f.email} onChange={maj("email")} placeholder="fatou.sarr@agence.sn" autoComplete="off" />
        </label>
        <label className="flex flex-col gap-1.5 text-xs font-semibold text-attenue">Rôle
          <select className={champ} value={f.role} onChange={maj("role")}>
            <option value="conseiller">Conseiller</option>
            <option value="admin">Administrateur</option>
          </select>
        </label>
        <label className="flex flex-col gap-1.5 text-xs font-semibold text-attenue">Mot de passe provisoire
          <input className={champ} type="password" required value={f.mot_de_passe} onChange={maj("mot_de_passe")} autoComplete="new-password" />
        </label>
      </div>
      <p className="text-xs text-discret">10 caractères minimum, lettres et chiffres ou symboles. Le conseiller le changera dans « Mon compte ».</p>
      <Alerte>{erreur}</Alerte>
      <Bouton type="submit" className="h-10 self-start" chargement={envoi}>Créer le compte</Bouton>
    </form>
  );
}

function Ligne({ c, moi, apres }) {
  const [mdp, setMdp] = useState(null);           // null = fermé, "" = saisie en cours
  const [erreur, setErreur] = useState("");
  const [message, setMessage] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const estMoi = c.id === moi.id;

  async function agir(appel, succes) {
    setEnvoi(true);
    setErreur("");
    setMessage("");
    try {
      await appel();
      setMessage(succes);
      setMdp(null);
      apres();
    } catch (err) {
      setErreur(err.message);
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <li className="flex flex-col gap-3 px-5 py-4">
      <div className="flex flex-wrap items-center gap-3">
        <div className={`flex h-10 w-10 items-center justify-center rounded-full border text-sm font-bold ${
          c.actif ? "border-[#2d3748] bg-[#1f2937] text-zinc-200" : "border-trait bg-transparent text-zinc-600"}`}>
          {initiales(c.nom)}
        </div>
        <div className="min-w-0 flex-1">
          <p className={`font-semibold ${c.actif ? "" : "text-zinc-500 line-through"}`}>{c.nom} {estMoi && <span className="text-xs font-normal text-discret">(vous)</span>}</p>
          <p className="truncate text-xs text-discret">{c.email} · {c.derniere_connexion ? `connecté ${ilYa(c.derniere_connexion)}` : "jamais connecté"}</p>
        </div>
        <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
          c.role === "admin" ? "border-lavande/25 bg-lavande/12 text-lavande-clair" : "border-trait text-attenue"}`}>
          {c.role === "admin" ? <ShieldCheck size={12} aria-hidden /> : <UserRound size={12} aria-hidden />}
          {c.role === "admin" ? "Administrateur" : "Conseiller"}
        </span>
        {!estMoi && (
          <div className="flex flex-wrap gap-1">
            <Bouton variante="fantome" className="h-9 text-xs" disabled={envoi}
                    onClick={() => agir(() => api(`/equipe/${c.id}`, { methode: "PATCH", json: { role: c.role === "admin" ? "conseiller" : "admin" } }), "Rôle modifié.")}>
              {c.role === "admin" ? "Retirer admin" : "Rendre admin"}
            </Bouton>
            <Bouton variante="fantome" className="h-9 text-xs" disabled={envoi} onClick={() => setMdp(mdp === null ? "" : null)}>
              <KeyRound size={14} aria-hidden /> Mot de passe
            </Bouton>
            <Bouton variante="fantome" className={`h-9 text-xs ${c.actif ? "!text-rose-300" : "!text-emeraude-clair"}`} disabled={envoi}
                    onClick={() => agir(() => api(`/equipe/${c.id}`, { methode: "PATCH", json: { actif: !c.actif } }),
                                        c.actif ? "Compte désactivé : ses sessions sont fermées." : "Compte réactivé.")}>
              <UserX size={14} aria-hidden /> {c.actif ? "Désactiver" : "Réactiver"}
            </Bouton>
          </div>
        )}
      </div>
      {mdp !== null && (
        <form className="flex flex-wrap items-center gap-2 pl-[52px]"
              onSubmit={(e) => { e.preventDefault(); agir(() => api(`/equipe/${c.id}/mot-de-passe`, { methode: "POST", json: { mot_de_passe: mdp } }), "Mot de passe réinitialisé : ses sessions sont fermées."); }}>
          <input className={`${champ} !w-64`} type="password" required placeholder="Nouveau mot de passe provisoire"
                 value={mdp} onChange={(e) => setMdp(e.target.value)} autoComplete="new-password" aria-label="Nouveau mot de passe" />
          <Bouton type="submit" className="h-10" chargement={envoi}>Enregistrer</Bouton>
        </form>
      )}
      {(erreur || message) && (
        <div className="pl-[52px]">{erreur ? <Alerte>{erreur}</Alerte> : <p className="text-sm text-emeraude-clair" role="status">{message}</p>}</div>
      )}
    </li>
  );
}

export default function Equipe() {
  const { conseiller } = useSession();
  const equipe = useDonnees("/equipe");
  const [creation, setCreation] = useState(false);

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <EnTete titre={<>Équipe <Accent>de l'agence</Accent></>} sousTitre="Les comptes qui accèdent à l'espace conseiller."
              actions={<Bouton className="h-11" onClick={() => setCreation(true)}><Plus size={18} aria-hidden /> Nouveau compte</Bouton>} />
      {creation && <Formulaire fermer={() => setCreation(false)} apres={() => { setCreation(false); equipe.recharger(); }} />}
      <Carte className="overflow-hidden" titre={`${equipe.donnees?.length ?? "…"} comptes`}
             sousTitre="Désactiver un compte ou changer son mot de passe ferme immédiatement ses sessions.">
        <div className="-m-5">
          {equipe.erreur && <div className="p-5"><Alerte>{equipe.erreur}</Alerte></div>}
          {!equipe.donnees && !equipe.erreur && <div className="p-5"><Squelette className="h-24" /></div>}
          <ul className="divide-y divide-trait-doux">
            {(equipe.donnees || []).map((c) => <Ligne key={c.id} c={c} moi={conseiller} apres={equipe.recharger} />)}
          </ul>
        </div>
      </Carte>
    </div>
  );
}
