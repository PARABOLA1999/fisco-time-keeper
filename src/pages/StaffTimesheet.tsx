import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { db, StaffRow, TimesheetRow } from "@/lib/store";
import { exportTimesheetXLSX } from "@/lib/export";
import { WORKPLACES, DAYS_OF_WEEK, JOB_HOURS_OPTIONS, DayOfWeek, JobHours } from "@/types";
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
  const [user, setUser] = useState<StaffRow | null>(null);
  const [entries, setEntries] = useState<TimesheetRow[]>([]);
  const [loading, setLoading] = useState(false);

  const [placeOfWork, setPlaceOfWork] = useState("");
  const [daysWorked, setDaysWorked] = useState<DayOfWeek[]>([]);
  const [jobHours, setJobHours] = useState<JobHours>("8HRS");
  const [resumptionTime, setResumptionTime] = useState("09:00");
  const [closingTime, setClosingTime] = useState("17:00");
  const [coverShift, setCoverShift] = useState("");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [exportFrom, setExportFrom] = useState("");
  const [exportTo, setExportTo] = useState("");

  useEffect(() => {
    const u = sessionStorage.getItem("fisco_user");
    if (!u) { navigate("/"); return; }
    const parsed = JSON.parse(u) as StaffRow;
    setUser(parsed);
    db.getTimesheetsByStaff(parsed.id).then(setEntries).catch(() => {});
  }, [navigate]);

  const toggleDay = (day: DayOfWeek) => {
    setDaysWorked(prev => prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day]);
  };

  const calcTotalHours = (): number => parseInt(jobHours.replace("HRS", "")) * daysWorked.length;

  const submitTimesheet = async () => {
    if (!placeOfWork || daysWorked.length === 0 || !user) { toast.error("Please fill in workplace and days worked"); return; }
    setLoading(true);
    try {
      await db.addTimesheet({
        staff_id: user.id, full_name: user.full_name, place_of_work: placeOfWork,
        gender: user.gender, days_worked: daysWorked, job_hours: jobHours,
        resumption_time: resumptionTime, closing_time: closingTime,
        cover_shift: coverShift || undefined, total_hours: calcTotalHours(), entry_date: date,
      });
      setEntries(await db.getTimesheetsByStaff(user.id));
      setPlaceOfWork(""); setDaysWorked([]); setCoverShift("");
      toast.success("Timesheet submitted!");
    } catch { toast.error("Failed to submit"); }
    finally { setLoading(false); }
  };

  const handleExport = async () => {
    if (!user || entries.length === 0) { toast.error("No entries to export"); return; }
    if (!exportFrom || !exportTo) { toast.error("Select a date range"); return; }
    const from = new Date(exportFrom);
    const to = new Date(exportTo);
    to.setHours(23, 59, 59);
    const filtered = entries.filter(e => {
      const d = new Date(e.entry_date);
      return d >= from && d <= to;
    });
    if (filtered.length === 0) { toast.error("No entries in this date range"); return; }
    const periodLabel = `${exportFrom}_to_${exportTo}`;
    exportTimesheetXLSX(filtered, user, periodLabel);
    toast.success("Timesheet downloaded!");
  };

  const logout = () => { sessionStorage.removeItem("fisco_user"); navigate("/"); };

  if (!user) return null;

  return (
    <div className="min-h-screen bg-background safe-bottom">
      <div className="bg-primary px-4 pt-4 pb-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-lg font-bold text-primary-foreground">Hello, {user.full_name.split(" ")[0]}</h1>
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

          <TabsContent value="submit" className="space-y-4 mt-4">
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-base">Employee Time Record</CardTitle></CardHeader>
              <CardContent className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-muted-foreground">Date</label>
                  <Input type="date" value={date} onChange={e => setDate(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-muted-foreground">Place of Work</label>
                  <Select value={placeOfWork} onValueChange={setPlaceOfWork}>
                    <SelectTrigger><SelectValue placeholder="Select workplace" /></SelectTrigger>
                    <SelectContent className="max-h-60">
                      {WORKPLACES.map(w => <SelectItem key={w} value={w}>{w}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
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
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-muted-foreground">Job Hours (per day)</label>
                  <Select value={jobHours} onValueChange={(v: JobHours) => setJobHours(v)}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>{JOB_HOURS_OPTIONS.map(h => <SelectItem key={h} value={h}>{h}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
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
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-muted-foreground">Cover Shift (optional)</label>
                  <Input placeholder="Enter cover shift details" value={coverShift} onChange={e => setCoverShift(e.target.value)} />
                </div>
                <div className="bg-muted p-3 rounded-lg flex items-center justify-between">
                  <span className="text-sm font-medium">Total Hours</span>
                  <Badge className="text-base px-3 py-1">{calcTotalHours()} hrs</Badge>
                </div>
                <Button onClick={submitTimesheet} disabled={loading} className="w-full h-12 text-base gap-2">
                  <Send className="w-4 h-4" />{loading ? "Submitting..." : "Submit Timesheet"}
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="history" className="space-y-3 mt-4">
            <h3 className="text-sm font-semibold text-muted-foreground px-1">Your Entries ({entries.length})</h3>
            {entries.length === 0 && <Card><CardContent className="p-6 text-center text-muted-foreground text-sm">No entries yet</CardContent></Card>}
            {entries.map(e => (
              <Card key={e.id}>
                <CardContent className="p-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <p className="font-medium text-sm">{e.place_of_work}</p>
                    <Badge variant="outline" className="text-xs">{e.entry_date}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">{e.days_worked.join(", ")} · {e.job_hours} · {e.resumption_time}–{e.closing_time}</p>
                  <p className="text-xs font-medium">Total: {e.total_hours} hrs</p>
                </CardContent>
              </Card>
            ))}
          </TabsContent>

          <TabsContent value="export" className="space-y-4 mt-4">
            <Card>
              <CardHeader className="pb-3"><CardTitle className="text-base">Download Timesheet</CardTitle></CardHeader>
              <CardContent className="space-y-3">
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

export default StaffTimesheet;
