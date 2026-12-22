import { useEffect, useRef } from "react";

interface Props {
  title: string;
  description: string;
  action: string;
  danger?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export default function AdminConfirm({ title, description, action, danger, onCancel, onConfirm }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const modal = ref.current!;
    modal.showModal();
    return () => modal.close();
  }, []);

  return (
    <dialog ref={ref} className="admin-confirm" aria-labelledby="confirm-title"
      aria-describedby="confirm-body" onCancel={onCancel}>
      <h2 id="confirm-title">{title}</h2>
      <p id="confirm-body">{description}</p>
      <div className="admin__actions">
        <button type="button" className="btn btn--ghost" onClick={onCancel}>Zrušit</button>
        <button type="button" className={danger ? "btn btn--danger" : "btn btn--gold"} onClick={onConfirm}>
          {action}
        </button>
      </div>
    </dialog>
  );
}
