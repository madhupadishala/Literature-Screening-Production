"use client";

import { useEffect, useState } from "react";

import { useTranslation } from "@/lib/i18n";
import { WorkspaceContainer, WorkspaceState } from "@/components/ui/shell/Workspace";
import { Button } from "@/components/ui/primitives/Button";
import { Notice } from "@/components/ui/feedback/Feedback";
import { Multiline, Tag, Select } from "@/components/ui/operational/Controls";
import { Grid, type Column } from "@/components/ui/operational/Grid";
import { AssessmentProgress, AssessmentActions, AssessmentFieldLink, EvidenceRationale, EvidenceText } from "@/components/ui/operational/AssessmentIntelligence";
import { SectionRibbon } from "@/components/ui/operational/SectionRibbon";
import { AssessmentTable } from "@/components/ui/operational/AssessmentTable";
import { OperationalHeading, OperationalMeta } from "@/components/ui/operational/OperationalTypography";
import { FieldToolbar } from "@/components/ui/operational/FieldLayout";
import shared from "@/components/ui/operational/operations.module.css";
import { RevisionHistory, type AssessmentRevision } from "@/components/ui/operational/RevisionHistory";

export type ScreeningRecord = {
  id: string;
  title: string;
  aiVersion: string;
  screeningResultId?: string;
  reviewVersion?: number;
  reviewStatus?: string;
  workflowState?: string;
  revisions?: readonly AssessmentRevision[];
  fields: readonly { id: string; label: string; ai: string | null; human: string | null; evidenceIds: readonly string[]; rationale?: string | null; verified?: boolean }[];
  evidence: readonly { id: string; label: string; text: string; sourceUrl?: string }[];
};

