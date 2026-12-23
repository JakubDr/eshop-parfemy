/**
 * Konfigurace testovacího prostředí – VŽDY jen lokální izolované instance.
 *
 * Ověření hostitele/portu/databáze probíhá při každém připojení k DB.
 * Skripty tak nemohou omylem zasáhnout produkční adresu ani cizí databázi.
 */
export const API_URL = process.env.QA_API_URL ?? "http://127.0.0.1:8011";
export const WEB_URL = process.env.QA_WEB_URL ?? "http://localhost:5183";

export const DB = {
  host: process.env.QA_DB_HOST ?? "127.0.0.1",
  port: Number(process.env.QA_DB_PORT ?? "13306"),
  user: process.env.QA_DB_USER ?? "root",
  password: process.env.QA_DB_PASSWORD ?? "",
  database: process.env.QA_DB_NAME ?? "qa_v140_e2e",
};

export const TEST_HESLO = crypto.randomUUID() + "a1";

const POVOLENE_HOSTY = new Set(["127.0.0.1", "localhost"]);

/**
 * Přísná pojistka: testovací skripty musí odmítnout spuštění proti produkčním
 * adresám a databázím. Volá se při každém připojení k DB i při přípravě dat.
 */
export function overeniTestovaciProstredi(): void {
  if (!POVOLENE_HOSTY.has(DB.host)) {
    throw new Error(
      `Zakázáno: DB host ${DB.host} není lokální izolovaná instance (povoleno jen 127.0.0.1 nebo localhost).`
    );
  }
  if (DB.port !== 13306) {
    throw new Error(
      `Zakázáno: DB port ${DB.port} není povolen – testovat lze jen na izolované lokální instanci 13306.`
    );
  }
  if (!/^qa_v140_e2e(_[a-z0-9_]+)?$/.test(DB.database)) {
    throw new Error(
      `Zakázáno: databáze ${DB.database} není naše testovací QA databáze (povoleno jen qa_v140_e2e nebo qa_v140_e2e_<prípona>).`
    );
  }
  if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(API_URL)) {
    throw new Error(
      `Zakázáno: API URL ${API_URL} není lokální adresa – testovací API musí běžet jen na 127.0.0.1 nebo localhost.`
    );
  }
  if (!/^https?:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(WEB_URL)) {
    throw new Error(
      `Zakázáno: WEB URL ${WEB_URL} není lokální adresa – testovací frontend musí běžet jen na 127.0.0.1 nebo localhost.`
    );
  }
}
