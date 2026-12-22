import type { ReactNode } from "react";
import s from "../ui.module.css";

export function Loading({ children }: { children: ReactNode }) {
  return <span className={s.loading} role="status">{children}</span>;
}

export function Notice({ children }: { children: ReactNode }) {
  return children ? <div className={s.notice} role="alert">{children}</div> : null;
}

export function ValidationSummary({ errors }: { errors: Record<string, string> }) {
  const items = Object.entries(errors).filter(([, reason]) => reason);
  if (items.length < 2) return null;
  return <Notice>Correct these fields
    <ul>{items.map(([id, reason]) => <li key={id}>
      <a href={`#${id}`} onClick={event => {
        event.preventDefault();
        document.getElementById(id)?.focus();
      }}>{reason}</a>
    </li>)}</ul>
  </Notice>;
}
