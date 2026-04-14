import { useState, useRef } from "react";
import { db } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { toast } from "sonner";
import { Upload, FileSpreadsheet, X, Download } from "lucide-react";

const downloadTemplate = () => {
  const rows = [
    "full_name,code,gender,role",
    "John Smith,STF001,MALE,staff",
    "Jane Doe,STF002,FEMALE,staff",
    "Admin User,ADM001,MALE,admin",
  ];
  const blob = new Blob([rows.join("\n")], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "fisco_staff_template.csv";
  a.click();
  URL.revokeObjectURL(url);
};

interface BulkUploadProps {
  onComplete: () => void;
}

const BulkStaffUpload = ({ onComplete }: BulkUploadProps) => {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<Array<{ full_name: string; code: string; gender: "MALE" | "FEMALE"; role: "staff" | "admin" }>>([]);
  const [uploading, setUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const parseCSV = (text: string) => {
    const lines = text.trim().split("\n").filter(l => l.trim());
    if (lines.length < 2) { toast.error("CSV must have a header row and at least one data row"); return; }

    const header = lines[0].toLowerCase().split(",").map(h => h.trim());
    const nameIdx = header.findIndex(h => h.includes("name"));
    const codeIdx = header.findIndex(h => h.includes("code"));
    const genderIdx = header.findIndex(h => h.includes("gender"));
    const roleIdx = header.findIndex(h => h.includes("role"));

    if (nameIdx === -1 || codeIdx === -1) {
      toast.error("CSV must have 'name' and 'code' columns");
      return;
    }

    const rows = lines.slice(1).map(line => {
      const cols = line.split(",").map(c => c.trim().replace(/^["']|["']$/g, ""));
      const gender = genderIdx !== -1 && cols[genderIdx]?.toUpperCase() === "FEMALE" ? "FEMALE" as const : "MALE" as const;
      const role = roleIdx !== -1 && cols[roleIdx]?.toLowerCase() === "admin" ? "admin" as const : "staff" as const;
      return {
        full_name: cols[nameIdx] || "",
        code: (cols[codeIdx] || "").toUpperCase(),
        gender,
        role,
      };
    }).filter(r => r.full_name && r.code);

    if (rows.length === 0) { toast.error("No valid rows found"); return; }
    setPreview(rows);
  };

  const handleFile = (f: File) => {
    setFile(f);
    const reader = new FileReader();
    reader.onload = (e) => parseCSV(e.target?.result as string);
    reader.readAsText(f);
  };

  const handleUpload = async () => {
    if (preview.length === 0) return;
    setUploading(true);
    let success = 0;
    let failed = 0;
    for (const row of preview) {
      try {
        await db.addStaff(row);
        success++;
      } catch {
        failed++;
      }
    }
    setUploading(false);
    setFile(null);
    setPreview([]);
    toast.success(`${success} staff added${failed > 0 ? `, ${failed} failed (duplicate codes?)` : ""}`);
    onComplete();
  };

  const clear = () => { setFile(null); setPreview([]); };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="text-base flex items-center gap-2">
          <Upload className="w-4 h-4" />Bulk Upload Staff
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {!file ? (
          <>
            <p className="text-xs text-muted-foreground">
              Upload a CSV with columns: <span className="font-mono">full_name, code, gender, role</span><br />
              Gender and role are optional — defaults to MALE / staff.
            </p>
            <Button variant="outline" className="w-full gap-2" onClick={downloadTemplate}>
              <Download className="w-4 h-4" />Download CSV Template
            </Button>
            <input ref={inputRef} type="file" accept=".csv,.txt" className="hidden" onChange={e => e.target.files?.[0] && handleFile(e.target.files[0])} />
            <Button variant="outline" className="w-full gap-2" onClick={() => inputRef.current?.click()}>
              <FileSpreadsheet className="w-4 h-4" />Select CSV File to Upload
            </Button>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between bg-muted p-2 rounded-lg">
              <span className="text-sm font-medium truncate">{file.name}</span>
              <Button variant="ghost" size="icon" onClick={clear} className="h-6 w-6"><X className="w-3 h-3" /></Button>
            </div>
            {preview.length > 0 && (
              <>
                <div className="max-h-40 overflow-y-auto border rounded-lg">
                  <table className="w-full text-xs">
                    <thead className="bg-muted sticky top-0">
                      <tr><th className="p-1.5 text-left">Name</th><th className="p-1.5 text-left">Code</th><th className="p-1.5 text-left">Gender</th><th className="p-1.5 text-left">Role</th></tr>
                    </thead>
                    <tbody>
                      {preview.map((r, i) => (
                        <tr key={i} className="border-t">
                          <td className="p-1.5">{r.full_name}</td>
                          <td className="p-1.5 font-mono">{r.code}</td>
                          <td className="p-1.5">{r.gender}</td>
                          <td className="p-1.5">{r.role}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <Button onClick={handleUpload} disabled={uploading} className="w-full gap-2">
                  <Upload className="w-4 h-4" />{uploading ? "Uploading..." : `Upload ${preview.length} Staff`}
                </Button>
              </>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
};

export default BulkStaffUpload;
