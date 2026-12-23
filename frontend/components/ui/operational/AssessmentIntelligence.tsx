"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import s from "./operations.module.css";

export function AssessmentProgress({total,reviewed,corrected}:{total:number;reviewed:number;corrected:number}){
 return <div className={s.intelligenceProgress}><span>{reviewed}/{total} verified</span><span>{Math.max(0,total-reviewed)} pending</span><span>{corrected} corrected</span><progress aria-label="Assessment verification progress" max={Math.max(1,total)} value={reviewed}/></div>;
}
export function EvidenceRationale({field,decision,rationale,children}:{field:string;decision:string|null;rationale?:string|null;children?:ReactNode}){
 return <section className={s.intelligenceEvidence} aria-label="Field evidence and rationale"><strong>{field}</strong><div>AI assessment: {decision??"Not available"}</div><div className={s.operationalMeta}>AI rationale</div><div>{rationale||"No field-level AI rationale supplied."}</div>{children}</section>;
}
export function EvidenceText({text,quote,active=false,onSelect}:{text:string;quote?:string;active?:boolean;onSelect?:()=>void}){
 const ref=useRef<HTMLButtonElement>(null);
 const index=quote?text.indexOf(quote):-1;
 useEffect(()=>{if(active)ref.current?.scrollIntoView({block:"nearest",inline:"nearest"});},[active,text,quote]);
 return <div className={s.intelligenceSource}>{index>=0&&quote?<>{text.slice(0,index)}{onSelect?<button ref={ref} type="button" className={s.evidencePassage} aria-label="Select linked assessment fields" aria-pressed={active} onClick={onSelect}><mark>{quote}</mark></button>:<mark>{quote}</mark>}{text.slice(index+quote.length)}</>:text}</div>;
}
export function AssessmentActions({status,children}:{status:ReactNode;children:ReactNode}){
 return <div className={s.intelligenceActions}><span className={s.operationalMeta}>{status}</span>{children}</div>;
}
export function AssessmentFieldLink({label,active,onSelect}:{label:string;active:boolean;onSelect:()=>void}){
 return <button type="button" className={s.fieldLink} aria-pressed={active} onClick={onSelect}>{label}</button>;
}

export function VerificationControl({label,verified,disabled,onChange}:{label:string;verified:boolean;disabled?:boolean;onChange:()=>void}){
 return <button type="button" className={s.verificationControl} aria-label={label+": "+(verified?"Verified":"Not verified")} title={verified?"Verified — click to clear":"Not verified — click to verify"} aria-pressed={verified} disabled={disabled} onClick={onChange}><span aria-hidden="true">{verified?"✓":"□"}</span></button>;
}
export function EvidenceIcon({label,onClick}:{label:string;onClick:()=>void}){
 return <button type="button" className={s.qcIcon} aria-label={label} title={label} onClick={onClick}><svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" aria-hidden="true"><path d="M3 1.5h7l3 3v10H3zM10 1.5v3h3M5 7h6M5 10h6"/></svg></button>;
}

export type LocalProposal={key:string;label:string;before:unknown;after:unknown};
export function LocalCopilot({propose,apply,disabled=false}:{propose:(instruction:string)=>LocalProposal[];apply:(changes:LocalProposal[],instruction:string)=>boolean;disabled?:boolean}){
 const [open,setOpen]=useState(false);
 const [instruction,setInstruction]=useState("");
 const [preview,setPreview]=useState<LocalProposal[]>([]);
 const [reason,setReason]=useState("");
 const [message,setMessage]=useState("");
 const display=(v:unknown)=>v==null?"Not assessed":typeof v==="string"?v:JSON.stringify(v);
 return <section className={s.localCopilot} aria-label="Local deterministic Copilot">
 <button type="button" className={s.qcGroupToggle} aria-expanded={open} onClick={()=>setOpen(v=>!v)}><span className={s.groupChevron} aria-hidden="true"/>Copilot · Local deterministic assistance</button>
 {open&&<div className={s.copilotBody}>
 <label>Reviewer instruction<textarea rows={2} value={instruction} disabled={disabled} onChange={e=>{setInstruction(e.target.value);setPreview([]);setMessage("");}} placeholder="Set country to India; request full text; set screening decision to REVIEW"/></label>
 <div className={s.passageNav}><button type="button" disabled={disabled||!instruction.trim()} onClick={()=>{try{const changes=propose(instruction);setPreview(changes);setReason(instruction.trim());setMessage(changes.length?"Review every proposed change before applying.":"No changes required.");}catch(e){setPreview([]);setMessage(e instanceof Error?e.message:"Unsupported instruction.");}}}>Preview changes</button></div>
 {preview.length>0&&<><table className={s.copilotDiff}><thead><tr><th>Field</th><th>Before</th><th>After</th></tr></thead><tbody>{preview.map(p=><tr key={p.key}><th scope="row">{p.label}</th><td>{display(p.before)}</td><td>{display(p.after)}</td></tr>)}</tbody></table><div className={s.passageNav}><button type="button" disabled={disabled} onClick={()=>{if(apply(preview,reason)){setPreview([]);setMessage("Applied to local draft. Verification reset.");}else{setPreview([]);setMessage("Draft changed. Generate a new preview.");}}}>Confirm and apply changes</button><button type="button" onClick={()=>{setPreview([]);setMessage("Proposal discarded.");}}>Discard</button></div></>}
 <div role="status">{message}</div><div className={s.operationalMeta}>Limited command patterns; no live AI or automatic submission. Separate instructions with semicolons. Causality edits require one existing patient–product–event entry.</div>
 </div>}</section>;
}
