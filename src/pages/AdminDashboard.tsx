import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { store } from "@/lib/store";
import { Staff, Job, JobAssignment } from "@/types";
import { exportTimesheetXLSX } from "@/lib/export";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { Plus, Trash2, LogOut, Users, Briefcase, FileSpreadsheet, Link, Download } from "lucide-react";

const AdminDashboard = () => {
  const navigate = useNavigate();
  const [staffList, setStaffList] = useState<Staff[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [assignments, setAssignments] = useState<JobAssignment[]>([]);

  // New staff form
  const [newName, setNewName] = useState("");
  const [newCode, setNewCode] = useState("");
  const [newGender, setNewGender] = useState<"MALE" | "FEMALE">("MALE");
  const [newRole, setNewRole] = useState<"staff" | "admin">("staff");

  // New job form
  const [jobTitle, setJobTitle] = useState("");
  const [jobLocation, setJobLocation] = useState("");

  // Assignment form
  const [assignJobId, setAssignJobId] = useState("");
  const [assignStaffId, setAssignStaffId] = useState("");

  // Timesheet export
  const [exportStaffId, setExportStaffId] = useState("");
  const [exportPeriod, setExportPeriod] = useState<"week" | "month">("week");

  useEffect(() => {
    const user = sessionStorage.getItem("fisco_user");
    if (!user) { navigate("/"); return; }
    const parsed = JSON.parse(user);
    if (parsed.role !== "admin") { navigate("/timesheet"); return; }
    reload();
  }, [navigate]);

  const reload = () => {
    setStaffList(store.getStaff());
    setJobs(store.getJobs());
    setAssignments(store.getAssignments());
  };

  const addStaff = () => {
    if (!newName.trim() || !newCode.trim()) { toast.error("Name and code required"); return; }
    if (store.findByCode(newCode)) { toast.error("Code already exists"); return; }
    store.addStaff({ fullName: newName.trim(), code: newCode.trim().toUpperCase(), gender: newGender, role: newRole });
    setNewName(""); setNewCode(""); reload();
    toast.success("Staff member added");
  };

  const addJob = () => {
    if (!jobTitle.trim() || !jobLocation.trim()) { toast.error("Title and location required"); return; }
    store.addJob({ title: jobTitle.trim(), location: jobLocation.trim() });
    setJobTitle(""); setJobLocation(""); reload();
    toast.success("Job added");
  };

  const assignJob = () => {
    if (!assignJobId || !assignStaffId) { toast.error("Select job and staff"); return; }
    store.addAssignment({ jobId: assignJobId, staffId: assignStaffId });
    setAssignJobId(""); setAssignStaffId(""); reload();
    toast.success("Job assigned");
  };

  const handleExport = () => {
    if (!exportStaffId) { toast.error("Select a staff member"); return; }
    const staff = staffList.find(s => s.id === exportStaffId);
    if (!staff) return;
    const entries = store.getTimesheetsByStaff(exportStaffId);
    if (entries.length === 0) { toast.error("No timesheet entries found"); return; }

    const now = new Date();
    let filtered = entries;
    let periodLabel = "";

    if (exportPeriod === "week") {
      const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
      filtered = entries.filter(e => new Date(e.date) >= weekAgo);
      periodLabel = `Week_${now.toISOString().slice(0, 10)}`;
    } else {
      const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
      filtered = entries.filter(e => new Date(e.date) >= monthStart);
      periodLabel = `${now.toLocaleString("default", { month: "long" })}_${now.getFullYear()}`;
    }

    if (filtered.length === 0) { toast.error(`No entries for this ${exportPeriod}`); return; }
    exportTimesheetXLSX(filtered, staff, periodLabel);
    toast.success("Timesheet exported!");
  };

  const logout = () => {
    sessionStorage.removeItem("fisco_user");
    navigate("/");
  };

  return (
    <div className="min-h-screen bg-background safe-bottom">
      {/* Header */}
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

          {/* STAFF TAB */}
          <TabsContent value="staff" className="space-y-4 mt-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Add New Staff</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <Input placeholder="Full Name" value={newName} onChange={e => setNewName(e.target.value)} />
                <Input placeholder="Staff Code (e.g. STF001)" value={newCode} onChange={e => setNewCode(e.target.value)} className="font-mono uppercase" />
                <div className="grid grid-cols-2 gap-3">
                  <Select value={newGender} onValueChange={(v: "MALE" | "FEMALE") => setNewGender(v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="MALE">Male</SelectItem>
                      <SelectItem value="FEMALE">Female</SelectItem>
                    </SelectContent>
                  </Select>
                  <Select value={newRole} onValueChange={(v: "staff" | "admin") => setNewRole(v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value="staff">Staff</SelectItem>
                      <SelectItem value="admin">Admin</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <Button onClick={addStaff} className="w-full gap-2"><Plus className="w-4 h-4" />Add Staff</Button>
              </CardContent>
            </Card>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-muted-foreground px-1">Staff List ({staffList.length})</h3>
              {staffList.map(s => (
                <Card key={s.id} className="overflow-hidden">
                  <CardContent className="p-3 flex items-center justify-between">
                    <div>
                      <p className="font-medium text-sm">{s.fullName}</p>
                      <div className="flex gap-2 mt-1">
                        <Badge variant="outline" className="text-xs font-mono">{s.code}</Badge>
                        <Badge variant={s.role === "admin" ? "default" : "secondary"} className="text-xs">{s.role}</Badge>
                      </div>
                    </div>
                    <Button variant="ghost" size="icon" onClick={() => { store.removeStaff(s.id); reload(); }} className="text-destructive h-8 w-8">
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          {/* JOBS TAB */}
          <TabsContent value="jobs" className="space-y-4 mt-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Add New Job</CardTitle>
              </CardHeader>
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
                    <Button variant="ghost" size="icon" onClick={() => { store.removeJob(j.id); reload(); }} className="text-destructive h-8 w-8">
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </CardContent>
                </Card>
              ))}
            </div>
          </TabsContent>

          {/* ASSIGN TAB */}
          <TabsContent value="assign" className="space-y-4 mt-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Assign Job to Staff</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <Select value={assignJobId} onValueChange={setAssignJobId}>
                  <SelectTrigger><SelectValue placeholder="Select Job" /></SelectTrigger>
                  <SelectContent>
                    {jobs.map(j => <SelectItem key={j.id} value={j.id}>{j.title} — {j.location}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={assignStaffId} onValueChange={setAssignStaffId}>
                  <SelectTrigger><SelectValue placeholder="Select Staff" /></SelectTrigger>
                  <SelectContent>
                    {staffList.filter(s => s.role === "staff").map(s => <SelectItem key={s.id} value={s.id}>{s.fullName}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Button onClick={assignJob} className="w-full gap-2"><Link className="w-4 h-4" />Assign</Button>
              </CardContent>
            </Card>

            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-muted-foreground px-1">Assignments ({assignments.length})</h3>
              {assignments.map(a => {
                const job = jobs.find(j => j.id === a.jobId);
                const s = staffList.find(st => st.id === a.staffId);
                return (
                  <Card key={a.id}>
                    <CardContent className="p-3 flex items-center justify-between">
                      <div>
                        <p className="font-medium text-sm">{s?.fullName || "Unknown"}</p>
                        <p className="text-xs text-muted-foreground">{job?.title || "Unknown"} — {job?.location}</p>
                      </div>
                      <Button variant="ghost" size="icon" onClick={() => { store.removeAssignment(a.id); reload(); }} className="text-destructive h-8 w-8">
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </TabsContent>

          {/* EXPORT TAB */}
          <TabsContent value="export" className="space-y-4 mt-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Generate Timesheet</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                <Select value={exportStaffId} onValueChange={setExportStaffId}>
                  <SelectTrigger><SelectValue placeholder="Select Employee" /></SelectTrigger>
                  <SelectContent>
                    {staffList.map(s => <SelectItem key={s.id} value={s.id}>{s.fullName}</SelectItem>)}
                  </SelectContent>
                </Select>
                <Select value={exportPeriod} onValueChange={(v: "week" | "month") => setExportPeriod(v)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="week">This Week</SelectItem>
                    <SelectItem value="month">This Month</SelectItem>
                  </SelectContent>
                </Select>
                <Button onClick={handleExport} className="w-full gap-2 bg-success hover:bg-success/90">
                  <Download className="w-4 h-4" />Generate & Download XLSX
                </Button>
              </CardContent>
            </Card>

            {/* Quick view of recent entries per staff */}
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-muted-foreground px-1">Staff Timesheet Summary</h3>
              {staffList.map(s => {
                const entries = store.getTimesheetsByStaff(s.id);
                const totalHours = entries.reduce((sum, e) => sum + e.totalHours, 0);
                return (
                  <Card key={s.id} className="cursor-pointer" onClick={() => setExportStaffId(s.id)}>
                    <CardContent className="p-3 flex items-center justify-between">
                      <div>
                        <p className="font-medium text-sm">{s.fullName}</p>
                        <p className="text-xs text-muted-foreground">{entries.length} entries · {totalHours} hrs total</p>
                      </div>
                      <Badge variant="outline">{entries.length}</Badge>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default AdminDashboard;
