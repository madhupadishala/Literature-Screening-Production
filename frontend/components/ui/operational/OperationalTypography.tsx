import type { ReactNode } from "react";
import s from "./operations.module.css";
export function OperationalHeading({children,level=2}:{children:ReactNode;level?:2|3|4}){
 const Heading=level===2?"h2":level===3?"h3":"h4";
 return <Heading className={s.operationalHeading}>{children}</Heading>;
}
export function OperationalLabel({children,htmlFor}:{children:ReactNode;htmlFor?:string}){
 return htmlFor?<label className={s.operationalLabel} htmlFor={htmlFor}>{children}</label>:<span className={s.operationalLabel}>{children}</span>;
}
export function OperationalBody({children}:{children:ReactNode}){return <div className={s.operationalBody}>{children}</div>}
export function OperationalMeta({children}:{children:ReactNode}){return <span className={s.operationalMeta}>{children}</span>}
