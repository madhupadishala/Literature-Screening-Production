import type { ComponentProps } from "react";
import { Loading } from "../feedback/Feedback";
import s from "../ui.module.css";

type Props = Omit<ComponentProps<"button">, "className" | "style"> & {
  variant?: "primary" | "secondary" | "ghost" | "icon" | "danger" | "inverse";
  pending?: string;
};

export function Button({ variant = "primary", pending, disabled, children, ...props }: Props) {
  return <button type="button" {...props} disabled={disabled || !!pending}
    className={s.button} data-variant={variant}>
    {pending ? <Loading>{pending}</Loading> : children}
  </button>;
}
