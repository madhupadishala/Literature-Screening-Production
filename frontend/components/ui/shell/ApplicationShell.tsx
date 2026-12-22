"use client";

import Link from "next/link";
import { LocaleProvider, useTranslation, locales, type Locale } from "@/lib/i18n";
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
  const { t } = useTranslation();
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
  return <Disclosure inverse label={t("shell.1")} icon={<svg aria-hidden viewBox="0 0 16 16">
    <circle cx="8" cy="5" r="3"/><path d="M2 15v-1a6 4 0 0 1 12 0v1Z"/>
  </svg>}>
    <strong>{context.name}</strong>
    <span>{context.email}</span>
    <hr/>
    <span>{context.organization} · {context.environment}</span>
    <span>{context.role}</span>
    {preview ? <Link href="/">{t("shell.2")}</Link> :
      <Button variant="secondary" pending={busy ? t("shell.3") : undefined} onClick={signOut}>{t("shell.4")}</Button>}
    {failed && <Notice>{t("shell.5")}</Notice>}
  </Disclosure>;
}

function NotificationPanel({ children }: { children?: ReactNode }) {
  const { t } = useTranslation();
  return <Disclosure inverse label={t("shell.6")} icon={<svg aria-hidden viewBox="0 0 16 16">
    <path d="M2 12h12l-2-3V6a4 4 0 0 0-8 0v3Zm6-10V0m-2 14q2 2 4 0"/>
  </svg>}>
    <strong>{t("shell.6")}</strong>{children ?? t("shell.7")}
  </Disclosure>;
}

function Links({ items, active }: { items: Destination[]; active?: Destination }) {
  const { t } = useTranslation();
  return items.map(item => item.disabled ?
    <span key={item.href} aria-disabled="true">{item.label} · {t("shell.8")}</span> :
    <Link key={item.href} prefetch={false} href={item.href}
      aria-current={active?.href === item.href ? "page" : undefined}>{item.label}</Link>);
}

function WorkspaceNavigation({ items, active }: { items: Destination[]; active?: Destination }) {
  const { t } = useTranslation();
  const links = <Links items={items} active={active}/>;
  return <nav aria-label={t("shell.9")} className={s.nav}>
    <div className={s.ribbon}>{links}</div>
    <div className={s.compact}><Disclosure label={t("shell.9")}>{links}</Disclosure></div>
  </nav>;
}

type Props = {
  context: Context; modules: Destination[]; current: Destination;
  items: Destination[]; active?: Destination; preview?: ReactNode;
  children: ReactNode; status?: ReactNode;
};

function GlobalHeader({ context, modules, current, preview }: Pick<Props, "context" | "modules" | "current" | "preview">) {
  const { t } = useTranslation();
  return <header className={s.header}>
    <div className={s.brand}><strong>ClinixAI</strong><span>Nexus PV</span></div>
    <ModuleSwitcher modules={modules} current={current}/>
    <div className={s.context}>
      <span className={s.org} title={context.organization}>{context.organization}</span>
      <strong className={s.env} data-prod={context.environment === "PROD"}>
        {context.environment === "PROD" ? t("shell.10") : context.environment}
      </strong>
    </div>
    <div className={s.tools}><LocaleSwitcher/><NotificationPanel/><ProfileMenu context={context} preview={!!preview}/></div>
  </header>;
}

export function StatusBar({ children }: { children: ReactNode }) {
  return <footer className={s.status}>{children}</footer>;
}

function LocaleSwitcher() {
  const { locale, setLocale, t } = useTranslation();
  return <select aria-label={t("shell.12")} title={locale === "en" ? t("shell.12") : t("shell.13")} value={locale} onChange={e => setLocale(e.target.value as Locale)}>
    {(Object.keys(locales) as Locale[]).map(code => <option key={code} value={code}>{locales[code]}{code !== "en" ? " · EN" : ""}</option>)}
  </select>;
}

export function ApplicationShell(props: Props) {
  return <LocaleProvider><LocalizedShell {...props}/></LocaleProvider>;
}

function LocalizedShell(props: Props) {
  const { t } = useTranslation();
  return <div className={s.shell}>
    <a className={s.skip} href="#workspace">{t("shell.11")}</a>
    <GlobalHeader {...props}/>
    <WorkspaceNavigation items={props.items} active={props.active}/>
    <main id="workspace" tabIndex={-1} className={s.main}>{props.children}</main>
    <StatusBar>{props.preview}{props.status}</StatusBar>
  </div>;
}
