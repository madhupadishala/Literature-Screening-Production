"use client";
import { useRef, type ReactNode } from "react";
import { Button } from "../primitives/Button";
import s from "./operations.module.css";

export type WorklistRecord={id:string;label:string;meta?:ReactNode};
export function Worklist({label,records,selectedId,onSelect,empty}:{label:string;records:readonly WorklistRecord[];selectedId?:string;onSelect:(id:string)=>void;empty?:ReactNode}){
 const root=useRef<HTMLDivElement>(null);
 const current=records.some(r=>r.id===selectedId)?selectedId:records[0]?.id;
 return <div ref={root} className={s.worklist} role="group" aria-label={label}>
 {records.map((r,i)=><Button key={r.id} variant="ghost" title={r.label} aria-pressed={r.id===selectedId} tabIndex={r.id===current?0:-1} onClick={()=>onSelect(r.id)} onKeyDown={e=>{
 const next=e.key==="Home"?0:e.key==="End"?records.length-1:e.key==="ArrowDown"?i+1:e.key==="ArrowUp"?i-1:-1;
 if(!["Home","End","ArrowDown","ArrowUp"].includes(e.key))return;
 e.preventDefault();if(next<0||next>=records.length)return;
 onSelect(records[next].id);root.current?.querySelectorAll("button")[next]?.focus();
 }}><span className={s.worklistLabel}>{r.label}</span>{r.meta!=null&&<span className={s.worklistMeta}>{r.meta}</span>}</Button>)}
 {!records.length&&<div role="status">{empty}</div>}
 </div>;
}
