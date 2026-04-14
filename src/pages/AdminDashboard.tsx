import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { db, StaffRow, JobRow, JobAssignmentRow, OrgRow } from "@/lib/store";
import { exportTimesheetXLSX } from "@/lib/export";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Plus, Trash2, LogOut, Users, Briefcase, FileSpreadsheet, Building2, Download } from "lucide-react";
import BulkStaffUpload from "@/components/BulkStaffUpload";

const AdminDashboard = () => {
  const navigate = useNavigate();
  const [staffList, setStaffList] = useState<StaffRow[]>([]);
  const [jobs, setJobs] = useState<JobRow[]>([]);
  const [assignments, setAssignments] = useState<JobAssignmentRow[]>([]);
  const [orgs, setOrgs] = useState<OrgRow[]>([]);
  const [loading, setLoading] = useState(false);

  // Staff form
  const [newName, setNewName] = useState("");
  const [newCode, setNewCode] = useState("");
  const [newGender, setNewGender] = useState<"MALE" | "FEMALE">("MALE");
  const [newRole, setNewRole] = useState<"staff" | "admin">("staff");

  // Org form
  const [orgName, setOrgName] = useState("");
  const [orgAddress, setOrgAddress] = useState("");
  const [orgDetails, setOrgDetails] = useState("");

  // Job form
  const [jobTitle, setJobTitle] = useState("");
  const [jobOrgId, setJobOrgId] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [assignStaffIds, setAssignStaffIds] = useState<string[]>([]);

  // Export
  const [exportStaffId, setExportStaffId] = useState("");
  const [exportFrom, setExportFrom] = useState("");
  const [exportTo, setExportTo] = useState("");

  const reload = useCallback(async () => {
    try {
      const [s, j, a, o] = await Promise.all([db.getStaff(), db.getJobs(), db.getAssignments(), db.getOrgs()]);
      setStaffList(s); setJobs(j); setAssignments(a); setOrgs(o);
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
      await db.addStaff({ full_name: newName.trim(), code: newCode.trim().toUpperCase(), gender: newGender, role: newRole });
      setNewName(""); setNewCode(""); await reload();
      toast.success("Staff member added");
    } catch (e: any) {
      toast.error(e?.message?.includes("duplicate") ? "Code already exists" : "Failed to add staff");
    } finally { setLoading(false); }
  };

  // Org
  const addOrg = async () => {
    if (!orgName.trim()) { toast.error("Organization name required"); return; }
    try {
      await db.addOrg({ name: orgName.trim(), address: orgAddress.trim() || undefined, details: orgDetails.trim() || undefined });
      setOrgName(""); setOrgAddress(""); setOrgDetails(""); await reload();
      toast.success("Organization added");
    } catch { toast.error("Failed to add organization"); }
  };

  // Job + assignment
  const addJob = async () => {
    if (!jobTitle.trim() || !jobOrgId) { toast.error("Title and organization required"); return; }
    const org = orgs.find(o => o.id === jobOrgId);
    try {
      const job = await db.addJob({ title: jobTitle.trim(), location: org?.name || "", description: jobDescription.trim() || undefined, organization_id: jobOrgId });
      // Create assignments for selected staff
      for (const staffId of assignStaffIds) {
        await db.addAssignment({ job_id: job.id, staff_id: staffId });
      }
      setJobTitle(""); setJobOrgId(""); setJobDescription(""); setAssignStaffIds([]);
      await reload();
      toast.success(`Job created${assignStaffIds.length > 0 ? ` and assigned to ${assignStaffIds.length} staff` : ""}`);
    } catch { toast.error("Failed to create job"); }
  };

  const toggleStaffAssign = (id: string) => {
    setAssignStaffIds(prev => prev.includes(id) ? prev.filter(s => s !== id) : [...prev, id]);
  };

  // Export with date range
  const handleExport = async () => {
    if (!exportStaffId) { toast.error("Select a staff member"); return; }
    if (!exportFrom || !exportTo) { toast.error("Select a date range"); return; }
    const staff = staffList.find(s => s.id === exportStaffId);
    if (!staff) return;
    try {
      const entries = await db.getTimesheetsByStaff(exportStaffId);
      const from = new Date(exportFrom);
      const to = new Date(exportTo);
      to.setHours(23, 59, 59);
      const filtered = entries.filter(e => {
        const d = new Date(e.entry_date);
        return d >= from && d <= to;
      });
      if (filtered.length === 0) { toast.error("No entries in this date range"); return; }
      const periodLabel = `${exportFrom}_to_${exportTo}`;
      exportTimesheetXLSX(filtered, staff, periodLabel);
      toast.success("Timesheet exported!");
    } catch { toast.error("Failed to export"); }
  };

  const logout = () => { sessionStorage.removeItem("fisco_user"); navigate("/"); };

  return (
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
          <TabsList className="w-full grid grid-cols-4 h-11">
            <TabsTrigger value="orgs" className="text-xs gap-1"><Building2 className="w-3 h-3" />Orgs</TabsTrigger>
            <TabsTrigger value="jobs" className="text-xs gap-1"><Briefcase className="w-3 h-3" />Jobs</TabsTrigger>
            <TabsTrigger value="staff" className="text-xs gap-1"><Users className="w-3 h-3" />Staff</TabsTrigger>
            <TabsTrigger value="export" className="text-xs gap-1"><FileSpreadsheet className="w-3 h-3" />Export</TabsTrigger>
          </TabsList>

          {/* ORGANIZATIONS TAB */}
          <TabsContent value="orgs" className="space-y-4 mt-4">
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-base">Add Organization</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <Input placeholder="Organization Name" value={orgName} onChange={e => setOrgName(e.target.value)} />
                <Input placeholder="Address (optional)" value={orgAddress} onChange={e => setOrgAddress(e.target.value)} />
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
                      <p className="font-medium text-sm">{o.name}</p>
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
                        {o.name}{o.address ? ` — ${o.address}` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Textarea placeholder="Description (optional)" value={jobDescription} onChange={e => setJobDescription(e.target.value)} className="min-h-[60px]" />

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
                          <p className="font-medium text-sm">{j.title}</p>
                          {org && <p className="text-xs text-muted-foreground">{org.name}</p>}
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
                      <div className="flex gap-2 mt-1">
                        <Badge variant="outline" className="text-xs font-mono">{s.code}</Badge>
                        <Badge variant={s.role === "admin" ? "default" : "secondary"} className="text-xs">{s.role}</Badge>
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

          {/* EXPORT TAB */}
          <TabsContent value="export" className="space-y-4 mt-4">
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-base">Generate Timesheet</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <Select value={exportStaffId} onValueChange={setExportStaffId}>
                  <SelectTrigger><SelectValue placeholder="Select Employee" /></SelectTrigger>
                  <SelectContent>{staffList.map(s => <SelectItem key={s.id} value={s.id}>{s.full_name}</SelectItem>)}</SelectContent>
                </Select>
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
                <Button onClick={handleExport} className="w-full gap-2 bg-success hover:bg-success/90">
                  <Download className="w-4 h-4" />Generate & Download XLSX
                </Button>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default AdminDashboard;
