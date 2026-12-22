import {useEffect,useState,useRef} from "react";
import {Button} from "@/components/ui/primitives/Button";
import {Loading,Notice} from "@/components/ui/feedback/Feedback";
import {Check,Multiline,Tag} from "@/components/ui/operational/Controls";
import type {Article,Evidence as Payload,Preview,Operation} from "./model";
import s from "./hits.module.css";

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
 return <dl>{Object.entries(fields).map(([k,v])=><div key={k} style={{display:"contents"}}><dt>{k}</dt><dd>{v||"Not reported"}</dd></div>)}</dl>
}
export function Evidence({row,view,compare,preview,submit,busy,error}:{
 row:Article;view:View;compare?:Article;preview?:Preview;submit:(op:Operation)=>void;busy:boolean;error:string;
}){
 const content=useRef<HTMLDivElement>(null);
 const [payload,set]=useState<Payload>();
 const [failed,fail]=useState(false);
 const [verified,verify]=useState(false);
 const [reason,write]=useState("");
 const [invalid,check]=useState(false);
 useEffect(()=>{
  if(!preview||row.source==="RIS")return;
  const controller=new AbortController();
  preview.evidence(row,controller.signal).then(value=>{
   if(!controller.signal.aborted&&value.article.id===row.id)set(value)
  }).catch(()=>{if(!controller.signal.aborted)fail(true)});
  return ()=>controller.abort()
 },[preview,row]);
 useEffect(()=>{
   const side=content.current?.closest("aside");
   if(side)side.scrollTop=0;
 },[payload]);
 if(failed)return <Notice>Evidence unavailable. Close this panel and retry later.</Notice>;
 if(preview&&!payload&&row.source!=="RIS")return <Loading>Loading evidence…</Loading>;
 const a=payload?.article??row;
 const abstract=<><h3>Abstract</h3><p>{a.abstract||"Abstract unavailable in this record."}</p></>;
 const body=<><h3>{a.title}</h3>{view==="View Article Details"?<><Facts a={a}/>{abstract}</>:<>{abstract}<Facts a={a}/></>}</>;
 return <div ref={content} className={s.detail}>
 <Tag>{a.source}</Tag>{a.sid}
 {view==="View Full Text"&&<><h3>Full text · {a.access||"Unknown"}</h3><p>{payload?.fullText||"No authorized full-text document is available here. Access has not been verified."}</p></>}
 {view==="Review Hits QC"&&preview&&<>
 <h3>Review Hits QC · preview</h3>
 <label><Check checked={verified} onChange={e=>verify(e.target.checked)}/> Checked metadata, duplicate candidates and evidence</label>
 <Multiline label="Review note (required to hold)" value={reason} onChange={e=>write(e.target.value)} error={invalid&&!reason.trim()?"Explain why the record needs to be held.":undefined}/>
 <div className={s.bar}><Button disabled={!verified||busy} onClick={()=>submit({kind:"review",row:a,decision:"approve",reason})}>Approve for AI initial screening</Button>
 <Button variant="secondary" disabled={busy} onClick={()=>{check(true);if(reason.trim())submit({kind:"review",row:a,decision:"hold",reason})}}>Hold</Button></div>
 {error&&<Notice>{error}</Notice>}
 </>}
 {compare?<div className={s.compare}><div><b>Selected article</b><h3>{compare.title}</h3><p>{compare.abstract}</p><Facts a={compare}/></div><div><b>Candidate</b>{body}</div></div>:body}
 {a.url?.startsWith("https://")&&<a href={a.url} rel="noreferrer" target="_blank">Open source ↗</a>}
 </div>
}
