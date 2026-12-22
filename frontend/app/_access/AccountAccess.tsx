"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Button } from "@/components/ui/primitives/Button";
import { ChoiceGroup, Input, PasswordInput } from "@/components/ui/forms/Fields";
import { Loading, Notice, ValidationSummary } from "@/components/ui/feedback/Feedback";
import s from "./access.module.css";

type Membership = { tenantId: string; displayName: string; tenantKey: string };
type Account = { identity: { email: string }; tenants: Membership[] };
type Screen =
  | { step: "restore" | "offline" | "login" }
  | { step: "choose"; account: Account }
  | { step: "available"; account: Account; tenant: Membership; environments: string[] };
type Operation = "login" | "discover" | "logout" | "restore";
type Credentials = "email" | "password";

const identity = "/api/auth/identity";
const request = { credentials: "same-origin", cache: "no-store" } as const;
const loginScreen = { step: "login" } as const;

async function restore(signal?: AbortSignal): Promise<Screen> {
  const response = await fetch(identity, { ...request, signal });
  if (response.status === 401) return loginScreen;
  if (!response.ok) throw new Error();
  const account = await response.json();
  if (account?.authenticated !== true || typeof account.identity?.email !== "string" ||
    !Array.isArray(account.tenants) || !account.tenants.every((t: Membership) =>
      t && [t.tenantId, t.displayName, t.tenantKey].every(value => typeof value === "string" && value))) {
    throw new Error();
  }
  return { step: "choose", account };
}

function reason(field: HTMLInputElement) {
  if (field.validity.valueMissing) return field.id === "email" ? "Enter your email address." : "Enter your password.";
  if (!field.validity.typeMismatch) return "";
  if (!field.value.includes("@")) return "Include @ in your email address.";
  if (field.value.startsWith("@")) return "Enter the part before @.";
  return "Enter a valid domain after @.";
}

function CredentialsForm({ pending, submit, notice }: {
  pending: boolean; submit: (email: string, password: string) => void; notice: string;
}) {
  const [errors, setErrors] = useState<Record<Credentials, string>>({ email: "", password: "" });
  const [revision, resetPassword] = useState(0);
  function track(id: Credentials) {
    const validate = (event: FormEvent<HTMLInputElement>) => {
      const message = reason(event.currentTarget);
      setErrors(previous => ({ ...previous, [id]: message }));
    };
    return { id, error: errors[id], required: true, readOnly: pending,
      onBlur: validate, onChange: errors[id] ? validate : undefined };
  }

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const { elements } = event.currentTarget;
    const email = elements.namedItem("email") as HTMLInputElement;
    const password = elements.namedItem("password") as HTMLInputElement;
    const issues = { email: reason(email), password: reason(password) };
    setErrors(issues);
    if (issues.email || issues.password) {
      (issues.email ? email : password).focus();
      return;
    }
    submit(email.value.trim(), password.value);
    resetPassword(value => value + 1);
  }

  return <form className={s.form} onSubmit={onSubmit} noValidate method="post">
    <Input {...track("email")} type="email" label="Email address" autoComplete="username"/>
    <PasswordInput key={revision} {...track("password")} label="Password" autoComplete="current-password"/>
    <div className={s.actions}>
      <Button type="submit" pending={pending ? "Signing in…" : undefined}>
        Sign in <svg viewBox="0 0 16 16" aria-hidden="true"><path d="M1 8h13m-5-5 5 5-5 5"/></svg>
      </Button>
    </div>
    <ValidationSummary errors={errors}/>
    <Notice>{notice}</Notice>
  </form>;
}

