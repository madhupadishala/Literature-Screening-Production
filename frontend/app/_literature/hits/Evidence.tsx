import {useEffect,useState,useRef} from "react";
import {Button} from "@/components/ui/primitives/Button";
import {Loading,Notice} from "@/components/ui/feedback/Feedback";
import {Check,Multiline,Tag} from "@/components/ui/operational/Controls";
import type {Article,Evidence as Payload,HitsPort,Operation} from "./model";
import s from "./hits.module.css";
import {FieldToolbar} from "@/components/ui/operational/FieldLayout";
import {OperationalHeading,OperationalBody,OperationalLabel,OperationalMeta} from "@/components/ui/operational/OperationalTypography";

export type View="View Abstract"|"View Article Details"|"View Full Text"|"Review Hits QC";
function Facts({a}:{a:Article}){
 const fields={
 Source:a.source,Journal:a.journal,DOI:a.doi,PMID:a.pmid,"Source ID":a.sid,Authors:a.authors.join(" · "),
 "Primary author":a.authors[0],Year:a.year,"Country of incidence":a.countries?.join(", ")||"Unknown",
 "Matched product":a.matched,"Primary product":a.product||"Unknown","Suspect drug":a.suspect||"Unconfirmed",
 "Full text":a.access||"Unknown",FTA:a.fta,Origin:a.origin,Owner:a.owner,Stage:a.stage,
 "Hits QC":a.qc,"Hits QC policy":a.policy,"Policy version":a.policyVersion,
 "Duplicate assessment":a.duplicate,Exceptions:a.exceptions?.join(", "),Retrieved:a.retrieved,Attribution:a.attribution,
 "AI model":a.modelVersion,"Source evidence":a.evidence?.join(" · ")
 };
 return <dl>{Object.entries(fields).map(([k,v])=><div key={k} style={{display:"contents"}}><dt><OperationalLabel>{k}</OperationalLabel></dt><dd>{v||"Not reported"}</dd></div>)}</dl>
}
export function Evidence({row,view,compare,data,submit,busy,error}:{
 row:Article;view:View;compare?:Article;data?:Pick<HitsPort,"evidence">;submit:(op:Operation)=>void;busy:boolean;error:string;
}){
 const content=useRef<HTMLDivElement>(null);
 const [payload,set]=useState<Payload>();
 const [failed,fail]=useState(false);
 const [verified,verify]=useState(false);
 const [reason,write]=useState("");
 const [invalid,check]=useState(false);
 useEffect(()=>{
  if(!data||row.source==="RIS")return;
  const controller=new AbortController();
  data.evidence(row,controller.signal).then(value=>{
   if(!controller.signal.aborted&&value.article.id===row.id)set(value)
  }).catch(()=>{if(!controller.signal.aborted)fail(true)});
  return ()=>controller.abort()
 },[data,row]);
 useEffect(()=>{
   const side=content.current?.closest("aside");
   if(side)side.scrollTop=0;
 },[payload]);
 if(failed)return <Notice>Evidence unavailable. Close this panel and retry later.</Notice>;
 if(data&&!payload&&row.source!=="RIS")return <Loading>Loading evidence…</Loading>;
 const a=payload?.article??row;
 const abstract=<><OperationalHeading level={3}>Abstract</OperationalHeading><div className={s.evidenceText}><OperationalBody>{a.abstract||"Abstract unavailable in this record."}</OperationalBody></div></>;
 const body=<><OperationalHeading level={3}>{a.title}</OperationalHeading>{view==="View Article Details"?<><Facts a={a}/>{abstract}</>:<>{abstract}<Facts a={a}/></>}</>;
 return <div ref={content} className={s.detail}>
 <Tag>{a.source}</Tag><OperationalMeta>{a.sid}</OperationalMeta>
 {view==="View Full Text"&&<><OperationalHeading level={3}>Full text · {a.access||"Unknown"}</OperationalHeading><div className={s.evidenceText}><OperationalBody>{payload?.fullText||"No authorized full-text document is available here. Access has not been verified."}</OperationalBody></div></>}
 {view==="Review Hits QC"&&data&&<>
 <OperationalHeading level={3}>Review Hits QC</OperationalHeading>
 <label><Check checked={verified} onChange={e=>verify(e.target.checked)}/> Checked metadata, duplicate candidates and evidence</label>
 <Multiline label="Review note (required to hold)" value={reason} onChange={e=>write(e.target.value)} error={invalid&&!reason.trim()?"Explain why the record needs to be held.":undefined}/>
 <FieldToolbar><Button disabled={!verified||busy} onClick={()=>submit({kind:"review",row:a,decision:"approve",reason})}>Approve for AI initial screening</Button>
 <Button variant="secondary" disabled={busy} onClick={()=>{check(true);if(reason.trim())submit({kind:"review",row:a,decision:"hold",reason})}}>Hold</Button></FieldToolbar>
 {error&&<Notice>{error}</Notice>}
 </>}
 {compare?<div className={s.compare}><div><OperationalLabel>Selected article</OperationalLabel><OperationalHeading level={3}>{compare.title}</OperationalHeading><div className={s.evidenceText}><OperationalBody>{compare.abstract}</OperationalBody></div><Facts a={compare}/></div><div><OperationalLabel>Candidate</OperationalLabel>{body}</div></div>:body}
 {a.url?.startsWith("https://")&&<a href={a.url} rel="noreferrer" target="_blank">Open source ↗</a>}
 </div>
}
