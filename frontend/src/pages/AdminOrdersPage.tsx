import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { czk, fetchAdminOrders, formatUtcNaive } from "../api";
import { useAuth } from "../auth";
import { cetnost } from "../cz";
import { ErrorBox, LoadingBox } from "../components/Status";
import { STAV_OBJEDNAVKY_LABEL, type AdminOrder, type StavObjednavky } from "../types";

const STAVY = Object.keys(STAV_OBJEDNAVKY_LABEL) as StavObjednavky[];
const PAGE_SIZE = 20;

export default function AdminOrdersPage() {
  const { isAdmin, status } = useAuth();
  const [stav, setStav] = useState<StavObjednavky | "">("");
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);

  const [data, setData] = useState<{ items: AdminOrder[]; total: number; pages: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const nacteni = useCallback(async () => {
    setError(null);
    try {
      const res = await fetchAdminOrders({
        stav: stav === "" ? undefined : stav,
        page,
        page_size: PAGE_SIZE,
      });
      setData({ items: res.items, total: res.total, pages: res.pages });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Načtení objednávek se nepovedlo.");
    }
  }, [stav, page]);

  useEffect(() => {
    if (status === "authed" && isAdmin) nacteni().catch(() => undefined);
  }, [status, isAdmin, nacteni, reload]);

  if (!isAdmin) {
    return (
      <div className="gate">
        <h1>Administrace</h1>
        <p>Tato stránka je vyhrazená administrátorům. Přihlaste se účtem s rolí administrátor.</p>
        <Link to="/prihlaseni" className="btn btn--gold">
          Přihlásit se
        </Link>
      </div>
    );
  }

  const zmenStav = (next: StavObjednavky | "") => {
    setStav(next);
    setPage(1);
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Administrace objednávek</h1>
          <p>
            {data ? `${cetnost(data.total, "objednávka", "objednávky", "objednávek")} celkem` : "…"} · strana {page} / {data?.pages ?? 1}
          </p>
        </div>
      </div>

      <div className="admin-bar">
        <div className="admin-filter" role="radiogroup" aria-label="Filtr podle stavu">
          <button
            type="button"
            className={`chip ${stav === "" ? "is-active" : ""}`}
            onClick={() => zmenStav("")}
          >
            vše
          </button>
          {STAVY.map((s) => (
            <button
              key={s}
              type="button"
              className={`chip ${stav === s ? "is-active" : ""}`}
              onClick={() => zmenStav(s)}
            >
              {STAV_OBJEDNAVKY_LABEL[s]}
            </button>
          ))}
        </div>
        <button type="button" className="btn btn--ghost btn--sm" onClick={() => setReload((r) => r + 1)}>
          Obnovit
        </button>
      </div>

      {error ? <ErrorBox error={error} onRetry={() => setReload((r) => r + 1)} /> : null}
      {!data && !error ? <LoadingBox text="Načítám objednávky…" /> : null}

      {data ? (
        data.items.length === 0 ? (
          <div className="gate">
            <h2>Žádné objednávky neodpovídají filtru</h2>
            <p>Zvolte jiný stav nebo zrušte filtr tlačítkem „vše“.</p>
          </div>
        ) : (
          <table className="admin-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Vytvořeno</th>
                <th>Zákazník</th>
                <th>Doprava</th>
                <th className="num">Kusů</th>
                <th className="num">Celkem</th>
                <th>Stav</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data.items.map((o) => (
                <tr key={o.objednavka_id}>
                  <td>#{o.objednavka_id}</td>
                  <td>{formatUtcNaive(o.vytvoreno)}</td>
                  <td>
                    <strong>
                      {o.zakaznik_jmeno} {o.zakaznik_prijmeni}
                    </strong>
                    <br />
                    <span className="muted">{o.zakaznik_email}</span>
                  </td>
                  <td>{o.doprava_nazev}</td>
                  <td className="num">{o.pocet_polozek}</td>
                  <td className="num">{czk.format(o.celkova_cena)}</td>
                  <td>
                    <span className={`pill pill--${o.stav}`}>{STAV_OBJEDNAVKY_LABEL[o.stav]}</span>
                  </td>
                  <td>
                    <Link to={`/admin/objednavka/${o.objednavka_id}`} className="btn btn--ghost btn--sm">
                      Detail
                    </Link>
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
