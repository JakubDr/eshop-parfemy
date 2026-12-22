import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { czk, fetchAdminOrders, formatUtcNaive } from "../api";
import { useAuth } from "../auth";
import { cetnost } from "../cz";
import { ErrorBox, LoadingBox } from "../components/Status";
import {
  ADMIN_SORT_OBJEDNAVEK_LABEL,
  STAV_OBJEDNAVKY_LABEL,
  type AdminOrder,
  type AdminSortObjednavek,
  type StavObjednavky,
} from "../types";

const STAVY = Object.keys(STAV_OBJEDNAVKY_LABEL) as StavObjednavky[];
const SORTY = Object.keys(ADMIN_SORT_OBJEDNAVEK_LABEL) as AdminSortObjednavek[];
const PAGE_SIZE = 20;

/** Aplikované filtry – mění se teprve po odeslání formuláře. */
interface Filtry {
  stav: StavObjednavky | "";
  q: string;
  od: string;
  do: string;
  sort: AdminSortObjednavek;
}

const VYCHOZI_FILTRY: Filtry = { stav: "", q: "", od: "", do: "", sort: "id_desc" };

export default function AdminOrdersPage() {
  const { isAdmin, status } = useAuth();
  const [filtry, setFiltry] = useState<Filtry>(VYCHOZI_FILTRY);
  const [draft, setDraft] = useState<Filtry>(VYCHOZI_FILTRY);
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);

  const [data, setData] = useState<{ items: AdminOrder[]; total: number; pages: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const nacteni = useCallback(async (signal: AbortSignal) => {
    setError(null);
    try {
      const res = await fetchAdminOrders({
        stav: filtry.stav === "" ? undefined : filtry.stav,
        q: filtry.q.trim() || undefined,
        od: filtry.od || undefined,
        do: filtry.do || undefined,
        sort: filtry.sort,
        page,
        page_size: PAGE_SIZE,
      }, signal);
      if (signal.aborted) return;
      setData({ items: res.items, total: res.total, pages: res.pages });
    } catch (e) {
      if (signal.aborted) return;
      setData(null);
      setError(e instanceof Error ? e.message : "Načtení objednávek se nepovedlo.");
    }
  }, [filtry, page]);

  useEffect(() => {
    const controller = new AbortController();
    if (status === "authed" && isAdmin) void nacteni(controller.signal);
    return () => controller.abort();
  }, [status, isAdmin, nacteni, reload]);

  if (!isAdmin) {
    return (
      <div className="gate">
        <h1>Administrace objednávek</h1>
        <p>Tato stránka je vyhrazená administrátorům. Přihlaste se účtem s rolí administrátor.</p>
        <Link to="/prihlaseni" className="btn btn--gold">
          Přihlásit se
        </Link>
      </div>
    );
  }

  const zmenStav = (next: StavObjednavky | "") => {
    const pristi = { ...filtry, stav: next };
    setFiltry(pristi);
    setDraft(pristi);
    setPage(1);
  };

  const odeslat = (e: FormEvent) => {
    e.preventDefault();
    setFiltry(draft);
    setPage(1);
  };

  const vynuceni = (e: FormEvent) => {
    e.preventDefault();
    setFiltry(VYCHOZI_FILTRY);
    setDraft(VYCHOZI_FILTRY);
    setPage(1);
  };

  const jeCisteny =
    filtry.q !== "" || filtry.od !== "" || filtry.do !== "" || filtry.sort !== "id_desc" || filtry.stav !== "";

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Objednávky</h1>
          <p>
            {data
              ? `${cetnost(data.total, "objednávka", "objednávky", "objednávek")} celkem${jeCisteny ? " po filtrování" : ""} · strana ${page} / ${data.pages}`
              : "…"}
          </p>
        </div>
      </div>

      <form className="admin-bar" onSubmit={odeslat} aria-label="Filtr objednávek">
        <div className="admin-filter" role="group" aria-label="Filtr podle stavu">
          <button
            type="button"
            aria-pressed={filtry.stav === ""}
            className={`chip ${filtry.stav === "" ? "is-active" : ""}`}
            onClick={() => zmenStav("")}
          >
            vše
          </button>
          {STAVY.map((s) => (
            <button
              key={s}
              type="button"
              aria-pressed={filtry.stav === s}
              className={`chip ${filtry.stav === s ? "is-active" : ""}`}
              onClick={() => zmenStav(s)}
            >
              {STAV_OBJEDNAVKY_LABEL[s]}
            </button>
          ))}
        </div>
        <div className="admin-filter">
          <label className="field">
            <span>Hledat (číslo, jméno nebo e-mail)</span>
            <input
              type="search"
              value={draft.q}
              maxLength={120}
              placeholder="např. 12 nebo Nováková"
              onChange={(e) => setDraft({ ...draft, q: e.target.value })}
            />
          </label>
          <label className="field">
            <span>Vytvořeno od</span>
            <input
              type="date"
              value={draft.od}
              max={draft.do || undefined}
              onChange={(e) => setDraft({ ...draft, od: e.target.value })}
            />
          </label>
          <label className="field">
            <span>Vytvořeno do</span>
            <input
              type="date"
              value={draft.do}
              min={draft.od || undefined}
              onChange={(e) => setDraft({ ...draft, do: e.target.value })}
            />
          </label>
          <label className="field">
            <span>Řadit</span>
            <select value={draft.sort} onChange={(e) => setDraft({ ...draft, sort: e.target.value as AdminSortObjednavek })}>
              {SORTY.map((s) => (
                <option key={s} value={s}>
                  {ADMIN_SORT_OBJEDNAVEK_LABEL[s]}
                </option>
              ))}
            </select>
          </label>
          <button type="submit" className="btn btn--gold btn--sm">
            Filtrat
          </button>
          <button type="reset" className="btn btn--ghost btn--sm" onClick={vynuceni}>
            Vymazat filtry
          </button>
        </div>
      </form>

      {error ? <ErrorBox error={error} onRetry={() => setReload((r) => r + 1)} /> : null}
      {!data && !error ? <LoadingBox text="Načítám objednávky…" /> : null}

      {data ? (
        data.items.length === 0 ? (
          <div className="gate">
            <h2>Žádné objednávky neodpovídají filtru</h2>
            <p>Změňte stav, hledaný výraz nebo období – nebo zrušte filtr tlačítkem „vše“.</p>
          </div>
        ) : (
          <table className="admin-list admin-table">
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
                  <td data-label="Číslo">#{o.objednavka_id}</td>
                  <td data-label="Vytvořeno">{formatUtcNaive(o.vytvoreno)}</td>
                  <td data-label="Zákazník">
                    <strong>
                      {o.zakaznik_jmeno} {o.zakaznik_prijmeni}
                    </strong>
                    <br />
                    <span className="muted">{o.zakaznik_email}</span>
                  </td>
                  <td data-label="Doprava">{o.doprava_nazev}</td>
                  <td data-label="Kusů" className="num">{o.pocet_polozek}</td>
                  <td data-label="Celkem" className="num">{czk.format(o.celkova_cena)}</td>
                  <td data-label="Stav">
                    <span className={`pill pill--${o.stav}`}>{STAV_OBJEDNAVKY_LABEL[o.stav]}</span>
                  </td>
                  <td data-label="Akce">
                    <Link to={`/admin/objednavky/${o.objednavka_id}`} className="btn btn--ghost btn--sm">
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
