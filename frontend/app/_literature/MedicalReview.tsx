"use client";

import { useEffect, useState } from "react";
import shared from "@/components/ui/operational/operations.module.css";
import { Grid, type Column } from "@/components/ui/operational/Grid";
import { AssessmentTable } from "@/components/ui/operational/AssessmentTable";
import { AssessmentProgress, AssessmentActions, AssessmentFieldLink, EvidenceIcon, EvidenceRationale, EvidenceText } from "@/components/ui/operational/AssessmentIntelligence";
import { OperationalHeading, OperationalMeta } from "@/components/ui/operational/OperationalTypography";
import { useTranslation } from "@/lib/i18n";
import { WorkspaceContainer, WorkspaceState } from "@/components/ui/shell/Workspace";
import { Button } from "@/components/ui/primitives/Button";
import { CompactText, CompactSelect, Tag } from "@/components/ui/operational/Controls";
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
    readonly evidenceIds: readonly string[]; readonly rationale?: string | null;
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
  const [sort,setSort]=useState({key:"title",desc:false});
  const [selectedField,setSelectedField]=useState<string>();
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
  const focused=record.fields.find(f=>f.id===selectedField);
  const passages=record.evidence.filter(e=>focused?.evidenceIds.includes(e.id)&&e.text.trim());
  const linked=record.fields.filter(f=>evidence&&f.evidenceIds.includes(evidence.id));
  const passageIndex=passages.findIndex(e=>e.id===evidenceId);
  function chooseField(field:MedicalReviewRecord["fields"][number],id?:string){setSelectedField(field.id);showEvidence(id??record.evidence.find(e=>field.evidenceIds.includes(e.id)&&e.text.trim())?.id);}
  function chooseRecord(id:string){select(id);setSelectedField(undefined);showEvidence(undefined);}
  const columns:Column<MedicalReviewRecord>[]=[
    {key:"id",label:"Record ID",width:110,pin:true,sortable:true,text:r=>r.id},
    {key:"title",label:"Article title",width:300,sortable:true,text:r=>r.title},
    {key:"status",label:"Review status",width:120,sortable:true,text:r=>r.reviewStatus??"—"},
    {key:"version",label:"Review version",width:120,sortable:true,text:r=>String(r.version)}
  ];
  const sortColumn=columns.find(c=>c.key===sort.key)??columns[1];
  const ordered=[...records].sort((a,b)=>(sort.desc?-1:1)*sortColumn.text(a).localeCompare(sortColumn.text(b),undefined,{numeric:true})||a.id.localeCompare(b.id));
  const corrected=record.fields.filter(f=>draft.fields[f.id]!==undefined&&draft.fields[f.id]!== (f.medical??"")).length;
  return <WorkspaceContainer panels={[
    {name:t("medical.queue"),initialWidth:"20%",content:<Grid label={t("medical.queue")} rows={ordered} columns={columns} activeRowId={record.id} onRowSelect={r=>chooseRecord(r.id)} sort={{...sort,change:key=>setSort(old=>({key,desc:old.key===key&&!old.desc}))}} commands={r=>[{label:t("medical.review"),run:()=>chooseRecord(r.id)},...r.evidence.map(e=>({label:e.label,run:()=>{chooseRecord(r.id);showEvidence(e.id);}}))]}/>},
    {name:t("medical.review"),initialWidth:"52%",content:<div className={shared.intelligenceWorkspace}>
      <div className={shared.qcArticleHeader}>
      <OperationalHeading>{record.title}</OperationalHeading>
      <div className={shared.qcArticleMeta}>{record.evidence.map(e=><EvidenceIcon key={e.id} label={e.label} onClick={()=>showEvidence(e.id)}/>)}<Tag>{t("screening.5",{version:record.aiVersion})}</Tag><OperationalMeta>{t("medical.versions",{qc:record.qcVersion??"—",medical:record.version,status:record.reviewStatus??"—",workflow:record.workflowState??"—"})}</OperationalMeta></div>
      <OperationalMeta>{t("medical.article",{id:record.articleId})}{record.caseId?" · "+t("medical.case",{id:record.caseId}):""}</OperationalMeta>
      <OperationalMeta>{supplied?"Synthetic preview · Local draft only · No backend writes":t("medical.notice")}</OperationalMeta>
      <AssessmentProgress total={record.fields.length} reviewed={0} corrected={corrected}/>
      <details><summary>{t("medical.ai")}</summary><OperationalMeta>{record.aiSummary??t("screening.11")}</OperationalMeta></details>
      </div>
      <div className={shared.intelligenceContent}>
      <AssessmentTable key={record.id} activeRowId={selectedField} collapsibleGroups label={t("medical.review")} fieldLabel={t("medical.field")} columns={[{id:"ai",label:t("screening.8")},{id:"qc",label:t("medical.qc")},{id:"medical",label:t("medical.draft")}]} rows={[
        ...record.fields.map(field=>({id:field.id,group:t(field.category==="safety"?"medical.safety":field.category==="causality"?"medical.causality":"medical.other"),highlighted:linked.some(f=>f.id===field.id),label:<span className={shared.qcFieldLabel}><AssessmentFieldLink label={field.label} active={selectedField===field.id} onSelect={()=>chooseField(field)}/>{field.evidenceIds.map(id=>{const item=record.evidence.find(e=>e.id===id);return item?<EvidenceIcon key={id} label={field.label+": "+item.label} onClick={()=>chooseField(field,id)}/>:null;})}</span>,cells:[{content:field.ai??t("screening.11")},{content:field.qc??t("screening.11")},{editable:!!supplied,content:<div className={shared.qcEditor}><CompactText rows={1} aria-label={t("screening.12",{field:field.label})} disabled={!supplied} value={draft.fields[field.id]??field.medical??""} onChange={e=>{const value=e.target.value;update(current=>({...current,fields:{...current.fields,[field.id]:value}}));}}/>{draft.fields[field.id]!==undefined&&draft.fields[field.id]!== (field.medical??"")&&<Tag tone="warning">{t("screening.13")}</Tag>}</div>}]})),
        {id:"mr-decision",group:t("medical.decision"),label:t("medical.decision"),cells:[{content:"—"},{content:"—"},{editable:!!supplied,content:<><CompactSelect aria-label={t("medical.decision")} items={record.decisionOptions?.map(o=>o.id)??[]} value={draft.decisionId} disabled={!supplied||!record.decisionOptions?.length} onChange={e=>{const decisionId=e.target.value;update(current=>({...current,decisionId}));}}/><OperationalMeta>{record.decisionOptions?.find(o=>o.id===draft.decisionId)?.label??t("medical.choose")}</OperationalMeta>{!record.decisionOptions?.length&&<OperationalMeta>{t("medical.noOptions")}</OperationalMeta>}</>}]},
        {id:"mr-reason",group:t("medical.decision"),label:t("medical.reason"),cells:[{content:"—"},{content:"—"},{editable:!!supplied,content:<CompactText rows={2} aria-label={t("medical.reason")} disabled={!supplied} value={draft.reason} onChange={e=>{const reason=e.target.value;update(current=>({...current,reason}));}}/>}]}
      ]}/>
      </div>
      <AssessmentActions status={<>{t("medical.reviewer")}: {record.reviewer?.name??t("dashboard.19")} · {t("medical.signoffUnavailable")}</>}><Button disabled>{t("medical.signoff")}</Button></AssessmentActions>
    </div>},
    {name:t("screening.15"),content:<div className={shared.reviewEvidencePane}>{evidence?<div className={shared.body}><OperationalHeading level={3}>{evidence.label}</OperationalHeading><EvidenceText text={evidence.text} quote={linked.length?evidence.text:undefined} active={linked.some(f=>f.id===selectedField)} onSelect={linked.length?()=>setSelectedField(linked[0].id):undefined}/>{linked.length>0&&<div className={shared.passageNav} aria-label="Linked assessment fields">{linked.map(f=><AssessmentFieldLink key={f.id} label={f.label} active={selectedField===f.id} onSelect={()=>chooseField(f,evidence.id)}/>)}</div>}{evidence.sourceUrl?.startsWith("https://")&&<a href={evidence.sourceUrl} target="_blank" rel="noreferrer">{t("screening.16")}</a>}</div>:<WorkspaceState state="empty">{t("screening.17")}</WorkspaceState>}{focused&&<EvidenceRationale field={focused.label} decision={focused.ai} rationale={focused.rationale}><div role="status">{passages.length?"Linked source excerpt "+(passageIndex+1)+" of "+passages.length:"No supporting passage supplied."}</div>{passages.length>1&&<div className={shared.passageNav}><Button variant="secondary" disabled={passageIndex<=0} onClick={()=>showEvidence(passages[passageIndex-1]?.id)}>Previous</Button><Button variant="secondary" disabled={passageIndex>=passages.length-1} onClick={()=>showEvidence(passages[passageIndex+1]?.id)}>Next</Button></div>}</EvidenceRationale>}
    <details className={shared.reviewHistory}><summary>{t("screening.18")}</summary><RevisionHistory key={draftKey} revisions={record.revisions?.map(r=>({...r,timestamp:formatUtc(r.timestamp)}))}/></details></div>}
  ]}/>;
}
function formatUtc(value:string){const date=new Date(value);return Number.isNaN(date.getTime())?value:date.toISOString().replace("T"," ").replace("Z"," UTC");}
