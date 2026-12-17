// Los tops de alimentos cada 100 g (src/lib/tops.js).
import assert from "node:assert/strict";
import { alimentosTipicos } from "../../src/data/alimentos-ar.js";
import { alimentosDeComidas, armarTops, esVerdura, macrosCortos, mismoAlimento, unirConTabla } from "../../src/lib/tops.js";

const tabla = armarTops(unirConTabla([], alimentosTipicos()));
for (const t of tabla) console.log(`${t.titulo}: ${t.lista.map((a) => `${a.nombre} (${t.valor(a)})`).join(", ")}`);
assert.equal(tabla.length, 7);
for (const t of tabla) {
  assert.ok(t.lista.length === 10, `${t.titulo}: 10 alimentos`);
  const valores = t.lista.map((a) => t.orden(a));
  assert.deepEqual(valores, [...valores].sort((x, y) => x - y), `${t.titulo}: de menor a mayor`);
}
const top = (id) => tabla.find((t) => t.id === id).lista;
assert.ok(top("kcal").every((a) => a.kcal >= 10), "sin el agua ni lo de 0 kcal");
assert.ok(top("proteinas").every((a) => a.p >= 10 && (a.p * 4) / a.kcal >= 0.4));
assert.ok(top("grasas").every((a) => (a.g * 9) / a.kcal >= 0.5));
assert.ok(top("porProteina")[0].kcal / top("porProteina")[0].p < 6, "lo más proteico por caloría");
assert.ok(!tabla.some((t) => t.lista.some((a) => /gaseosa|cerveza|jugo/i.test(a.nombre))), "sin bebidas");
assert.ok(!tabla.some((t) => t.lista.some((a) => /cortado|leche|vinagre|ralladura/i.test(a.nombre))), "sin lo que se toma o condimenta");

