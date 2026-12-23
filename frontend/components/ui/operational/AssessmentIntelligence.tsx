"use client";
import { useEffect, useRef, type ReactNode } from "react";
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
