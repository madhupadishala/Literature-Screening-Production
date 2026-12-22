"use client";

import { useEffect, useState, type ComponentProps, type ReactNode } from "react";
import { Button } from "../primitives/Button";
import s from "../ui.module.css";

type Props = Omit<ComponentProps<"input">, "className" | "style" | "children"> & {
  id: string; label: string; error?: string; action?: ReactNode;
};

export function ErrorReason({ id, message }: { id: string; message: string }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    function dismiss(event: KeyboardEvent) {
      if (event.key === "Escape") setOpen(false);
    }
    document.addEventListener("keydown", dismiss);
    return () => document.removeEventListener("keydown", dismiss);
  }, [open]);
  return <span className={s.reason} onMouseEnter={() => setOpen(true)}
    onMouseLeave={e => { if (!e.currentTarget.contains(document.activeElement)) setOpen(false); }}
    onBlur={() => setOpen(false)} onKeyDown={e => {
      if (e.key === "Escape") { setOpen(false); e.stopPropagation(); }
    }}>
    <Button variant="icon" aria-label="Explain error" aria-expanded={open} aria-controls={id}
      aria-describedby={id} onFocus={() => setOpen(true)} onClick={() => setOpen(true)}>
      <span>!</span>
    </Button>
    <span role="tooltip" id={id} hidden={!open}>{message}</span>
  </span>;
}

export function Input({ id, label, error, action, name, ...props }: Props) {
  const description = [props["aria-describedby"], error && id + "-error"].filter(Boolean).join(" ");
  return <div className={s.field}>
    <label htmlFor={id}>{label}{props.required && <span aria-hidden="true"> *</span>}</label>
    <div className={s.frame} data-invalid={!!error}>
      <input {...props} id={id} name={name ?? id} aria-invalid={error ? true : props["aria-invalid"]}
        aria-describedby={description || undefined} />
      {error && <ErrorReason id={id + "-error"} message={error} />}
      {action}
    </div>
  </div>;
}

export function PasswordInput(props: Omit<Props, "action" | "type">) {
  const [shown, reveal] = useState(false);
  const visible = shown && !props.disabled && !props.readOnly;
  return <Input {...props} type={visible ? "text" : "password"}
    onKeyDown={e => { if (e.key === "Escape") reveal(false); props.onKeyDown?.(e); }}
    action={<Button variant="icon" disabled={props.disabled || props.readOnly}
      aria-label={visible ? "Hide password" : "Show password"}
      title={visible ? "Hide password" : "Show password"}
      onClick={() => reveal(!shown)} onKeyDown={e => { if (e.key === "Escape") reveal(false); }}>
      <svg aria-hidden="true" viewBox="0 0 16 16">
        <path d="M1 8Q8 -2 15 8Q8 18 1 8Z"/><circle cx="8" cy="8" r="2.2"/>
        {visible && <path d="M2 2L14 14"/>}
      </svg>
    </Button>} />;
}

type Option = { id: string; label: string; detail?: string };

export function ChoiceGroup({ legend, name, options, disabled, required, defaultId }: {
  legend: string; name: string; options: Option[]; disabled?: boolean; required?: boolean; defaultId?: string;
}) {
  return <fieldset disabled={disabled} className={s.choices}>
    <legend>{legend}{required && <span aria-hidden="true"> *</span>}</legend>
    {options.map(item => <label key={item.id}>
      <input type="radio" name={name} value={item.id} required={required} defaultChecked={defaultId === item.id}/>
      <span>{item.label}</span>{item.detail && <code>{item.detail}</code>}
    </label>)}
  </fieldset>;
}
