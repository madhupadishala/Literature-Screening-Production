"use client";

import { useState } from "react";
import { useTranslation } from "@/lib/i18n";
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

export function RevisionHistory({ revisions, loading, failed, onRetry }: { revisions?: readonly AssessmentRevision[]; loading?:boolean; failed?:boolean; onRetry?:()=>void }) {
  const { t } = useTranslation();
  const [filter, setFilter] = useState<"all" | "AI" | "human">("all");
  const visible = (revisions ?? []).filter(r => filter === "all" || r.actor.kind === filter)
    .slice().sort((a,b) => a.revisionNumber - b.revisionNumber || a.timestamp.localeCompare(b.timestamp) || a.id.localeCompare(b.id));
  if(loading)return <div role="status">{t("screening.historyLoading")}</div>;
  if(failed)return <div role="alert">{t("screening.historyError")} {onRetry&&<Button onClick={onRetry}>{t("screening.retry")}</Button>}</div>;
  return <div style={{padding:"var(--nx-inset)",minWidth:0,overflowWrap:"anywhere"}}>
    <div role="group" aria-label={t("revision.1")} style={{display:"flex",flexWrap:"wrap",gap:"var(--nx-gap)"}}>
      {(["all","AI","human"] as const).map(kind => <Button key={kind} variant={filter === kind ? "primary" : "secondary"}
        aria-pressed={filter === kind} onClick={() => setFilter(kind)}>{kind === "all" ? t("revision.2") : kind === "AI" ? t("revision.3") : t("revision.4")}</Button>)}
    </div>
    {revisions === undefined ? <WorkspaceState state="empty">{t("revision.5")}</WorkspaceState> :
      visible.length === 0 ? <WorkspaceState state="empty">{revisions.length === 0 ? t("revision.6") : t("revision.7")}</WorkspaceState> :
      <ol aria-label={t("revision.8")} style={{listStyle:"none",margin:0,padding:0}}>
        {visible.map(revision => <li key={revision.id} style={{borderBottom:"var(--nx-rule)",paddingBlock:"var(--nx-inset)"}}>
          <div><strong>{t("revision.9",{number:revision.revisionNumber})}</strong> <Tag tone="neutral">{revision.actor.kind === "AI" ? t("revision.3") : t("revision.4")}</Tag><Tag tone="neutral">{revision.status}</Tag></div>
          <div>{revision.actor.name} · {revision.actor.id}{revision.actor.version ? " · " + revision.actor.version : ""}</div>
          <time dateTime={revision.timestamp}>{revision.timestamp}</time>
          <div><strong>{revision.fieldLabel}</strong></div>
          <dl style={{display:"grid",gridTemplateColumns:"minmax(0,1fr) minmax(0,1fr)",gap:"var(--nx-gap)",marginBlock:"var(--nx-gap)"}}>
            <div><dt>{t("revision.10")}</dt><dd style={{margin:0,whiteSpace:"pre-wrap"}}>{revision.previousValue ?? t("revision.11")}</dd></div>
            <div><dt>{t("revision.12")}</dt><dd style={{margin:0,whiteSpace:"pre-wrap"}}>{revision.newValue ?? t("revision.11")}</dd></div>
          </dl>
          <div><strong>{t("revision.13")}</strong> {revision.reason ?? t("revision.11")}</div>
          <div>{t("revision.14",{id:revision.id})}</div>
        </li>)}
      </ol>}
  </div>;
}
