import { cetnost } from "../cz";
import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { fetchAdminStockPohyby, formatUtcNaive } from "../api";
import { useAuth } from "../auth";
import { ErrorBox, LoadingBox } from "../components/Status";
import { TYP_POHYBU_LABEL, type AdminPohyb, type TypPohybu } from "../types";

const TYPY = Object.keys(TYP_POHYBU_LABEL) as TypPohybu[];
const PAGE_SIZE = 20;

/** Barva pillu podle typu pohybu – jen vizuální pomůcka, data drží backend. */
const TYP_PILL: Record<TypPohybu, string> = {
  prodej: "nova",
  prijem: "zaplacena",
  vraceni: "odeslana",
  korekce: "neaktivni",
};

export default function AdminStockPage() {
  const { isAdmin, status } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const parfemId = searchParams.get("parfem_id");

  const [typ, setTyp] = useState<TypPohybu | "">("");
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);

  const [data, setData] = useState<{ items: AdminPohyb[]; total: number; pages: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const nacteni = useCallback(async (signal: AbortSignal) => {
    setError(null);
    try {
      const res = await fetchAdminStockPohyby({
        parfem_id: parfemId ? Number(parfemId) : undefined,
        typ: typ === "" ? undefined : typ,
        page,
        page_size: PAGE_SIZE,
      }, signal);
      if (signal.aborted) return;
      setData({ items: res.items, total: res.total, pages: res.pages });
    } catch (e) {
      if (signal.aborted) return;
      setData(null);
      setError(e instanceof Error ? e.message : "Načtení skladových pohybů se nepovedlo.");
    }
  }, [parfemId, typ, page]);

  useEffect(() => {
    const controller = new AbortController();
    if (status === "authed" && isAdmin) void nacteni(controller.signal);
    return () => controller.abort();
  }, [status, isAdmin, nacteni, reload]);

  if (!isAdmin) {
    return (
      <div className="gate">
        <h1>Skladové pohyby</h1>
        <p>Ledger zásoby je přístupný pouze administrátorům.</p>
        <Link to="/prihlaseni" className="btn btn--gold">
          Přihlásit se
        </Link>
      </div>
    );
  }

  const zrusitProdukt = () => {
    setSearchParams({}, { replace: true });
    setPage(1);
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Sklad</h1>
          <p>
            {data ? `${cetnost(data.total, "pohyb", "pohyby", "pohybů")}${parfemId ? ` u produktu #${parfemId}` : " celkem"} · strana ${page} / ${data.pages}` : "…"}
          </p>
        </div>
      </div>

      <div className="admin-bar">
        <div className="admin-filter" role="group" aria-label="Filtr podle typu pohybu">
          <button
            type="button"
            aria-pressed={typ === ""}
            className={`chip ${typ === "" ? "is-active" : ""}`}
            onClick={() => { setTyp(""); setPage(1); }}
          >
            vše
          </button>
          {TYPY.map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={typ === t}
              className={`chip ${typ === t ? "is-active" : ""}`}
              onClick={() => { setTyp(t); setPage(1); }}
            >
              {TYP_POHYBU_LABEL[t]}
            </button>
          ))}
        </div>
        <div className="admin-filter">
          {parfemId ? (
            <button type="button" className="btn btn--ghost btn--sm" onClick={zrusitProdukt}>
              Skrýt filtr produktu #{parfemId}
            </button>
          ) : null}
          <button type="button" className="btn btn--ghost btn--sm" onClick={() => setReload((r) => r + 1)}>
            Obnovit
          </button>
        </div>
      </div>

      {error ? <ErrorBox error={error} onRetry={() => setReload((r) => r + 1)} /> : null}
      {!data && !error ? <LoadingBox text="Načítám pohyby…" /> : null}

      {data ? (
        data.items.length === 0 ? (
          <div className="gate">
            <h2>Žádné pohyby neodpovídají filtru</h2>
            <p>Zvolte jiný typ pohybu nebo zrušte filtr produktu.</p>
          </div>
        ) : (
          <table className="admin-list admin-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Čas</th>
                <th>Produkt</th>
                <th>Typ</th>
                <th className="num">Změna</th>
                <th className="num">Stav po</th>
                <th>Zapsal</th>
                <th>Poznámka</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.items.map((p) => (
                <tr key={p.pohyb_id}>
                  <td data-label="Číslo">#{p.pohyb_id}</td>
                  <td data-label="Čas">{formatUtcNaive(p.cas)}</td>
                  <td data-label="Produkt">
                    <strong>
                      <Link to={`/admin/produkty/${p.parfem_id}`}>
                        {p.znacka_nazev} {p.parfem_nazev}
                      </Link>
                    </strong>
                  </td>
                  <td data-label="Typ">
                    <span className={`pill pill--${TYP_PILL[p.typ]}`}>{TYP_POHYBU_LABEL[p.typ]}</span>
                  </td>
                  <td data-label="Změna" className="num">{p.zmena > 0 ? `+${p.zmena}` : p.zmena}</td>
                  <td data-label="Stav po" className="num">{p.stav_po}</td>
                  <td data-label="Zapsal">{p.uzivatel_email ?? "Systém"}</td>
                  <td data-label="Poznámka">{p.poznamka ?? "—"}</td>
                  <td data-label="Akce">
                    {p.objednavka_id ? (
                      <Link to={`/admin/objednavky/${p.objednavka_id}`} className="btn btn--ghost btn--sm">
                        Objednávka
                      </Link>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      ) : null}

      {data && data.pages > 1 ? (
        <nav className="pagination" aria-label="Stránkování">
          <button type="button" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
            ← předchozí
          </button>
          <span>
            strana {page} / {data.pages}
          </span>
          <button type="button" onClick={() => setPage((p) => Math.min(data.pages, p + 1))} disabled={page >= data.pages}>
            další →
          </button>
        </nav>
      ) : null}
    </>
  );
}
