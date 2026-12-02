// Notifications discrètes en bas à droite (« Réponse envoyée », « Bien enregistré »...).
import { createContext, useCallback, useContext, useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

const Contexte = createContext(() => {});
const STYLES = {
  succes: { icone: CheckCircle2, classe: "text-emeraude-clair", barre: "bg-emeraude" },
  erreur: { icone: AlertTriangle, classe: "text-rose-300", barre: "bg-corail" },
  info: { icone: Info, classe: "text-lavande-clair", barre: "bg-lavande" },
};

export function NotificationsProvider({ children }) {
  const [liste, setListe] = useState([]);
  const retirer = useCallback((id) => setListe((l) => l.filter((n) => n.id !== id)), []);
  const notifier = useCallback((texte, type = "succes") => {
    const id = crypto.randomUUID();
    setListe((l) => [...l.slice(-3), { id, texte, type }]);
    setTimeout(() => retirer(id), 4500);
  }, [retirer]);
  const valeur = useMemo(() => notifier, [notifier]);

  return (
    <Contexte.Provider value={valeur}>
      {children}
      <div className="pointer-events-none fixed bottom-4 right-4 z-[60] flex w-[min(380px,calc(100vw-2rem))] flex-col gap-2" aria-live="polite">
        <AnimatePresence initial={false}>
          {liste.map((n) => {
            const s = STYLES[n.type] || STYLES.info;
            const Icone = s.icone;
            return (
              <motion.div
                key={n.id}
                layout
                initial={{ opacity: 0, y: 16, scale: 0.97 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, x: 40, transition: { duration: 0.2 } }}
                transition={{ type: "spring", stiffness: 420, damping: 32 }}
                className="surface verre pointer-events-auto relative flex items-start gap-3 overflow-hidden rounded-xl py-3 pl-4 pr-10 text-sm"
                role="status"
              >
                <span className={`absolute inset-y-0 left-0 w-[3px] ${s.barre}`} />
                <Icone size={18} className={`mt-px shrink-0 ${s.classe}`} aria-hidden />
                <span className="text-zinc-200">{n.texte}</span>
                <button onClick={() => retirer(n.id)} aria-label="Fermer"
                        className="absolute right-2 top-2 rounded-md p-1 text-discret hover:text-texte">
                  <X size={15} />
                </button>
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </Contexte.Provider>
  );
}

export const useNotifier = () => useContext(Contexte);
