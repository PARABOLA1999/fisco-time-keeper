import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { db, StaffRow, JobRow, JobAssignmentRow, OrgRow, TimesheetRow } from "@/lib/store";
import { exportBreakdownXLSX, exportTotalHoursXLSX } from "@/lib/export";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import {
  Plus, Trash2, LogOut, Users, Briefcase, FileSpreadsheet, Building2,
  Download, ClipboardCheck, CheckSquare, ShieldCheck, ShieldOff,
  Pencil, X, Check, UserX, UserCheck, TrendingUp, TrendingDown, LayoutList,
} from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import BulkStaffUpload from "@/components/BulkStaffUpload";

// ── Date helpers ───────────────────────────────────────────────────────────────
const getMondayStr = (dateStr: string): string => {
  const d = new Date(dateStr + "T12:00:00");
  const day = d.getDay();
  const monday = new Date(d);
  monday.setDate(d.getDate() - day + (day === 0 ? -6 : 1));
  return monday.toISOString().slice(0, 10);
};
const getSundayStr = (mondayStr: string): string => {
  const d = new Date(mondayStr + "T12:00:00");
  d.setDate(d.getDate() + 6);
  return d.toISOString().slice(0, 10);
};
const formatShort = (dateStr: string) =>
  new Date(dateStr + "T12:00:00").toLocaleDateString("en-GB", { month: "short", day: "numeric" });

const todayStr = new Date().toISOString().slice(0, 10);
const defaultSheetsMon = getMondayStr(todayStr);

type WeekOption = { mondayStr: string; label: string };
const generateWeekOptions = (): WeekOption[] => {
  const options: WeekOption[] = [];
  const base = new Date(defaultSheetsMon + "T12:00:00");
  for (let i = -10; i <= 26; i++) {
    const monday = new Date(base);
    monday.setDate(base.getDate() + i * 7);
    const mon = monday.toISOString().slice(0, 10);
    const sun = getSundayStr(mon);
    const suffix = i === 0 ? " (this week)" : i === -1 ? " (last week)" : "";
    options.push({ mondayStr: mon, label: `${formatShort(mon)} – ${formatShort(sun)}${suffix}` });
  }
  return options;
};
const SHEETS_WEEK_OPTIONS = generateWeekOptions();

const fmtH = (h: number) => {
  const w = Math.floor(h);
  const m = Math.round((h - w) * 60);
  return m === 0 ? `${w}h` : `${w}h ${m}m`;
};

// ── Edit draft types ───────────────────────────────────────────────────────────
type StaffDraft = { full_name: string; code: string; gender: "MALE" | "FEMALE"; role: "staff" | "admin"; dbs: boolean; active: boolean };
type OrgDraft = { name: string; address: string; postcode: string; details: string };
type JobDraft = { title: string; description: string; start_date: string; end_date: string; dbs_required: boolean };

