import type { NextRequest } from "next/server";
import { routeErrorResponse } from "@/lib/api/route-error";
import { NEXUS_MODULES } from "@/lib/nexus/modules";
import { PERMISSIONS } from "@/lib/rbac/permissions";
import { requireWorkspaceModulePermission } from "@/lib/rbac/workspace-guard";
import { screeningRows } from "@/lib/literature/workflow/package-inventory";
import { NextResponse } from "next/server";

function csvEscape(value: unknown) {
  const text = Array.isArray(value) ? value.join("; ") : String(value ?? "");
  return `"${text.replaceAll('"', '""')}"`;
}

export async function GET(request: NextRequest) {
  let principal;
  try {
    principal = await requireWorkspaceModulePermission(
      request, NEXUS_MODULES.LITERATURE, PERMISSIONS.SEARCH_EXPORT,
    );
  } catch (error) {
    return routeErrorResponse(error);
  }
  try {
    const rows = (await screeningRows(principal)).map(({ hit, row }) => ({
          pmid: row.pmid,
          title: hit.title,
          product: hit.product_name || row.company_suspect_drugs?.[0],
          country: hit.country_of_interest,
          author: hit.primary_author,
          confidence: hit.confidence_score,
          company_suspect_drugs: row.company_suspect_drugs,
          active_mah: row.active_mah,
          co_suspect_drugs: row.co_suspect_drugs,
          concomitant_medications: row.concomitant_medications,
          treatment_medications: row.treatment_medications,
          clinical_events: row.clinical_events,
          special_situations: row.special_situations,
          event_severity: row.event_severity,
          seriousness: row.seriousness,
          patient_safety: row.patient_safety,
          patient_identification_pii: row.patient_identification_pii,
          coi: row.coi,
          screening_decision: row.screening_decision,
          flags: row.flags,
          generated_at: row.generated_at,
    }));
    return csvResponse(rows);
  } catch {
    return NextResponse.json({ error: "Screening export unavailable." }, { status: 503 });
  }
}

function csvResponse(rows: Array<Record<string, unknown>>) {
  const headers = [
    "PMID",
    "Title",
    "Product",
    "Country",
    "Author",
    "Confidence",
    "Company Suspect Drugs",
    "Active MAH",
    "Co-Suspect Drugs",
    "Concomitant Medications",
    "Treatment Medications",
    "Clinical Events",
    "Special Situations",
    "Event Severity",
    "Seriousness",
    "Patient Safety",
    "Patient Identification / PII",
    "COI",
    "Screening Decision",
    "Flags",
    "Generated At",
  ];

  const csvRows = [
    headers.map(csvEscape).join(","),
    ...rows.map((row) =>
      [
        row.pmid,
        row.title,
        row.product,
        row.country,
        row.author,
        row.confidence,
        row.company_suspect_drugs,
        row.active_mah,
        row.co_suspect_drugs,
        row.concomitant_medications,
        row.treatment_medications,
        row.clinical_events,
        row.special_situations,
        row.event_severity,
        row.seriousness,
        row.patient_safety,
        row.patient_identification_pii,
        row.coi,
        row.screening_decision,
        row.flags,
        row.generated_at,
      ]
        .map(csvEscape)
        .join(",")
    ),
  ];

  return new NextResponse(csvRows.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="clinixai-screening-report.csv"`,
    },
  });
}
