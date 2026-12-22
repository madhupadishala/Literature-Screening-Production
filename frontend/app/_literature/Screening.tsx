"use client";

import { useEffect, useState } from "react";
import { useTranslation } from "@/lib/i18n";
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

export function Screening({ records: supplied }: { records?: readonly ScreeningRecord[] }) {
  const { t } = useTranslation();
  const [selected, select] = useState<string>();
  const [evidenceId, showEvidence] = useState<string>();
  const [drafts, setDrafts] = useState<Record<string, Record<string, string>>>({});
  const [loaded,setLoaded]=useState<readonly ScreeningRecord[]>();
  const [failed,setFailed]=useState(false);
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    if(supplied)return;
    const controller=new AbortController();
    setLoaded(undefined);setFailed(false);
    async function load(){
      const all=new Map<string,ScreeningRecord>();
      let offset:number|null=0;
      while(offset!==null){
        const response=await fetch("/api/literature/screening?view=comparison&limit=250&offset="+offset,{credentials:"same-origin",cache:"no-store",signal:controller.signal});
        if(!response.ok)throw new Error("Screening retrieval failed");
        const body=await response.json();
        if(body.success!==true||!Array.isArray(body.data?.records))throw new Error("Invalid screening response");
        for(const row of body.data.records){
          if(typeof row.id!=="string"||typeof row.title!=="string"||!Array.isArray(row.fields)||!Array.isArray(row.evidence))throw new Error("Invalid screening record");
          all.set(row.id,row);
        }
        const next=body.data.next;
        if(next!==null&&(!Number.isSafeInteger(next)||next<=offset))throw new Error("Invalid pagination");
        offset=next;
      }
      if(!controller.signal.aborted)setLoaded([...all.values()]);
    }
    load().catch(()=>{if(!controller.signal.aborted)setFailed(true)});
    return ()=>controller.abort();
  },[supplied,retry]);
  const records=supplied??loaded;
  if(!records&&failed)return <Notice>{t("screening.error")} <Button onClick={()=>setRetry(n=>n+1)}>{t("screening.retry")}</Button></Notice>;
  if(!records)return <div role="status">{t("screening.loading")}</div>;
  const record = records.find(r => r.id === selected) ?? records[0];
  if (!record) return <WorkspaceState state="empty">{t("screening.2")}</WorkspaceState>;
  const evidence = record.evidence.find(e => e.id === evidenceId);
  const draft = drafts[record.id] ?? {};
  return <WorkspaceContainer panels={[
    { name: t("screening.3"), initialWidth: "23%", content: <div>
      {records.map(r => <div key={r.id}><Button variant="ghost" aria-pressed={record.id === r.id}
        onClick={() => { select(r.id); showEvidence(undefined); }}>{r.title}</Button></div>)}
    </div> },
    { name: t("screening.4"), initialWidth: "46.2%", content: <div>
      <h2>{record.title}</h2>
      {record.evidence.filter(e=>e.id==="abstract").map(e=><Button key={e.id} variant="ghost" onClick={()=>showEvidence(e.id)}>{e.label}</Button>)}<Tag>{t("screening.5",{version:record.aiVersion})}</Tag>
      <Notice>{t("screening.6")}</Notice>
      <table style={{width:"100%",tableLayout:"fixed",borderCollapse:"collapse"}}>
        <thead><tr><th scope="col">{t("screening.7")}</th><th scope="col">{t("screening.8")}</th><th scope="col">{t("screening.9")}</th></tr></thead>
        <tbody>{record.fields.map(field => {
          const value = draft[field.id] ?? field.human ?? "";
          return <tr key={field.id}>
            <th scope="row" style={{textAlign:"left",verticalAlign:"top"}}>{field.label}
              {field.evidenceIds.map(id => {
                const item = record.evidence.find(e => e.id === id);
                return item ? <div key={id}><Button variant="ghost" onClick={() => showEvidence(id)}>{item.label}</Button></div> : <div key={id}>{t("screening.10")}</div>;
              })}
            </th>
            <td style={{verticalAlign:"top",overflowWrap:"anywhere"}}>{field.ai ?? t("screening.11")}</td>
            <td style={{verticalAlign:"top"}}><Multiline label={t("screening.12",{field:field.label})} value={value}
              onChange={e => { const next = e.target.value; setDrafts(previous => ({...previous,[record.id]:{...previous[record.id],[field.id]:next}})); }}/>
              {value !== (field.human ?? "") && <Tag tone="warning">{t("screening.13")}</Tag>}
            </td>
          </tr>;
        })}</tbody>
      </table>
      <Button disabled>{t("screening.14")}</Button>
    </div> },
    { name: t("screening.15"), content: evidence ? <div>
      <h3>{evidence.label}</h3><p style={{whiteSpace:"pre-wrap",overflowWrap:"anywhere"}}>{evidence.text}</p>
      {evidence.sourceUrl?.startsWith("https://") && <a href={evidence.sourceUrl} target="_blank" rel="noreferrer">{t("screening.16")}</a>}
    </div> : <WorkspaceState state="empty">{t("screening.17")}</WorkspaceState> },
    { name: t("screening.18"), collapsed: true, initialWidth: "30.8%", content: <RevisionHistory key={record.id} revisions={record.revisions}/> }
  ]}/>;
}
