import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useSession } from "./auth/Session";
import MiseEnPage from "./components/MiseEnPage";
import { Chargement } from "./components/ui";
import Accueil from "./pages/Accueil";
import Connexion from "./pages/Connexion";
import Agenda from "./pages/Agenda";
import Catalogue from "./pages/Catalogue";
import Demandes from "./pages/Demandes";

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
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