export function AccountAccess() {
  const [screen, show] = useState<Screen>({ step: "restore" });
  const [operation, setOperation] = useState<Operation>();
  const [notice, inform] = useState("");
  const running = useRef(false);
  const initialLoad = useRef(true);
  const heading = useRef<HTMLHeadingElement>(null);
  const busy = !!operation || screen.step === "restore";

  useEffect(() => {
    const controller = new AbortController();
    restore(controller.signal).then(state => {
      if (!controller.signal.aborted) show(state);
    }).catch(() => {
      if (!controller.signal.aborted) show({ step: "offline" });
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (screen.step === "restore") return;
    if (!initialLoad.current) heading.current?.focus();
    initialLoad.current = false;
  }, [screen]);

  async function run(kind: Operation, work: () => Promise<void>) {
    if (running.current) return;
    running.current = true;
    setOperation(kind);
    inform("");
    try {
      await work();
    } catch {
      // A lost response can follow a committed change. Recheck identity before another attempt.
      try {
        if (kind === "restore") throw new Error();
        const state = await restore();
        show(state);
        if (kind === "login" && state.step === "login") inform("Sign-in was not confirmed. Try again.");
        if (kind === "logout" && state.step === "choose") inform("You are still signed in. Try signing out again.");
        if (kind === "discover") inform("Access could not be confirmed. Please try again.");
      } catch {
        show({ step: "offline" });
      }
    } finally {
      setOperation(undefined);
      running.current = false;
    }
  }

  function signIn(email: string, password: string) {
    void run("login", async () => {
      const response = await fetch(identity, { ...request, method: "POST",
        headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password }) });
      if (response.status === 401) return inform("Email address or password is incorrect.");
      if (response.status === 429) return inform("Too many requests. Please try again later.");
      if (response.status !== 201) throw new Error();
      const state = await restore();
      if (state.step === "login") inform("Session unavailable. Allow cookies and sign in again.");
      show(state);
    });
  }

  function signOut() {
    void run("logout", async () => {
      const response = await fetch(identity, { ...request, method: "DELETE" });
      if (!response.ok && response.status !== 401) throw new Error();
      show(loginScreen);
    });
  }

  function discover(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (screen.step !== "choose") return;
    const { account } = screen;
    const selected = new FormData(event.currentTarget).get("organization");
    const tenant = account.tenants.find(t => t.tenantId === selected);
    if (!tenant) return;
    void run("discover", async () => {
      const params = new URLSearchParams({ tenantId: tenant.tenantId });
      const response = await fetch("/api/nexus/context?" + params, request);
      if (response.status === 401) {
        show(loginScreen);
        return inform("Your session expired. Sign in again.");
      }
      if (response.status === 403) {
        show({ step: "restore" });
        show(await restore());
        return inform("Organization access is no longer available.");
      }
      if (!response.ok) throw new Error();
      const { data } = await response.json();
      if (data?.tenant?.id !== tenant.tenantId || !Array.isArray(data.environments)) throw new Error();
      const environments = data.environments.map((entry: { environment: string }) => {
        if (typeof entry?.environment !== "string" || !entry.environment) throw new Error();
        return entry.environment;
      });
      show({ step: "available", account, tenant, environments });
    });
  }

  const title = screen.step === "available" ? screen.tenant.displayName :
    screen.step === "choose" ? (screen.account.tenants.length ? "Select organization" : "No organization access") :
    screen.step === "offline" ? "Session unavailable" : "Sign in";
  return <section data-nx-size="standard" className={s.account} aria-label="Account access" aria-busy={busy}>
    {screen.step === "restore" ? <Loading>Checking session…</Loading> : <>
      <h1 tabIndex={-1} ref={heading}>{title}</h1>
      {screen.step === "offline" && <div className={s.form}>
        <Notice>We could not verify your session. Check your connection and retry.</Notice>
        <Button pending={busy ? "Checking session…" : undefined}
          onClick={() => run("restore", async () => show(await restore()))}>Retry</Button>
      </div>}
      {screen.step === "login" && <>
        <p>Use your work email to access Nexus PV.</p>
        <CredentialsForm pending={operation === "login"} submit={signIn} notice={notice}/>
      </>}
      {"account" in screen && <>
        <p>{screen.account.identity.email}</p>
        <form className={s.form} onSubmit={discover}>
          {screen.step === "available" ? <>
            {screen.environments.length ? <>
              <strong>Available environments</strong>
              <p>{screen.environments.join(" · ")}</p>
              <p>No environment selected. Workspace selection is unavailable in this preview.</p>
            </> : <p>No accessible workspaces. Contact your administrator.</p>}
          </> : screen.account.tenants.length ? <ChoiceGroup legend="Organization" name="organization"
            required disabled={busy} defaultId={screen.account.tenants.length === 1 ? screen.account.tenants[0].tenantId : undefined}
            options={screen.account.tenants.map(t => ({ id: t.tenantId, label: t.displayName, detail: t.tenantKey }))}/>
            : <p>Contact your administrator to request organization access.</p>}
          <Notice>{notice}</Notice>
          <div className={s.actions}>
            <Button variant="ghost" disabled={busy} pending={operation === "logout" ? "Signing out…" : undefined}
              onClick={signOut}>Sign out</Button>
            {screen.step === "available" ? <Button disabled={busy} onClick={() => {
              inform(""); show({ step: "choose", account: screen.account });
            }}>Change organization</Button> : screen.account.tenants.length > 0 &&
              <Button type="submit" disabled={busy} pending={operation === "discover" ? "Checking access…" : undefined}>Continue</Button>}
          </div>
        </form>
      </>}
    </>}
  </section>;
}
