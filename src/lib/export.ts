import * as XLSX from "xlsx";
import { TimesheetEntry, Staff } from "@/types";

export function exportTimesheetXLSX(entries: TimesheetEntry[], staff: Staff, period: string) {
  const data = entries.map(e => ({
    "Full Name": e.fullName,
    "Place of Work": e.placeOfWork,
    "Gender": e.gender,
    "Days Worked": e.daysWorked.join(", "),
    "Job Hours": e.jobHours,
    "Resumption Time": e.resumptionTime,
    "Closing Time": e.closingTime,
    "Cover Shift": e.coverShift || "",
    "Total Hours": e.totalHours,
    "Date": e.date,
  }));

  const ws = XLSX.utils.json_to_sheet(data);

  // Set column widths
  ws["!cols"] = [
    { wch: 20 }, { wch: 22 }, { wch: 8 }, { wch: 30 },
    { wch: 10 }, { wch: 16 }, { wch: 14 }, { wch: 14 },
    { wch: 12 }, { wch: 12 },
  ];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Timesheet");

  // Add summary sheet
  const totalHours = entries.reduce((sum, e) => sum + e.totalHours, 0);
  const summaryData = [
    { Label: "Employee", Value: staff.fullName },
    { Label: "Period", Value: period },
    { Label: "Total Entries", Value: entries.length },
    { Label: "Total Hours", Value: totalHours },
  ];
  const ws2 = XLSX.utils.json_to_sheet(summaryData);
  ws2["!cols"] = [{ wch: 16 }, { wch: 30 }];
  XLSX.utils.book_append_sheet(wb, ws2, "Summary");

  XLSX.writeFile(wb, `Fisco_Timesheet_${staff.fullName.replace(/\s/g, "_")}_${period}.xlsx`);
}
