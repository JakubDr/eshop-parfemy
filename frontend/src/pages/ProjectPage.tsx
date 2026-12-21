import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { fetchBrands, fetchCategories, fetchProducts } from "../api";
import { ErrorBox } from "../components/Status";

interface Stats {
  produkty: number | null;
  znacky: number | null;
  kategorie: number | null;
}

const ENTITIES: { name: string; desc: string }[] = [
  { name: "zakaznik", desc: "Zákazník – jméno, e-mail (unikátní), telefon, aktivní flag." },
  { name: "objednavka", desc: "Objednávka – odkazuje na zákazníka a způsob dopravy, nese adresu, stav a celkovou cenu." },
  { name: "polozka_objednavky", desc: "Položka objednávky – propojuje objednávku s konkrétním parfémem (počet, cena za kus, sleva)." },
  { name: "parfem", desc: "Parfém – značka, kategorie, koncentrace, objem, cena, zásoba, hodnocení." },
  { name: "znacka", desc: "Značka – země původu, rok založení, web; má několik parfémů." },
  { name: "kategorie", desc: "Kategorie vůně – název + určení (dámská/pánská/unisex/dětská)." },
  { name: "dopravce", desc: "Dopravce – přepravní společnost (např. Zásilkovna, PPL)." },
  { name: "zpusob_dopravy", desc: "Způsob dopravy – konkrétní služba dopravce s cenou a odhadem dnů." },
  { name: "platba", desc: "Platba – právě jedna k objednávce (UNIQUE), metoda, částka, stav." },
];

const TECH: { layer: string; items: string }[] = [
  { layer: "Databáze", items: "MySQL 8.4 · InnoDB · utf8mb4 · cizí klíče + CHECK omezení" },
  { layer: "Migrace", items: "Alembic (0001–0003) nad školním základem" },
  { layer: "Backend", items: "Python 3.12 · FastAPI · SQLAlchemy 2 · Pydantic · Argon2id · JWT" },
  { layer: "Frontend", items: "React 19 · TypeScript · Vite · vlastní CSS (bez frameworku)" },
  { layer: "Provoz", items: "Docker · Kubernetes · GitHub Actions · GHCR" },
  { layer: "Testy", items: "pytest (unit + integrace nad MySQL) · Playwright (E2E)" },
];

