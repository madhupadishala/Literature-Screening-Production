"use client";
import { Fragment, useId, useState, type ReactNode } from "react";
import { ErrorReason } from "../forms/Fields";
import s from "./operations.module.css";

export type AssessmentCell = {content:ReactNode;error?:string;editable?:boolean};
export type AssessmentRow = {id:string;group?:string;highlighted?:boolean;label:ReactNode;cells:readonly AssessmentCell[]};
function Cell({cell}:{cell:AssessmentCell}){
 const id=useId();
 return <td data-invalid={!!cell.error} data-editable={!!cell.editable} aria-describedby={cell.error?id:undefined}><div className={s.assessmentCell}>{cell.content}{cell.error&&<ErrorReason id={id} message={cell.error}/>}</div></td>;
}
export function AssessmentTable({label,fieldLabel,columns,rows,empty,collapsibleGroups=false,activeRowId}:{label:string;fieldLabel:string;columns:readonly {id:string;label:ReactNode}[];rows:readonly AssessmentRow[];empty?:ReactNode;collapsibleGroups?:boolean;activeRowId?:string}){
 const [collapsed,setCollapsed]=useState<Record<string,boolean>>({});
 return <div className={s.assessmentScroll} data-collapsible={collapsibleGroups} role="region" aria-label={label} tabIndex={0}>
 <table className={s.assessmentTable} aria-label={label}><thead><tr><th scope="col">{fieldLabel}</th>{columns.map(c=><th key={c.id} scope="col">{c.label}</th>)}</tr></thead>
 <tbody>{rows.map((row,index)=><Fragment key={row.id}>{row.group&&row.group!==rows[index-1]?.group&&<tr className={s.qcGroup}><th colSpan={columns.length+1}>{collapsibleGroups?<button type="button" className={s.qcGroupToggle} aria-expanded={!collapsed[row.group]} onClick={()=>{const group=row.group!;setCollapsed(old=>({...old,[group]:!old[group]}));}}><span className={s.groupChevron} aria-hidden="true"/>{row.group}</button>:row.group}</th></tr>}<tr hidden={!!(collapsibleGroups&&row.group&&collapsed[row.group]&&row.id!==activeRowId)} data-linked={row.highlighted||undefined} data-active={row.id===activeRowId||undefined} data-compact={!!row.group}><th scope="row">{row.label}</th>{columns.map((c,i)=><Cell key={c.id} cell={row.cells[i]??{content:null}}/>)}</tr></Fragment>)}
 {!rows.length&&empty!=null&&<tr><td colSpan={columns.length+1}>{empty}</td></tr>}</tbody></table></div>;
}
