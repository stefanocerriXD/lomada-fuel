// El ratio de una comida (src/lib/ratio.js): volumen, proteína (kcal por gramo de proteína) y calidad (fibra, azúcar, grasas) por caloría, sin el sabor.
import assert from "node:assert/strict";
import { esBebida, nivelRatio, ratioComida, ratioDe, sumarExtras, textoRatio } from "../../src/lib/ratio.js";
import { buscarTipicos } from "../../src/data/alimentos-ar.js";

// Un alimento de la tabla de la app, como se carga (con sus gramos).
const tipico = (nombre, gramos) => {
  const a = buscarTipicos(nombre).find((x) => x.nombre === nombre);
  assert.ok(a, `está en la tabla: ${nombre}`);
  return { ...a, gramos };
};
const item = (nombre, gramos, kcal, p, c, g, extras = {}) => ({ nombre, gramos, por100: { kcal, p, c, g, ...extras } });
const r = (lista, tipo = "almuerzo") => ratioComida(lista, tipo);

const torta = r([tipico("Torta de chocolate", 120)], "merienda");
const solomillo = r([tipico("Lomo de cerdo", 200), tipico("Papa al horno", 250), tipico("Verduras grilladas", 150), tipico("Aceite", 10)], "cena");
const salsa = r([item("Salsa de chocolate 0 kcal", 30, 0, 0, 0, 0)], "colacion");
const yogurConSalsa = r([tipico("Yogur descremado", 200), item("Salsa de chocolate 0 kcal", 30, 0, 0, 0, 0)], "merienda");
const pizza = r([tipico("Pizza de muzzarella", 300)], "cena");
const manzana = r([tipico("Manzana", 180)], "colacion");
const gaseosa = r([tipico("Gaseosa cola común", 500)], "colacion");
const caramelos = r([tipico("Caramelos", 50)], "colacion");
const arroz = r([tipico("Arroz blanco cocido", 300)]);
const arrozIntegral = r([tipico("Arroz integral cocido", 300)]);
const arrozConPollo = r([tipico("Arroz blanco cocido", 200), tipico("Pechuga de pollo grillada", 150)]);
const asado = r([tipico("Asado de tira", 300)]);
const lomo = r([tipico("Bife de lomo", 250), tipico("Ensalada mixta", 200)]);
const avena = r([tipico("Avena", 50), tipico("Leche descremada", 250), tipico("Banana", 120)], "desayuno");
const hamburguesa = r([tipico("Hamburguesa completa con pan", 250), tipico("Papas fritas", 150), tipico("Gaseosa cola común", 500)], "cena");

const tabla = { torta, pizza, solomillo, salsa, yogurConSalsa, manzana, gaseosa, caramelos, arroz, arrozIntegral, arrozConPollo, asado, lomo, avena, hamburguesa };
console.table(Object.fromEntries(Object.entries(tabla).map(([k, v]) => [k, { ratio: v.puntaje, nivel: nivelRatio(v.puntaje), partes: (v.partes || []).map((x) => `${x.nombre} ${x.valor === null ? "-" : Math.round(x.valor * 100)}`).join(" · ") }])));

assert.ok(torta.puntaje < 4, "la torta: ratio bajo");
assert.ok(solomillo.puntaje >= 8, "solomillo con papas y verduras: muy bueno");
assert.equal(salsa.puntaje, 10, "la salsa 0 kcal: perfecto");
assert.equal(salsa.casiNada, true);
assert.ok(yogurConSalsa.puntaje >= 9);
assert.ok(pizza.puntaje > torta.puntaje && pizza.puntaje < solomillo.puntaje, "la pizza queda al medio");
assert.ok(caramelos.puntaje < 2.5 && gaseosa.puntaje < 2.5, "golosinas y gaseosa, lo más bajo");
assert.ok(manzana.puntaje > caramelos.puntaje + 4 && yogurConSalsa.puntaje >= 9, "el azúcar de la fruta y la leche no resta");
assert.ok(manzana.puntaje > 5, "la fruta: el azúcar resta, pero llena y tiene fibra");
assert.ok(arrozIntegral.puntaje > arroz.puntaje, "la fibra suma");
assert.ok(arrozConPollo.puntaje >= 8 && arroz.puntaje < 7);
assert.ok(lomo.puntaje > asado.puntaje + 1, "las grasas restan");
assert.ok(hamburguesa.puntaje < 5);
assert.equal(nivelRatio(solomillo.puntaje), "Muy bueno");
assert.equal(nivelRatio(torta.puntaje), "Bajo");
assert.equal(textoRatio(9), "9,0");

