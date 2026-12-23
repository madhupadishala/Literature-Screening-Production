import type { ComponentProps } from "react";
import s from "./field-layout.module.css";

export function FieldGrid({children,...props}:Omit<ComponentProps<"div">,"className">){
 return <div {...props} className={s.fields}>{children}</div>;
}
export function WideField({children,...props}:Omit<ComponentProps<"div">,"className">){
 return <div {...props} className={s.wide}>{children}</div>;
}
export function FieldToolbar({children,...props}:Omit<ComponentProps<"div">,"className">){
 return <div {...props} className={s.bar}>{children}</div>;
}
export function FieldToolbarForm({children,...props}:Omit<ComponentProps<"form">,"className">){
 return <form {...props} className={s.bar}>{children}</form>;
}
export function FieldHint({children}:Pick<ComponentProps<"span">,"children">){
 return <span className={s.hint}>{children}</span>;
}