export default function ProjectPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setError(null);
    Promise.all([
      fetchBrands(controller.signal),
      fetchCategories(controller.signal),
      fetchProducts(
        { q: "", znackaId: null, kategorieId: null, cenaMin: "", cenaMax: "", sort: "cena_asc" },
        1,
        1,
        controller.signal,
      ),
    ])
      .then(([brands, categories, products]) => {
        setStats({ znacky: brands.length, kategorie: categories.length, produkty: products.total });
      })
      .catch((e: Error) => {
        if (!controller.signal.aborted) setError(e.message);
      });
    return () => controller.abort();
  }, [reload]);

  return (
    <div className="project">
      <div className="project__hero">
        <h1>O projektu</h1>
        <p>
          VELORA je demonstrační internetová parfumerie postavená na relační
          databázi. Původně vznikla jako školní úkol z návrhu databáze; postupně
          k ní přibyla nadstavba, která z ní dělá funkční e-shop.
        </p>
      </div>

      {error ? (
        <ErrorBox error={`Statistiku se nepodařilo načíst: ${error}`} onRetry={() => setReload((r) => r + 1)} />
      ) : null}

      <section className="project__section">
        <h2>Původní zadání</h2>
        <p>
          Školním úkolem bylo navrhnout relační databázi pro internetový obchod s
          parfémy: entitně relační model (ER diagram), textová dokumentace, relační
          model v MySQL Workbench a SQL dump se vzorovými daty. Zadání mělo
          nejméně pět vzájemně propojených entit. Původní schéma má devět tabulek
          a vzorová data.
        </p>
      </section>

      <section className="project__section">
        <h2>Relační databáze parfumerie</h2>
        <p>
          Středobodem je <strong>parfém</strong>, který je zařazen do jedné{" "}
          <strong>kategorie</strong> a patří jedné <strong>značce</strong>.
          Zákazník tvoří <strong>objednávky</strong>; každá objednávka má jednu
          <strong> platbu</strong> a jeden <strong>způsob dopravy</strong> od
          konkrétního <strong>dopravce</strong>. Obsah objednávky je rozložený do
          <strong> položek</strong>, které ji spojují s parfémy.
        </p>
        {stats ? (
          <div className="stats">
            <div className="stat">
              <div className="stat__num">{stats.produkty ?? "—"}</div>
              <div className="stat__label">parfémů v nabídce</div>
            </div>
            <div className="stat">
              <div className="stat__num">{stats.znacky ?? "—"}</div>
              <div className="stat__label">značek</div>
            </div>
            <div className="stat">
              <div className="stat__num">{stats.kategorie ?? "—"}</div>
              <div className="stat__label">kategorií</div>
            </div>
            <div className="stat">
              <div className="stat__num">9</div>
              <div className="stat__label">původních tabulek</div>
            </div>
          </div>
        ) : null}
      </section>

      <section className="project__section">
        <h2>Devět původních entit</h2>
        <div className="entities">
          {ENTITIES.map((e) => (
            <div className="entity" key={e.name}>
              <div className="entity__name">{e.name}</div>
              <div className="entity__desc">{e.desc}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="project__section">
        <h2>Vztah objednávky a jejích položek</h2>
        <p>
          Vztah mezi objednávkou a parfémem je <strong>mnoho-mnoho</strong> – jedna
          objednávka obsahuje mnoho parfémů a jeden parfém se objevuje v mnoha
          objednávkách. Takový vztah se v relační databázi neukládá přímo, ale
          řeší se <strong>mezilehlou tabulkou</strong> <code>polozka_objednavky</code>.
          Každá položka má vlastní počet kusů a <strong>cenu za kus</strong>, která
          se v okamžiku nákupu <em>zmrazí</em>. Když se později změní ceník
          výrobce, historie objednávky zůstane pravdivá – účtuje se cena,
          kterou zákazník skutečně zaplatil.
        </p>
      </section>

      <section className="project__section">
        <h2>Původní jádro a pozdější nadstavba</h2>
        <p>
          Původní školní schéma (9 tabulek) zůstává <strong>nedotčené</strong>.
          Nad ním byla přes migrační nástroj Alembic přidána nová tabulka
          <code> uzivatele</code>, <code>kosik</code>, <code>kosik_polozka</code>,{" "}
          <code>skladovy_pohyb</code> a <code>historie_stavu</code>. Ty slouží k
          přihlašování, trvalému košíku, evidenci skladových pohybů a auditu
          stavů objednávky. Původní data ani struktura školního zadání se
          tímto nezměnily.
        </p>
      </section>

      <section className="project__section">
        <h2>Architektura aplikace</h2>
        <div className="arch">
          <div className="arch__layer">
            <span className="arch__badge">Prohlížeč</span>
            <span className="arch__txt">
              React SPA – jen zobrazuje data; ceny, košík i zásoby počítá server.
            </span>
          </div>
          <div className="arch__layer">
            <span className="arch__badge">API</span>
            <span className="arch__txt">
              FastAPI – routy pro katalog, košík, objednávky a administraci; validuje Pydanticem.
            </span>
          </div>
          <div className="arch__layer">
            <span className="arch__badge">ORM</span>
            <span className="arch__txt">
              SQLAlchemy 2 – parametrizované dotazy, žádné ruční skládání SQL.
            </span>
          </div>
          <div className="arch__layer">
            <span className="arch__badge">Databáze</span>
            <span className="arch__txt">
              MySQL 8.4 – schema <code>eshop_parfemy</code>, migrace spravuje Alembic.
            </span>
          </div>
        </div>
      </section>

      <section className="project__section">
        <h2>Použité technologie</h2>
        <div className="tech">
          {TECH.map((t) => (
            <div className="tech__item" key={t.layer}>
              <strong>{t.layer}</strong>
              <span>{t.items}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="project__section">
        <h2>Repozitář</h2>
        <p>
          Zdrojové kódy, dokumentace i historie vývoje jsou veřejně dostupné na
          GitHubu.
        </p>
        <a href="https://github.com/JakubDr/eshop-parfemy" target="_blank" rel="noreferrer" className="btn btn--gold github-cta">
          Otevřít repozitář na GitHubu
        </a>
      </section>

      <section className="project__section">
        <h2>Poznámky na závěr</h2>
        <p className="ai-note">
          <strong>Transparentní informace o použití AI.</strong> Při návrhu kódu,
          dokumentace i testování byl nasazen kódující AI asistent. Klíčová
          rozhodnutí, zadání i kontrola výsledků však zůstávají lidské – veškerý
          publikovaný kód byl zkontrolován a ověřen testy. Všechna data jsou
          <strong> fiktivní</strong>: žádné skutečné platby ani osobní údaje
          zákazníků se v projektu nevyskytují. Aplikace je školní demo bez
          platební brány.
        </p>
        <p>
          Role účtů: běžná registrace vždy vytvoří zákaznický účet. Účet
          administrátora zakládá pro školní účely vyučující mimo veřejné
          rozhraní (příkazem v terminálu). Po spuštění aplikace je ke čtení
          technická dokumentace API na adrese <code>/docs</code>.
        </p>
        <p>
          <Link to="/">Zpět do katalogu</Link>
        </p>
      </section>
    </div>
  );
}