const AdminDashboard = () => {
  const navigate = useNavigate();
  const [staffList, setStaffList] = useState<StaffRow[]>([]);
  const [jobs, setJobs] = useState<JobRow[]>([]);
  const [assignments, setAssignments] = useState<JobAssignmentRow[]>([]);
  const [orgs, setOrgs] = useState<OrgRow[]>([]);
  const [timesheets, setTimesheets] = useState<TimesheetRow[]>([]);
  const [loading, setLoading] = useState(false);

  // ── Timesheet check ────────────────────────────────────────────────────────
  const [selectedForCheck, setSelectedForCheck] = useState<string[]>([]);
  const [checkingBulk, setCheckingBulk] = useState(false);

  // ── Sheets week selector + view ───────────────────────────────────────────
  const [selectedSheetsWeek, setSelectedSheetsWeek] = useState(defaultSheetsMon);
  const [sheetsView, setSheetsView] = useState<"entries" | "by-staff" | "by-org">("entries");

  // ── Staff form ─────────────────────────────────────────────────────────────
  const [newName, setNewName] = useState("");
  const [newCode, setNewCode] = useState("");
  const [newGender, setNewGender] = useState<"MALE" | "FEMALE">("MALE");
  const [newRole, setNewRole] = useState<"staff" | "admin">("staff");
  const [newDbs, setNewDbs] = useState(false);

  // ── Staff inline edit ──────────────────────────────────────────────────────
  const [editingStaffId, setEditingStaffId] = useState<string | null>(null);
  const [editStaffDraft, setEditStaffDraft] = useState<StaffDraft | null>(null);
  const [savingStaff, setSavingStaff] = useState(false);

  // ── Org form ───────────────────────────────────────────────────────────────
  const [orgName, setOrgName] = useState("");
  const [orgAddress, setOrgAddress] = useState("");
  const [orgPostcode, setOrgPostcode] = useState("");
  const [orgDetails, setOrgDetails] = useState("");

  // ── Org inline edit ────────────────────────────────────────────────────────
  const [editingOrgId, setEditingOrgId] = useState<string | null>(null);
  const [editOrgDraft, setEditOrgDraft] = useState<OrgDraft | null>(null);
  const [savingOrg, setSavingOrg] = useState(false);

  // ── Job form ───────────────────────────────────────────────────────────────
  const [jobTitle, setJobTitle] = useState("");
  const [jobOrgId, setJobOrgId] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [jobStartDate, setJobStartDate] = useState("");
  const [jobEndDate, setJobEndDate] = useState("");
  const [jobDbsRequired, setJobDbsRequired] = useState(false);
  const [assignStaffIds, setAssignStaffIds] = useState<string[]>([]);

  // ── Job inline edit ────────────────────────────────────────────────────────
  const [editingJobId, setEditingJobId] = useState<string | null>(null);
  const [editJobDraft, setEditJobDraft] = useState<JobDraft | null>(null);
  const [savingJob, setSavingJob] = useState(false);

  // ── DBS warning ────────────────────────────────────────────────────────────
  const [dbsWarning, setDbsWarning] = useState<{ missingNames: string[] } | null>(null);
  const [pendingJobSubmit, setPendingJobSubmit] = useState<(() => Promise<void>) | null>(null);

  // ── Export ─────────────────────────────────────────────────────────────────
  const [exportStaffIds, setExportStaffIds] = useState<string[]>([]);
  const [exportFrom, setExportFrom] = useState("");
  const [exportTo, setExportTo] = useState("");
  const [exportMode, setExportMode] = useState<"breakdown" | "total">("breakdown");

  const reload = useCallback(async () => {
    try {
      const [s, j, a, o, t] = await Promise.all([
        db.getStaff(), db.getJobs(), db.getAssignments(), db.getOrgs(), db.getTimesheets(),
      ]);
      setStaffList(s); setJobs(j); setAssignments(a); setOrgs(o); setTimesheets(t);
    } catch { toast.error("Failed to load data"); }
  }, []);

  useEffect(() => {
    const user = sessionStorage.getItem("fisco_user");
    if (!user) { navigate("/login"); return; }
    const parsed = JSON.parse(user);
    if (parsed.role !== "admin") { navigate("/timesheet"); return; }
    reload();
  }, [navigate, reload]);

  // ── Staff ──────────────────────────────────────────────────────────────────
  const addStaff = async () => {
    if (!newName.trim() || !newCode.trim()) { toast.error("Name and code required"); return; }
    setLoading(true);
    try {
      await db.addStaff({ full_name: newName.trim(), code: newCode.trim().toUpperCase(), gender: newGender, role: newRole, dbs: newDbs });
      setNewName(""); setNewCode(""); setNewDbs(false); await reload();
      toast.success("Staff member added");
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "";
      toast.error(msg.includes("duplicate") ? "Code already exists" : "Failed to add staff");
    } finally { setLoading(false); }
  };

  const startEditStaff = (s: StaffRow) => {
    setEditingStaffId(s.id);
    setEditStaffDraft({ full_name: s.full_name, code: s.code, gender: s.gender, role: s.role, dbs: s.dbs, active: s.active });
  };
  const cancelEditStaff = () => { setEditingStaffId(null); setEditStaffDraft(null); };
  const saveEditStaff = async () => {
    if (!editingStaffId || !editStaffDraft) return;
    setSavingStaff(true);
    try {
      await db.updateStaff(editingStaffId, {
        full_name: editStaffDraft.full_name.trim(),
        code: editStaffDraft.code.trim().toUpperCase(),
        gender: editStaffDraft.gender,
        role: editStaffDraft.role,
        dbs: editStaffDraft.dbs,
        active: editStaffDraft.active,
      });
      cancelEditStaff();
      await reload();
      toast.success("Staff updated");
    } catch { toast.error("Failed to update staff"); }
    finally { setSavingStaff(false); }
  };

  const deactivateStaff = async (id: string) => {
    await db.removeStaff(id); // soft delete
    await reload();
    toast.success("Staff deactivated");
  };

  const reactivateStaff = async (id: string) => {
    await db.updateStaff(id, { active: true });
    await reload();
    toast.success("Staff reactivated");
  };

  // ── Orgs ───────────────────────────────────────────────────────────────────
  const addOrg = async () => {
    if (!orgName.trim()) { toast.error("Organization name required"); return; }
    try {
      await db.addOrg({
        name: orgName.trim(),
        address: orgAddress.trim() || undefined,
        postcode: orgPostcode.trim() || undefined,
        details: orgDetails.trim() || undefined,
      });
      setOrgName(""); setOrgAddress(""); setOrgPostcode(""); setOrgDetails(""); await reload();
      toast.success("Organization added");
    } catch { toast.error("Failed to add organization"); }
  };

  const startEditOrg = (o: OrgRow) => {
    setEditingOrgId(o.id);
    setEditOrgDraft({ name: o.name, address: o.address || "", postcode: o.postcode || "", details: o.details || "" });
  };
  const cancelEditOrg = () => { setEditingOrgId(null); setEditOrgDraft(null); };
  const saveEditOrg = async () => {
    if (!editingOrgId || !editOrgDraft) return;
    setSavingOrg(true);
    try {
      await db.updateOrg(editingOrgId, {
        name: editOrgDraft.name.trim(),
        address: editOrgDraft.address.trim() || null,
        postcode: editOrgDraft.postcode.trim() || null,
        details: editOrgDraft.details.trim() || null,
      });
      cancelEditOrg();
      await reload();
      toast.success("Organization updated");
    } catch { toast.error("Failed to update organization"); }
    finally { setSavingOrg(false); }
  };

  // ── Jobs ───────────────────────────────────────────────────────────────────
  const doCreateJob = async () => {
    const org = orgs.find(o => o.id === jobOrgId);
    const today = new Date().toISOString().slice(0, 10);
    const job = await db.addJob({
      title: jobTitle.trim(),
      location: org?.name || "",
      description: jobDescription.trim() || undefined,
      organization_id: jobOrgId,
      start_date: jobStartDate || today,
      end_date: jobEndDate || undefined,
      dbs_required: jobDbsRequired,
    });
    for (const staffId of assignStaffIds) {
      await db.addAssignment({ job_id: job.id, staff_id: staffId });
    }
    setJobTitle(""); setJobOrgId(""); setJobDescription(""); setJobStartDate(""); setJobEndDate(""); setJobDbsRequired(false); setAssignStaffIds([]);
    await reload();
    toast.success(`Job created${assignStaffIds.length > 0 ? ` and assigned to ${assignStaffIds.length} staff` : ""}`);
  };

  const addJob = async () => {
    if (!jobTitle.trim() || !jobOrgId) { toast.error("Title and organization required"); return; }
    if (jobDbsRequired && assignStaffIds.length > 0) {
      const missingDbs = assignStaffIds
        .map(id => staffList.find(s => s.id === id))
        .filter((s): s is StaffRow => !!s && !s.dbs);
      if (missingDbs.length > 0) {
        setPendingJobSubmit(() => async () => {
          try { await doCreateJob(); } catch { toast.error("Failed to create job"); }
        });
        setDbsWarning({ missingNames: missingDbs.map(s => s.full_name) });
        return;
      }
    }
    try { await doCreateJob(); } catch { toast.error("Failed to create job"); }
  };

  const startEditJob = (j: JobRow) => {
    setEditingJobId(j.id);
    setEditJobDraft({
      title: j.title,
      description: j.description || "",
      start_date: j.start_date || "",
      end_date: j.end_date || "",
      dbs_required: j.dbs_required,
    });
  };
  const cancelEditJob = () => { setEditingJobId(null); setEditJobDraft(null); };
  const saveEditJob = async () => {
    if (!editingJobId || !editJobDraft) return;
    setSavingJob(true);
    try {
      await db.updateJob(editingJobId, {
        title: editJobDraft.title.trim(),
        description: editJobDraft.description.trim() || null,
        start_date: editJobDraft.start_date || null,
        end_date: editJobDraft.end_date || null,
        dbs_required: editJobDraft.dbs_required,
      });
      cancelEditJob();
      await reload();
      toast.success("Job updated");
    } catch { toast.error("Failed to update job"); }
    finally { setSavingJob(false); }
  };

  const toggleStaffAssign = (id: string) => {
    setAssignStaffIds(prev => prev.includes(id) ? prev.filter(s => s !== id) : [...prev, id]);
  };

  // ── Export ─────────────────────────────────────────────────────────────────
  const handleExport = async () => {
    if (exportStaffIds.length === 0) { toast.error("Select at least one employee"); return; }
    if (!exportFrom || !exportTo) { toast.error("Select a date range"); return; }
    const from = new Date(exportFrom);
    const to = new Date(exportTo);
    to.setHours(23, 59, 59);
    try {
      const data = await Promise.all(
        exportStaffIds.map(async id => {
          const staff = staffList.find(s => s.id === id)!;
          const entries = await db.getTimesheetsByStaff(id);
          const filtered = entries.filter(e => {
            const d = new Date(e.entry_date);
            return d >= from && d <= to;
          });
          return { staff, entries: filtered };
        })
      );
      if (!data.some(d => d.entries.length > 0)) { toast.error("No entries found in this date range"); return; }
      const periodLabel = `${exportFrom}_to_${exportTo}`;
      if (exportMode === "total") { exportTotalHoursXLSX(data, periodLabel); } else { exportBreakdownXLSX(data, periodLabel); }
      toast.success("Timesheet exported!");
    } catch { toast.error("Failed to export"); }
  };

  const toggleExportStaff = (id: string) => {
    setExportStaffIds(prev => prev.includes(id) ? prev.filter(s => s !== id) : [...prev, id]);
  };

  // ── Bulk check ─────────────────────────────────────────────────────────────
  const toggleCheckSelect = (id: string) => {
    setSelectedForCheck(prev => prev.includes(id) ? prev.filter(i => i !== id) : [...prev, id]);
  };

  const handleBulkCheck = async () => {
    if (selectedForCheck.length === 0) return;
    setCheckingBulk(true);
    try {
      await db.markChecked(selectedForCheck);
      setSelectedForCheck([]);
      await reload();
      toast.success(`${selectedForCheck.length} ${selectedForCheck.length === 1 ? "entry" : "entries"} marked as checked`);
    } catch { toast.error("Failed to mark entries"); }
    finally { setCheckingBulk(false); }
  };

  // ── Derived ────────────────────────────────────────────────────────────────
  const uncheckedTimesheets = timesheets.filter(t => !t.checked);
  const activeStaffMembers = staffList.filter(s => s.role === "staff" && s.active !== false);
  const sheetsFrom = selectedSheetsWeek;
  const sheetsTo = getSundayStr(selectedSheetsWeek);
  const sheetsInRange = timesheets.filter(t => t.entry_date >= sheetsFrom && t.entry_date <= sheetsTo);
  const submittedStaffIds = new Set(sheetsInRange.map(t => t.staff_id));
  const pendingStaff = activeStaffMembers.filter(s => !submittedStaffIds.has(s.id));
  const submittedStaff = activeStaffMembers.filter(s => submittedStaffIds.has(s.id));

  // Staff hours summary for selected week
  const staffHoursSummary = Array.from(
    sheetsInRange.reduce((map, t) => {
      const existing = map.get(t.staff_id) ?? { staffId: t.staff_id, name: staffList.find(s => s.id === t.staff_id)?.full_name ?? t.full_name, hours: 0, entries: 0 };
      existing.hours = Math.round((existing.hours + t.total_hours) * 100) / 100;
      existing.entries += 1;
      return map.set(t.staff_id, existing);
    }, new Map<string, { staffId: string; name: string; hours: number; entries: number }>())
  ).map(([, v]) => v).sort((a, b) => b.hours - a.hours);

  const topWorkers = staffHoursSummary.slice(0, 5);
  const bottomWorkers = [...staffHoursSummary].sort((a, b) => a.hours - b.hours).slice(0, 5);

  // Org hours summary for selected week
  const orgHoursSummary = Array.from(
    sheetsInRange.reduce((map, t) => {
      const key = t.place_of_work;
      const existing = map.get(key) ?? { org: key, hours: 0, staffIds: new Set<string>() };
      existing.hours = Math.round((existing.hours + t.total_hours) * 100) / 100;
      existing.staffIds.add(t.staff_id);
      return map.set(key, existing);
    }, new Map<string, { org: string; hours: number; staffIds: Set<string> }>())
  ).map(([, v]) => ({ org: v.org, hours: v.hours, staffCount: v.staffIds.size }))
    .sort((a, b) => b.hours - a.hours);

  const logout = () => { sessionStorage.removeItem("fisco_user"); navigate("/"); };

  return (
    <>
      <AlertDialog open={!!dbsWarning} onOpenChange={open => { if (!open) { setDbsWarning(null); setPendingJobSubmit(null); } }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>DBS Warning</AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div className="space-y-2">
                <p>This job requires DBS clearance, but the following assigned staff do not have it:</p>
                <ul className="list-disc list-inside space-y-1">
                  {dbsWarning?.missingNames.map(name => (
                    <li key={name} className="text-sm font-medium text-destructive">{name}</li>
                  ))}
                </ul>
                <p>Do you want to continue creating the job anyway, or go back and reassign?</p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => { setDbsWarning(null); setPendingJobSubmit(null); }}>Go Back</AlertDialogCancel>
            <AlertDialogAction
              className="bg-destructive hover:bg-destructive/90"
              onClick={async () => {
                setDbsWarning(null);
                if (pendingJobSubmit) await pendingJobSubmit();
                setPendingJobSubmit(null);
              }}
            >
              Continue Anyway
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <div className="min-h-screen bg-background safe-bottom pb-8">
        <div className="bg-primary px-4 pt-4 pb-6">
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-xl font-bold text-primary-foreground">FISCO Admin</h1>
              <p className="text-primary-foreground/60 text-xs">Management Dashboard</p>
            </div>
            <Button variant="ghost" size="sm" onClick={logout} className="text-primary-foreground/80 hover:text-primary-foreground hover:bg-primary-foreground/10">
              <LogOut className="w-4 h-4" />
            </Button>
          </div>
        </div>

        <div className="px-4 -mt-3">
          <Tabs defaultValue="orgs" className="w-full">
            <TabsList className="w-full grid grid-cols-5 h-11">
              <TabsTrigger value="orgs" className="text-xs gap-1"><Building2 className="w-3 h-3" />Orgs</TabsTrigger>
              <TabsTrigger value="jobs" className="text-xs gap-1"><Briefcase className="w-3 h-3" />Jobs</TabsTrigger>
              <TabsTrigger value="staff" className="text-xs gap-1"><Users className="w-3 h-3" />Staff</TabsTrigger>
              <TabsTrigger value="timesheets" className="text-xs gap-1"><ClipboardCheck className="w-3 h-3" />Sheets</TabsTrigger>
              <TabsTrigger value="export" className="text-xs gap-1"><FileSpreadsheet className="w-3 h-3" />Export</TabsTrigger>
            </TabsList>

            {/* ── ORGANIZATIONS TAB ── */}
            <TabsContent value="orgs" className="space-y-4 mt-4">
              <Card>
                <CardHeader className="pb-3"><CardTitle className="text-base">Add Organization</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <Input placeholder="Organization Name *" value={orgName} onChange={e => setOrgName(e.target.value)} />
                  <div className="grid grid-cols-2 gap-3">
                    <Input placeholder="Address (optional)" value={orgAddress} onChange={e => setOrgAddress(e.target.value)} />
                    <Input placeholder="Postcode (optional)" value={orgPostcode} onChange={e => setOrgPostcode(e.target.value)} className="uppercase" />
                  </div>
                  <Textarea placeholder="Details / notes (optional)" value={orgDetails} onChange={e => setOrgDetails(e.target.value)} className="min-h-[60px]" />
                  <Button onClick={addOrg} className="w-full gap-2"><Plus className="w-4 h-4" />Add Organization</Button>
                </CardContent>
              </Card>

              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-muted-foreground px-1">Organizations ({orgs.length})</h3>
                {orgs.map(o => (
                  <Card key={o.id}>
                    <CardContent className="p-3">
                      {editingOrgId === o.id && editOrgDraft ? (
                        <div className="space-y-2">
                          <Input placeholder="Name *" value={editOrgDraft.name} onChange={e => setEditOrgDraft(d => d ? { ...d, name: e.target.value } : d)} />
                          <div className="grid grid-cols-2 gap-2">
                            <Input placeholder="Address" value={editOrgDraft.address} onChange={e => setEditOrgDraft(d => d ? { ...d, address: e.target.value } : d)} />
                            <Input placeholder="Postcode" value={editOrgDraft.postcode} onChange={e => setEditOrgDraft(d => d ? { ...d, postcode: e.target.value } : d)} className="uppercase" />
                          </div>
                          <Textarea placeholder="Details" value={editOrgDraft.details} onChange={e => setEditOrgDraft(d => d ? { ...d, details: e.target.value } : d)} className="min-h-[50px]" />
                          <div className="flex gap-2">
                            <Button size="sm" className="flex-1 h-8 text-xs gap-1" onClick={saveEditOrg} disabled={savingOrg}>
                              <Check className="w-3 h-3" />{savingOrg ? "Saving..." : "Save"}
                            </Button>
                            <Button size="sm" variant="outline" className="flex-1 h-8 text-xs gap-1" onClick={cancelEditOrg}>
                              <X className="w-3 h-3" />Cancel
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="flex items-center justify-between">
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2 flex-wrap">
                              <p className="font-medium text-sm">{o.name}</p>
                              {o.postcode && <Badge variant="outline" className="text-xs font-mono">{o.postcode}</Badge>}
                            </div>
                            {o.address && <p className="text-xs text-muted-foreground truncate">{o.address}</p>}
                            {o.details && <p className="text-xs text-muted-foreground/70 truncate">{o.details}</p>}
                          </div>
                          <div className="flex items-center gap-1 shrink-0 ml-2">
                            <Button variant="ghost" size="icon" onClick={() => startEditOrg(o)} className="h-8 w-8 text-muted-foreground hover:text-foreground">
                              <Pencil className="w-3.5 h-3.5" />
                            </Button>
                            <Button variant="ghost" size="icon" onClick={async () => { await db.removeOrg(o.id); reload(); }} className="text-destructive h-8 w-8">
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        </div>
                      )}
                    </CardContent>
                  </Card>
                ))}
                {orgs.length === 0 && <p className="text-sm text-muted-foreground text-center py-4">No organizations yet.</p>}
              </div>
            </TabsContent>

            {/* ── JOBS TAB ── */}
            <TabsContent value="jobs" className="space-y-4 mt-4">
              <Card>
                <CardHeader className="pb-3"><CardTitle className="text-base">Create Job</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <Input placeholder="Job Title" value={jobTitle} onChange={e => setJobTitle(e.target.value)} />
                  <Select value={jobOrgId} onValueChange={setJobOrgId}>
                    <SelectTrigger><SelectValue placeholder="Select Organization" /></SelectTrigger>
                    <SelectContent>
                      {orgs.map(o => (
                        <SelectItem key={o.id} value={o.id}>{o.name}{o.postcode ? ` · ${o.postcode}` : ""}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Textarea placeholder="Description (optional)" value={jobDescription} onChange={e => setJobDescription(e.target.value)} className="min-h-[60px]" />
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-muted-foreground">Job Date / Range <span className="font-normal">(leave blank to use today)</span></label>
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1">
                        <label className="text-xs text-muted-foreground">Start Date</label>
                        <Input type="date" value={jobStartDate} onChange={e => setJobStartDate(e.target.value)} />
                      </div>
                      <div className="space-y-1">
                        <label className="text-xs text-muted-foreground">End Date (optional)</label>
                        <Input type="date" value={jobEndDate} onChange={e => setJobEndDate(e.target.value)} />
                      </div>
                    </div>
                  </div>
                  <label className="flex items-center gap-3 p-2.5 border rounded-lg cursor-pointer hover:bg-muted/50 transition-colors">
                    <input type="checkbox" checked={jobDbsRequired} onChange={e => setJobDbsRequired(e.target.checked)} className="rounded" />
                    <div>
                      <p className="text-sm font-medium">DBS Required</p>
                      <p className="text-xs text-muted-foreground">Only staff with DBS clearance should be assigned</p>
                    </div>
                  </label>
                  <div className="space-y-2">
                    <label className="text-sm font-medium text-muted-foreground">Assign Staff (optional)</label>
                    <div className="max-h-40 overflow-y-auto border rounded-lg divide-y">
                      {activeStaffMembers.map(s => (
                        <label key={s.id} className="flex items-center gap-3 p-2.5 cursor-pointer hover:bg-muted/50 transition-colors">
                          <input type="checkbox" checked={assignStaffIds.includes(s.id)} onChange={() => toggleStaffAssign(s.id)} className="rounded border-border" />
                          <span className="text-sm flex-1">{s.full_name}</span>
                          {s.dbs ? <ShieldCheck className="w-4 h-4 text-green-600 shrink-0" /> : <ShieldOff className="w-4 h-4 text-muted-foreground/50 shrink-0" />}
                          <Badge variant="outline" className="text-xs font-mono">{s.code}</Badge>
                        </label>
                      ))}
                      {activeStaffMembers.length === 0 && <p className="text-xs text-muted-foreground text-center py-3">No active staff members yet</p>}
                    </div>
                    {assignStaffIds.length > 0 && <p className="text-xs text-muted-foreground">{assignStaffIds.length} staff selected</p>}
                  </div>
                  <Button onClick={addJob} className="w-full gap-2"><Plus className="w-4 h-4" />Create Job</Button>
                </CardContent>
              </Card>

              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-muted-foreground px-1">Jobs ({jobs.length})</h3>
                {jobs.map(j => {
                  const org = orgs.find(o => o.id === j.organization_id);
                  const jobAssignments = assignments.filter(a => a.job_id === j.id);
                  const assignedStaff = jobAssignments.map(a => staffList.find(s => s.id === a.staff_id)).filter(Boolean);
                  return (
                    <Card key={j.id}>
                      <CardContent className="p-3">
                        {editingJobId === j.id && editJobDraft ? (
                          <div className="space-y-2">
                            <Input placeholder="Job Title *" value={editJobDraft.title} onChange={e => setEditJobDraft(d => d ? { ...d, title: e.target.value } : d)} />
                            <Textarea placeholder="Description" value={editJobDraft.description} onChange={e => setEditJobDraft(d => d ? { ...d, description: e.target.value } : d)} className="min-h-[50px]" />
                            <div className="grid grid-cols-2 gap-2">
                              <div className="space-y-1">
                                <label className="text-xs text-muted-foreground">Start Date</label>
                                <Input type="date" value={editJobDraft.start_date} onChange={e => setEditJobDraft(d => d ? { ...d, start_date: e.target.value } : d)} />
                              </div>
                              <div className="space-y-1">
                                <label className="text-xs text-muted-foreground">End Date</label>
                                <Input type="date" value={editJobDraft.end_date} onChange={e => setEditJobDraft(d => d ? { ...d, end_date: e.target.value } : d)} />
                              </div>
                            </div>
                            <label className="flex items-center gap-2 cursor-pointer">
                              <input type="checkbox" checked={editJobDraft.dbs_required} onChange={e => setEditJobDraft(d => d ? { ...d, dbs_required: e.target.checked } : d)} className="rounded" />
                              <span className="text-sm">DBS Required</span>
                            </label>
                            <div className="flex gap-2">
                              <Button size="sm" className="flex-1 h-8 text-xs gap-1" onClick={saveEditJob} disabled={savingJob}>
                                <Check className="w-3 h-3" />{savingJob ? "Saving..." : "Save"}
                              </Button>
                              <Button size="sm" variant="outline" className="flex-1 h-8 text-xs gap-1" onClick={cancelEditJob}>
                                <X className="w-3 h-3" />Cancel
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-start justify-between">
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="font-medium text-sm">{j.title}</p>
                                <Badge variant="outline" className="text-xs font-normal">
                                  Created {new Date(j.created_at).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                                </Badge>
                                {j.dbs_required && (
                                  <Badge className="text-xs gap-1 bg-amber-500 hover:bg-amber-500"><ShieldCheck className="w-3 h-3" />DBS Required</Badge>
                                )}
                              </div>
                              {(j.start_date || j.end_date) && (
                                <p className="text-xs text-muted-foreground mt-0.5">
                                  {j.start_date && new Date(j.start_date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}
                                  {j.end_date && ` → ${new Date(j.end_date).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}`}
                                </p>
                              )}
                              {org && <p className="text-xs text-muted-foreground mt-0.5">{org.name}{org.postcode ? ` · ${org.postcode}` : ""}</p>}
                              {j.description && <p className="text-xs text-muted-foreground/70 mt-0.5 truncate">{j.description}</p>}
                              {assignedStaff.length > 0 && (
                                <div className="flex flex-wrap gap-1 mt-1.5">
                                  {assignedStaff.map(s => <Badge key={s!.id} variant="secondary" className="text-xs">{s!.full_name}</Badge>)}
                                </div>
                              )}
                            </div>
                            <div className="flex items-center gap-1 shrink-0 ml-2">
                              <Button variant="ghost" size="icon" onClick={() => startEditJob(j)} className="h-8 w-8 text-muted-foreground hover:text-foreground">
                                <Pencil className="w-3.5 h-3.5" />
                              </Button>
                              <Button variant="ghost" size="icon" onClick={async () => { await db.removeJob(j.id); reload(); }} className="text-destructive h-8 w-8">
                                <Trash2 className="w-4 h-4" />
                              </Button>
                            </div>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
                {jobs.length === 0 && <p className="text-sm text-muted-foreground text-center py-4">No jobs yet.</p>}
              </div>
            </TabsContent>

            {/* ── STAFF TAB ── */}
            <TabsContent value="staff" className="space-y-4 mt-4">
              <Card>
                <CardHeader className="pb-3"><CardTitle className="text-base">Add New Staff</CardTitle></CardHeader>
                <CardContent className="space-y-3">
                  <Input placeholder="Full Name" value={newName} onChange={e => setNewName(e.target.value)} />
                  <Input placeholder="Staff Code (e.g. STF001)" value={newCode} onChange={e => setNewCode(e.target.value)} className="font-mono uppercase" />
                  <div className="grid grid-cols-2 gap-3">
                    <Select value={newGender} onValueChange={(v: "MALE" | "FEMALE") => setNewGender(v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent><SelectItem value="MALE">Male</SelectItem><SelectItem value="FEMALE">Female</SelectItem></SelectContent>
                    </Select>
                    <Select value={newRole} onValueChange={(v: "staff" | "admin") => setNewRole(v)}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent><SelectItem value="staff">Staff</SelectItem><SelectItem value="admin">Admin</SelectItem></SelectContent>
                    </Select>
                  </div>
                  <label className="flex items-center gap-3 p-2.5 border rounded-lg cursor-pointer hover:bg-muted/50 transition-colors">
                    <input type="checkbox" checked={newDbs} onChange={e => setNewDbs(e.target.checked)} className="rounded" />
                    <div>
                      <p className="text-sm font-medium">DBS Checked</p>
                      <p className="text-xs text-muted-foreground">Staff member has a valid DBS certificate</p>
                    </div>
                  </label>
                  <Button onClick={addStaff} disabled={loading} className="w-full gap-2"><Plus className="w-4 h-4" />Add Staff</Button>
                </CardContent>
              </Card>

              <BulkStaffUpload onComplete={reload} />

              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-muted-foreground px-1">
                  Staff List ({staffList.filter(s => s.active !== false).length} active
                  {staffList.filter(s => s.active === false).length > 0 && `, ${staffList.filter(s => s.active === false).length} inactive`})
                </h3>
                {staffList.map(s => {
                  const isInactive = s.active === false;
                  return (
                    <Card key={s.id} className={isInactive ? "opacity-60" : ""}>
                      <CardContent className="p-3">
                        {editingStaffId === s.id && editStaffDraft ? (
                          <div className="space-y-2">
                            <Input placeholder="Full Name *" value={editStaffDraft.full_name} onChange={e => setEditStaffDraft(d => d ? { ...d, full_name: e.target.value } : d)} />
                            <Input placeholder="Staff Code *" value={editStaffDraft.code} onChange={e => setEditStaffDraft(d => d ? { ...d, code: e.target.value } : d)} className="font-mono uppercase" />
                            <div className="grid grid-cols-2 gap-2">
                              <Select value={editStaffDraft.gender} onValueChange={(v: "MALE" | "FEMALE") => setEditStaffDraft(d => d ? { ...d, gender: v } : d)}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent><SelectItem value="MALE">Male</SelectItem><SelectItem value="FEMALE">Female</SelectItem></SelectContent>
                              </Select>
                              <Select value={editStaffDraft.role} onValueChange={(v: "staff" | "admin") => setEditStaffDraft(d => d ? { ...d, role: v } : d)}>
                                <SelectTrigger><SelectValue /></SelectTrigger>
                                <SelectContent><SelectItem value="staff">Staff</SelectItem><SelectItem value="admin">Admin</SelectItem></SelectContent>
                              </Select>
                            </div>
                            <div className="flex gap-4 items-center">
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input type="checkbox" checked={editStaffDraft.dbs} onChange={e => setEditStaffDraft(d => d ? { ...d, dbs: e.target.checked } : d)} className="rounded" />
                                <span className="text-sm">DBS</span>
                              </label>
                              <label className="flex items-center gap-2 cursor-pointer">
                                <input type="checkbox" checked={editStaffDraft.active} onChange={e => setEditStaffDraft(d => d ? { ...d, active: e.target.checked } : d)} className="rounded" />
                                <span className="text-sm">Active</span>
                              </label>
                            </div>
                            <div className="flex gap-2">
                              <Button size="sm" className="flex-1 h-8 text-xs gap-1" onClick={saveEditStaff} disabled={savingStaff}>
                                <Check className="w-3 h-3" />{savingStaff ? "Saving..." : "Save"}
                              </Button>
                              <Button size="sm" variant="outline" className="flex-1 h-8 text-xs gap-1" onClick={cancelEditStaff}>
                                <X className="w-3 h-3" />Cancel
                              </Button>
                            </div>
                          </div>
                        ) : (
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="font-medium text-sm">{s.full_name}</p>
                              <div className="flex gap-2 mt-1 flex-wrap">
                                <Badge variant="outline" className="text-xs font-mono">{s.code}</Badge>
                                <Badge variant={s.role === "admin" ? "default" : "secondary"} className="text-xs">{s.role}</Badge>
                                {s.dbs
                                  ? <Badge className="text-xs gap-1 bg-green-600 hover:bg-green-600"><ShieldCheck className="w-3 h-3" />DBS</Badge>
                                  : <Badge variant="outline" className="text-xs gap-1 text-muted-foreground"><ShieldOff className="w-3 h-3" />No DBS</Badge>
                                }
                                {isInactive && <Badge variant="outline" className="text-xs text-muted-foreground">Inactive</Badge>}
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <Button variant="ghost" size="icon" onClick={() => startEditStaff(s)} className="h-8 w-8 text-muted-foreground hover:text-foreground">
                                <Pencil className="w-3.5 h-3.5" />
                              </Button>
                              {isInactive ? (
                                <Button variant="ghost" size="icon" onClick={() => reactivateStaff(s.id)} className="h-8 w-8 text-green-600 hover:text-green-700" title="Reactivate">
                                  <UserCheck className="w-4 h-4" />
                                </Button>
                              ) : (
                                <Button variant="ghost" size="icon" onClick={() => deactivateStaff(s.id)} className="h-8 w-8 text-destructive" title="Deactivate">
                                  <UserX className="w-4 h-4" />
                                </Button>
                              )}
                            </div>
                          </div>
                        )}
                      </CardContent>
                    </Card>
                  );
                })}
                {staffList.length === 0 && <p className="text-sm text-muted-foreground text-center py-4">No staff yet.</p>}
              </div>
            </TabsContent>

            {/* ── TIMESHEETS TAB ── */}
            <TabsContent value="timesheets" className="space-y-4 mt-4">

              {/* ── Submission Overview ── */}
              <Card>
                <CardHeader className="pb-2 pt-3">
                  <CardTitle className="text-base">Submission Overview</CardTitle>
                </CardHeader>
                <CardContent className="space-y-3 pb-3">
                  <div className="space-y-1">
                    <label className="text-xs text-muted-foreground">Select Week</label>
                    <Select value={selectedSheetsWeek} onValueChange={setSelectedSheetsWeek}>
                      <SelectTrigger className="h-8 text-xs"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        {SHEETS_WEEK_OPTIONS.map(opt => (
                          <SelectItem key={opt.mondayStr} value={opt.mondayStr} className="text-xs">{opt.label}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  {/* Stat tiles */}
                  <div className="grid grid-cols-3 gap-2">
                    <div className="bg-muted rounded-lg p-2.5 text-center">
                      <p className="text-lg font-bold">{activeStaffMembers.length}</p>
                      <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Total Staff</p>
                    </div>
                    <div className="bg-green-50 dark:bg-green-950/30 rounded-lg p-2.5 text-center">
                      <p className="text-lg font-bold text-green-700 dark:text-green-400">{submittedStaff.length}</p>
                      <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Submitted</p>
                    </div>
                    <div className="bg-amber-50 dark:bg-amber-950/30 rounded-lg p-2.5 text-center">
                      <p className="text-lg font-bold text-amber-700 dark:text-amber-400">{pendingStaff.length}</p>
                      <p className="text-[10px] text-muted-foreground uppercase tracking-wide">Pending</p>
                    </div>
                  </div>

                  {/* Total hours for week */}
                  {sheetsInRange.length > 0 && (
                    <div className="bg-muted/50 rounded-lg px-3 py-2 flex items-center justify-between">
                      <span className="text-xs text-muted-foreground">Total hours this week</span>
                      <span className="text-sm font-bold">{fmtH(sheetsInRange.reduce((s, t) => s + t.total_hours, 0))}</span>
                    </div>
                  )}

                  {/* Pending staff */}
                  {pendingStaff.length > 0 && (
                    <div className="space-y-1.5">
                      <p className="text-xs font-medium text-muted-foreground">Yet to submit:</p>
                      <div className="flex flex-wrap gap-1.5">
                        {pendingStaff.map(s => (
                          <Badge key={s.id} variant="outline" className="text-xs text-amber-700 border-amber-300 bg-amber-50 dark:bg-amber-950/30">
                            {s.full_name}
                          </Badge>
                        ))}
                      </div>
                    </div>
                  )}
                  {pendingStaff.length === 0 && activeStaffMembers.length > 0 && (
                    <p className="text-xs text-green-600 font-medium">All active staff have submitted for this period.</p>
                  )}
                </CardContent>
              </Card>

              {/* ── Top / Bottom 5 ── */}
              {staffHoursSummary.length > 0 && (
                <Card>
                  <CardHeader className="pb-2 pt-3"><CardTitle className="text-base">Hours Leaderboard</CardTitle></CardHeader>
                  <CardContent className="pb-3">
                    <div className="grid grid-cols-2 gap-3">
                      {/* Top 5 */}
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5 mb-2">
                          <TrendingUp className="w-3.5 h-3.5 text-green-600" />
                          <span className="text-xs font-semibold text-green-700">Top Workers</span>
                        </div>
                        {topWorkers.map((w, i) => (
                          <div key={w.staffId} className="flex items-center gap-2">
                            <span className="text-[10px] text-muted-foreground w-4 text-right font-mono">{i + 1}.</span>
                            <span className="text-xs flex-1 truncate">{w.name.split(" ")[0]}</span>
                            <Badge className="text-[10px] px-1.5 py-0 bg-green-600 hover:bg-green-600">{fmtH(w.hours)}</Badge>
                          </div>
                        ))}
                      </div>
                      {/* Bottom 5 */}
                      <div className="space-y-1.5">
                        <div className="flex items-center gap-1.5 mb-2">
                          <TrendingDown className="w-3.5 h-3.5 text-amber-600" />
                          <span className="text-xs font-semibold text-amber-700">Lowest Hours</span>
                        </div>
                        {bottomWorkers.map((w, i) => (
                          <div key={w.staffId} className="flex items-center gap-2">
                            <span className="text-[10px] text-muted-foreground w-4 text-right font-mono">{i + 1}.</span>
                            <span className="text-xs flex-1 truncate">{w.name.split(" ")[0]}</span>
                            <Badge variant="outline" className="text-[10px] px-1.5 py-0 text-amber-700 border-amber-300">{fmtH(w.hours)}</Badge>
                          </div>
                        ))}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              )}

              {/* ── View toggle ── */}
              <div className="flex gap-1 p-1 bg-muted rounded-lg">
                {(["entries", "by-staff", "by-org"] as const).map(v => (
                  <button
                    key={v}
                    onClick={() => setSheetsView(v)}
                    className={`flex-1 text-xs py-1.5 rounded-md font-medium transition-colors ${
                      sheetsView === v ? "bg-background shadow-sm text-foreground" : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {v === "entries" ? "All Entries" : v === "by-staff" ? "By Staff" : "By Org"}
                  </button>
                ))}
              </div>

              {/* ── BY STAFF VIEW ── */}
              {sheetsView === "by-staff" && (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground px-1">{staffHoursSummary.length} staff worked this week</p>
                  {staffHoursSummary.length === 0 && (
                    <Card><CardContent className="p-5 text-center text-muted-foreground text-sm">No entries for this week</CardContent></Card>
                  )}
                  {staffHoursSummary.map((w, i) => (
                    <Card key={w.staffId}>
                      <CardContent className="p-3 flex items-center gap-3">
                        <span className="text-sm font-bold text-muted-foreground w-5 text-right">{i + 1}</span>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm">{w.name}</p>
                          <p className="text-xs text-muted-foreground">{w.entries} {w.entries === 1 ? "entry" : "entries"}</p>
                        </div>
                        <Badge className="text-sm px-2 py-0.5 shrink-0">{fmtH(w.hours)}</Badge>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}

              {/* ── BY ORG VIEW ── */}
              {sheetsView === "by-org" && (
                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground px-1">{orgHoursSummary.length} organisations with activity this week</p>
                  {orgHoursSummary.length === 0 && (
                    <Card><CardContent className="p-5 text-center text-muted-foreground text-sm">No entries for this week</CardContent></Card>
                  )}
                  {orgHoursSummary.map((o, i) => (
                    <Card key={o.org}>
                      <CardContent className="p-3 flex items-center gap-3">
                        <span className="text-sm font-bold text-muted-foreground w-5 text-right">{i + 1}</span>
                        <div className="flex-1 min-w-0">
                          <p className="font-medium text-sm truncate">{o.org}</p>
                          <p className="text-xs text-muted-foreground">{o.staffCount} {o.staffCount === 1 ? "person" : "people"}</p>
                        </div>
                        <Badge className="text-sm px-2 py-0.5 shrink-0">{fmtH(o.hours)}</Badge>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}

              {/* ── ALL ENTRIES VIEW ── */}
              {sheetsView === "entries" && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between px-1">
                    <h3 className="text-sm font-semibold text-muted-foreground">
                      <span className="flex items-center gap-1.5"><LayoutList className="w-3.5 h-3.5" />All Entries ({timesheets.length})</span>
                      {uncheckedTimesheets.length > 0 && (
                        <span className="ml-2 text-amber-600 font-normal text-xs">· {uncheckedTimesheets.length} unchecked</span>
                      )}
                    </h3>
                    {selectedForCheck.length > 0 && (
                      <Button size="sm" className="h-7 text-xs gap-1 bg-green-600 hover:bg-green-700" onClick={handleBulkCheck} disabled={checkingBulk}>
                        <CheckSquare className="w-3 h-3" />
                        {checkingBulk ? "Marking..." : `Mark ${selectedForCheck.length} Checked`}
                      </Button>
                    )}
                  </div>

                  {uncheckedTimesheets.length > 0 && (
                    <label className="flex items-center gap-2 px-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={selectedForCheck.length === uncheckedTimesheets.length}
                        onChange={e => setSelectedForCheck(e.target.checked ? uncheckedTimesheets.map(t => t.id) : [])}
                        className="rounded"
                      />
                      <span className="text-xs text-muted-foreground">Select all unchecked</span>
                    </label>
                  )}

                  {timesheets.length === 0 && (
                    <Card><CardContent className="p-6 text-center text-muted-foreground text-sm">No timesheet entries yet</CardContent></Card>
                  )}

                  {timesheets.map(t => {
                    const staff = staffList.find(s => s.id === t.staff_id);
                    const isSelected = selectedForCheck.includes(t.id);
                    return (
                      <Card key={t.id} className={t.checked ? "opacity-60" : ""}>
                        <CardContent className="p-3">
                          <div className="flex items-start gap-2.5">
                            {!t.checked && (
                              <input type="checkbox" checked={isSelected} onChange={() => toggleCheckSelect(t.id)} className="rounded mt-0.5 shrink-0" />
                            )}
                            <div className="flex-1 min-w-0">
                              <div className="flex items-start justify-between gap-2">
                                <p className="font-medium text-sm">{staff?.full_name ?? t.full_name}</p>
                                <div className="flex items-center gap-1 shrink-0">
                                  {t.checked
                                    ? <Badge className="text-xs bg-green-600 hover:bg-green-600">Checked</Badge>
                                    : <Badge variant="outline" className="text-xs text-amber-600 border-amber-300">Pending</Badge>
                                  }
                                </div>
                              </div>
                              <p className="text-xs text-muted-foreground mt-0.5">{t.place_of_work}</p>
                              <p className="text-xs text-muted-foreground">
                                {t.days_worked.join(", ")} · {t.resumption_time}–{t.closing_time} · {fmtH(t.total_hours)} · {t.entry_date}
                              </p>
                              {t.cover_shift && <p className="text-xs text-muted-foreground">Cover: {t.cover_shift}</p>}
                            </div>
                          </div>
                        </CardContent>
                      </Card>
                    );
                  })}
                </div>
              )}
            </TabsContent>

            {/* ── EXPORT TAB ── */}
            <TabsContent value="export" className="space-y-4 mt-4">
              <Card>
                <CardHeader className="pb-3"><CardTitle className="text-base">Generate Timesheet</CardTitle></CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-sm font-medium text-muted-foreground">Select Employees</label>
                      <button
                        className="text-xs text-primary underline"
                        onClick={() => setExportStaffIds(exportStaffIds.length === staffList.length ? [] : staffList.map(s => s.id))}
                      >
                        {exportStaffIds.length === staffList.length ? "Deselect all" : "Select all"}
                      </button>
                    </div>
                    <div className="max-h-44 overflow-y-auto border rounded-lg divide-y">
                      {staffList.map(s => (
                        <label key={s.id} className="flex items-center gap-3 p-2.5 cursor-pointer hover:bg-muted/50 transition-colors">
                          <input type="checkbox" checked={exportStaffIds.includes(s.id)} onChange={() => toggleExportStaff(s.id)} className="rounded border-border" />
                          <span className="text-sm flex-1">{s.full_name}</span>
                          {s.active === false && <Badge variant="outline" className="text-xs text-muted-foreground">Inactive</Badge>}
                          <Badge variant="outline" className="text-xs font-mono">{s.code}</Badge>
                        </label>
                      ))}
                      {staffList.length === 0 && <p className="text-xs text-muted-foreground text-center py-3">No staff members yet</p>}
                    </div>
                    {exportStaffIds.length > 0 && <p className="text-xs text-muted-foreground">{exportStaffIds.length} employee{exportStaffIds.length > 1 ? "s" : ""} selected</p>}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-muted-foreground">From</label>
                      <Input type="date" value={exportFrom} onChange={e => setExportFrom(e.target.value)} />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-muted-foreground">To</label>
                      <Input type="date" value={exportTo} onChange={e => setExportTo(e.target.value)} />
                    </div>
                  </div>

                  <div className="border rounded-lg overflow-hidden">
                    <label className="flex items-start gap-3 p-3 cursor-pointer hover:bg-muted/50 transition-colors">
                      <input type="checkbox" checked={exportMode === "total"} onChange={e => setExportMode(e.target.checked ? "total" : "breakdown")} className="rounded border-border mt-0.5" />
                      <div>
                        <p className="text-sm font-medium">Total Hours only</p>
                        <p className="text-xs text-muted-foreground">
                          {exportMode === "total"
                            ? "One row per employee showing their total hours for the period."
                            : "Full breakdown — every shift entry with date, workplace, and times."}
                        </p>
                      </div>
                    </label>
                  </div>

                  <Button onClick={handleExport} className="w-full gap-2 bg-success hover:bg-success/90">
                    <Download className="w-4 h-4" />Generate &amp; Download XLSX
                  </Button>
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>
      </div>
    </>
  );
};

export default AdminDashboard;