// Las partes que se ven al desplegarlo.
assert.deepEqual(torta.partes.map((x) => x.nombre), ["Volumen", "Proteína", "Fibra", "Azúcar", "Grasas"]);
assert.equal(lomo.partes.find((x) => x.clave === "fibra").valor, null, "casi sin carbos: la fibra no cuenta");
assert.equal(lomo.partes.find((x) => x.clave === "fibra").texto, "Casi sin harinas: no cuenta");
// Las bebidas suman calorías pero no volumen.
assert.ok(esBebida({ nombre: "Gaseosa cola común" }) && esBebida({ nombre: "Fernet con cola" }) && !esBebida({ nombre: "Colita de cuadril" }));
assert.equal(gaseosa.densidad, null);
assert.ok(hamburguesa.densidad > 2.5, "la gaseosa no baja las calorías por gramo");

// Las grasas saturadas (vienen de Open Food Facts o USDA) reemplazan a las grasas totales.
const conSat = r([item("Galletitas", 100, 450, 7, 65, 18, { fib: 3, az: 20, sat: 9 })], "merienda");
assert.deepEqual(conSat.partes.map((x) => x.clave), ["volumen", "proteina", "fibra", "azucar", "saturadas"]);
assert.equal(conSat.partes.at(-1).texto, "50 kcal por gramo de grasa saturada");

// Sin datos de fibra ni azúcar (cargado a mano, IA, MyFitnessPal): cuentan los carbos, y lo dice.
const aMano = r([item("Fideos caseros", 300, 150, 5, 30, 2)]);
assert.equal(aMano.sinFibraNiAzucar, true);
assert.deepEqual(aMano.partes.map((x) => x.clave), ["volumen", "proteina", "carbos", "grasas"]);
// Un dato cuenta si lo tienen los alimentos de al menos el 70% de las calorías.
assert.deepEqual(Object.keys(sumarExtras([tipico("Avena", 50), item("Algo sin datos", 100, 50, 0, 10, 0)])).sort(), ["az", "azt", "fib"]);
assert.deepEqual(sumarExtras([tipico("Avena", 50), item("Algo sin datos", 100, 300, 0, 60, 0)]), {});
// Lo cargado antes (sin fibra ni azúcar guardados) los toma de la tabla por el nombre.
const viejo = { nombre: "Manzana", fuente: "tipico", gramos: 180, por100: { kcal: 52, p: 0.3, c: 14, g: 0.2 } };
assert.equal(r([viejo], "colacion").puntaje, manzana.puntaje);

// Sin gramos no se sabe el volumen: sale del resto, y lo avisa.
const sinGramos = r([{ nombre: "Milanesa con puré", kcal: 700, p: 40, c: 60, g: 30 }]);
assert.equal(sinGramos.densidad, null);
assert.equal(sinGramos.partes[0].valor, null);
assert.ok(sinGramos.puntaje > 0 && sinGramos.puntaje <= 10);

// Con las calorías y macros ajustados a mano, el ratio sale de esos.
const base = { tipo: "cena", alimentos: [tipico("Pizza de muzzarella", 300)] };
assert.equal(ratioDe(base).puntaje, pizza.puntaje);
const ajustada = ratioDe({ ...base, macros_editados: true, calorias: 400, proteinas: 40, carbohidratos: 37, grasas: 10 });
assert.equal(ajustada.kcal, 400);
assert.equal(ajustada.parteCarbos, 0.37);
assert.ok(Math.abs(ajustada.densidad - 400 / 300) < 1e-9);
assert.ok(ajustada.puntaje > pizza.puntaje);

// Fiesta, todo el día o sin alimentos: no hay ratio.
assert.equal(r([item("Fernet", 200, 100, 0, 10, 0)], "fiesta"), null);
assert.equal(r([{ nombre: "Importado", kcal: 2000, p: 100, c: 200, g: 70 }], "resumen"), null);
assert.equal(r([], "cena"), null);
// Todo se mide en calorías de la comida por gramo de cada cosa.
assert.deepEqual(torta.partes.slice(1).map((x) => x.texto), ["80 kcal por gramo de proteína", "200 kcal por gramo de fibra", "11 kcal por gramo de azúcar agregado", "20 kcal por gramo de grasa"]);
assert.equal(manzana.partes.find((x) => x.clave === "azucar").texto, "Sin azúcar agregado");
assert.equal(aMano.partes.find((x) => x.clave === "carbos").texto, "5 kcal por gramo de carbos");
assert.equal(lomo.partes[1].texto, `${Math.round(lomo.kcalPorProteina)} kcal por gramo de proteína`);
assert.ok(lomo.kcalPorProteina < 10 && lomo.partes[1].valor === 1, "carne magra: lo máximo");
assert.equal(caramelos.partes[1].texto, "Sin proteína");
console.log("ratio: pasaron");
