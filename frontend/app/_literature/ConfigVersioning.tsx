"use client";

import { useState } from "react";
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
function display(value: ConfigValue | undefined) {
  return value === undefined ? "Not present" : JSON.stringify(value, null, 2);
}

export function ConfigVersioning({ versions }: { versions?: readonly ConfigVersion[] }) {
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
    { name: "Configuration versions", initialWidth: "35%", content: <div style={{padding:"var(--nx-inset)"}}>
      {!versions ? <WorkspaceState state="empty">Authorized configuration versions are unavailable.</WorkspaceState> :
        !ordered.length ? <WorkspaceState state="empty">No configuration versions recorded.</WorkspaceState> :
        ordered.map(v => <div key={v.id} style={{borderBottom:"var(--nx-rule)",paddingBlock:"var(--nx-gap)"}}>
          <Button variant="ghost" aria-pressed={selected?.id === v.id} onClick={() => {select(v.id);baseline("");}}>Version {v.versionNumber} · {v.category}</Button>
          <Tag tone={v.status === "active" ? "done" : "neutral"}>{v.status}</Tag>
          <div>{v.scope} · {v.author}</div><time dateTime={v.timestamp}>{v.timestamp}</time>
        </div>)}
    </div> },
    { name: "Version details and comparison", content: <div style={{padding:"var(--nx-inset)",minWidth:0,overflowWrap:"anywhere"}}>
      {selected ? <>
        <h2>Version {selected.versionNumber} · {selected.category}</h2>
        <Tag tone={selected.status === "active" ? "done" : "neutral"}>{selected.status}</Tag>
        <p>{selected.scope} · {selected.author} · {selected.timestamp}</p><p>{selected.changeSummary}</p><p>Version ID: {selected.id}</p>
        <label>Compare with <select value={previous?.id ?? ""} onChange={e => baseline(e.target.value)}>
          <option value="" disabled>Select a version in the same scope</option>
          {peers.map(v => <option key={v.id} value={v.id}>Version {v.versionNumber} · {v.status}</option>)}
        </select></label>
        {previous ? <>
          <label><input type="checkbox" checked={changesOnly} onChange={e => filter(e.target.checked)}/> Changed fields only</label>
          <table style={{width:"100%",tableLayout:"fixed",borderCollapse:"collapse",textAlign:"left"}}>
            <thead><tr><th scope="col">Field</th><th scope="col">Version {previous.versionNumber}</th><th scope="col">Version {selected.versionNumber}</th></tr></thead>
            <tbody>{rows.map(row => <tr key={row.key} style={{borderTop:"var(--nx-rule)",verticalAlign:"top"}}>
              <th scope="row">{row.key}{row.changed && <div><Tag tone="warning">Changed</Tag></div>}</th>
              <td style={{whiteSpace:"pre-wrap"}}>{display(row.before)}</td><td style={{whiteSpace:"pre-wrap"}}>{display(row.after)}</td>
            </tr>)}</tbody>
          </table>
          {!rows.length && <WorkspaceState state="empty">No matching differences.</WorkspaceState>}
        </> : <><p>No comparable version in this category and scope.</p><pre style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{JSON.stringify(selected.snapshot,null,2)}</pre></>}
      </> : <WorkspaceState state="empty">Select an authorized configuration version to inspect its snapshot.</WorkspaceState>}
      <div role="group" aria-label="Configuration change actions" style={{display:"flex",gap:"var(--nx-gap)",flexWrap:"wrap"}}>
        <Button disabled>Publish draft</Button><Button variant="secondary" disabled>Rollback to selected version</Button>
      </div>
      <p>Read-only. Publish and rollback require a server-authorized change service and recorded change reason.</p>
    </div> }
  ]}/>;
}
