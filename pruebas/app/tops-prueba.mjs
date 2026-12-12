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
console.log("tops: pasaron");
