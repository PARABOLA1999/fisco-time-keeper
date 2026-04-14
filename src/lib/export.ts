import * as XLSX from "xlsx";
import { TimesheetRow, StaffRow } from "@/lib/store";

type StaffWithEntries = { staff: StaffRow; entries: TimesheetRow[] };

// ── Full Breakdown ────────────────────────────────────────────────────────────
// One sheet per employee with all their timesheet entries, plus a summary sheet.
export function exportBreakdownXLSX(data: StaffWithEntries[], period: string) {
  const wb = XLSX.utils.book_new();

  for (const { staff, entries } of data) {
    const rows = entries.map(e => ({
      "Date": e.entry_date,
      "Day": e.days_worked.join(", "),
      "Place of Work": e.place_of_work,
      "Job Hours": e.job_hours,
      "From": e.resumption_time,
      "To": e.closing_time,
      "Cover Shift": e.cover_shift || "",
      "Total Hours": e.total_hours,
    }));

    const ws = XLSX.utils.json_to_sheet(rows);
    ws["!cols"] = [
      { wch: 12 }, { wch: 12 }, { wch: 26 }, { wch: 10 },
      { wch: 8 }, { wch: 8 }, { wch: 18 }, { wch: 12 },
    ];

    // Sheet name max 31 chars, strip invalid chars
    const sheetName = staff.full_name.replace(/[:\\/?*[\]]/g, "").slice(0, 31);
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
  }

  // Summary sheet
  const summaryRows = data.map(({ staff, entries }) => ({
    "Employee": staff.full_name,
    "Code": staff.code,
    "Gender": staff.gender,
    "Total Entries": entries.length,
    "Total Hours": entries.reduce((s, e) => s + e.total_hours, 0),
  }));
  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  wsSummary["!cols"] = [{ wch: 22 }, { wch: 10 }, { wch: 8 }, { wch: 14 }, { wch: 12 }];
  XLSX.utils.book_append_sheet(wb, wsSummary, "Summary");

  XLSX.writeFile(wb, `Fisco_Timesheet_Breakdown_${period}.xlsx`);
}

// ── Total Hours Summary ───────────────────────────────────────────────────────
// One sheet showing just the total hours per employee for the period.
export function exportTotalHoursXLSX(data: StaffWithEntries[], period: string) {
  const wb = XLSX.utils.book_new();

  const rows = data.map(({ staff, entries }) => ({
    "Employee": staff.full_name,
    "Code": staff.code,
    "Gender": staff.gender,
    "Total Hours": entries.reduce((s, e) => s + e.total_hours, 0),
    "Total Entries": entries.length,
  }));

  const ws = XLSX.utils.json_to_sheet(rows);
  ws["!cols"] = [{ wch: 22 }, { wch: 10 }, { wch: 8 }, { wch: 12 }, { wch: 14 }];
  XLSX.utils.book_append_sheet(wb, ws, "Total Hours");

  XLSX.writeFile(wb, `Fisco_Timesheet_TotalHours_${period}.xlsx`);
}

// ── Legacy single-staff export (used by StaffTimesheet self-export) ───────────
export function exportTimesheetXLSX(entries: TimesheetRow[], staff: StaffRow, period: string) {
  exportBreakdownXLSX([{ staff, entries }], period);
}
