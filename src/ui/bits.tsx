import { useEffect, useRef, type ReactNode } from "react";

const PATHS = {
  back: "M15 5l-7 7 7 7",
  close: "M6 6l12 12M18 6L6 18",
  plus: "M12 5v14M5 12h14",
  minus: "M5 12h14",
  up: "M12 19V5M6 11l6-6 6 6",
  search: "M10.5 17a6.5 6.5 0 100-13 6.5 6.5 0 000 13zM15.5 15.5L20 20",
  camera: "M4 8h3.5L9 5.5h6L16.5 8H20v11H4zM12 16.5a3.5 3.5 0 100-7 3.5 3.5 0 000 7z",
  person: "M12 11.5a3.75 3.75 0 100-7.5 3.75 3.75 0 000 7.5zM4.5 20c.8-3.6 3.8-5.5 7.5-5.5s6.7 1.9 7.5 5.5",
};
export type IconName = keyof typeof PATHS;

export function Icon({ name }: { name: IconName }) {
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

export function IconButton({ name, label, ...rest }: { name: IconName; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" className="icon-button" aria-label={label} {...rest}>
      <Icon name={name} />
    </button>
  );
}

export function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" className="chip" aria-pressed={on} onClick={onClick}>
      {children}
    </button>
  );
}

export function Problem({ children }: { children: ReactNode }) {
  return children ? <p className="problem" role="alert">{children}</p> : null;
}

/** A button that opens the camera or the photo picker. */
export function PhotoButton({ camera, multiple, disabled, className = "", onPick, children }: {
  camera?: boolean;
  multiple?: boolean;
  disabled?: boolean;
  className?: string;
  onPick: (files: File[]) => void;
  children: ReactNode;
}) {
  return (
    <label className={`button ${className}`} data-disabled={disabled || undefined}>
      {camera && <Icon name="camera" />}
      {children}
      <input
        type="file"
        accept="image/*"
        capture={camera ? "environment" : undefined}
        multiple={multiple}
        disabled={disabled}
        onChange={(e) => {
          const files = [...(e.target.files ?? [])];
          e.target.value = "";
          if (files.length) onPick(files);
        }}
      />
    </label>
  );
}

export function Confirm({ title, children, action, keep, busy, onConfirm, onCancel }: {
  title: string;
  children: ReactNode;
  action: string;
  keep: string;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} aria-labelledby="confirm-title" onCancel={(e) => { e.preventDefault(); if (!busy) onCancel(); }}>
      <h2 id="confirm-title">{title}</h2>
      {children}
      <div className="actions">
        <button type="button" className="button" disabled={busy} onClick={onCancel}>{keep}</button>
        <button type="button" className="button danger" disabled={busy} onClick={onConfirm}>{action}</button>
      </div>
    </dialog>
  );
}
