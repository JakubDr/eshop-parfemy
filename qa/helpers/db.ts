/**
 * Přístup k testovací MySQL – čtení pro ověření výsledného stavu databáze.
 *
 * Každá funkce před provedením volá overeniTestovaciProstredi(). Kód obsahuje
 * jen jeden zápis (snizení zásoby pro deterministický test 409), a i ten je
 * chráněn pevným SQL vzorcem – nic jiného databázi měnit nemůže.
 */
import mysql from "mysql2/promise";
import { DB, overeniTestovaciProstredi } from "./env";

let pool: mysql.Pool | null = null;

async function zisk_pool(): Promise<mysql.Pool> {
  overeniTestovaciProstredi();
  if (!pool) {
    pool = mysql.createPool({
      host: DB.host,
      port: DB.port,
      user: DB.user,
      password: DB.password,
      database: DB.database,
      connectionLimit: 4,
      charset: "utf8mb4",
    });
  }
  return pool;
}

async function proved_select<T>(sql: string, params: unknown[] = []): Promise<T[]> {
  if (!/^\s*select\b/i.test(sql)) {
    throw new Error("Přes tento helper se smí jen číst (SELECT).");
  }
  const p = await zisk_pool();
  const [rows] = await p.query(sql, params);
  return rows as T[];
}

async function proved_count(sql: string, params: unknown[] = []): Promise<number> {
  const rows = await proved_select<{ n: number | string }>(sql, params);
  return Number(rows[0]?.n ?? 0);
}

/** Počet objednávek zákazníka podle e-mailu. */
export async function pocet_objednavek_zakaznika(email: string): Promise<number> {
  return proved_count(
    `select count(*) n from objednavka o
     join zakaznik z on z.zakaznik_id = o.zakaznik_id
     where z.email = ?`,
    [email]
  );
}

/** Úplný řádek objednávky + platby + dopravy pro ověření konzistence. */
export async function nacti_objednavku(email: string): Promise<Record<string, unknown> | undefined> {
  const rows = await proved_select<Record<string, unknown>>(
    `select o.objednavka_id, o.stav, o.celkova_cena, o.cena_dopravy,
            o.dorucovaci_ulice, o.dorucovaci_mesto, o.dorucovaci_psc, o.dorucovaci_zeme,
            p.stav as platba_stav, p.metoda as platba_metoda, p.castka as platba_castka,
            d.nazev as doprava_nazev, d.cena as doprava_cena, d.dobirka as doprava_dobirka
     from objednavka o
     join zakaznik z on z.zakaznik_id = o.zakaznik_id
     join platba p on p.objednavka_id = o.objednavka_id
     join zpusob_dopravy d on d.doprava_id = o.doprava_id
     where z.email = ?
     order by o.objednavka_id desc limit 1`,
    [email]
  );
  return rows[0];
}

/** Součet položek objednávky (po slevě) – pro kontrolu celkové ceny. */
export async function soucet_polozek(objednavka_id: number): Promise<number> {
  const rows = await proved_select<{ s: string | number | null }>(
    `select coalesce(sum(pocet * cena_za_kus * (1 - sleva_procent / 100)), 0) s
     from polozka_objednavky where objednavka_id = ?`,
    [objednavka_id]
  );
  return Number(rows[0]?.s ?? 0);
}

/** Počet skladových pohybů daného typu pro objednávku. */
export async function pocet_pohybu(objednavka_id: number, typ: string): Promise<number> {
  return proved_count(
    `select count(*) n from skladovy_pohyb where objednavka_id = ? and typ = ?`,
    [objednavka_id, typ]
  );
}

/** Aktuální zásoba produktu. */
export async function zasoba(parfem_id: number): Promise<number> {
  const rows = await proved_select<{ skladem: number | string }>(
    `select skladem from parfem where parfem_id = ?`,
    [parfem_id]
  );
  return Number(rows[0]?.skladem ?? -1);
}

/** Zásoba produktu podle názvu (pro testy bez známého ID). */
export async function zasoba_podle_nazvu(nazev: string): Promise<number> {
  const rows = await proved_select<{ skladem: number | string }>(
    `select skladem from parfem where nazev = ?`,
    [nazev]
  );
  return Number(rows[0]?.skladem ?? -1);
}

/** Počet položek v košíku zákazníka. */
export async function pocet_kosiku(email: string): Promise<number> {
  return proved_count(
    `select count(*) n from polozka_kosiku k
     join kosik s on s.kosik_id = k.kosik_id
     join uzivatel u on u.uzivatel_id = s.uzivatel_id
     where u.email = ?`,
    [email]
  );
}

/** Zásoba produktu zamítnutá testem – jediný povolený zápis tohoto helperu. */
export async function sniz_zasobu(parfem_id: number, skladem: number): Promise<void> {
  overeniTestovaciProstredi();
  const p = await zisk_pool();
  // Pevný SQL vzorec – helper neumí nic jiného než nastavit zásobu podle ID.
  await p.execute("update parfem set skladem = ? where parfem_id = ?", [skladem, parfem_id]);
}

/** Obecný čtecí helper – používá se pro ověření stavů, nikdy pro zápis. */
export async function nacti_radek<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T | undefined> {
  const rows = await proved_select<T>(sql, params);
  return rows[0];
}

export async function nacti_radky<T = Record<string, unknown>>(sql: string, params: unknown[] = []): Promise<T[]> {
  return proved_select<T>(sql, params);
}

export async function ukoncit_databazni_pool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