export function Screening({ records: supplied }: { records?: readonly ScreeningRecord[] }) {
  const { t } = useTranslation();
  const [selected, select] = useState<string>();
  const [sort,setSort]=useState({key:"title",desc:false});
  const [briefOpen,setBriefOpen]=useState(false);
  const [selectedField,setSelectedField]=useState<string>();
  const [savedDrafts,setSavedDrafts]=useState<Record<string,string>>({});
  const [evidenceId, showEvidence] = useState<string>();
  const [drafts, setDrafts] = useState<Record<string, Record<string, string>>>({});
  const [loaded,setLoaded]=useState<readonly ScreeningRecord[]>();
  const [failed,setFailed]=useState(false);
  const [retry,setRetry]=useState(0);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState<"screening.conflict"|"screening.lease"|"screening.validation"|"screening.saveError"|"screening.saved">();
  const [history,setHistory]=useState<{id:string;revisions?:AssessmentRevision[];failed?:boolean}>();
  const [historyRetry,setHistoryRetry]=useState(0);
  function reload(){setLoaded(undefined);setFailed(false);setHistory(undefined);setRetry(n=>n+1);}
  useEffect(()=>{
    if(supplied)return;
    const controller=new AbortController();
    async function load(){
      const all=new Map<string,ScreeningRecord>();
      let offset:number|null=0;
      while(offset!==null){
        const response: Response=await fetch("/api/literature/screening?view=comparison&limit=250&offset="+offset,{credentials:"same-origin",cache:"no-store",signal:controller.signal});
        if(!response.ok)throw new Error("Screening retrieval failed");
        const body=await response.json();
        if(body.success!==true||!Array.isArray(body.data?.records))throw new Error("Invalid screening response");
        for(const row of body.data.records){
          if(typeof row.id!=="string"||typeof row.title!=="string"||!Array.isArray(row.fields)||!Array.isArray(row.evidence))throw new Error("Invalid screening record");
          all.set(row.id,row);
        }
        const next: number | null=body.data.next;
        if(next!==null&&(!Number.isSafeInteger(next)||next<=offset))throw new Error("Invalid pagination");
        offset=next;
      }
      if(!controller.signal.aborted)setLoaded([...all.values()]);
    }
    load().catch(()=>{if(!controller.signal.aborted)setFailed(true)});
    return ()=>controller.abort();
  },[supplied,retry]);
  const records=supplied??loaded;
  const active=records?.find(r=>r.id===selected)??records?.[0];
  const activeId=active?.id;
  useEffect(()=>{
    if(!activeId||supplied)return;
    const controller=new AbortController();
    fetch("/api/literature/screening?view=revisions&packageId="+encodeURIComponent(activeId),{signal:controller.signal,cache:"no-store",credentials:"same-origin"})
      .then(async response=>{const body=await response.json();if(!response.ok||body.success!==true||!Array.isArray(body.data?.revisions))throw new Error("History unavailable");if(!controller.signal.aborted)setHistory({id:activeId,revisions:body.data.revisions});})
      .catch(()=>{if(!controller.signal.aborted)setHistory({id:activeId,failed:true});});
    return ()=>controller.abort();
  },[activeId,retry,historyRetry,supplied]);
  if(!records&&failed)return <Notice>{t("screening.error")} <Button onClick={reload}>{t("screening.retry")}</Button></Notice>;
  if(!records)return <div role="status">{t("screening.loading")}</div>;
  const record = records.find(r => r.id === selected) ?? records[0];
  if (!record) return <WorkspaceState state="empty">{t("screening.2")}</WorkspaceState>;
  const evidence = record.evidence.find(e => e.id === evidenceId);
  const draftKey=JSON.stringify([record.id,record.screeningResultId,record.reviewVersion]);
  const draft = drafts[draftKey] ?? {};
  const focusedField=record.fields.find(f=>f.id===selectedField);
  const corrected=record.fields.filter(f=>Object.hasOwn(draft,f.id)&&draft[f.id]!== (f.human??"")).length;
  const reviewed=record.fields.filter(f=>f.verified===true&&!Object.hasOwn(draft,f.id)).length;
  const draftSnapshot=JSON.stringify(draft);
  const editable=!!supplied||!!record.screeningResultId&&Number.isSafeInteger(record.reviewVersion)&&record.workflowState==="SCREENING_REVIEW";
  const decision=draft.decision??record.fields.find(f=>f.id==="decision")?.human??"";
  const comments=draft["review-note"]??record.fields.find(f=>f.id==="review-note")?.human??"";
  function change(field:string,value:string){setDrafts(previous=>({...previous,[draftKey]:{...previous[draftKey],[field]:value}}));setMessage(undefined);}
  async function submit(){
    if(busy||!editable||supplied)return;
    if(!["INCLUDE","EXCLUDE","REVIEW"].includes(decision)||comments.trim().length<3){setMessage("screening.validation");return;}
    setBusy(true);setMessage(undefined);
    const lockUrl="/api/v1/screening/records/"+encodeURIComponent(record.id)+"/lock";
    let proof:{lock_token:string;fencing_token:string}|undefined;
    try{
      const lock=await fetch(lockUrl,{method:"POST",credentials:"same-origin"});
      if(!lock.ok){setMessage(lock.status===423?"screening.lease":lock.status===409?"screening.conflict":"screening.saveError");return;}
      const body=await lock.json();
      if(body.success!==true||typeof body.data?.lock_token!=="string"||typeof body.data?.fencing_token!=="string")throw new Error("Invalid lease");
      proof={lock_token:body.data.lock_token,fencing_token:body.data.fencing_token};
      const response=await fetch("/api/literature/screening",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"review",input:{packageId:record.id,screeningResultId:record.screeningResultId,expectedVersion:record.reviewVersion,finalDecision:decision,status:decision==="INCLUDE"?"approved":decision==="EXCLUDE"?"excluded":"flagged",comments:comments.trim(),...proof}})});
      const result=await response.json();
      if(!response.ok||result.success!==true){setMessage(response.status===409?"screening.conflict":response.status===423?"screening.lease":response.status===400?"screening.validation":"screening.saveError");return;}
      setDrafts(previous=>{const next={...previous};delete next[draftKey];return next;});
      setMessage("screening.saved");reload();
    }catch{setMessage("screening.saveError");}
    finally{
      if(proof)await fetch(lockUrl,{method:"DELETE",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify(proof)}).catch(()=>undefined);
      setBusy(false);
    }
  }
  function selectRecord(id:string){
    if(busy)return;
    select(id);if(id!==record.id)setHistory(undefined);showEvidence(undefined);setSelectedField(undefined);setMessage(undefined);
  }
  const columns:Column<ScreeningRecord>[]=[
    {key:"id",label:"Record ID",width:110,pin:true,sortable:true,text:r=>r.id},
    {key:"title",label:"Article title",width:300,sortable:true,text:r=>r.title},
    {key:"status",label:"QC status",width:120,sortable:true,text:r=>r.reviewStatus??"—"},
    {key:"decision",label:"AI decision",width:120,sortable:true,text:r=>r.fields.find(f=>f.id==="decision")?.ai??"—"},
    {key:"version",label:"AI version",width:120,sortable:true,text:r=>r.aiVersion}
  ];
  const sortColumn=columns.find(c=>c.key===sort.key)??columns[1];
  const ordered=[...records].sort((a,b)=>(sort.desc?-1:1)*sortColumn.text(a).localeCompare(sortColumn.text(b),undefined,{numeric:true})||a.id.localeCompare(b.id));
  return <WorkspaceContainer panels={[
    { name: t("screening.3"), initialWidth: "23%", content: <Grid label={t("screening.3")} rows={ordered} columns={columns}
      activeRowId={record.id} rowSelectionDisabled={busy} onRowSelect={r=>selectRecord(r.id)}
      sort={{...sort,change:key=>setSort(old=>({key,desc:old.key===key&&!old.desc}))}}
      commands={r=>[{label:t("screening.4"),run:()=>selectRecord(r.id),reason:busy?t("screening.saving"):undefined},...r.evidence.filter(e=>e.id==="abstract").map(e=>({label:e.label,reason:busy?t("screening.saving"):undefined,run:()=>{selectRecord(r.id);showEvidence(e.id);}}))]}/> },
    { name: t("screening.4"), initialWidth: "46.2%", content: <>
      <div className={shared.intelligenceWorkspace}>
      <div className={shared.intelligenceContent}>
      <div className={shared.body}>
      <OperationalHeading>{record.title}</OperationalHeading>
      <FieldToolbar>{record.evidence.filter(e=>e.id==="abstract").map(e=><Button key={e.id} variant="ghost" onClick={()=>showEvidence(e.id)}>{e.label}</Button>)}<Tag>{t("screening.5",{version:record.aiVersion})}</Tag></FieldToolbar>
      <OperationalMeta>{supplied?"Synthetic preview · Local draft only · No backend writes":t("screening.editScope")}</OperationalMeta>
      <AssessmentProgress total={record.fields.length} reviewed={reviewed} corrected={corrected}/>
      <SectionRibbon number="2.1" title="AI briefing" open={briefOpen} toggle={()=>setBriefOpen(v=>!v)}/>
      {briefOpen&&<OperationalMeta>{record.fields.find(f=>f.id==="decision")?.rationale??"No AI briefing supplied. Review the original assessment and linked source."}</OperationalMeta>}
      <OperationalMeta>{t("screening.reviewState",{status:record.reviewStatus??"—",version:record.reviewVersion??"—"})}</OperationalMeta>
      <AssessmentTable label={t("screening.4")} fieldLabel={t("screening.7")} columns={[{id:"ai",label:t("screening.8")},{id:"human",label:t("screening.9")}]} rows={record.fields.map(field=>{
        const value=draft[field.id]??field.human??"";
        const canEdit=editable&&(field.id==="decision"||field.id==="review-note");
        return {id:field.id,label:<><AssessmentFieldLink label={field.label} active={selectedField===field.id} onSelect={()=>{setSelectedField(field.id);showEvidence(field.evidenceIds.find(id=>record.evidence.some(e=>e.id===id)));}}/>{field.evidenceIds.map(id=>{
          const item=record.evidence.find(e=>e.id===id);
          return item?<div key={id}><Button variant="ghost" onClick={()=>{setSelectedField(field.id);showEvidence(id);}}>{item.label}</Button></div>:<div key={id}>{t("screening.10")}</div>;
        })}</>,cells:[{content:field.ai??t("screening.11")},{editable:canEdit,content:<div>
          {field.id==="decision"&&editable?<Select label={field.label} disabled={busy} value={decision} options={[{value:"",label:t("screening.choose")},"INCLUDE","EXCLUDE","REVIEW"]} onChange={e=>change("decision",e.target.value)}/>:field.id==="review-note"&&editable?<Multiline label={t("screening.12",{field:field.label})} disabled={busy} value={comments} onChange={e=>change(field.id,e.target.value)}/>:field.human??t("screening.11")}
          {value!==(field.human??"")&&<Tag tone="warning">{t("screening.13")}</Tag>}
        </div>} ]};
      })}/>
      {message&&<div role="status"><Notice>{t(message)}</Notice></div>}
      </div></div>
      <AssessmentActions status={`${record.fields.length-reviewed} pending · ${savedDrafts[draftKey]===draftSnapshot?"Session draft saved":corrected?"Unsaved draft":"Draft"}`}>
      <Button variant="secondary" disabled={busy||!editable} onClick={()=>setSavedDrafts(old=>({...old,[draftKey]:draftSnapshot}))}>Save session draft</Button>
      <Button disabled={!!supplied||!editable||busy||message==="screening.conflict"} onClick={submit}>{t(busy?"screening.saving":"screening.14")}</Button>
      <Button disabled={busy||!!supplied} onClick={()=>{setMessage(undefined);reload();}}>{t("screening.reload")}</Button>
      </AssessmentActions>
      </div>
    </> },
    { name: t("screening.15"), content: <>
      {focusedField&&<EvidenceRationale field={focusedField.label} decision={focusedField.ai} rationale={focusedField.rationale}/>}
      {evidence?<div className={shared.body}>
      <OperationalHeading level={3}>{evidence.label}</OperationalHeading><EvidenceText text={evidence.text}/>
      {evidence.sourceUrl?.startsWith("https://")&&<a href={evidence.sourceUrl} target="_blank" rel="noreferrer">{t("screening.16")}</a>}
      </div>:<WorkspaceState state="empty">{t("screening.17")}</WorkspaceState>}
    </> },
    { name: t("screening.18"), collapsed: true, initialWidth: "25%", content: <RevisionHistory key={record.id} revisions={supplied?record.revisions:history?.id===record.id?history.revisions:undefined} loading={!supplied&&(history?.id!==record.id||(!history.revisions&&!history.failed))} failed={!supplied&&history?.id===record.id&&history.failed} onRetry={()=>{setHistory(undefined);setHistoryRetry(n=>n+1);}}/> }
  ]}/>;
}
