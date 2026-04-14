import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { store } from "@/lib/store";
import { exportTimesheetXLSX } from "@/lib/export";
import { Staff, TimesheetEntry, WORKPLACES, DAYS_OF_WEEK, JOB_HOURS_OPTIONS, DayOfWeek, JobHours } from "@/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { LogOut, Send, Clock, Download, FileSpreadsheet } from "lucide-react";

const StaffTimesheet = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState<Staff | null>(null);
  const [entries, setEntries] = useState<TimesheetEntry[]>([]);

  // Form
  const [placeOfWork, setPlaceOfWork] = useState("");
  const [daysWorked, setDaysWorked] = useState<DayOfWeek[]>([]);
  const [jobHours, setJobHours] = useState<JobHours>("8HRS");
  const [resumptionTime, setResumptionTime] = useState("09:00");
  const [closingTime, setClosingTime] = useState("17:00");
  const [coverShift, setCoverShift] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));

  // Export
  const [exportPeriod, setExportPeriod] = useState<"week" | "month">("week");

  useEffect(() => {
    const u = sessionStorage.getItem("fisco_user");
    if (!u) { navigate("/"); return; }
    const parsed = JSON.parse(u) as Staff;
    setUser(parsed);
    setEntries(store.getTimesheetsByStaff(parsed.id));
  }, [navigate]);

  const toggleDay = (day: DayOfWeek) => {
    setDaysWorked(prev => prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day]);
  };

  const calcTotalHours = (): number => {
    const hrs = parseInt(jobHours.replace("HRS", ""));
    return hrs * daysWorked.length;
  };

  const submitTimesheet = () => {
    if (!placeOfWork || daysWorked.length === 0 || !user) {
      toast.error("Please fill in workplace and days worked");
      return;
    }
    store.addTimesheet({
      staffId: user.id,
      fullName: user.fullName,
      placeOfWork,
      gender: user.gender,
      daysWorked,
      jobHours,
      resumptionTime,
      closingTime,
      coverShift: coverShift || undefined,
      totalHours: calcTotalHours(),
      date,
    });
    setEntries(store.getTimesheetsByStaff(user.id));
    // Reset form
    setPlaceOfWork(""); setDaysWorked([]); setCoverShift("");
    toast.success("Timesheet submitted!");
  };

  const handleExport = () => {
    if (!user || entries.length === 0) { toast.error("No entries to export"); return; }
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
    exportTimesheetXLSX(filtered, user, periodLabel);
    toast.success("Timesheet downloaded!");
  };

  const logout = () => {
    sessionStorage.removeItem("fisco_user");
    navigate("/");
  };

  if (!user) return null;

  return (
    <div className="min-h-screen bg-background safe-bottom">
      {/* Header */}
      <div className="bg-primary px-4 pt-4 pb-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold text-primary-foreground">Hello, {user.fullName.split(" ")[0]}</h1>
            <p className="text-primary-foreground/60 text-xs">FISCO Timesheet</p>
          </div>
          <Button variant="ghost" size="sm" onClick={logout} className="text-primary-foreground/80 hover:text-primary-foreground hover:bg-primary-foreground/10">
            <LogOut className="w-4 h-4" />
          </Button>
        </div>
      </div>

      <div className="px-4 -mt-3">
        <Tabs defaultValue="submit" className="w-full">
          <TabsList className="w-full grid grid-cols-3 h-11">
            <TabsTrigger value="submit" className="text-xs gap-1"><Send className="w-3 h-3" />Submit</TabsTrigger>
            <TabsTrigger value="history" className="text-xs gap-1"><Clock className="w-3 h-3" />History</TabsTrigger>
            <TabsTrigger value="export" className="text-xs gap-1"><FileSpreadsheet className="w-3 h-3" />Export</TabsTrigger>
          </TabsList>

          {/* SUBMIT TAB */}
          <TabsContent value="submit" className="space-y-4 mt-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Employee Time Record</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">
                {/* Date */}
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-muted-foreground">Date</label>
                  <Input type="date" value={date} onChange={e => setDate(e.target.value)} />
                </div>

                {/* Place of Work */}
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-muted-foreground">Place of Work</label>
                  <Select value={placeOfWork} onValueChange={setPlaceOfWork}>
                    <SelectTrigger><SelectValue placeholder="Select workplace" /></SelectTrigger>
                    <SelectContent className="max-h-60">
                      {WORKPLACES.map(w => <SelectItem key={w} value={w}>{w}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>

                {/* Days Worked */}
                <div className="space-y-2">
                  <label className="text-sm font-medium text-muted-foreground">Days Worked</label>
                  <div className="grid grid-cols-2 gap-2">
                    {DAYS_OF_WEEK.map(day => (
                      <label key={day} className="flex items-center gap-2 p-2 rounded-lg border cursor-pointer hover:bg-muted/50 transition-colors">
                        <Checkbox checked={daysWorked.includes(day)} onCheckedChange={() => toggleDay(day)} />
                        <span className="text-sm">{day}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* Job Hours */}
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-muted-foreground">Job Hours (per day)</label>
                  <Select value={jobHours} onValueChange={(v: JobHours) => setJobHours(v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {JOB_HOURS_OPTIONS.map(h => <SelectItem key={h} value={h}>{h}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>

                {/* Times */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-muted-foreground">Resumption</label>
                    <Input type="time" value={resumptionTime} onChange={e => setResumptionTime(e.target.value)} />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-muted-foreground">Closing</label>
                    <Input type="time" value={closingTime} onChange={e => setClosingTime(e.target.value)} />
                  </div>
                </div>

                {/* Cover Shift */}
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-muted-foreground">Cover Shift (optional)</label>
                  <Input placeholder="Enter cover shift details" value={coverShift} onChange={e => setCoverShift(e.target.value)} />
                </div>

                {/* Total */}
                <div className="bg-muted p-3 rounded-lg flex items-center justify-between">
                  <span className="text-sm font-medium">Total Hours</span>
                  <Badge className="text-base px-3 py-1">{calcTotalHours()} hrs</Badge>
                </div>

                <Button onClick={submitTimesheet} className="w-full h-12 text-base gap-2">
                  <Send className="w-4 h-4" />Submit Timesheet
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          {/* HISTORY TAB */}
          <TabsContent value="history" className="space-y-3 mt-4">
            <h3 className="text-sm font-semibold text-muted-foreground px-1">Your Entries ({entries.length})</h3>
            {entries.length === 0 && (
              <Card><CardContent className="p-6 text-center text-muted-foreground text-sm">No entries yet</CardContent></Card>
            )}
            {[...entries].reverse().map(e => (
              <Card key={e.id}>
                <CardContent className="p-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <p className="font-medium text-sm">{e.placeOfWork}</p>
                    <Badge variant="outline" className="text-xs">{e.date}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {e.daysWorked.join(", ")} · {e.jobHours} · {e.resumptionTime}–{e.closingTime}
                  </p>
                  <p className="text-xs font-medium">Total: {e.totalHours} hrs</p>
                </CardContent>
              </Card>
            ))}
          </TabsContent>

          {/* EXPORT TAB */}
          <TabsContent value="export" className="space-y-4 mt-4">
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Download Timesheet</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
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
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
};

export default StaffTimesheet;
