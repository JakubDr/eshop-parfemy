interface Props {
  page: number;
  pages: number;
  total: number;
  pageSize: number;
  onChange: (page: number) => void;
}

export default function Pagination({ page, pages, total, pageSize, onChange }: Props) {
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  return (
    <nav className="pagination" aria-label="Stránkování">
      <button type="button" onClick={() => onChange(page - 1)} disabled={page <= 1}>
        ← Předchozí
      </button>
      <span>
        {from}–{to} z {total} · strana {page} / {pages}
      </span>
      <button type="button" onClick={() => onChange(page + 1)} disabled={page >= pages}>
        Další →
      </button>
    </nav>
  );
}
