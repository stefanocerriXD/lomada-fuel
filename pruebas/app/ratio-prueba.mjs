// El ratio de una comida (src/lib/ratio.js): volumen, proteína y grasas por caloría, sin el sabor.
import assert from "node:assert/strict";
import { nivelRatio, ratioComida, ratioDe, textoRatio } from "../../src/lib/ratio.js";

const item = (nombre, gramos, kcal, p, c, g) => ({ nombre, gramos, por100: { kcal, p, c, g } });

const torta = ratioComida([item("Torta de chocolate", 120, 380, 5, 50, 18)], "merienda");
const solomillo = ratioComida([
  item("Solomillo de cerdo", 200, 143, 22, 0, 6),
  item("Papas al horno", 250, 93, 2, 21, 0.1),
  item("Verduras grilladas", 150, 35, 2, 7, 0.3),
  item("Aceite de oliva", 10, 884, 0, 0, 100),
], "cena");
const salsa = ratioComida([item("Salsa de chocolate 0 kcal", 30, 0, 0, 0, 0)], "colacion");
const yogurConSalsa = ratioComida([item("Yogur descremado", 200, 40, 4, 5, 0), item("Salsa de chocolate 0 kcal", 30, 0, 0, 0, 0)], "merienda");
const pizza = ratioComida([item("Pizza muzzarella", 300, 266, 11, 33, 10)], "cena");

console.log({ torta: torta.puntaje, solomillo: solomillo.puntaje, salsa: salsa.puntaje, yogurConSalsa: yogurConSalsa.puntaje, pizza: pizza.puntaje });
assert.ok(torta.puntaje < 4, "la torta: ratio bajo");
assert.ok(solomillo.puntaje >= 8, "solomillo con papas y verduras: muy bueno");
assert.equal(salsa.puntaje, 10, "la salsa 0 kcal: perfecto");
assert.equal(salsa.casiNada, true);
assert.ok(yogurConSalsa.puntaje >= 9);
assert.ok(pizza.puntaje > torta.puntaje && pizza.puntaje < solomillo.puntaje, "la pizza queda al medio");
assert.equal(nivelRatio(solomillo.puntaje), "Muy bueno");
assert.equal(nivelRatio(torta.puntaje), "Bajo");
assert.equal(textoRatio(9), "9,0");

// Sin gramos no se sabe el volumen: sale de proteína y grasas, y lo avisa.
const sinGramos = ratioComida([{ nombre: "Milanesa con puré", kcal: 700, p: 40, c: 60, g: 30 }], "almuerzo");
assert.equal(sinGramos.densidad, null);
assert.equal(sinGramos.partes.volumen, null);
assert.ok(sinGramos.puntaje > 0 && sinGramos.puntaje <= 10);

// Con las calorías y macros ajustados a mano, el ratio sale de esos.
const base = { tipo: "cena", alimentos: [item("Pizza muzzarella", 300, 266, 11, 33, 10)] };
assert.equal(ratioDe(base).puntaje, pizza.puntaje);
const ajustada = ratioDe({ ...base, macros_editados: true, calorias: 400, proteinas: 40, grasas: 10 });
assert.equal(ajustada.kcal, 400);
assert.ok(Math.abs(ajustada.densidad - 400 / 300) < 1e-9);
assert.ok(ajustada.puntaje > pizza.puntaje);

// Fiesta, todo el día o sin alimentos: no hay ratio.
assert.equal(ratioComida([item("Fernet", 200, 100, 0, 10, 0)], "fiesta"), null);
assert.equal(ratioComida([{ nombre: "Importado", kcal: 2000, p: 100, c: 200, g: 70 }], "resumen"), null);
assert.equal(ratioComida([], "cena"), null);
console.log("ratio: pasaron");
