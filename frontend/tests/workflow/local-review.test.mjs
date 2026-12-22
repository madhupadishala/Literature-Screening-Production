import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { existsSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { compileSource } from "./compile-source.mjs";

const root = new URL("../../", import.meta.url);
registerHooks({
  resolve(name, context, next) {
    if (name === "next/server") return { url: new URL("node_modules/next/server.js",root).href, shortCircuit: true };
    if (name === "server-only") return { url: "data:text/javascript,export {}", shortCircuit: true };
    if (name === "@/lib/database/postgres") return {
      url: "data:text/javascript,export const getPostgresPool=()=>globalThis.testPool",
      shortCircuit: true,
    };
    if (name.startsWith("@/") || (name.startsWith(".") && context.parentURL?.endsWith(".ts"))) {
      const url = name.startsWith("@/") ? new URL(name.slice(2)+".ts", root) : new URL(name+".ts", context.parentURL);
      if (existsSync(url)) return { url: url.href, shortCircuit: true };
    }
    return next(name, context);
  },
  load(url, context, next) {
    if (url.endsWith(".ts")) return { format: "module", source: compileSource(url), shortCircuit: true };
    return next(url, context);
  },
});

const review = await import("@/lib/safety/case-review/case-review-service");
const { evaluateWorkspaceModuleAccess } = await import("@/lib/nexus/workspace-access-service");
const { scopedPackages } = await import("@/lib/literature/workflow/package-inventory");
const scope = {tenantId:"tenant", tenantKey:"demo", workspaceId:"workspace", environment:"UAT"};
const input = (userId, action) => ({
  principal: {...scope,userId}, caseId:"case", action, comments:"Synthetic review", reason:"Synthetic finalization",
});

test("workspace permission matrix with synthetic active entitlements", async () => {
  for (const [role, allowed] of Object.entries({
    MODULE_OPERATOR:["process"], MODULE_QC:["qc"], MODULE_MEDICAL_REVIEWER:["medical_review"],
    MODULE_VIEWER:[], MODULE_MANAGER:["process","qc","medical_review","finalize"],
  })) {
    globalThis.testPool = { query: async () => ({rows:[{
      module_role:role, workspace_status:"active", membership_status:"active",
      tenant_entitlement_status:"enabled", workspace_entitlement_status:"enabled",
    }]}) };
    for (const key of ["process","qc","medical_review","finalize"]) {
      const result = await evaluateWorkspaceModuleAccess({...scope,userId:"user",moduleKey:"CASE_PROCESSING",permission:"case."+key});
      assert.equal(result.allowed, allowed.includes(key), role+" "+key);
    }
  }
});

test("inventory excludes unbound and foreign tenant, environment or workspace folders", async t => {
  const dir = mkdtempSync(path.join(tmpdir(),"inventory-"));
  t.after(()=>rmSync(dir,{recursive:true}));
  const metadata = {tenant_id:"tenant",workspace_id:"workspace",environment:"UAT"};
  for (const [id, patch] of Object.entries({ok:{},a:{tenant_id:"other"},b:{workspace_id:"other"},c:{environment:"TRAINING"},d:{workspace_id:null}})) {
    mkdirSync(path.join(dir,id));
    writeFileSync(path.join(dir,id,"metadata.json"),JSON.stringify({...metadata,...patch}));
  }
  assert.deepEqual((await scopedPackages(dir,scope)).map(p=>p.id),["ok"]);
  await assert.rejects(scopedPackages(path.join(dir,"missing"),scope),{code:"ENOENT"});
});

test("case service with simulated SQL responses, returns and independent approvals", async () => {
  const row = {case_status:"PROCESSING",current_draft_revision:1,current_version:0,case_key:"synthetic",intake_record_id:"intake"};
  const draft = {patient:{patientKey:"p"},reporters:[{reporterKey:"r"}],events:[{eventKey:"e"}],
    products:[{productKey:"d",roleCharacterization:"SUSPECT"}],tests:[],
    identification:{caseKey:"synthetic",seriousnessStatus:"NON_SERIOUS"}};
  const actions = [];
  let cycle=0;
  const approved = type => actions.find(a=>a[2]===type && a[3]===cycle && a[4]==="APPROVE")?.[10];
  const client = {release(){}, async query(sql,args) {
    let rows=[];
    if (sql.includes("SELECT safety_case.*")) {
      for (const table of ["safety_case","intake","source"]) {
        assert.ok(sql.includes(table+".workspace_id = $3 AND "+table+".environment = $4"));
      }
      if (args.join("/") === "tenant/case/workspace/UAT") rows=[row];
    } else if (sql.includes("MAX(review_cycle)")) rows=[{cycle}];
    else if (sql.includes("SELECT narrative_version")) rows=[{narrative_version:1,narrative_text:"Synthetic narrative",narrative_stage:"PROCESSOR"}];
    else if (sql.includes("SELECT d.created_by")) rows=[{created_by:"author",submitter:"processor",reviewer:approved("QC"),medical:approved("MEDICAL_REVIEW")}];
    else if (sql.includes("SELECT draft_revision") && approved("QC")) rows=[{draft_revision:1}];
    else if (sql.includes("INSERT INTO safety_case_review_actions")) {
      actions.push(args);
      if (args[4]==="SUBMIT") cycle=args[3];
    } else if (sql.includes("UPDATE safety_cases")) {
      const status = sql.match(/case_status = '([A-Z_]+)'/);
      if (status) row.case_status=status[1];
      row.medical_review_approved_at = row.case_status==="MEDICAL_REVIEW" ? "synthetic" : null;
    } else if (sql.includes("SELECT draft_payload")) rows=[{draft_payload:draft}];
    else if (sql.includes("FROM safety_case_assessments")) rows=["CAUSALITY","EXPECTEDNESS"].map(assessment_type=>({assessment_type,product_key:"d",event_key:"e",result:"synthetic"}));
    else if (sql.includes("COUNT(*)")) rows=[{count:sql.includes("safety_case_review_actions") && approved(sql.includes("'QC'")?"QC":"MEDICAL_REVIEW") ? "1":"0"}];
    else if (sql.includes("AS next_version")) rows=[{next_version:2}];
    else if (sql.includes("SELECT id, case_key")) rows=[row];
    else if (sql.includes("INSERT INTO safety_case_versions")) rows=[{id:"version",created_at:"2026-01-01"}];
    return {rows};
  }};
  globalThis.testPool={connect:async()=>client};
  for (const key of ["tenantId","workspaceId","environment"]) {
    const foreign=input("processor");
    foreign.principal[key]="foreign";
    await assert.rejects(review.submitCaseForQc(foreign),/not found/);
  }
  const submit=()=>review.submitCaseForQc(input("processor"));
  assert.equal((await submit()).reviewCycle,1);
  await assert.rejects(submit(),{statusCode:409});
  for (const id of ["author","processor"]) await assert.rejects(review.recordQcAction(input(id,"APPROVE")),{statusCode:403});
  assert.equal((await review.recordQcAction(input("qc","RETURN"))).caseStatus,"QC_RETURNED");
  assert.equal((await submit()).reviewCycle,2);
  await review.recordQcAction(input("qc","APPROVE"));
  for (const id of ["author","processor","qc"]) await assert.rejects(review.recordMedicalReviewAction(input(id,"APPROVE")),{statusCode:403});
  assert.equal((await review.recordMedicalReviewAction(input("medical","RETURN"))).caseStatus,"PROCESSING");
  assert.equal((await submit()).reviewCycle,3);
  await review.recordQcAction(input("qc","APPROVE"));
  await assert.rejects(review.finalizeSafetyCase(input("manager")),/cannot be finalized/);
  await review.recordMedicalReviewAction(input("medical","APPROVE"));
  assert.equal((await review.previewCaseFinalization(input("manager"))).ready,true);
  const medicalAction=actions.find(a=>a[2]==="MEDICAL_REVIEW" && a[4]==="APPROVE");
  medicalAction[10]="qc";
  assert.equal((await review.previewCaseFinalization(input("manager"))).ready,false);
  medicalAction[10]="medical";
  const final=await review.finalizeSafetyCase(input("manager"));
  assert.equal(final.caseVersion.version,1);
  assert.equal(row.case_status,"FINAL");
  await assert.rejects(submit(),/cannot be submitted/);
});

test("demo routes and console never report live execution when unavailable", async t => {
  const previous = process.env.CLINIXAI_DEMO_WORKSPACE_ID;
  delete process.env.CLINIXAI_DEMO_WORKSPACE_ID;
  t.after(() => {
    if (previous !== undefined) process.env.CLINIXAI_DEMO_WORKSPACE_ID = previous;
  });
  for (const [route, method] of [
    ["api/packages/search","GET"], ["api/packages/history","GET"], ["api/packages/audit","GET"],
    ["api/packages/action","POST"], ["api/jobs/status","GET"], ["api/jobs/status","POST"],
    ["api/notifications/list","GET"], ["api/reporting/dashboard","GET"],
    ["api/search/global","POST"], ["test-console/run","POST"],
  ]) {
    const handler = await import("@/app/"+route+"/route");
    const response = await handler[method]({});
    assert.equal(response.status,503,route);
    const body = await response.json();
    assert.equal(body.success ?? body.ok,false,route);
  }
});

test("uncredentialed requests stop at the identity guard", async () => {
  globalThis.testPool = {query:async()=>assert.fail("unexpected database query")};
  for (const [route, method] of [
    ...["workflow/list","api/workflow/list","api/workflow/timeline","api/workflow/package/[packageId]",
        "api/screening/list","api/screening/export","screening/export-intake","api/admin/settings"].map(route=>[route,"GET"]),
    ...["submit-qc","reviews/qc","reviews/medical","finalization"].map(name=>["api/safety/cases/[caseId]/"+name,"POST"]),
  ]) {
    const handler=await import("@/app/"+route+"/route");
    const response=await handler[method]({cookies:{get:()=>undefined}});
    assert.equal(response.status,401,route);
  }
});
