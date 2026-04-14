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
import { Plus, Trash2, LogOut, Users, Briefcase, FileSpreadsheet, Building2, Download, ClipboardCheck, CheckSquare, ShieldCheck, ShieldOff } from "lucide-react";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import BulkStaffUpload from "@/components/BulkStaffUpload";

const AdminDashboard = () => {
  const navigate = useNavigate();
  const [staffList, setStaffList] = useState<StaffRow[]>([]);
  const [jobs, setJobs] = useState<JobRow[]>([]);
  const [assignments, setAssignments] = useState<JobAssignmentRow[]>([]);
  const [orgs, setOrgs] = useState<OrgRow[]>([]);
  const [timesheets, setTimesheets] = useState<TimesheetRow[]>([]);
  const [loading, setLoading] = useState(false);

  // Timesheet check state
  const [selectedForCheck, setSelectedForCheck] = useState<string[]>([]);
  const [checkingBulk, setCheckingBulk] = useState(false);

  // Staff form
  const [newName, setNewName] = useState("");
  const [newCode, setNewCode] = useState("");
  const [newGender, setNewGender] = useState<"MALE" | "FEMALE">("MALE");
  const [newRole, setNewRole] = useState<"staff" | "admin">("staff");
  const [newDbs, setNewDbs] = useState(false);

  // Org form
  const [orgName, setOrgName] = useState("");
  const [orgAddress, setOrgAddress] = useState("");
  const [orgPostcode, setOrgPostcode] = useState("");
  const [orgDetails, setOrgDetails] = useState("");

  // Job form
  const [jobTitle, setJobTitle] = useState("");
  const [jobOrgId, setJobOrgId] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [jobStartDate, setJobStartDate] = useState("");
  const [jobEndDate, setJobEndDate] = useState("");
  const [jobDbsRequired, setJobDbsRequired] = useState(false);
  const [assignStaffIds, setAssignStaffIds] = useState<string[]>([]);

  // DBS warning dialog
  const [dbsWarning, setDbsWarning] = useState<{ missingNames: string[] } | null>(null);
  const [pendingJobSubmit, setPendingJobSubmit] = useState<(() => Promise<void>) | null>(null);

  // Export
  const [exportStaffIds, setExportStaffIds] = useState<string[]>([]);
  const [exportFrom, setExportFrom] = useState("");
  const [exportTo, setExportTo] = useState("");
  const [exportMode, setExportMode] = useState<"breakdown" | "total">("breakdown");

  const reload = useCallback(async () => {
    try {
      const [s, j, a, o, t] = await Promise.all([db.getStaff(), db.getJobs(), db.getAssignments(), db.getOrgs(), db.getTimesheets()]);
      setStaffList(s); setJobs(j); setAssignments(a); setOrgs(o); setTimesheets(t);
    } catch { toast.error("Failed to load data"); }
  }, []);

  useEffect(() => {
    const user = sessionStorage.getItem("fisco_user");
    if (!user) { navigate("/"); return; }
    const parsed = JSON.parse(user);
    if (parsed.role !== "admin") { navigate("/timesheet"); return; }
    reload();
  }, [navigate, reload]);

  // Staff
  const addStaff = async () => {
    if (!newName.trim() || !newCode.trim()) { toast.error("Name and code required"); return; }
    setLoading(true);
    try {
      await db.addStaff({ full_name: newName.trim(), code: newCode.trim().toUpperCase(), gender: newGender, role: newRole, dbs: newDbs });
      setNewName(""); setNewCode(""); setNewDbs(false); await reload();
      toast.success("Staff member added");
    } catch (e: any) {
      toast.error(e?.message?.includes("duplicate") ? "Code already exists" : "Failed to add staff");
    } finally { setLoading(false); }
  };

  // Org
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

  // Job + assignment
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

    // DBS check: warn if job requires DBS but any assigned staff lack it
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

  const toggleStaffAssign = (id: string) => {
    setAssignStaffIds(prev => prev.includes(id) ? prev.filter(s => s !== id) : [...prev, id]);
  };

  // Export with date range (multi-staff)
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
      const hasEntries = data.some(d => d.entries.length > 0);
      if (!hasEntries) { toast.error("No entries found in this date range"); return; }
      const periodLabel = `${exportFrom}_to_${exportTo}`;
      if (exportMode === "total") {
        exportTotalHoursXLSX(data, periodLabel);
      } else {
        exportBreakdownXLSX(data, periodLabel);
      }
      toast.success("Timesheet exported!");
    } catch { toast.error("Failed to export"); }
  };

  const toggleExportStaff = (id: string) => {
    setExportStaffIds(prev => prev.includes(id) ? prev.filter(s => s !== id) : [...prev, id]);
  };

  // Timesheet bulk check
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
    } catch {
      toast.error("Failed to mark entries");
    } finally {
      setCheckingBulk(false);
    }
  };

  const uncheckedTimesheets = timesheets.filter(t => !t.checked);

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
          <AlertDialogCancel onClick={() => { setDbsWarning(null); setPendingJobSubmit(null); }}>
            Go Back
          </AlertDialogCancel>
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

          {/* ORGANIZATIONS TAB */}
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
                  <CardContent className="p-3 flex items-center justify-between">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="font-medium text-sm">{o.name}</p>
                        {o.postcode && <Badge variant="outline" className="text-xs font-mono">{o.postcode}</Badge>}
                      </div>
                      {o.address && <p className="text-xs text-muted-foreground truncate">{o.address}</p>}
                      {o.details && <p className="text-xs text-muted-foreground/70 truncate">{o.details}</p>}
                    </div>
                    <Button variant="ghost" size="icon" onClick={async () => { await db.removeOrg(o.id); reload(); }} className="text-destructive h-8 w-8 shrink-0">
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </CardContent>
                </Card>
              ))}
              {orgs.length === 0 && <p className="text-sm text-muted-foreground text-center py-4">No organizations yet. Add one above.</p>}
            </div>
          </TabsContent>

          {/* JOBS TAB (with inline assignment) */}
          <TabsContent value="jobs" className="space-y-4 mt-4">
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-base">Create Job</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <Input placeholder="Job Title" value={jobTitle} onChange={e => setJobTitle(e.target.value)} />
                <Select value={jobOrgId} onValueChange={setJobOrgId}>
                  <SelectTrigger><SelectValue placeholder="Select Organization" /></SelectTrigger>
                  <SelectContent>
                    {orgs.map(o => (
                      <SelectItem key={o.id} value={o.id}>
                        {o.name}{o.postcode ? ` · ${o.postcode}` : ""}
                      </SelectItem>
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

                {/* Inline staff assignment */}
                <div className="space-y-2">
                  <label className="text-sm font-medium text-muted-foreground">Assign Staff (optional)</label>
                  <div className="max-h-40 overflow-y-auto border rounded-lg divide-y">
                    {staffList.filter(s => s.role === "staff").map(s => (
                      <label key={s.id} className="flex items-center gap-3 p-2.5 cursor-pointer hover:bg-muted/50 transition-colors">
                        <input
                          type="checkbox"
                          checked={assignStaffIds.includes(s.id)}
                          onChange={() => toggleStaffAssign(s.id)}
                          className="rounded border-border"
                        />
                        <span className="text-sm flex-1">{s.full_name}</span>
                        {s.dbs
                          ? <ShieldCheck className="w-4 h-4 text-green-600 shrink-0" />
                          : <ShieldOff className="w-4 h-4 text-muted-foreground/50 shrink-0" />
                        }
                        <Badge variant="outline" className="text-xs font-mono">{s.code}</Badge>
                      </label>
                    ))}
                    {staffList.filter(s => s.role === "staff").length === 0 && (
                      <p className="text-xs text-muted-foreground text-center py-3">No staff members yet</p>
                    )}
                  </div>
                  {assignStaffIds.length > 0 && (
                    <p className="text-xs text-muted-foreground">{assignStaffIds.length} staff selected</p>
                  )}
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
                          {j.description && <p className="text-xs text-muted-foreground/70 mt-0.5">{j.description}</p>}
                          {assignedStaff.length > 0 && (
                            <div className="flex flex-wrap gap-1 mt-1.5">
                              {assignedStaff.map(s => (
                                <Badge key={s!.id} variant="secondary" className="text-xs">{s!.full_name}</Badge>
                              ))}
                            </div>
                          )}
                        </div>
                        <Button variant="ghost" size="icon" onClick={async () => { await db.removeJob(j.id); reload(); }} className="text-destructive h-8 w-8 shrink-0">
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
              {jobs.length === 0 && <p className="text-sm text-muted-foreground text-center py-4">No jobs yet. Create one above.</p>}
            </div>
          </TabsContent>

          {/* STAFF TAB */}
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
              <h3 className="text-sm font-semibold text-muted-foreground px-1">Staff List ({staffList.length})</h3>
              {staffList.map(s => (
                <Card key={s.id}>
                  <CardContent className="p-3 flex items-center justify-between">
                    <div>
                      <p className="font-medium text-sm">{s.full_name}</p>
                      <div className="flex gap-2 mt-1 flex-wrap">
                        <Badge variant="outline" className="text-xs font-mono">{s.code}</Badge>
                        <Badge variant={s.role === "admin" ? "default" : "secondary"} className="text-xs">{s.role}</Badge>
                        {s.dbs
                          ? <Badge className="text-xs gap-1 bg-green-600 hover:bg-green-600"><ShieldCheck className="w-3 h-3" />DBS</Badge>
                          : <Badge variant="outline" className="text-xs gap-1 text-muted-foreground"><ShieldOff className="w-3 h-3" />No DBS</Badge>
                        }
                      </div>
                    </div>
                    <Button variant="ghost" size="icon" onClick={async () => { await db.removeStaff(s.id); reload(); }} className="text-destructive h-8 w-8">
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          {/* TIMESHEETS TAB */}
          <TabsContent value="timesheets" className="space-y-3 mt-4">
            {/* Header + bulk action */}
            <div className="flex items-center justify-between px-1">
              <h3 className="text-sm font-semibold text-muted-foreground">
                All Entries ({timesheets.length})
                {uncheckedTimesheets.length > 0 && (
                  <span className="ml-2 text-amber-600">· {uncheckedTimesheets.length} unchecked</span>
                )}
              </h3>
              {selectedForCheck.length > 0 && (
                <Button
                  size="sm"
                  className="h-7 text-xs gap-1 bg-green-600 hover:bg-green-700"
                  onClick={handleBulkCheck}
                  disabled={checkingBulk}
                >
                  <CheckSquare className="w-3 h-3" />
                  {checkingBulk ? "Marking..." : `Mark ${selectedForCheck.length} Checked`}
                </Button>
              )}
            </div>

            {/* Select all unchecked */}
            {uncheckedTimesheets.length > 0 && (
              <label className="flex items-center gap-2 px-1 cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedForCheck.length === uncheckedTimesheets.length && uncheckedTimesheets.length > 0}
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
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => toggleCheckSelect(t.id)}
                          className="rounded mt-0.5 shrink-0"
                        />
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
                          {t.days_worked.join(", ")} · {t.resumption_time}–{t.closing_time} · {t.total_hours}h · {t.entry_date}
                        </p>
                        {t.cover_shift && <p className="text-xs text-muted-foreground">Cover: {t.cover_shift}</p>}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </TabsContent>

          {/* EXPORT TAB */}
          <TabsContent value="export" className="space-y-4 mt-4">
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-base">Generate Timesheet</CardTitle></CardHeader>
              <CardContent className="space-y-4">

                {/* Employee multi-select */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-sm font-medium text-muted-foreground">Select Employees</label>
                    <button
                      className="text-xs text-primary underline"
                      onClick={() => setExportStaffIds(
                        exportStaffIds.length === staffList.length ? [] : staffList.map(s => s.id)
                      )}
                    >
                      {exportStaffIds.length === staffList.length ? "Deselect all" : "Select all"}
                    </button>
                  </div>
                  <div className="max-h-44 overflow-y-auto border rounded-lg divide-y">
                    {staffList.map(s => (
                      <label key={s.id} className="flex items-center gap-3 p-2.5 cursor-pointer hover:bg-muted/50 transition-colors">
                        <input
                          type="checkbox"
                          checked={exportStaffIds.includes(s.id)}
                          onChange={() => toggleExportStaff(s.id)}
                          className="rounded border-border"
                        />
                        <span className="text-sm flex-1">{s.full_name}</span>
                        <Badge variant="outline" className="text-xs font-mono">{s.code}</Badge>
                      </label>
                    ))}
                    {staffList.length === 0 && (
                      <p className="text-xs text-muted-foreground text-center py-3">No staff members yet</p>
                    )}
                  </div>
                  {exportStaffIds.length > 0 && (
                    <p className="text-xs text-muted-foreground">{exportStaffIds.length} employee{exportStaffIds.length > 1 ? "s" : ""} selected</p>
                  )}
                </div>

                {/* Date range */}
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

                {/* Export mode toggle */}
                <div className="border rounded-lg overflow-hidden">
                  <label className="flex items-start gap-3 p-3 cursor-pointer hover:bg-muted/50 transition-colors">
                    <input
                      type="checkbox"
                      checked={exportMode === "total"}
                      onChange={e => setExportMode(e.target.checked ? "total" : "breakdown")}
                      className="rounded border-border mt-0.5"
                    />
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
                  <Download className="w-4 h-4" />Generate & Download XLSX
                </Button>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
      </div>
    </>
  );
};

export default AdminDashboard;
