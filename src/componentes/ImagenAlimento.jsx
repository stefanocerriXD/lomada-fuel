// La imagen de un alimento en los tops: la foto de la comida donde apareció o, si no hay, un dibujo de su tipo.
import { useState } from "react";
import { Apple, Banana, Beef, Bean, CakeSlice, Carrot, Cherry, Citrus, Croissant, Droplet, Drumstick, Egg, Fish, Grape, Ham, Hamburger, LeafyGreen, Milk, Nut, Pizza, Salad, Sandwich, Shrimp, Soup, Wheat } from "lucide-react";
import { tipoDeAlimento } from "../lib/tops.js";

const DIBUJOS = {
  ensalada: Salad, sopa: Soup, pizza: Pizza, hamburguesa: Hamburger, sandwich: Sandwich, mariscos: Shrimp, pescado: Fish,
  pollo: Drumstick, huevo: Egg, cerdo: Ham, carne: Beef, lacteo: Milk, dulce: CakeSlice, "fruto-seco": Nut, aceite: Droplet,
  legumbre: Bean, citrico: Citrus, uva: Grape, banana: Banana, frutilla: Cherry, fruta: Apple, hoja: LeafyGreen, verdura: Carrot,
  pan: Croissant, cereal: Wheat,
};

export default function ImagenAlimento({ alimento, tam = 56 }) {
  const [fallo, setFallo] = useState(false);
  const tipo = tipoDeAlimento(alimento);
  const Dibujo = DIBUJOS[tipo] || Wheat;
  return (
    <span className={`imagen-alimento tipo-${tipo}`} style={{ width: tam, height: tam }}>
      {alimento.foto && !fallo
        ? <img src={alimento.foto} alt="" loading="lazy" decoding="async" onError={() => setFallo(true)} />
        : <Dibujo size={Math.round(tam * 0.5)} strokeWidth={1.75} aria-hidden="true" />}
    </span>
  );
}
