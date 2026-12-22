"use client";

import { useState } from "react";
import { WorkspaceContainer, WorkspaceState } from "@/components/ui/shell/Workspace";
import { Button } from "@/components/ui/primitives/Button";
import { Notice } from "@/components/ui/feedback/Feedback";
import { Multiline, Tag } from "@/components/ui/operational/Controls";
import { RevisionHistory, type AssessmentRevision } from "@/components/ui/operational/RevisionHistory";

export type ScreeningRecord = {
  id: string;
  title: string;
  aiVersion: string;
  revisions?: readonly AssessmentRevision[];
  fields: readonly { id: string; label: string; ai: string | null; human: string | null; evidenceIds: readonly string[] }[];
  evidence: readonly { id: string; label: string; text: string; sourceUrl?: string }[];
};

export function Screening({ records }: { records?: readonly ScreeningRecord[] }) {
  const [selected, select] = useState<string>();
  const [evidenceId, showEvidence] = useState<string>();
  const [drafts, setDrafts] = useState<Record<string, Record<string, string>>>({});
  if (!records) return <WorkspaceState state="empty">Authorized screening worklist is unavailable. No assessments can be submitted.</WorkspaceState>;
  const record = records.find(r => r.id === selected) ?? records[0];
  if (!record) return <WorkspaceState state="empty">No articles awaiting screening review.</WorkspaceState>;
  const evidence = record.evidence.find(e => e.id === evidenceId);
  const draft = drafts[record.id] ?? {};
  return <WorkspaceContainer panels={[
    { name: "Screening worklist", initialWidth: "23%", content: <div>
      {records.map(r => <div key={r.id}><Button variant="ghost" aria-pressed={record.id === r.id}
        onClick={() => { select(r.id); showEvidence(undefined); }}>{r.title}</Button></div>)}
    </div> },
    { name: "Assessment comparison", initialWidth: "46.2%", content: <div>
      <h2>{record.title}</h2><Tag>AI version: {record.aiVersion}</Tag>
      <Notice>Human edits are local drafts only. Submission requires an authorized review service.</Notice>
      <table style={{width:"100%",tableLayout:"fixed",borderCollapse:"collapse"}}>
        <thead><tr><th scope="col">Assessment field</th><th scope="col">AI initial review</th><th scope="col">Human QC draft</th></tr></thead>
        <tbody>{record.fields.map(field => {
          const value = draft[field.id] ?? field.human ?? "";
          return <tr key={field.id}>
            <th scope="row" style={{textAlign:"left",verticalAlign:"top"}}>{field.label}
              {field.evidenceIds.map(id => {
                const item = record.evidence.find(e => e.id === id);
                return item ? <div key={id}><Button variant="ghost" onClick={() => showEvidence(id)}>{item.label}</Button></div> : <div key={id}>Evidence unavailable</div>;
              })}
            </th>
            <td style={{verticalAlign:"top",overflowWrap:"anywhere"}}>{field.ai ?? "Not assessed"}</td>
            <td style={{verticalAlign:"top"}}><Multiline label={field.label + " — human draft"} value={value}
              onChange={e => { const next = e.target.value; setDrafts(previous => ({...previous,[record.id]:{...previous[record.id],[field.id]:next}})); }}/>
              {value !== (field.human ?? "") && <Tag tone="warning">Unsaved draft</Tag>}
            </td>
          </tr>;
        })}</tbody>
      </table>
      <Button disabled>Submit QC</Button>
    </div> },
    { name: "Linked source evidence", content: evidence ? <div>
      <h3>{evidence.label}</h3><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{evidence.text}</p>
      {evidence.sourceUrl?.startsWith("https://") && <a href={evidence.sourceUrl} target="_blank" rel="noreferrer">Open source ↗</a>}
    </div> : <WorkspaceState state="empty">Select an evidence reference from the assessment comparison.</WorkspaceState> },
    { name: "Assessment revision history", collapsed: true, initialWidth: "30.8%", content: <RevisionHistory key={record.id} revisions={record.revisions}/> }
  ]}/>;
}
