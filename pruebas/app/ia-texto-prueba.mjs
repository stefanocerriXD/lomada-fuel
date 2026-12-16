// /api/reconocer sin foto: armar un plato, corregir una comida y estimar micronutrientes (Gemini y Supabase simulados).
// Y las cuentas de lo armado, lo corregido y lo exportado.
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
process.env.GEMINI_API_KEY = "prueba";
process.env.SUPABASE_URL = "http://base.prueba";
process.env.SUPABASE_ANON_KEY = "prueba";
let respuesta = {};
let ultimo = "";
let usos = 0;
globalThis.fetch = async (url, op) => {
  const json = (x) => new Response(JSON.stringify(x), { status: 200 });
  if (String(url).includes("/auth/v1/user")) return json({ id: "u1" });
  if (String(url).includes("usar_ia")) { if (JSON.parse(op.body).p_sumar) usos += 1; return json({ permitido: true, tope: 25 }); }
  ultimo = JSON.parse(op.body).contents[0].parts[0].text;
  return json({ candidates: [{ content: { parts: [{ text: JSON.stringify(respuesta) }] } }] });
};
const { default: handler } = await import(pathToFileURL(path.join(raiz, "api/reconocer.js")));
async function pedir(body) {
  const res = { status(c) { this.codigo = c; return this; }, json(x) { this.cuerpo = x; return this; } };
  await handler({ method: "POST", headers: { authorization: "Bearer x" }, body }, res);
  return res;
}
const a = (nombre, gramos) => ({ nombre, gramos, kcal_100g: 100, proteinas_100g: 10, carbohidratos_100g: 10, grasas_100g: 2 });

respuesta = { es_comida: true, titulo: "Ensalada", alimentos: [a("Atún al natural", 120), a("Arvejas", 80)] };
let r = await pedir({ modo: "armar", texto: "Ensalada de atún y arvejas", aclaracion: "sin aceite" });
assert.equal(r.codigo, 200);
assert.equal(r.cuerpo.alimentos.length, 2);
assert.match(ultimo, /Desarmalo en sus ingredientes[\s\S]*"Ensalada de atún y arvejas"[\s\S]*"sin aceite"/);
assert.doesNotMatch(ultimo, /cargados ahora/);

r = await pedir({ modo: "corregir", texto: "no es pollo, es atún", actuales: [{ nombre: "Pollo", gramos: 150 }] });
assert.equal(r.codigo, 200);
assert.match(ultimo, /- Pollo: 150 g[\s\S]*no es pollo, es atún/);
assert.equal((await pedir({ modo: "corregir", texto: "falta pan", actuales: [] })).codigo, 400);
assert.equal((await pedir({ modo: "armar", texto: "" })).codigo, 400);

respuesta = { alimentos: [{ n: 2, hierro: 1.5, sodio: 999999 }] };
r = await pedir({ modo: "micros", alimentos: ["Cosa rara", "Lentejas"] });
assert.equal(r.codigo, 200);
assert.equal(r.cuerpo.micros.length, 2);
assert.equal(r.cuerpo.micros[0], null, "el que falta queda vacío");
assert.equal(r.cuerpo.micros[1].hierro, 1.5);
assert.equal(r.cuerpo.micros[1].sodio, null, "lo imposible se descarta");
assert.equal((await pedir({ modo: "micros", alimentos: [] })).codigo, 400);
assert.equal(usos, 3, "solo cuenta cuando la IA respondió");

// El modo texto (dictado) sigue igual.
respuesta = { es_comida: true, titulo: "x", alimentos: [a("Empanada", 180)] };
r = await pedir({ modo: "texto", texto: "dos empanadas" });
assert.equal(r.cuerpo.alimentos[0].nombre, "Empanada");

// El cliente y el servidor usan la misma tanda.
const tanda = (f, re) => Number(fs.readFileSync(path.join(raiz, f), "utf8").match(re)[1]);
assert.equal(tanda("src/lib/micros.js", /POR_PEDIDO = (\d+)/), tanda("api/reconocer.js", /MAXIMO_MICROS = (\d+)/));
console.log("ia-texto: pruebas pasadas");
