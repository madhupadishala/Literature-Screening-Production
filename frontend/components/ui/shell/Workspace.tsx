"use client";

import { useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import Link from "next/link";
import { Button } from "../primitives/Button";
import { Loading, Notice } from "../feedback/Feedback";
import s from "./shell.module.css";

export type Destination = { label: string; href: string; disabled?: boolean };

export function Disclosure({ label, children, inverse, icon }: {
  label: string; children: ReactNode; inverse?: boolean; icon?: ReactNode;
}) {
  const id = useId();
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  return <div className={s.disclosure}>
    <Button ref={trigger} variant={inverse ? "inverse" : "secondary"} aria-label={label}
      popoverTarget={id} aria-expanded={open} aria-controls={id}>
      {icon ?? label}<span aria-hidden>▾</span>
    </Button>
    <div id={id} ref={panel} popover="auto" className={s.pop}
      onBeforeToggle={event => {
        if (event.newState !== "open") return;
        const rect = trigger.current!.getBoundingClientRect();
        const el = event.currentTarget;
        el.style.setProperty("--top", rect.bottom + "px");
        el.style.setProperty("--right", Math.max(0, window.innerWidth - rect.right) + "px");
      }}
      onToggle={event => setOpen(event.newState === "open")}
      onKeyDown={event => {
        if (event.key === "Escape") {
          event.preventDefault();
          panel.current?.hidePopover();
          trigger.current?.focus();
        }
      }}
      onClick={event => {
        if ((event.target as Element).closest("a")) panel.current?.hidePopover();
      }}>
      {children}
    </div>
  </div>;
}

type Action = Pick<ComponentProps<typeof Button>, "variant" | "pending" | "disabled" | "onClick"> &
  { label: string; icon?: ReactNode; allowed: boolean; overflow?: boolean };

export function ActionToolbar({ actions }: { actions: Action[] }) {
  const visible = actions.filter(a => a.allowed);
  if (!visible.length) return null;
  const render = ({ label, icon, variant, pending, disabled, onClick }: Action) =>
    <Button key={label} aria-label={label} {...{variant, pending, disabled, onClick}}>{icon ?? label}</Button>;
  return <div role="group" aria-label="Page actions" className={s.actions}>
    {visible.filter(a => !a.overflow).map(render)}
    {visible.some(a => a.overflow) && <Disclosure label="More actions">
      {visible.filter(a => a.overflow).map(render)}
    </Disclosure>}
  </div>;
}

export function Breadcrumb({ trail }: { trail: Destination[] }) {
  return <nav aria-label="Breadcrumb" className={s.crumb}>
    {trail.map(({ href, label, disabled }, i) => <span key={href}>
      {i > 0 && <span aria-hidden> / </span>}
      {i === trail.length - 1 ? <span aria-current="page">{label}</span> :
        disabled ? label : <Link prefetch={false} href={href}>{label}</Link>}
    </span>)}
  </nav>;
}

export function PageHeader({ title, context, record, status, breadcrumbs, actions, secondary }: {
  title: string; context?: ReactNode; record?: string; status?: ReactNode;
  breadcrumbs?: ReactNode; actions?: Action[]; secondary?: ReactNode;
}) {
  return <div className={s.heading}>
    {breadcrumbs}
    <div className={s.row}>
      <h1>{title}</h1>{record && <code>{record}</code>}{context}{status}
      {actions && <ActionToolbar actions={actions}/>}
    </div>
    {secondary}
  </div>;
}

export function WorkspaceState({ state, children }: {
  state: "empty" | "loading" | "restricted" | "error"; children: ReactNode;
}) {
  return <div className={s.state}>
    {state === "loading" ? <Loading>{children}</Loading> :
      state === "restricted" || state === "error" ? <Notice>{children}</Notice> : children}
  </div>;
}

type Panel = { name: string; content: ReactNode; collapsed?: boolean; initialWidth?: string };

export function WorkspaceContainer({ panels }: { panels: Panel[] }) {
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const id = useId();
  const isCollapsed = (panel: Panel) => overrides[panel.name] ?? panel.collapsed ?? false;
  const visibleCount = panels.filter(panel => !isCollapsed(panel)).length;
  return <div className={s.panels}>
    {panels.map(({ name, content, initialWidth }, index) => {
      const collapsed = isCollapsed(panels[index]);
      const panelId = id + "-" + index;
      return <section key={name} aria-label={name} tabIndex={collapsed ? undefined : 0}
        className={s.panel} data-collapsed={collapsed} style={collapsed ? undefined :
          { width: initialWidth, flex: visibleCount === 1 || !panels.slice(index + 1).some(p => !isCollapsed(p)) ? "1" : "none",
            resize: visibleCount > 1 && panels.slice(index + 1).some(p => !isCollapsed(p)) ? "horizontal" : undefined }}>
        {panels.length > 1 && <div className={s.panelHeader}>
          <Button variant="ghost" aria-label={(collapsed ? "Expand " : "Collapse ") + name} title={(collapsed ? "Expand " : "Collapse ") + name} aria-expanded={!collapsed} aria-controls={panelId}
            disabled={!collapsed && visibleCount === 1}
            onClick={() => setOverrides(previous => ({ ...previous, [name]: !collapsed }))}>
            <span aria-hidden>{collapsed ? "▸" : "▾"}</span><span>{name}</span>
          </Button>
        </div>}
        <div className={s.panelBody} id={panelId} hidden={collapsed}>{content}</div>
      </section>;
    })}
  </div>;
}

export function SecondaryNavigation({ groups }: { groups: Record<string, string[]> }) {
  return <nav aria-label="Configuration groups" className={s.groups}>
    {Object.entries(groups).map(([group, items], index) =>
      <details key={group} open={index === 0}>
        <summary>{group}</summary>
        <ul>{items.map(item => <li key={item}>{item} · Unavailable</li>)}</ul>
      </details>)}
  </nav>;
}
