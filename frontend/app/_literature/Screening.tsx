"use client";

import { useEffect, useState } from "react";

import { useTranslation } from "@/lib/i18n";
import { WorkspaceContainer, WorkspaceState } from "@/components/ui/shell/Workspace";
import { Button } from "@/components/ui/primitives/Button";
import { Notice } from "@/components/ui/feedback/Feedback";
import { Tag, CompactInput, CompactSelect, CompactText, CompactDisclosure, CompactMultiSelect } from "@/components/ui/operational/Controls";
import { Grid, type Column } from "@/components/ui/operational/Grid";
import type { HumanAssessment, QCField } from "@/lib/literature/screening/screening-workflow-types";
import { LocalCopilot, type LocalProposal, VerificationControl, EvidenceIcon, AssessmentProgress, AssessmentActions, AssessmentFieldLink, EvidenceRationale, EvidenceText } from "@/components/ui/operational/AssessmentIntelligence";
import { SectionRibbon } from "@/components/ui/operational/SectionRibbon";
import { AssessmentTable } from "@/components/ui/operational/AssessmentTable";
import { OperationalHeading, OperationalMeta } from "@/components/ui/operational/OperationalTypography";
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
  humanAssessment?: HumanAssessment;
  revisions?: readonly AssessmentRevision[];
  fields: readonly { id: string; label: string; ai: string | null; human: string | null; evidenceIds: readonly string[]; rationale?: string | null; verified?: boolean; contradictoryEvidenceIds?: readonly string[] }[];
  evidence: readonly { id: string; label: string; text: string; sourceUrl?: string }[];
};

type FieldKey=Exclude<keyof HumanAssessment,"schemaVersion">;
const definitions:readonly {key:FieldKey;label:string;group:string;source:string;options?:readonly string[];multiple?:boolean;structured?:boolean}[]=[
 {key:"articleType",label:"Article type",group:"Article-level assessment",source:"publication",options:["CASE_REPORT","CASE_SERIES","CLINICAL_TRIAL","OBSERVATIONAL_STUDY","REVIEW_ARTICLE","OTHER","UNRESOLVED"]},
 {key:"suspectProducts",label:"Suspect products",group:"Article-level assessment",source:"product",multiple:true},
 {key:"safetyInformation",label:"Safety information",group:"Article-level assessment",source:"event"},
 {key:"countriesOfIncidence",label:"Country of incidence",group:"Article-level assessment",source:"country",multiple:true},
 {key:"inclusionCriteria",label:"Inclusion criteria",group:"Article-level assessment",source:"inclusion",multiple:true},
 {key:"exclusionReason",label:"Exclusion reason",group:"Article-level assessment",source:"exclusion",options:["NO_ADVERSE_EVENT","NON_MEDICAL","DUPLICATE","INSUFFICIENT_INFORMATION","OTHER","NOT_APPLICABLE"]},
 {key:"specialSituations",label:"Special situations",group:"Article-level assessment",source:"special",multiple:true},
 {key:"aggregateInclusion",label:"Aggregate inclusion",group:"Article-level assessment",source:"aggregate",options:["INCLUDE","EXCLUDE","UNRESOLVED"]},
 {key:"fullTextRequired",label:"Full text required",group:"Article-level assessment",source:"full",options:["YES","NO","UNRESOLVED"]},
 {key:"patients",label:"Patients",group:"Patient-level assessment",source:"patient",structured:true},
 {key:"causality",label:"Causality",group:"Patient-level assessment",source:"causality",structured:true},
 {key:"icsrValidity",label:"ICSR validity",group:"Patient-level assessment",source:"validity",structured:true},
 {key:"screeningDecision",label:"Screening decision",group:"Final disposition",source:"decision",options:["INCLUDE","EXCLUDE","REVIEW"]},
 {key:"qcRationale",label:"QC rationale",group:"Final disposition",source:"review-note"}
];
const impactMap:Partial<Record<FieldKey,readonly FieldKey[]>>={suspectProducts:["causality","icsrValidity","screeningDecision"],safetyInformation:["causality","icsrValidity","screeningDecision"],patients:["causality","icsrValidity"],causality:["icsrValidity"],inclusionCriteria:["screeningDecision"],exclusionReason:["screeningDecision"]};
function initialAssessment(record:ScreeningRecord):HumanAssessment{
 if(record.humanAssessment?.schemaVersion===1)return record.humanAssessment;
 const result={schemaVersion:1} as HumanAssessment;
 for(const d of definitions){
 const field=record.fields.find(f=>f.id===d.source||f.id===d.key);
 const raw=field?.human??null;
 Object.assign(result,{[d.key]:{value:d.structured?null:d.multiple?(raw?[raw]:null):raw,verified:false,correctionReason:null}});
 }
 return result;
}
function displayValue(value:unknown):string|null{return value==null?null:typeof value==="string"?value:JSON.stringify(value);}
function formatUtc(value:string){const date=new Date(value);return Number.isNaN(date.getTime())?value:date.toISOString().replace("T"," ").replace("Z"," UTC");}
function revisionDisplay(r:AssessmentRevision){return {...r,timestamp:formatUtc(r.timestamp),previousValue:displayValue(r.previousValue),newValue:displayValue(r.newValue)};}

