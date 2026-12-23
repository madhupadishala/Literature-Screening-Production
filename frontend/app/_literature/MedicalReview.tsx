"use client";

import { useEffect, useState } from "react";
import styles from "./review-layout.module.css";
import { useTranslation } from "@/lib/i18n";
import { WorkspaceContainer, WorkspaceState } from "@/components/ui/shell/Workspace";
import { Button } from "@/components/ui/primitives/Button";
import { Notice } from "@/components/ui/feedback/Feedback";
import { Multiline, Tag } from "@/components/ui/operational/Controls";
import { RevisionHistory, type AssessmentRevision } from "@/components/ui/operational/RevisionHistory";

export interface MedicalReviewRecord {
  readonly id: string;
  readonly version: number;
  readonly articleId: string;
  readonly caseId?: string;
  readonly title: string;
  readonly aiVersion: string;
  readonly qcVersion?: number;
  readonly reviewStatus?: string;
  readonly workflowState?: string;
  readonly aiSummary: string | null;
  readonly reviewer?: { readonly id: string; readonly name: string };
  readonly fields: readonly {
    readonly id: string; readonly label: string;
    readonly category: "safety" | "causality" | "other";
    readonly ai: string | null; readonly qc: string | null; readonly medical: string | null;
    readonly evidenceIds: readonly string[];
  }[];
  readonly decisionOptions?: readonly { readonly id: string; readonly label: string }[];
  readonly decisionDraft?: { readonly decisionId: string; readonly reason: string };
  readonly evidence: readonly { readonly id: string; readonly label: string; readonly text: string; readonly sourceUrl?: string }[];
  readonly revisions?: readonly AssessmentRevision[];
}