// De las comidas cargadas: cada alimento una vez, cada 100 g (con o sin por100), sin las planeadas.
const comidas = [
  { tipo: "almuerzo", alimentos: [{ nombre: "Pechuga casera", gramos: 200, por100: { kcal: 150, p: 30, c: 0, g: 3 } }, { nombre: "Ensalada", gramos: 200, kcal: 60, p: 2, c: 10, g: 1 }] },
  { tipo: "cena", alimentos: [{ nombre: "pechuga  casera", gramos: 100, por100: { kcal: 999, p: 1, c: 1, g: 1 } }, { nombre: "Sin gramos", kcal: 500, p: 20, c: 50, g: 20 }] },
  { tipo: "cena", planeada: true, alimentos: [{ nombre: "Planeada", gramos: 100, por100: { kcal: 100, p: 25, c: 0, g: 0 } }] },
  { tipo: "resumen", alimentos: [{ nombre: "Total importado", gramos: 100, kcal: 2000, p: 100, c: 200, g: 70 }] },
];
const cargados = alimentosDeComidas(comidas);
assert.deepEqual(cargados.map((a) => a.nombre), ["Pechuga casera", "Ensalada"]);
assert.equal(cargados[1].kcal, 30);
assert.equal(macrosCortos(cargados[0]), "30 g prote · 0 g carbos · 3 g grasa");
const delGrupo = armarTops(cargados);
assert.equal(delGrupo.find((t) => t.id === "proteinas").lista[0].nombre, "Pechuga casera");
assert.equal(delGrupo.find((t) => t.id === "grasas").lista.length, 0);
// Lo cargado le gana a la tabla con el mismo nombre.
const mezcla = unirConTabla([{ nombre: "Manzana", kcal: 40, p: 0, c: 10, g: 0 }], alimentosTipicos());
assert.equal(mezcla.find((a) => a.nombre === "Manzana").kcal, 40);
// Sin repetidos: el mismo alimento crudo, cocido o grillado va una sola vez.
assert.equal(mismoAlimento("Langostinos cocidos"), mismoAlimento("Langostinos"));
assert.equal(mismoAlimento("Pechuga de pollo grillada"), mismoAlimento("Pechuga de pollo cruda"));
assert.notEqual(mismoAlimento("Atún al natural"), mismoAlimento("Atún en aceite"));
for (const t of tabla) {
  const claves = t.lista.map((a) => mismoAlimento(a.nombre));
  assert.equal(new Set(claves).size, claves.length, `${t.titulo}: sin repetidos (${t.lista.map((a) => a.nombre).join(", ")})`);
}
// En "Menos calorías" las verduras van juntas en un puesto y después lo demás.
const livianos = armarTops(unirConTabla([], alimentosTipicos())).find((t) => t.id === "kcal").lista;
console.log("Menos calorías (verduras juntas):", livianos.map((a) => a.nombre + (a.ejemplos ? ` (${a.ejemplos.join(", ")})` : "")).join(" · "));
assert.equal(livianos[0].nombre, "Ensalada y verduras");
assert.ok(livianos[0].ejemplos.includes("Lechuga"));
assert.equal(livianos.filter(esVerdura).length, 1, "una sola vez las verduras");
assert.equal(livianos.length, 10);
// Con otro nombre para lo mismo ("Sandías frescas", "Sandía (porción 200 g)"): una sola vez.
const conSandias = armarTops(unirConTabla([
  { nombre: "Sandías frescas", kcal: 31, p: 0.6, c: 7.6, g: 0.2 },
  { nombre: "Sandía (porción 200 g)", kcal: 30, p: 0.6, c: 7.5, g: 0.2 },
  { nombre: "Sandía en cubos", kcal: 32, p: 0.6, c: 7.6, g: 0.2 },
], alimentosTipicos()));
for (const t of conSandias) assert.ok(t.lista.filter((a) => /sand/i.test(a.nombre)).length <= 1, `${t.titulo}: una sola sandía`);
// Claras, yogur griego y crustáceos, con otros nombres: una sola vez cada uno.
const conOtrosNombres = armarTops(unirConTabla([
  { nombre: "Claras de huevo", kcal: 52, p: 11, c: 0.7, g: 0.2 },
  { nombre: "Huevo, clara cocida", kcal: 50, p: 10.5, c: 0.7, g: 0.2 },
  { nombre: "Yogurt griego natural", kcal: 75, p: 10, c: 4, g: 2 },
  { nombre: "Yogur griego descremado", kcal: 59, p: 10, c: 3.6, g: 0.4 },
  { nombre: "Camarones cocidos", kcal: 99, p: 24, c: 0.2, g: 0.3 },
  { nombre: "Crustáceos", kcal: 95, p: 20, c: 0, g: 1 },
  { nombre: "Gambas a la plancha", kcal: 100, p: 22, c: 0, g: 1 },
  { nombre: "Arándano", kcal: 57, p: 0.7, c: 14.5, g: 0.3 },
  { nombre: "Arándanos frescos", kcal: 57, p: 0.7, c: 14.5, g: 0.3 },
  { nombre: "Blueberries", kcal: 57, p: 0.7, c: 14.5, g: 0.3 },
  { nombre: "Arándanos congelados", kcal: 51, p: 0.4, c: 12, g: 0.6 },
], alimentosTipicos()));
for (const t of conOtrosNombres) {
  const n = (re) => t.lista.filter((a) => re.test(a.nombre)).length;
  assert.ok(n(/clara/i) <= 1, `${t.titulo}: una sola clara (${t.lista.map((a) => a.nombre)})`);
  assert.ok(n(/yogu/i) <= 1 || t.id === "kcal", `${t.titulo}: un solo yogur griego (${t.lista.map((a) => a.nombre)})`);
  assert.ok(n(/arándano|blueberr/i) <= 1, `${t.titulo}: un solo arándano (${t.lista.map((a) => a.nombre)})`);
  assert.ok(n(/langostino|camar|gamba|crust/i) <= 1, `${t.titulo}: un solo crustáceo (${t.lista.map((a) => a.nombre)})`);
}
console.log("Proteínas (con otros nombres):", conOtrosNombres.find((t) => t.id === "proteinas").lista.map((a) => a.nombre).join(" · "));
// Palta con otros nombres: una sola.
const paltas = armarTops([
  { nombre: "Palta", kcal: 160, p: 2, c: 8.5, g: 15 }, { nombre: "Palta hass", kcal: 167, p: 2, c: 8.6, g: 15.4 },
  { nombre: "Media palta", kcal: 160, p: 2, c: 8.5, g: 15 }, { nombre: "Palta (1/2 unidad)", kcal: 240, p: 3, c: 12, g: 22 },
]);
for (const t of paltas) assert.ok(t.lista.length <= 1, `${t.titulo}: una sola palta (${t.lista.map((a) => a.nombre)})`);
// Atún y uvas con otros nombres: uno solo de cada uno (las pasas de uva son otra cosa).
const atunUvas = armarTops([
  { nombre: "Atún al natural", kcal: 116, p: 26, c: 0, g: 1 }, { nombre: "Atún en lata", kcal: 120, p: 26, c: 0, g: 1.5 }, { nombre: "Atun en aceite", kcal: 190, p: 26, c: 0, g: 9 },
  { nombre: "Uvas", kcal: 69, p: 0.7, c: 18, g: 0.2 }, { nombre: "Uva", kcal: 69, p: 0.7, c: 18, g: 0.2 }, { nombre: "Uvas verdes", kcal: 67, p: 0.6, c: 17, g: 0.3 },
  { nombre: "Pasas de uva", kcal: 299, p: 3, c: 79, g: 0.5 },
]);
for (const t of atunUvas) {
  assert.ok(t.lista.filter((a) => /at[uú]n/i.test(a.nombre)).length <= 1, `${t.titulo}: un solo atún (${t.lista.map((a) => a.nombre)})`);
  assert.ok(t.lista.filter((a) => /^uva/i.test(a.nombre)).length <= 1, `${t.titulo}: una sola uva (${t.lista.map((a) => a.nombre)})`);
}
assert.ok(atunUvas.find((t) => t.id === "kcal").lista.some((a) => a.nombre === "Pasas de uva"));
// Lo distinto no se junta.
const distintos = armarTops([
  { nombre: "Arroz blanco", kcal: 130, p: 2.7, c: 28, g: 0.3 }, { nombre: "Arroz integral", kcal: 112, p: 2.6, c: 23, g: 0.9 },
  { nombre: "Pechuga de pollo", kcal: 165, p: 31, c: 0, g: 3.6 }, { nombre: "Pechuga de pavo", kcal: 105, p: 18, c: 2, g: 3 },
  { nombre: "Huevo", kcal: 155, p: 13, c: 1, g: 11 }, { nombre: "Clara de huevo", kcal: 52, p: 11, c: 0.7, g: 0.2 },
  { nombre: "Queso cottage", kcal: 98, p: 11, c: 3, g: 4 }, { nombre: "Queso untable light", kcal: 150, p: 10, c: 4, g: 10 },
]).find((t) => t.id === "kcal").lista.map((a) => a.nombre);
assert.deepEqual(distintos.sort(), ["Arroz blanco", "Arroz integral", "Clara de huevo", "Huevo", "Pechuga de pavo", "Pechuga de pollo", "Queso cottage", "Queso untable light"]);
console.log("tops: pasaron");
