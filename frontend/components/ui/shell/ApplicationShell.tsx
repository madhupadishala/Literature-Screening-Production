"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Button } from "../primitives/Button";
import { Notice } from "../feedback/Feedback";
import { Disclosure, type Destination } from "./Workspace";
import s from "./shell.module.css";

export type Context = {
  organization: string; environment: string; name: string; email: string; role: string;
};

function ModuleSwitcher({ modules, current }: { modules: Destination[]; current: Destination }) {
  return modules.length === 1 ? <span className={s.module}>{current.label}</span> :
    <Disclosure inverse label={current.label}>
      <Links items={modules} active={current}/>
    </Disclosure>;
}

function ProfileMenu({ context, preview }: { context: Context; preview: boolean }) {
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  async function signOut() {
    if (busy || preview) return;
    setBusy(true);
    setFailed(false);
    try {
      const res = await fetch("/api/auth/identity", {
        method: "DELETE", credentials: "same-origin", cache: "no-store",
      });
      if (!res.ok && res.status !== 401) throw new Error();
      window.location.replace("/");
    } catch {
      setFailed(true);
      setBusy(false);
    }
  }
  return <Disclosure inverse label="User profile" icon={<svg aria-hidden viewBox="0 0 16 16">
    <circle cx="8" cy="5" r="3"/><path d="M2 15v-1a6 4 0 0 1 12 0v1Z"/>
  </svg>}>
    <strong>{context.name}</strong>
    <span>{context.email}</span>
    <hr/>
    <span>{context.organization} · {context.environment}</span>
    <span>{context.role}</span>
    {preview ? <Link href="/">Exit development preview</Link> :
      <Button variant="secondary" pending={busy ? "Signing out…" : undefined} onClick={signOut}>Sign out</Button>}
    {failed && <Notice>Sign-out failed. Try again.</Notice>}
  </Disclosure>;
}

function NotificationPanel({ children }: { children?: ReactNode }) {
  return <Disclosure inverse label="Notifications" icon={<svg aria-hidden viewBox="0 0 16 16">
    <path d="M2 12h12l-2-3V6a4 4 0 0 0-8 0v3Zm6-10V0m-2 14q2 2 4 0"/>
  </svg>}>
    <strong>Notifications</strong>{children ?? "Notifications are unavailable."}
  </Disclosure>;
}

function Links({ items, active }: { items: Destination[]; active?: Destination }) {
  return items.map(item => item.disabled ?
    <span key={item.href} aria-disabled="true">{item.label} · Unavailable</span> :
    <Link key={item.href} prefetch={false} href={item.href}
      aria-current={active?.href === item.href ? "page" : undefined}>{item.label}</Link>);
}

function WorkspaceNavigation({ items, active }: { items: Destination[]; active?: Destination }) {
  const links = <Links items={items} active={active}/>;
  return <nav aria-label="Workspaces" className={s.nav}>
    <div className={s.ribbon}>{links}</div>
    <div className={s.compact}><Disclosure label="Workspaces">{links}</Disclosure></div>
  </nav>;
}

type Props = {
  context: Context; modules: Destination[]; current: Destination;
  items: Destination[]; active?: Destination; preview?: ReactNode;
  children: ReactNode; status?: ReactNode;
};

function GlobalHeader({ context, modules, current, preview }: Pick<Props, "context" | "modules" | "current" | "preview">) {
  return <header className={s.header}>
    <div className={s.brand}><strong>ClinixAI</strong><span>Nexus PV</span></div>
    <ModuleSwitcher modules={modules} current={current}/>
    <div className={s.context}>
      <span className={s.org} title={context.organization}>{context.organization}</span>
      <strong className={s.env} data-prod={context.environment === "PROD"}>
        {context.environment === "PROD" ? "Production" : context.environment}
      </strong>
    </div>
    <div className={s.tools}><NotificationPanel/><ProfileMenu context={context} preview={!!preview}/></div>
  </header>;
}

export function StatusBar({ children }: { children: ReactNode }) {
  return <footer className={s.status}>{children}</footer>;
}

export function ApplicationShell(props: Props) {
  return <div className={s.shell}>
    <a className={s.skip} href="#workspace">Skip to work</a>
    <GlobalHeader {...props}/>
    <WorkspaceNavigation items={props.items} active={props.active}/>
    <main id="workspace" tabIndex={-1} className={s.main}>{props.children}</main>
    <StatusBar>{props.preview}{props.status}</StatusBar>
  </div>;
}
