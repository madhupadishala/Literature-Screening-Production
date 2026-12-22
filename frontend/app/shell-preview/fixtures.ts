import type { DashboardSnapshot } from "../_literature/Dashboard";
import type { ScreeningRecord } from "../_literature/Screening";
import type { MedicalReviewRecord } from "../_literature/MedicalReview";
import type { ConfigVersion } from "../_literature/ConfigVersioning";
import type { AssessmentRevision } from "@/components/ui/operational/RevisionHistory";

// Fictional training data only. Imported exclusively by the development preview.
const timestamp = "2026-12-22T09:00:00Z";
const titles = ["Synthetic: Rash following exposure to Example compound A", "Synthetic: Dizziness during treatment with Study compound B", "Synthetic: Medication exposure with incomplete patient details"];
const evidence = [{id:"abstract",label:"Synthetic abstract",text:"Fictional training article. One adult developed rash two days after starting Example compound A. Symptoms resolved after withdrawal. No alternative cause was documented."}];
const revisions: AssessmentRevision[] = [
 {id:"demo-rev-1",revisionNumber:1,timestamp,actor:{kind:"AI",id:"demo-ai",name:"Synthetic AI",version:"demo-1"},fieldId:"decision",fieldLabel:"Screening decision",previousValue:null,newValue:"REVIEW",reason:"Synthetic evidence requires review",status:"AI assessment"},
 {id:"demo-rev-2",revisionNumber:2,timestamp:"2026-12-22T09:15:00Z",actor:{kind:"human",id:"demo-qc",name:"Preview reviewer A"},fieldId:"decision",fieldLabel:"Screening decision",previousValue:"REVIEW",newValue:"INCLUDE",reason:"Fictional patient and event identified",status:"QC assessment"}
];
export const screeningRecords: ScreeningRecord[] = titles.map((title,i)=>{
 const text=i===0?evidence[0].text:i===1?"Fictional training article. One adult reported dizziness during treatment with Study compound B; onset and outcome were not reported.":"Fictional training article. Medication exposure and a safety observation were described without identifiable patient details.";
 const product=i===0?"Example compound A":i===1?"Study compound B":"Not reported";
 return {id:"demo-screen-"+i,title,aiVersion:"demo-1",screeningResultId:"demo-result-"+i,reviewVersion:2,reviewStatus:"pending",workflowState:"SCREENING_REVIEW",evidence:[{...evidence[0],text}],revisions:i===0?revisions:[],fields:[
 {id:"product",label:"Suspect product",ai:product,human:product,evidenceIds:["abstract"]},
 {id:"safety",label:"Safety information",ai:i===0?"Rash":i===1?"Dizziness":"Unspecified observation",human:i===0?"Rash":null,evidenceIds:["abstract"]},
 {id:"country",label:"Country of incidence",ai:"Not reported",human:"Not reported",evidenceIds:[]},
 {id:"validity",label:"ICSR validity",ai:i===2?"Insufficient information":"Requires assessment",human:null,evidenceIds:["abstract"]},
 {id:"decision",label:"Screening decision",ai:"REVIEW",human:i===0?"INCLUDE":null,evidenceIds:["abstract"]},
 {id:"review-note",label:"QC rationale",ai:"Human review required",human:i===0?"Fictional patient and event identified":null,evidenceIds:["abstract"]}
 ]};
});
export const medicalReviewRecords: MedicalReviewRecord[] = screeningRecords.map((r,i)=>({
 id:"demo-med-"+i,articleId:r.id,title:r.title,version:1,aiVersion:r.aiVersion,qcVersion:2,reviewStatus:"pending",workflowState:"REVIEW_READY",aiSummary:"Synthetic safety assessment for layout review only",reviewer:{id:"demo-mr",name:"Preview medical reviewer"},evidence:r.evidence,revisions:r.revisions,
 fields:[...r.fields.map(f=>({id:f.id,label:f.label,category:"other" as const,ai:f.ai,qc:f.human,medical:null,evidenceIds:f.evidenceIds})),{id:"causality",label:"Causality",category:"causality",ai:"Requires assessment",qc:"Medical review requested",medical:null,evidenceIds:["abstract"]}],
 decisionOptions:[{id:"review",label:"Further review required"},{id:"complete",label:"Complete synthetic assessment"}],decisionDraft:{decisionId:"review",reason:"Synthetic draft only"}
}));
const metric=(detail:string,indices:number[])=>({count:indices.length,items:indices.map(i=>({id:"demo-screen-"+i,title:titles[i],detail,owner:"Preview reviewer A",dueAt:timestamp}))});
export const dashboardSnapshot: DashboardSnapshot={asOf:timestamp,categories:{overdue:metric("Synthetic overdue review",[0]),disagreement:metric("Synthetic AI/QC decision disagreement",[0]),qcFailed:metric("Synthetic QC exception",[2]),qcPending:metric("Synthetic QC pending",[0,1,2]),prioritySafety:metric("Synthetic priority review",[1])}};
export const configVersions: ConfigVersion[] = ([ "archived","active","draft"] as const).map((status,i)=>({id:"demo-config-"+i,versionNumber:i+1,category:"Synthetic literature workflow",scope:"Demo workspace only",status,author:"Preview administrator",timestamp,changeSummary:"Synthetic configuration example "+(i+1),snapshot:{hitsQC:i===0?"Exceptions only":"All articles",reviewIntervalDays:7-i,sourceSelection:["PubMed","Europe PMC"],previewOnly:true}}));
