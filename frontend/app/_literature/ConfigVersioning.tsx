"use client";

import { useState } from "react";
import { useTranslation } from "@/lib/i18n";
import { WorkspaceContainer, WorkspaceState } from "@/components/ui/shell/Workspace";
import { Button } from "@/components/ui/primitives/Button";
import { Tag } from "@/components/ui/operational/Controls";

type ConfigValue = null | boolean | number | string | readonly ConfigValue[] | { readonly [key: string]: ConfigValue };
export interface ConfigVersion {
  readonly id: string;
  readonly versionNumber: number;
  readonly category: string;
  readonly scope: string;
  readonly status: "draft" | "active" | "archived";
  readonly author: string;
  readonly timestamp: string;
  readonly changeSummary: string;
  readonly snapshot: Readonly<Record<string, ConfigValue>>;
}

function canonical(value: ConfigValue): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return "[" + value.map(canonical).join(",") + "]";
  const object = value as Readonly<Record<string, ConfigValue>>;
  return "{" + Object.keys(object).sort().map(key => JSON.stringify(key) + ":" + canonical(object[key])).join(",") + "}";
}
function display(value: ConfigValue | undefined, missing: string) {
  return value === undefined ? missing : JSON.stringify(value, null, 2);
}

export function ConfigVersioning({ versions }: { versions?: readonly ConfigVersion[] }) {
  const { t } = useTranslation();
  const [selectedId, select] = useState("");
  const [baselineId, baseline] = useState("");
  const [changesOnly, filter] = useState(true);
  const ordered = (versions ?? []).slice().sort((a,b) => b.versionNumber - a.versionNumber || b.timestamp.localeCompare(a.timestamp));
  const selected = ordered.find(v => v.id === selectedId) ?? ordered.find(v => v.status === "active") ?? ordered[0];
  const peers = selected ? ordered.filter(v => v.id !== selected.id && v.category === selected.category && v.scope === selected.scope) : [];
  const previous = peers.find(v => v.id === baselineId) ?? peers.find(v => v.status === "active") ?? peers.find(v => v.versionNumber < (selected?.versionNumber ?? 0));
  const keys = selected && previous ? Array.from(new Set([...Object.keys(previous.snapshot), ...Object.keys(selected.snapshot)])).sort() : [];
  const rows = keys.map(key => {
    const before = Object.hasOwn(previous!.snapshot,key) ? previous!.snapshot[key] : undefined;
    const after = Object.hasOwn(selected!.snapshot,key) ? selected!.snapshot[key] : undefined;
    const changed = before === undefined || after === undefined ? before !== after : canonical(before) !== canonical(after);
    return {key,before,after,changed};
  }).filter(row => !changesOnly || row.changed);
  return <WorkspaceContainer panels={[
    { name: t("config.2"), initialWidth: "35%", content: <div style={{padding:"var(--nx-inset)"}}>
      {!versions ? <WorkspaceState state="empty">{t("config.3")}</WorkspaceState> :
        !ordered.length ? <WorkspaceState state="empty">{t("config.4")}</WorkspaceState> :
        ordered.map(v => <div key={v.id} style={{borderBottom:"var(--nx-rule)",paddingBlock:"var(--nx-gap)"}}>
          <Button variant="ghost" aria-pressed={selected?.id === v.id} onClick={() => {select(v.id);baseline("");}}>{t("config.5",{number:v.versionNumber,category:v.category})}</Button>
          <Tag tone={v.status === "active" ? "done" : "neutral"}>{t(v.status === "draft" ? "config.22" : v.status === "active" ? "config.23" : "config.24")}</Tag>
          <div>{v.scope} · {v.author}</div><time dateTime={v.timestamp}>{v.timestamp}</time>
        </div>)}
    </div> },
    { name: t("config.6"), content: <div style={{padding:"var(--nx-inset)",minWidth:0,overflowWrap:"anywhere"}}>
      {selected ? <>
        <h2>{t("config.5",{number:selected.versionNumber,category:selected.category})}</h2>
        <Tag tone={selected.status === "active" ? "done" : "neutral"}>{t(selected.status === "draft" ? "config.22" : selected.status === "active" ? "config.23" : "config.24")}</Tag>
        <p>{selected.scope} · {selected.author} · {selected.timestamp}</p><p>{selected.changeSummary}</p><p>{t("config.7",{id:selected.id})}</p>
        <label>{t("config.8")} <select value={previous?.id ?? ""} onChange={e => baseline(e.target.value)}>
          <option value="" disabled>{t("config.9")}</option>
          {peers.map(v => <option key={v.id} value={v.id}>{t("config.10",{number:v.versionNumber,status:t(v.status === "draft" ? "config.22" : v.status === "active" ? "config.23" : "config.24")})}</option>)}
        </select></label>
        {previous ? <>
          <label><input type="checkbox" checked={changesOnly} onChange={e => filter(e.target.checked)}/> {t("config.11")}</label>
          <table style={{width:"100%",tableLayout:"fixed",borderCollapse:"collapse",textAlign:"left"}}>
            <thead><tr><th scope="col">{t("config.12")}</th><th scope="col">{t("config.13",{number:previous.versionNumber})}</th><th scope="col">{t("config.13",{number:selected.versionNumber})}</th></tr></thead>
            <tbody>{rows.map(row => <tr key={row.key} style={{borderTop:"var(--nx-rule)",verticalAlign:"top"}}>
              <th scope="row">{row.key}{row.changed && <div><Tag tone="warning">{t("config.14")}</Tag></div>}</th>
              <td style={{whiteSpace:"pre-wrap"}}>{display(row.before,t("config.1"))}</td><td style={{whiteSpace:"pre-wrap"}}>{display(row.after,t("config.1"))}</td>
            </tr>)}</tbody>
          </table>
          {!rows.length && <WorkspaceState state="empty">{t("config.15")}</WorkspaceState>}
        </> : <><p>{t("config.16")}</p><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{JSON.stringify(selected.snapshot,null,2)}</pre></>}
      </> : <WorkspaceState state="empty">{t("config.17")}</WorkspaceState>}
      <div role="group" aria-label={t("config.18")} style={{display:"flex",gap:"var(--nx-gap)",flexWrap:"wrap"}}>
        <Button disabled>{t("config.19")}</Button><Button variant="secondary" disabled>{t("config.20")}</Button>
      </div>
      <p>{t("config.21")}</p>
    </div> }
  ]}/>;
}
