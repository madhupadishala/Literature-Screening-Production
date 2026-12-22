"use client";

import { useState } from "react";
import { WorkspaceState } from "../shell/Workspace";
import { Button } from "../primitives/Button";
import { Tag } from "./Controls";

export interface AssessmentRevision {
  readonly id: string;
  readonly revisionNumber: number;
  readonly timestamp: string;
  readonly actor: { readonly kind: "AI" | "human"; readonly id: string; readonly name: string; readonly version?: string };
  readonly fieldId: string;
  readonly fieldLabel: string;
  readonly previousValue: string | null;
  readonly newValue: string | null;
  readonly reason: string | null;
  readonly status: string;
}

export function RevisionHistory({ revisions }: { revisions?: readonly AssessmentRevision[] }) {
  const [filter, setFilter] = useState<"all" | "AI" | "human">("all");
  const visible = (revisions ?? []).filter(r => filter === "all" || r.actor.kind === filter)
    .slice().sort((a,b) => a.revisionNumber - b.revisionNumber || a.timestamp.localeCompare(b.timestamp) || a.id.localeCompare(b.id));
  return <div style={{padding:"var(--nx-inset)",minWidth:0,overflowWrap:"anywhere"}}>
    <div role="group" aria-label="Filter assessment revisions" style={{display:"flex",flexWrap:"wrap",gap:"var(--nx-gap)"}}>
      {(["all","AI","human"] as const).map(kind => <Button key={kind} variant={filter === kind ? "primary" : "secondary"}
        aria-pressed={filter === kind} onClick={() => setFilter(kind)}>{kind === "all" ? "All revisions" : kind === "AI" ? "AI" : "Human"}</Button>)}
    </div>
    {revisions === undefined ? <WorkspaceState state="empty">Authorized assessment revision history is unavailable.</WorkspaceState> :
      visible.length === 0 ? <WorkspaceState state="empty">{revisions.length === 0 ? "No committed revisions recorded." : "No revisions match this filter."}</WorkspaceState> :
      <ol aria-label="Committed assessment revisions, oldest first" style={{listStyle:"none",margin:0,padding:0}}>
        {visible.map(revision => <li key={revision.id} style={{borderBottom:"var(--nx-rule)",paddingBlock:"var(--nx-inset)"}}>
          <div><strong>Revision {revision.revisionNumber}</strong> <Tag tone="neutral">{revision.actor.kind === "AI" ? "AI" : "Human"}</Tag><Tag tone="neutral">{revision.status}</Tag></div>
          <div>{revision.actor.name} · {revision.actor.id}{revision.actor.version ? " · " + revision.actor.version : ""}</div>
          <time dateTime={revision.timestamp}>{revision.timestamp}</time>
          <div><strong>{revision.fieldLabel}</strong></div>
          <dl style={{display:"grid",gridTemplateColumns:"minmax(0,1fr) minmax(0,1fr)",gap:"var(--nx-gap)",marginBlock:"var(--nx-gap)"}}>
            <div><dt>Previous value</dt><dd style={{margin:0,whiteSpace:"pre-wrap"}}>{revision.previousValue ?? "Not recorded"}</dd></div>
            <div><dt>New value</dt><dd style={{margin:0,whiteSpace:"pre-wrap"}}>{revision.newValue ?? "Not recorded"}</dd></div>
          </dl>
          <div><strong>Reason:</strong> {revision.reason ?? "Not recorded"}</div>
          <div>Revision ID: {revision.id}</div>
        </li>)}
      </ol>}
  </div>;
}
