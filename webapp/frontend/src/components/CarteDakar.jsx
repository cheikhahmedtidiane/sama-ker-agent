// Carte interactive de Dakar (Leaflet + fonds de carte OpenStreetMap, gratuits et sans clé).
// Les tuiles claires d'OpenStreetMap sont assombries par un filtre CSS (.sk-carte) pour le thème noir.
// Une bulle par quartier avec le nombre de biens disponibles ; un clic filtre le catalogue.
import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

// Centres approximatifs des quartiers couverts par l'agence.
export const QUARTIERS = {
  Almadies: [14.7447, -17.5133],
  Ngor: [14.7486, -17.5016],
  Yoff: [14.7556, -17.4708],
  Ouakam: [14.7240, -17.4920],
  Mermoz: [14.7090, -17.4760],
  "Sacré-Cœur": [14.7160, -17.4672],
  "Liberté 6": [14.7255, -17.4590],
  "Point E": [14.6955, -17.4605],
  Fann: [14.6878, -17.4665],
  Plateau: [14.6680, -17.4330],
};

const FOND = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const ATTRIBUTION = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';

export default function CarteDakar({ biens, actif, choisir, hauteur = 380 }) {
  const conteneur = useRef(null);
  const carte = useRef(null);
  const calque = useRef(null);
  const rappel = useRef(choisir);
  rappel.current = choisir;

  // Création de la carte (une seule fois)
  useEffect(() => {
    carte.current = L.map(conteneur.current, { zoomControl: false, attributionControl: true, scrollWheelZoom: false })
      .setView([14.712, -17.47], 12);
    L.tileLayer(FOND, { attribution: ATTRIBUTION, maxZoom: 18 }).addTo(carte.current);
    L.control.zoom({ position: "bottomright" }).addTo(carte.current);
    calque.current = L.layerGroup().addTo(carte.current);
    return () => carte.current.remove();
  }, []);

  // Bulles des quartiers (à chaque changement de biens ou de sélection)
  useEffect(() => {
    if (!calque.current) return;
    calque.current.clearLayers();
    const parQuartier = {};
    for (const b of biens) {
      const q = (parQuartier[b.quartier] ||= { total: 0, dispo: 0 });
      q.total += 1;
      q.dispo += b.disponible ? 1 : 0;
    }
    const points = [];
    for (const [nom, { total, dispo }] of Object.entries(parQuartier)) {
      const position = QUARTIERS[nom];
      if (!position) continue;                 // quartier sans coordonnées connues : pas de bulle
      points.push(position);
      const choisi = actif === nom;
      L.circleMarker(position, {
        radius: 11 + total * 1.6,
        color: "#34d399",
        weight: choisi ? 2.5 : 1.5,
        opacity: choisi ? 1 : 0.7,
        fillColor: choisi ? "#10b981" : "#0f2a22",
        fillOpacity: choisi ? 0.9 : 0.75,
      })
        .bindTooltip(`<b>${nom}</b> · ${dispo}/${total} disponible${dispo > 1 ? "s" : ""}`, { direction: "top", className: "sk-infobulle" })
        .on("click", () => rappel.current(choisi ? "" : nom))
        .addTo(calque.current);
      L.marker(position, {
        interactive: false,
        icon: L.divIcon({ className: "sk-chiffre", html: `<span class="${choisi ? "on" : ""}">${dispo}</span>`, iconSize: [30, 30] }),
      }).addTo(calque.current);
    }
    if (points.length > 1 && !actif) carte.current.fitBounds(points, { padding: [36, 36], maxZoom: 13 });
  }, [biens, actif]);

  return (
    <div ref={conteneur} className="sk-carte w-full overflow-hidden rounded-xl" style={{ height: hauteur }}
         role="region" aria-label="Carte des biens par quartier de Dakar" />
  );
}
