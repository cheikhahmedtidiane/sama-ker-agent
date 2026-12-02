import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useSession } from "./auth/Session";
import MiseEnPage from "./components/MiseEnPage";
import { Chargement } from "./components/ui";
import Accueil from "./pages/Accueil";
import Connexion from "./pages/Connexion";
import Agenda from "./pages/Agenda";
import Catalogue from "./pages/Catalogue";
import Demandes from "./pages/Demandes";
import Equipe from "./pages/Equipe";
import Journal from "./pages/Journal";
import MonCompte from "./pages/MonCompte";

// Pages réservées aux administrateurs (le serveur refuse de toute façon : 403).
function AdminSeulement({ children }) {
  const { conseiller } = useSession();
  return conseiller?.role === "admin" ? children : <Navigate to="/" replace />;
}

// Les pages de l'espace conseiller exigent une session ; sinon, direction la connexion.
function Protege({ children }) {
  const { conseiller, verification } = useSession();
  const lieu = useLocation();
  if (verification) return <Chargement texte="Vérification de la session…" />;
  if (!conseiller) return <Navigate to="/connexion" replace state={{ depuis: lieu.pathname }} />;
  return children;
}

export default function App() {
  return (
    <Routes>
      <Route path="/connexion" element={<Connexion />} />
      <Route element={<Protege><MiseEnPage /></Protege>}>
        <Route index element={<Accueil />} />
        <Route path="demandes" element={<Demandes />} />
        <Route path="catalogue" element={<Catalogue />} />
        <Route path="agenda" element={<Agenda />} />
        <Route path="compte" element={<MonCompte />} />
        <Route path="equipe" element={<AdminSeulement><Equipe /></AdminSeulement>} />
        <Route path="journal" element={<AdminSeulement><Journal /></AdminSeulement>} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
