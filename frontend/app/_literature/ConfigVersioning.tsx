"use client";

import { useEffect, useState } from "react";
import { useTranslation } from "@/lib/i18n";
import { WorkspaceContainer, WorkspaceState } from "@/components/ui/shell/Workspace";
import { Button } from "@/components/ui/primitives/Button";
import s from "@/components/ui/operational/operations.module.css";
import { Tag } from "@/components/ui/operational/Controls";

type ConfigValue = null | boolean | number | string | readonly ConfigValue[] | { readonly [key: string]: ConfigValue };
export interface ConfigVersion {
  readonly id: string;
  readonly versionNumber: number;
  readonly category: string;
  readonly scope: string;
  readonly status: "draft" | "validated" | "approved" | "active" | "superseded" | "retired" | "rejected" | "archived";
  readonly author: string | null;
  readonly timestamp: string;
  readonly changeSummary: string | null;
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

function formatUtc(value:string){const date=new Date(value);return Number.isNaN(date.getTime())?value:date.toISOString().replace("T"," ").slice(0,16)+" UTC";}

export function ConfigVersioning({ versions: supplied }: { versions?: readonly ConfigVersion[] }) {
  const { t } = useTranslation();
  const [selectedId, select] = useState("");
  const [baselineId, baseline] = useState("");
  const [changesOnly, filter] = useState(true);
  const [loaded,setLoaded]=useState<readonly ConfigVersion[]>();
  const [failed,setFailed]=useState(false);
  const [retry,setRetry]=useState(0);
  function reload(){setLoaded(undefined);setFailed(false);setRetry(n=>n+1);}
  useEffect(()=>{
    if(supplied)return;
    const controller=new AbortController();
    fetch("/api/admin/configuration?view=workspace-history",{credentials:"same-origin",cache:"no-store",signal:controller.signal})
      .then(async response=>{
        const body=await response.json();
        if(!response.ok||body.success!==true||!Array.isArray(body.data?.versions)||body.data.metadataOnly!==true)throw new Error("Invalid history response");
        if(!controller.signal.aborted)setLoaded(body.data.versions);
      }).catch(()=>{if(!controller.signal.aborted)setFailed(true);});
    return ()=>controller.abort();
  },[supplied,retry]);
  const versions=supplied??loaded;
  if(!versions)return <div role={failed?"alert":"status"}>{t(failed?"config.error":"config.loading")} {failed&&<Button onClick={reload}>{t("config.retry")}</Button>}</div>;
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
  return <div className={s.adminReview} data-config-refinement><WorkspaceContainer panels={[
    { name: t("config.2"), initialWidth: "42%", content: <div style={{padding:"var(--nx-inset)"}}>
      {!supplied&&<p>{t("config.metadataOnly")}</p>}
      {!versions ? <WorkspaceState state="empty">{t("config.3")}</WorkspaceState> :
        !ordered.length ? <WorkspaceState state="empty">{t("config.4")}</WorkspaceState> :
        <table className={s.adminTable} aria-label={t("config.2")}><thead><tr><th scope="col">Version / category</th><th scope="col">Status</th><th scope="col">UTC</th></tr></thead><tbody>{ordered.map(v => <tr key={v.id} data-selected={selected?.id===v.id}><td>
          <Button variant="ghost" aria-pressed={selected?.id === v.id} onClick={() => {select(v.id);baseline("");}}>{t("config.5",{number:v.versionNumber,category:v.category})}</Button>
          <div>{v.scope} · {v.author??t("config.unknown")}</div></td><td><Tag tone={v.status === "active" ? "done" : "neutral"}>{v.status}</Tag></td><td><time dateTime={v.timestamp} title={v.timestamp}>{formatUtc(v.timestamp)}</time></td></tr>)}</tbody></table>}
    </div> },
    { name: t("config.6"), content: <div style={{padding:"var(--nx-inset)",minWidth:0,overflowWrap:"anywhere"}}>
      {selected ? <>
        <h2>{t("config.5",{number:selected.versionNumber,category:selected.category})}</h2>
        <Tag tone={selected.status === "active" ? "done" : "neutral"}>{selected.status}</Tag>
        <p>{selected.scope} · {selected.author??t("config.unknown")} · <time dateTime={selected.timestamp} title={selected.timestamp}>{formatUtc(selected.timestamp)}</time></p><p>{selected.changeSummary??t("config.unknown")}</p><p>{t("config.7",{id:selected.id})}</p>
        <label>{t("config.8")} <select value={previous?.id ?? ""} onChange={e => baseline(e.target.value)}>
          <option value="" disabled>{t("config.9")}</option>
          {peers.map(v => <option key={v.id} value={v.id}>{t("config.10",{number:v.versionNumber,status:v.status})}</option>)}
        </select></label>
        {previous ? <>
          <label><input type="checkbox" checked={changesOnly} onChange={e => filter(e.target.checked)}/> {t("config.11")}</label>
          <table className={s.adminTable}>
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
  ]}/></div>;
}
