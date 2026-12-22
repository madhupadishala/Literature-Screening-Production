"use client";
import { createContext, createElement, useContext, useState, type ReactNode } from "react";

export const english = {
  "shell.1": "User profile",
  "shell.2": "Exit development preview",
  "shell.3": "Signing out…",
  "shell.4": "Sign out",
  "shell.5": "Sign-out failed. Try again.",
  "shell.6": "Notifications",
  "shell.7": "Notifications are unavailable.",
  "shell.8": "Unavailable",
  "shell.9": "Workspaces",
  "shell.10": "Production",
  "shell.11": "Skip to work",
  "shell.12": "Language",
  "shell.13": "English fallback — translation pending",
  "dashboard.1": "Overdue items",
  "dashboard.2": "AI–human disagreements",
  "dashboard.3": "Failed QC",
  "dashboard.4": "Pending QC",
  "dashboard.5": "High-priority safety hits",
  "dashboard.6": "Exception overview",
  "dashboard.7": "Exceptions",
  "dashboard.8": "Snapshot: {asOf}",
  "dashboard.9": "Authorized metrics unavailable",
  "dashboard.10": "Unavailable",
  "dashboard.11": "Exception worklist",
  "dashboard.12": "No authorized data source is connected for this category. Counts and records are unknown.",
  "dashboard.13": "No exceptions reported in this snapshot.",
  "dashboard.14": "Exception details are unavailable.",
  "dashboard.15": "Record",
  "dashboard.16": "Exception",
  "dashboard.17": "Owner",
  "dashboard.18": "Due date",
  "dashboard.19": "Not reported",
  "dashboard.20": "Showing {shown} of {total} reported exceptions.",
  "screening.1": "Authorized screening worklist is unavailable. No assessments can be submitted.",
  "screening.2": "No articles awaiting screening review.",
  "screening.3": "Screening worklist",
  "screening.4": "Assessment comparison",
  "screening.5": "AI version: {version}",
  "screening.6": "Human edits are local drafts only. Submission requires an authorized review service.",
  "screening.7": "Assessment field",
  "screening.8": "AI initial review",
  "screening.9": "Human QC draft",
  "screening.10": "Evidence unavailable",
  "screening.11": "Not assessed",
  "screening.12": "{field} — human draft",
  "screening.13": "Unsaved draft",
  "screening.14": "Submit QC",
  "screening.15": "Linked source evidence",
  "screening.16": "Open source ↗",
  "screening.17": "Select an evidence reference from the assessment comparison.",
  "screening.18": "Assessment revision history",
  "config.1": "Not present",
  "config.2": "Configuration versions",
  "config.3": "Authorized configuration versions are unavailable.",
  "config.4": "No configuration versions recorded.",
  "config.5": "Version {number} · {category}",
  "config.6": "Version details and comparison",
  "config.7": "Version ID: {id}",
  "config.8": "Compare with",
  "config.9": "Select a version in the same scope",
  "config.10": "Version {number} · {status}",
  "config.11": "Changed fields only",
  "config.12": "Field",
  "config.13": "Version {number}",
  "config.14": "Changed",
  "config.15": "No matching differences.",
  "config.16": "No comparable version in this category and scope.",
  "config.17": "Select an authorized configuration version to inspect its snapshot.",
  "config.18": "Configuration change actions",
  "config.19": "Publish draft",
  "config.20": "Rollback to selected version",
  "config.21": "Read-only. Publish and rollback require a server-authorized change service and recorded change reason.",
  "config.22": "draft",
  "config.23": "active",
  "config.24": "archived",
  "revision.1": "Filter assessment revisions",
  "revision.2": "All revisions",
  "revision.3": "AI",
  "revision.4": "Human",
  "revision.5": "Authorized assessment revision history is unavailable.",
  "revision.6": "No committed revisions recorded.",
  "revision.7": "No revisions match this filter.",
  "revision.8": "Committed assessment revisions, oldest first",
  "revision.9": "Revision {number}",
  "revision.10": "Previous value",
  "revision.11": "Not recorded",
  "revision.12": "New value",
  "revision.13": "Reason:",
  "revision.14": "Revision ID: {id}"
} as const;
export type MessageKey = keyof typeof english;
export const locales = {en:"English",zh:"中文",ja:"日本語",es:"Español",fr:"Français",de:"Deutsch",pt:"Português",ko:"한국어",ar:"العربية",it:"Italiano",ru:"Русский",te:"తెలుగు",hi:"हिन्दी",bn:"বাংলা",ta:"தமிழ்",kn:"ಕನ್ನಡ"} as const;
export type Locale = keyof typeof locales;
// Only reviewed translations belong here. Empty dictionaries intentionally fall back to English.
export const translations: Record<Locale, Partial<Record<MessageKey,string>>> = {
 en:english,zh:{},ja:{},es:{},fr:{},de:{},pt:{},ko:{},ar:{},it:{},ru:{},te:{},hi:{},bn:{},ta:{},kn:{}
};
type Params = Record<string,string|number>;
export function translate(locale: Locale,key: MessageKey,params: Params = {}) {
 return (translations[locale][key] ?? english[key]).replace(/\{(\w+)\}/g,(match,name:string)=>Object.prototype.hasOwnProperty.call(params,name)?String(params[name]):match);
}
const LocaleContext = createContext<{locale:Locale;setLocale:(locale:Locale)=>void}>({locale:"en",setLocale:()=>{}});
export function LocaleProvider({children}:{children:ReactNode}) {
 const [locale,setLocale] = useState<Locale>("en");
 return createElement(LocaleContext.Provider,{value:{locale,setLocale}},children);
}
export function useTranslation() {
 const context=useContext(LocaleContext);
 return {...context,t:(key:MessageKey,params?:Params)=>translate(context.locale,key,params)};
}
