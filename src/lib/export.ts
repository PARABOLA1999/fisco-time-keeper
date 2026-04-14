import * as XLSX from "xlsx";
import { TimesheetRow, StaffRow } from "@/lib/store";

export function exportTimesheetXLSX(entries: TimesheetRow[], staff: StaffRow, period: string) {
  const data = entries.map(e => ({
    "Full Name": e.full_name,
    "Place of Work": e.place_of_work,
    "Gender": e.gender,
    "Days Worked": e.days_worked.join(", "),
    "Job Hours": e.job_hours,
    "Resumption Time": e.resumption_time,
    "Closing Time": e.closing_time,
    "Cover Shift": e.cover_shift || "",
    "Total Hours": e.total_hours,
    "Date": e.entry_date,
  }));

  const ws = XLSX.utils.json_to_sheet(data);
  ws["!cols"] = [
    { wch: 20 }, { wch: 22 }, { wch: 8 }, { wch: 30 },
    { wch: 10 }, { wch: 16 }, { wch: 14 }, { wch: 14 },
    { wch: 12 }, { wch: 12 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Timesheet");

  const totalHours = entries.reduce((sum, e) => sum + e.total_hours, 0);
  const summaryData = [
    { Label: "Employee", Value: staff.full_name },
    { Label: "Period", Value: period },
    { Label: "Total Entries", Value: entries.length },
    { Label: "Total Hours", Value: totalHours },
  ];
  const ws2 = XLSX.utils.json_to_sheet(summaryData);
  ws2["!cols"] = [{ wch: 16 }, { wch: 30 }];
  XLSX.utils.book_append_sheet(wb, ws2, "Summary");

  XLSX.writeFile(wb, `Fisco_Timesheet_${staff.full_name.replace(/\s/g, "_")}_${period}.xlsx`);
}
