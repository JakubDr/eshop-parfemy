import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const root = new URL("../public/", import.meta.url);
const sql = readFileSync(new URL("../../db/initdb/01-eshop_parfemy.sql", import.meta.url), "utf8");
const products = JSON.parse(readFileSync(new URL("velora/products.json", root), "utf8"));

function rows(table) {
  const prefix = "INSERT INTO `" + table + "` VALUES ";
  return sql.split("\n").find(line => line.startsWith(prefix)).slice(prefix.length + 1).split("),(");
}

// Rozměry dodaných ztrátových WebP jsou v hlavičce rámce VP8.
function checkImage(path, width, height) {
  const data = readFileSync(new URL(path, root));
  assert.equal(data.toString("ascii", 0, 4), "RIFF", path);
  assert.equal(data.readUInt32LE(4) + 8, data.length, path);
  assert.equal(data.toString("ascii", 8, 16), "WEBPVP8 ", path);
  assert.equal(data.readUInt16LE(26) & 0x3fff, width, path);
  assert.equal(data.readUInt16LE(28) & 0x3fff, height, path);
}

test("Všech 20 variant odpovídá školnímu katalogu a má oba obrázky", () => {
  const brands = new Map(rows("znacka").map(row => row.match(/^(\d+),'([^']+)'/).slice(1)));
  const catalog = rows("parfem");
  assert.equal(catalog.length, 20);
  assert.equal(Object.keys(products).length, catalog.length);
  for (const row of catalog) {
    const [, id, brand, name, concentration, volume] = row.match(/^(\d+),(\d+),\d+,'([^']+)','([^']+)',([\d.]+),/);
    const p = products[id];
    assert.deepEqual([p.parfem_id, p.znacka_nazev, p.nazev, p.koncentrace, p.objem_ml],
      [Number(id), brands.get(brand), name, concentration, Number(volume)]);
    assert.equal(p.card, "/velora/cards/" + id + ".webp");
    assert.equal(p.detail, "/velora/products/" + id + ".webp");
    checkImage(p.card.slice(1), 400, 400);
    checkImage(p.detail.slice(1), 960, 960);
  }
});

test("Kampaň patří k Dior Sauvage a má obě kompozice", () => {
  assert.equal(products[1].znacka_nazev, "Dior");
  assert.equal(products[1].nazev, "Sauvage Eau de Parfum");
  checkImage("velora/hero.webp", 2172, 724);
  checkImage("velora/hero-mobile.webp", 940, 724);
});