export function Screening({ records: supplied }: { records?: readonly ScreeningRecord[] }) {
  const { t } = useTranslation();
  const [selected, select] = useState<string>();
  const [sort,setSort]=useState({key:"title",desc:false});
  const [briefOpen,setBriefOpen]=useState(false);
  const [selectedField,setSelectedField]=useState<string>();
  const [savedDrafts,setSavedDrafts]=useState<Record<string,string>>({});
  const [evidenceId, showEvidence] = useState<string>();
  const [drafts, setDrafts] = useState<Record<string, HumanAssessment>>({});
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
  const original=initialAssessment(record);
  const draft = drafts[draftKey] ?? original;
  const fieldFor=(d:typeof definitions[number])=>record.fields.find(f=>f.id===d.source||f.id===d.key||(d.key==="safetyInformation"&&f.id==="safety"));
  const focusedDefinition=definitions.find(d=>d.key===selectedField);
  const focusedField=focusedDefinition?fieldFor(focusedDefinition):undefined;
  const passages=record.evidence.filter(e=>focusedField?.evidenceIds.includes(e.id)&&e.text.trim());
  const passageIndex=passages.findIndex(e=>e.id===evidenceId);
  const linkedFields=definitions.filter(d=>evidence&&fieldFor(d)?.evidenceIds.includes(evidence.id));
  const impacted=definitions.filter(d=>definitions.some(source=>impactMap[source.key]?.includes(d.key)&&JSON.stringify(draft[source.key].value)!==JSON.stringify(original[source.key].value)));
  function chooseField(d:typeof definitions[number],id?:string){
    setSelectedField(d.key);
    showEvidence(id??record.evidence.find(e=>fieldFor(d)?.evidenceIds.includes(e.id)&&e.text.trim())?.id);
  }
  const corrected=definitions.filter(d=>JSON.stringify(draft[d.key].value)!==JSON.stringify(original[d.key].value)).length;
  const reviewed=definitions.filter(d=>draft[d.key].verified).length;
  const draftSnapshot=JSON.stringify(draft);
  const editable=!!supplied||!!record.screeningResultId&&Number.isSafeInteger(record.reviewVersion)&&record.workflowState==="SCREENING_REVIEW";
  const decision=draft.screeningDecision.value??"REVIEW";
  const comments=draft.qcRationale.value??"";
  function update(key:FieldKey,patch:Partial<QCField<unknown>>){
    setDrafts(old=>({...old,[draftKey]:{...(old[draftKey]??original),[key]:{...(old[draftKey]??original)[key],...patch}}}));
  }
  function change(key:FieldKey,value:unknown){update(key,{value,verified:false,correctionReason:null});}
  function proposeLocal(instruction:string):LocalProposal[]{
    const proposals:LocalProposal[]=[];
    for(const clause of instruction.split(";").map(v=>v.trim()).filter(Boolean)){
      let key:FieldKey;let value:unknown;let m:RegExpMatchArray|null;
      if((m=clause.match(/^(?:set|change)(?: the)? country(?: of incidence)? to (.+)$/i))){key="countriesOfIncidence";value=[m[1].trim()];}
      else if(/^(?:request full text|set full text required to yes)$/i.test(clause)){key="fullTextRequired";value="YES";}
      else if((m=clause.match(/^set full text required to (no|unresolved)$/i))){key="fullTextRequired";value=m[1].toUpperCase();}
      else if((m=clause.match(/^(?:set|change)(?: the)? screening decision to (include|exclude|review)$/i))){key="screeningDecision";value=m[1].toUpperCase();}
      else if((m=clause.match(/^set (?:qc )?rationale to (.+)$/i))){key="qcRationale";value=m[1].trim();}
      else if((m=clause.match(/^(?:set|mark|change) causality (?:to|as) (related|not related|possible|not assessable)$/i))){
        key="causality";const entries=draft.causality.value;
        if(entries?.length!==1||!entries[0].patientId||!entries[0].productId||!entries[0].eventId)throw Error("Causality requires one existing patient–product–event entry. Edit the structured field first.");
        value=[{...entries[0],assessment:m[1].toUpperCase().replaceAll(" ","_")}];
      }else throw Error("Unsupported or ambiguous instruction: "+clause);
      if(proposals.some(p=>p.key===key))throw Error("Specify each field only once.");
      if(JSON.stringify(draft[key].value)!==JSON.stringify(value))proposals.push({key,label:definitions.find(d=>d.key===key)!.label,before:draft[key].value,after:value});
    }
    return proposals;
  }
  function applyLocal(changes:LocalProposal[],instruction:string){
    if(!supplied||busy||!editable||!instruction.trim()||changes.some(p=>JSON.stringify(draft[p.key as FieldKey].value)!==JSON.stringify(p.before)))return false;
    setDrafts(old=>{const next={...(old[draftKey]??original)};for(const p of changes)Object.assign(next,{[p.key]:{value:p.after,verified:false,correctionReason:instruction}});return {...old,[draftKey]:next};});
    return true;
  }
  async function submit(mode:"draft"|"submit"){
    if(busy||!editable||message==="screening.conflict")return;
    if(definitions.some(d=>JSON.stringify(draft[d.key].value)!==JSON.stringify(original[d.key].value)&&!draft[d.key].correctionReason?.trim())){setMessage("screening.validation");return;}
    if(mode==="submit"&&(reviewed!==definitions.length||!draft.screeningDecision.value||comments.trim().length<3)){setMessage("screening.validation");return;}
    if(supplied){setSavedDrafts(old=>({...old,[draftKey]:draftSnapshot}));setMessage("screening.saved");return;}
    if(comments.trim().length<3){setMessage("screening.validation");return;}
    setBusy(true);setMessage(undefined);
    const lockUrl="/api/v1/screening/records/"+encodeURIComponent(record.id)+"/lock";
    let proof:{lock_token:string;fencing_token:string}|undefined;
    try{
      const lock=await fetch(lockUrl,{method:"POST",credentials:"same-origin"});
      if(!lock.ok){setMessage(lock.status===423?"screening.lease":lock.status===409?"screening.conflict":"screening.saveError");return;}
      const body=await lock.json();
      if(body.success!==true||typeof body.data?.lock_token!=="string"||typeof body.data?.fencing_token!=="string")throw new Error("Invalid lease");
      proof={lock_token:body.data.lock_token,fencing_token:body.data.fencing_token};
      const response=await fetch("/api/literature/screening",{method:"POST",credentials:"same-origin",headers:{"Content-Type":"application/json"},body:JSON.stringify({action:"review",input:{packageId:record.id,screeningResultId:record.screeningResultId,expectedVersion:record.reviewVersion,mode,humanAssessment:{...draft,qcRationale:{...draft.qcRationale,value:comments.trim()}},finalDecision:mode==="draft"?"REVIEW":decision,status:mode==="draft"?"pending":decision==="INCLUDE"?"approved":decision==="EXCLUDE"?"excluded":"flagged",comments:comments.trim(),...proof}})});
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
    { name: t("screening.3"), initialWidth: "20%", content: <Grid label={t("screening.3")} rows={ordered} columns={columns}
      activeRowId={record.id} rowSelectionDisabled={busy} onRowSelect={r=>selectRecord(r.id)}
      sort={{...sort,change:key=>setSort(old=>({key,desc:old.key===key&&!old.desc}))}}
      commands={r=>[{label:t("screening.4"),run:()=>selectRecord(r.id),reason:busy?t("screening.saving"):undefined},...r.evidence.filter(e=>e.id==="abstract").map(e=>({label:e.label,reason:busy?t("screening.saving"):undefined,run:()=>{selectRecord(r.id);showEvidence(e.id);}}))]}/> },
    { name: t("screening.4"), initialWidth: "52%", content: <>
      <div className={shared.intelligenceWorkspace}>
      <div className={shared.qcArticleHeader}>
      <OperationalHeading>{record.title}</OperationalHeading>
      <div className={shared.qcArticleMeta}>{record.evidence.filter(e=>e.id==="abstract").map(e=><EvidenceIcon key={e.id} label={e.label} onClick={()=>showEvidence(e.id)}/>)}<Tag>{t("screening.5",{version:record.aiVersion})}</Tag><OperationalMeta>{t("screening.reviewState",{status:record.reviewStatus??"—",version:record.reviewVersion??"—"})}</OperationalMeta></div>
      <OperationalMeta>{supplied?"Synthetic preview · Local draft only · No backend writes":t("screening.editScope")}</OperationalMeta>
      <AssessmentProgress total={definitions.length} reviewed={reviewed} corrected={corrected}/>
      {supplied&&<LocalCopilot key={draftKey} propose={proposeLocal} apply={applyLocal} disabled={busy||!editable}/> }
      <SectionRibbon number="2.1" title="AI briefing" open={briefOpen} toggle={()=>setBriefOpen(v=>!v)}/>
      {briefOpen&&<OperationalMeta>{record.fields.find(f=>f.id==="decision")?.rationale??"No AI briefing supplied. Review the original assessment and linked source."}</OperationalMeta>}
      </div>
      <div className={shared.intelligenceContent}>
      <AssessmentTable key={record.id} activeRowId={selectedField} collapsibleGroups label={t("screening.4")} fieldLabel={t("screening.7")} columns={[{id:"ai",label:t("screening.8")},{id:"human",label:t("screening.9")}]} rows={definitions.map(d=>{
 const field=fieldFor(d);
 const current=draft[d.key];
 const changed=JSON.stringify(current.value)!==JSON.stringify(original[d.key].value);
 const disabled=busy||!editable;
 const options=d.options?[...new Set([...d.options,...(typeof current.value==="string"?[current.value]:[])])]:undefined;
 const structured=d.structured&&Array.isArray(current.value)?current.value as unknown as Record<string,string|null>[]:[];
 const keys=d.key==="patients"?["patientId","information","identifiability"]:d.key==="causality"?["patientId","productId","eventId","assessment"]:["patientId","assessment"];
 return {id:d.key,group:d.group,highlighted:linkedFields.some(f=>f.key===d.key),label:<span className={shared.qcFieldLabel}><AssessmentFieldLink label={d.label} active={selectedField===d.key} onSelect={()=>chooseField(d)}/>{field?.evidenceIds.map(id=>{const item=record.evidence.find(e=>e.id===id);return item?<EvidenceIcon key={id} label={d.label+": "+item.label} onClick={()=>chooseField(d,id)}/>:null;})}{impacted.some(f=>f.key===d.key)&&<span className={shared.impactHint} title="Related assessment changed; reassess this field without changing its value">Reassess</span>}</span>,cells:[{content:field?.ai??<span className={shared.operationalMeta} title="AI assessment not supplied">—</span>},{editable:editable,content:<div className={shared.qcEditor}>
 <div className={shared.qcInline}>
 {d.structured?<CompactDisclosure label={d.label+" details"} summary={structured.length?structured.map(row=>d.key==="patients"?[row.patientId,row.information].filter(Boolean).join(" · "):[row.patientId,row.productId,row.eventId,row.assessment].filter(Boolean).join(" / ")).join("; "):"No entries — expand"}>{structured.map((row,i)=><div key={i} className={shared.qcStructuredRow}>{keys.map(k=>k==="assessment"?<select key={k} aria-label={d.label+" "+k+" "+(i+1)} disabled={disabled} value={row[k]??""} onChange={e=>change(d.key,structured.map((v,j)=>j===i?{...v,[k]:e.target.value}:v))}><option value="">Select</option>{[...new Set([...(d.key==="causality"?["RELATED","NOT_RELATED","POSSIBLE","NOT_ASSESSABLE"]:["VALID","INVALID","UNRESOLVED"]),row[k]??""])].filter(Boolean).map(v=><option key={v}>{v}</option>)}</select>:<CompactInput key={k} aria-label={d.label+" "+k+" "+(i+1)} placeholder={k} disabled={disabled} value={row[k]??""} onChange={e=>change(d.key,structured.map((v,j)=>j===i?{...v,[k]:e.target.value}:v))}/>)}<button type="button" disabled={disabled} onClick={()=>change(d.key,structured.filter((_,j)=>j!==i))} aria-label="Remove entry">×</button></div>)}<Button variant="secondary" disabled={disabled} onClick={()=>change(d.key,[...structured,Object.fromEntries(keys.map(k=>[k,""]))])}>{d.key==="patients"?"Add patient":d.key==="causality"?"Add patient–product–event":"Add patient validity"}</Button><Button variant="secondary" disabled={disabled} onClick={()=>change(d.key,null)}>Not reported</Button></CompactDisclosure>:
 d.multiple?<CompactMultiSelect label={d.label} disabled={disabled} values={Array.isArray(current.value)?current.value.filter((v):v is string=>typeof v==="string"):[]} items={field?.ai?[field.ai]:[]} change={values=>change(d.key,values)}/>:
 options?<CompactSelect items={options} aria-label={d.label} disabled={disabled||(d.key==="exclusionReason"&&decision!=="EXCLUDE")} value={typeof current.value==="string"?current.value:""} onChange={e=>change(d.key,e.target.value||null)}/>:
 d.key==="safetyInformation"?<CompactDisclosure label={d.label+" editor"} summary={typeof current.value==="string"&&current.value.trim()?current.value:"Enter safety information"}><CompactText aria-label={d.label} disabled={disabled} rows={2} value={typeof current.value==="string"?current.value:""} onChange={e=>change(d.key,e.target.value)}/></CompactDisclosure>:
 d.key==="qcRationale"?<CompactText aria-label={d.label} disabled={disabled} rows={2} value={typeof current.value==="string"?current.value:""} onChange={e=>change(d.key,e.target.value)}/>:<CompactInput aria-label={d.label} disabled={disabled} value={typeof current.value==="string"?current.value:""} onChange={e=>change(d.key,e.target.value)}/>}
 <VerificationControl label={d.label} verified={current.verified} disabled={disabled||(changed&&!current.correctionReason?.trim())} onChange={()=>update(d.key,{verified:!current.verified})}/>
 </div>
 {(changed||current.correctionReason)&&<CompactDisclosure label={d.label+" correction reason"} summary={current.correctionReason?"Reason recorded":"Correction reason required"}><CompactInput aria-label={d.label+" correction reason"} placeholder="Correction reason" disabled={disabled} value={current.correctionReason??""} onChange={e=>update(d.key,{correctionReason:e.target.value,verified:false})}/></CompactDisclosure>}
 </div>}]};
 })}/>
      </div>
      {message&&<div className={shared.qcMessage} role="status"><Notice>{t(message)}</Notice></div>}
      <AssessmentActions status={`${definitions.length-reviewed} pending · ${savedDrafts[draftKey]===draftSnapshot?"Session draft saved":corrected?"Unsaved draft":"Draft"}`}>
      <Button variant="secondary" disabled={busy||!editable} onClick={()=>void submit("draft")}>Save draft</Button>
      <Button disabled={!!supplied||!editable||busy||reviewed!==definitions.length||message==="screening.conflict"} onClick={()=>void submit("submit")}>{t(busy?"screening.saving":"screening.14")}</Button>
      <Button disabled={busy} onClick={()=>{setDrafts(old=>{const next={...old};delete next[draftKey];return next;});setMessage(undefined);if(!supplied)reload();}}>{t("screening.reload")}</Button>
      </AssessmentActions>
      </div>
    </> },
    { name: t("screening.15"), content: <div className={shared.reviewEvidencePane}>{evidence?<div className={shared.body}>
      <OperationalHeading level={3}>{evidence.label}</OperationalHeading><EvidenceText text={evidence.text} quote={linkedFields.length?evidence.text:undefined} active={!!focusedDefinition&&linkedFields.some(d=>d.key===focusedDefinition.key)} onSelect={linkedFields.length?()=>setSelectedField(linkedFields[0].key):undefined}/>{linkedFields.length>0&&<div className={shared.passageNav} aria-label="Linked assessment fields">{linkedFields.map(d=><AssessmentFieldLink key={d.key} label={d.label} active={selectedField===d.key} onSelect={()=>chooseField(d,evidence.id)}/>)}</div>}
      {evidence.sourceUrl?.startsWith("https://")&&<a href={evidence.sourceUrl} target="_blank" rel="noreferrer">{t("screening.16")}</a>}
      </div>:<WorkspaceState state="empty">{t("screening.17")}</WorkspaceState>}
    
      {focusedDefinition&&<EvidenceRationale field={focusedDefinition.label} decision={focusedField?.ai??null} rationale={focusedField?.rationale}>
        <div role="status">{passages.length?("Linked source excerpt "+(passageIndex+1)+" of "+passages.length+" · "+(evidence?.label??"")):"No supporting passage supplied."}</div>
        {focusedField?.contradictoryEvidenceIds?.some(id=>passages.some(p=>p.id===id))&&<div className={shared.impactHint}>Contradictory evidence flagged by source assessment — review both passages.</div>}
        {passages.length>1&&<div className={shared.passageNav}><Button variant="secondary" disabled={passageIndex<=0} onClick={()=>showEvidence(passages[passageIndex-1]?.id)}>Previous</Button><Button variant="secondary" disabled={passageIndex>=passages.length-1} onClick={()=>showEvidence(passages[passageIndex+1]?.id)}>Next</Button></div>}
      </EvidenceRationale>}
      <details className={shared.reviewHistory}><summary>{t("screening.18")}</summary><RevisionHistory key={record.id} revisions={(supplied?record.revisions:history?.id===record.id?history.revisions:undefined)?.map(revisionDisplay)} loading={!supplied&&(history?.id!==record.id||(!history.revisions&&!history.failed))} failed={!supplied&&history?.id===record.id&&history.failed} onRetry={()=>{setHistory(undefined);setHistoryRetry(n=>n+1);}}/></details></div> }
  ]}/>;
}