type Draft = { fields: Record<string,string>; decisionId: string; reason: string };
export function MedicalReview({ records: supplied }: { records?: readonly MedicalReviewRecord[] }) {
  const { t } = useTranslation();
  const [selected, select] = useState<string>();
  const [evidenceId, showEvidence] = useState<string>();
  const [drafts, setDrafts] = useState<Record<string,Draft>>({});
  const [loaded,setLoaded]=useState<readonly MedicalReviewRecord[]>();
  const [failed,setFailed]=useState(false);
  const [retry,setRetry]=useState(0);
  function reload(){setLoaded(undefined);setFailed(false);setRetry(n=>n+1);}
  useEffect(()=>{
    if(supplied)return;
    const controller=new AbortController();
    async function load(){
      const all=new Map<string,MedicalReviewRecord>();
      let offset:number|null=0;
      while(offset!==null){
        const response: Response=await fetch("/api/literature/review?view=comparison&limit=100&offset="+offset,{credentials:"same-origin",cache:"no-store",signal:controller.signal});
        if(!response.ok)throw new Error("Medical review retrieval failed");
        const body=await response.json();
        if(body.success!==true||!Array.isArray(body.data?.records))throw new Error("Invalid review response");
        for(const row of body.data.records){
          if(typeof row.id!=="string"||typeof row.title!=="string"||!Array.isArray(row.fields)||!Array.isArray(row.evidence))throw new Error("Invalid review record");
          all.set(row.id,row);
        }
        const next: number | null=body.data.next;
        if(next!==null&&(!Number.isSafeInteger(next)||next<=offset))throw new Error("Invalid pagination");
        offset=next;
      }
      if(!controller.signal.aborted)setLoaded([...all.values()]);
    }
    load().catch(()=>{if(!controller.signal.aborted)setFailed(true);});
    return ()=>controller.abort();
  },[supplied,retry]);
  const records=supplied??loaded;
  if(!records)return <div role={failed?"alert":"status"}>{t(failed?"medical.error":"medical.loading")} {failed&&<Button onClick={reload}>{t("medical.retry")}</Button>}</div>;
  const record = records.find(r => r.id === selected) ?? records[0];
  if (!record) return <WorkspaceState state="empty">{t("medical.empty")}</WorkspaceState>;
  const draftKey = JSON.stringify([record.id,record.version]);
  const initial: Draft = {fields:{},decisionId:record.decisionDraft?.decisionId ?? "",reason:record.decisionDraft?.reason ?? ""};
  const draft = drafts[draftKey] ?? initial;
  const evidence = record.evidence.find(e => e.id === evidenceId);
  function update(change: (current: Draft) => Draft) {
    setDrafts(previous => ({...previous,[draftKey]:change(previous[draftKey] ?? initial)}));
  }
  return <WorkspaceContainer panels={[
    { name:t("medical.queue"),initialWidth:"23%",content:<div className={styles.queue}>
      {records.map(r => <div key={r.id}><Button variant="ghost" title={r.title} aria-pressed={record.id === r.id}
        onClick={() => {select(r.id);showEvidence(undefined);}}>{r.title}</Button></div>)}
    </div> },
    { name:t("medical.review"),initialWidth:"46.2%",content:<div className={styles.assessment}>
      <h2>{record.title}</h2>
      <div>{t("medical.versions",{qc:record.qcVersion??"—",medical:record.version,status:record.reviewStatus??"—",workflow:record.workflowState??"—"})}</div>
      {record.evidence.map(item=><Button key={item.id} variant="ghost" onClick={()=>showEvidence(item.id)}>{item.label}</Button>)}
      <div>{t("medical.article",{id:record.articleId})}</div>
      {record.caseId && <div>{t("medical.case",{id:record.caseId})}</div>}
      <Tag>{t("screening.5",{version:record.aiVersion})}</Tag>
      <h3>{t("medical.ai")}</h3><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{record.aiSummary ?? t("screening.11")}</p>
      <Notice>{t("medical.notice")}</Notice>
      <div style={{overflowX:"auto"}}><table style={{width:"100%",tableLayout:"fixed",borderCollapse:"collapse"}}>
        <thead><tr>{(["medical.field","screening.8","medical.qc","medical.draft"] as const).map(key => <th key={key} scope="col">{t(key)}</th>)}</tr></thead>
        <tbody>{record.fields.map(field => <tr key={field.id} style={{borderTop:"var(--nx-rule)",verticalAlign:"top",overflowWrap:"anywhere"}}>
          <th scope="row" style={{textAlign:"left"}}>{field.label}<div>{t(field.category === "safety" ? "medical.safety" : field.category === "causality" ? "medical.causality" : "medical.other")}</div>
            {field.evidenceIds.map(id => {
              const item = record.evidence.find(e => e.id === id);
              return item ? <div key={id}><Button variant="ghost" onClick={() => showEvidence(id)}>{item.label}</Button></div> : <div key={id}>{t("screening.10")}</div>;
            })}
          </th>
          <td style={{whiteSpace:"pre-wrap"}}>{field.ai ?? t("screening.11")}</td>
          <td style={{whiteSpace:"pre-wrap"}}>{field.qc ?? t("screening.11")}</td>
          <td><Multiline disabled={!supplied} label={t("screening.12",{field:field.label})} value={draft.fields[field.id] ?? field.medical ?? ""}
            onChange={e => {const value=e.target.value;update(current => ({...current,fields:{...current.fields,[field.id]:value}}));}}/>
            {draft.fields[field.id] !== undefined && draft.fields[field.id] !== (field.medical ?? "") && <Tag tone="warning">{t("screening.13")}</Tag>}
          </td>
        </tr>)}</tbody>
      </table></div>
      <h3>{t("medical.decision")}</h3>
      <p>{t("medical.reviewer")}: {record.reviewer?.name ?? t("dashboard.19")}</p>
      <label>{t("medical.decision")} <select value={draft.decisionId} disabled={!supplied||!record.decisionOptions?.length}
        onChange={e => {const decisionId=e.target.value;update(current => ({...current,decisionId}));}}>
        <option value="">{t("medical.choose")}</option>
        {record.decisionOptions?.map(option => <option key={option.id} value={option.id}>{option.label}</option>)}
      </select></label>
      {!record.decisionOptions?.length && <p>{t("medical.noOptions")}</p>}
      <Multiline disabled={!supplied} label={t("medical.reason")} value={draft.reason} onChange={e => {const reason=e.target.value;update(current => ({...current,reason}));}}/>
      <Button disabled>{t("medical.signoff")}</Button><p>{t("medical.signoffUnavailable")}</p>
    </div> },
    { name:t("screening.15"),content:evidence ? <div style={{padding:"var(--nx-inset)"}}>
      <h3>{evidence.label}</h3><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{evidence.text}</p>
      {evidence.sourceUrl?.startsWith("https://") && <a href={evidence.sourceUrl} target="_blank" rel="noreferrer">{t("screening.16")}</a>}
    </div> : <WorkspaceState state="empty">{t("screening.17")}</WorkspaceState> },
    { name:t("screening.18"),collapsed:true,initialWidth:"25%",content:<RevisionHistory key={draftKey} revisions={record.revisions}/> }
  ]}/>;
}
