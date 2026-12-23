"use client";
import type { ReactNode } from "react";
import { Button } from "../primitives/Button";
import s from "./operations.module.css";

export function AssessmentProgress({total,reviewed,corrected}:{total:number;reviewed:number;corrected:number}){
 return <div className={s.intelligenceProgress}><span>{reviewed}/{total} verified</span><span>{Math.max(0,total-reviewed)} pending</span><span>{corrected} corrected</span><progress aria-label="Assessment verification progress" max={Math.max(1,total)} value={reviewed}/></div>;
}
export function EvidenceRationale({field,decision,rationale,children}:{field:string;decision:string|null;rationale?:string|null;children?:ReactNode}){
 return <section className={s.intelligenceEvidence} aria-label="Field evidence and rationale"><strong>{field}</strong><div>AI assessment: {decision??"Not available"}</div><div className={s.operationalMeta}>AI rationale</div><div>{rationale||"No field-level AI rationale supplied."}</div>{children}</section>;
}
export function EvidenceText({text,quote}:{text:string;quote?:string}){
 const index=quote?text.indexOf(quote):-1;
 return <div className={s.intelligenceSource}>{index>=0&&quote?<>{text.slice(0,index)}<mark>{quote}</mark>{text.slice(index+quote.length)}</>:text}</div>;
}
export function AssessmentActions({status,children}:{status:ReactNode;children:ReactNode}){
 return <div className={s.intelligenceActions}><span className={s.operationalMeta}>{status}</span>{children}</div>;
}
export function AssessmentFieldLink({label,active,onSelect}:{label:string;active:boolean;onSelect:()=>void}){
 return <Button variant="ghost" aria-pressed={active} onClick={onSelect}>{label}</Button>;
}
