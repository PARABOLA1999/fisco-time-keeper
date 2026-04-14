import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import { db, StaffRow, JobRow, JobAssignmentRow } from "@/lib/store";
import { exportTimesheetXLSX } from "@/lib/export";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Plus, Trash2, LogOut, Users, Briefcase, FileSpreadsheet, Link, Download } from "lucide-react";
import BulkStaffUpload from "@/components/BulkStaffUpload";

const AdminDashboard = () => {
  const navigate = useNavigate();
  const [staffList, setStaffList] = useState<StaffRow[]>([]);
  const [jobs, setJobs] = useState<JobRow[]>([]);
  const [assignments, setAssignments] = useState<JobAssignmentRow[]>([]);
  const [loading, setLoading] = useState(false);

  const [newName, setNewName] = useState("");
  const [newCode, setNewCode] = useState("");
  const [newGender, setNewGender] = useState<"MALE" | "FEMALE">("MALE");
  const [newRole, setNewRole] = useState<"staff" | "admin">("staff");
  const [jobTitle, setJobTitle] = useState("");
  const [jobLocation, setJobLocation] = useState("");
  const [assignJobId, setAssignJobId] = useState("");
  const [assignStaffId, setAssignStaffId] = useState("");
  const [exportStaffId, setExportStaffId] = useState("");
  const [exportPeriod, setExportPeriod] = useState<"week" | "month">("week");

  const reload = useCallback(async () => {
    try {
      const [s, j, a] = await Promise.all([db.getStaff(), db.getJobs(), db.getAssignments()]);
      setStaffList(s); setJobs(j); setAssignments(a);
    } catch { toast.error("Failed to load data"); }
  }, []);

  useEffect(() => {
    const user = sessionStorage.getItem("fisco_user");
    if (!user) { navigate("/"); return; }
    const parsed = JSON.parse(user);
    if (parsed.role !== "admin") { navigate("/timesheet"); return; }
    reload();
  }, [navigate, reload]);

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

  const addJob = async () => {
    if (!jobTitle.trim() || !jobLocation.trim()) { toast.error("Title and location required"); return; }
    try {
      await db.addJob({ title: jobTitle.trim(), location: jobLocation.trim() });
      setJobTitle(""); setJobLocation(""); await reload();
      toast.success("Job added");
    } catch { toast.error("Failed to add job"); }
  };

  const assignJob = async () => {
    if (!assignJobId || !assignStaffId) { toast.error("Select job and staff"); return; }
    try {
      await db.addAssignment({ job_id: assignJobId, staff_id: assignStaffId });
      setAssignJobId(""); setAssignStaffId(""); await reload();
      toast.success("Job assigned");
    } catch { toast.error("Failed to assign"); }
  };

  const handleExport = async () => {
    if (!exportStaffId) { toast.error("Select a staff member"); return; }
    const staff = staffList.find(s => s.id === exportStaffId);
    if (!staff) return;
    try {
      const entries = await db.getTimesheetsByStaff(exportStaffId);
      if (entries.length === 0) { toast.error("No timesheet entries found"); return; }
      const now = new Date();
      let filtered = entries;
      let periodLabel = "";
      if (exportPeriod === "week") {
        const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        filtered = entries.filter(e => new Date(e.entry_date) >= weekAgo);
        periodLabel = `Week_${now.toISOString().slice(0, 10)}`;
      } else {
        const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
        filtered = entries.filter(e => new Date(e.entry_date) >= monthStart);
        periodLabel = `${now.toLocaleString("default", { month: "long" })}_${now.getFullYear()}`;
      }
      if (filtered.length === 0) { toast.error(`No entries for this ${exportPeriod}`); return; }
      exportTimesheetXLSX(filtered, staff, periodLabel);
      toast.success("Timesheet exported!");
    } catch { toast.error("Failed to export"); }
  };

  const logout = () => { sessionStorage.removeItem("fisco_user"); navigate("/"); };

  return (
    <div className="min-h-screen bg-background safe-bottom">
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
        <Tabs defaultValue="staff" className="w-full">
          <TabsList className="w-full grid grid-cols-4 h-11">
            <TabsTrigger value="staff" className="text-xs gap-1"><Users className="w-3 h-3" />Staff</TabsTrigger>
            <TabsTrigger value="jobs" className="text-xs gap-1"><Briefcase className="w-3 h-3" />Jobs</TabsTrigger>
            <TabsTrigger value="assign" className="text-xs gap-1"><Link className="w-3 h-3" />Assign</TabsTrigger>
            <TabsTrigger value="export" className="text-xs gap-1"><FileSpreadsheet className="w-3 h-3" />Export</TabsTrigger>
          </TabsList>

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

          <TabsContent value="jobs" className="space-y-4 mt-4">
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-base">Add New Job</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <Input placeholder="Job Title" value={jobTitle} onChange={e => setJobTitle(e.target.value)} />
                <Input placeholder="Location" value={jobLocation} onChange={e => setJobLocation(e.target.value)} />
                <Button onClick={addJob} className="w-full gap-2"><Plus className="w-4 h-4" />Add Job</Button>
              </CardContent>
            </Card>
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-muted-foreground px-1">Jobs ({jobs.length})</h3>
              {jobs.map(j => (
                <Card key={j.id}>
                  <CardContent className="p-3 flex items-center justify-between">
                    <div>
                      <p className="font-medium text-sm">{j.title}</p>
                      <p className="text-xs text-muted-foreground">{j.location}</p>
                    </div>
                    <Button variant="ghost" size="icon" onClick={async () => { await db.removeJob(j.id); reload(); }} className="text-destructive h-8 w-8">
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          <TabsContent value="assign" className="space-y-4 mt-4">
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-base">Assign Job to Staff</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <Select value={assignJobId} onValueChange={setAssignJobId}>
                  <SelectTrigger><SelectValue placeholder="Select Job" /></SelectTrigger>
                  <SelectContent>{jobs.map(j => <SelectItem key={j.id} value={j.id}>{j.title} — {j.location}</SelectItem>)}</SelectContent>
                </Select>
                <Select value={assignStaffId} onValueChange={setAssignStaffId}>
                  <SelectTrigger><SelectValue placeholder="Select Staff" /></SelectTrigger>
                  <SelectContent>{staffList.filter(s => s.role === "staff").map(s => <SelectItem key={s.id} value={s.id}>{s.full_name}</SelectItem>)}</SelectContent>
                </Select>
                <Button onClick={assignJob} className="w-full gap-2"><Link className="w-4 h-4" />Assign</Button>
              </CardContent>
            </Card>
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-muted-foreground px-1">Assignments ({assignments.length})</h3>
              {assignments.map(a => {
                const job = jobs.find(j => j.id === a.job_id);
                const s = staffList.find(st => st.id === a.staff_id);
                return (
                  <Card key={a.id}>
                    <CardContent className="p-3 flex items-center justify-between">
                      <div>
                        <p className="font-medium text-sm">{s?.full_name || "Unknown"}</p>
                        <p className="text-xs text-muted-foreground">{job?.title || "Unknown"} — {job?.location}</p>
                      </div>
                      <Button variant="ghost" size="icon" onClick={async () => { await db.removeAssignment(a.id); reload(); }} className="text-destructive h-8 w-8">
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </TabsContent>

          <TabsContent value="export" className="space-y-4 mt-4">
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-base">Generate Timesheet</CardTitle></CardHeader>
              <CardContent className="space-y-3">
                <Select value={exportStaffId} onValueChange={setExportStaffId}>
                  <SelectTrigger><SelectValue placeholder="Select Employee" /></SelectTrigger>
                  <SelectContent>{staffList.map(s => <SelectItem key={s.id} value={s.id}>{s.full_name}</SelectItem>)}</SelectContent>
                </Select>
                <Select value={exportPeriod} onValueChange={(v: "week" | "month") => setExportPeriod(v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent><SelectItem value="week">This Week</SelectItem><SelectItem value="month">This Month</SelectItem></SelectContent>
                </Select>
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
