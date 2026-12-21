/** Tri stavove boxy – jedine misto, kde se lisi nacitani / chyba / prazdno. */

export function LoadingBox({ text }: { text: string }) {
  return (
    <div className="state-box" role="status">
      <div className="spinner" />
      {text}
    </div>
  );
}

export function ErrorBox({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <div className="state-box state-box--error" role="alert">
      <h3>Načtení se nepovedlo</h3>
      <p>{error}</p>
      <button type="button" onClick={onRetry}>
        Zkusit znovu
      </button>
    </div>
  );
}

export function EmptyBox({ title, hint }: { title: string; hint?: string }) {
  return (
    <div className="state-box">
      <h3>{title}</h3>
      {hint ? <p>{hint}</p> : null}
    </div>
  );
}
