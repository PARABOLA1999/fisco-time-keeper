import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { db, StaffRow, TimesheetRow, OrgRow } from "@/lib/store";
import { exportTimesheetXLSX } from "@/lib/export";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { LogOut, Send, Clock, Download, FileSpreadsheet, Plus, Trash2, Pencil, X, Check } from "lucide-react";

// ── Types ─────────────────────────────────────────────────────────────────────

type DayEntry = {
  localId: string;
  orgId: string;
  orgName: string;
  orgPostcode: string | null;
  resumption: string;
  closing: string;
};

/** key = YYYY-MM-DD */
type DateEntries = Record<string, DayEntry[]>;

type EditDraft = {
  orgId: string;
  orgName: string;
  orgPostcode: string | null;
  resumption: string;
  closing: string;
  coverShift: string;
};

type WeekGroup = { weekStart: string; weekLabel: string; entries: TimesheetRow[] };
type MonthGroup = { monthLabel: string; weeks: WeekGroup[] };

// ── Pure helpers ──────────────────────────────────────────────────────────────

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

/** Parse a YYYY-MM-DD string without timezone drift */
const parseDate = (s: string) => new Date(s + "T12:00:00");

const getMondayStr = (dateStr: string): string => {
  const d = parseDate(dateStr);
  const day = d.getDay(); // 0=Sun
  const monday = new Date(d);
  monday.setDate(d.getDate() - day + (day === 0 ? -6 : 1));
  return monday.toISOString().slice(0, 10);
};

const getSundayStr = (mondayStr: string): string => {
  const d = parseDate(mondayStr);
  d.setDate(d.getDate() + 6);
  return d.toISOString().slice(0, 10);
};

const getDayName = (dateStr: string): string => DAY_NAMES[parseDate(dateStr).getDay()];

const formatShort = (dateStr: string) =>
  parseDate(dateStr).toLocaleDateString("en-GB", { month: "short", day: "numeric" });

const formatLong = (dateStr: string) =>
  parseDate(dateStr).toLocaleDateString("en-GB", { weekday: "short", month: "short", day: "numeric" });

/** Returns each date (YYYY-MM-DD) between from and to inclusive, max 14 days */
const getDatesInRange = (from: string, to: string): string[] => {
  if (!from || !to) return [];
  const start = parseDate(from);
  const end = parseDate(to);
  if (start > end) return [];
  const dates: string[] = [];
  const cur = new Date(start);
  while (cur <= end && dates.length < 14) {
    dates.push(cur.toISOString().slice(0, 10));
    cur.setDate(cur.getDate() + 1);
  }
  return dates;
};

const calcHours = (from: string, to: string): number => {
  if (!from || !to) return 0;
  const [fh, fm] = from.split(":").map(Number);
  const [th, tm] = to.split(":").map(Number);
  const diff = (th * 60 + tm) - (fh * 60 + fm);
  return Math.max(0, parseFloat((diff / 60).toFixed(2)));
};

const formatHours = (h: number): string => {
  if (h === 0) return "0h";
  const whole = Math.floor(h);
  const mins = Math.round((h - whole) * 60);
  return mins === 0 ? `${whole}h` : `${whole}h ${mins}m`;
};

const newEntry = (): DayEntry => ({
  localId: crypto.randomUUID(),
  orgId: "",
  orgName: "",
  orgPostcode: null,
  resumption: "09:00",
  closing: "17:00",
});

/** Group timesheet entries by month → week for history display */
const groupHistory = (entries: TimesheetRow[]): MonthGroup[] => {
  const monthMap = new Map<string, Map<string, TimesheetRow[]>>();

  for (const entry of entries) {
    const d = parseDate(entry.entry_date);
    const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    const weekStart = getMondayStr(entry.entry_date);
    if (!monthMap.has(monthKey)) monthMap.set(monthKey, new Map());
    const weekMap = monthMap.get(monthKey)!;
    if (!weekMap.has(weekStart)) weekMap.set(weekStart, []);
    weekMap.get(weekStart)!.push(entry);
  }

  return Array.from(monthMap.entries())
    .sort(([a], [b]) => b.localeCompare(a))
    .map(([monthKey, weekMap]) => {
      const [y, m] = monthKey.split("-").map(Number);
      const monthLabel = new Date(y, m - 1, 1).toLocaleDateString("en-GB", { month: "long", year: "numeric" });
      const weeks: WeekGroup[] = Array.from(weekMap.entries())
        .sort(([a], [b]) => b.localeCompare(a))
        .map(([weekStart, wEntries]) => ({
          weekStart,
          weekLabel: `${formatShort(weekStart)} – ${formatShort(getSundayStr(weekStart))}`,
          entries: [...wEntries].sort((a, b) => a.entry_date.localeCompare(b.entry_date)),
        }));
      return { monthLabel, weeks };
    });
};

// ── Predefined week options ───────────────────────────────────────────────────
const todayStr = new Date().toISOString().slice(0, 10);
const defaultFrom = getMondayStr(todayStr);
const defaultTo = getSundayStr(defaultFrom);

type WeekOption = { mondayStr: string; label: string };

const generateWeekOptions = (): WeekOption[] => {
  const options: WeekOption[] = [];
  const base = parseDate(defaultFrom);
  // 26 weeks back, current week, 26 weeks ahead
  for (let i = -10; i <= 26; i++) {
    const monday = new Date(base);
    monday.setDate(base.getDate() + i * 7);
    const mondayStr = monday.toISOString().slice(0, 10);
    const sundayStr = getSundayStr(mondayStr);
    const suffix = i === 0 ? " (this week)" : i === -1 ? " (last week)" : "";
    options.push({
      mondayStr,
      label: `${formatShort(mondayStr)} – ${formatShort(sundayStr)}${suffix}`,
    });
  }
  return options;
};

const WEEK_OPTIONS = generateWeekOptions();

// ── Component ─────────────────────────────────────────────────────────────────

const StaffTimesheet = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState<StaffRow | null>(null);
  const [historyEntries, setHistoryEntries] = useState<TimesheetRow[]>([]);
  const [orgs, setOrgs] = useState<OrgRow[]>([]);
  const [loading, setLoading] = useState(false);

  // Week selection + per-date entries
  const [selectedWeek, setSelectedWeek] = useState(defaultFrom); // Monday of selected week
  const [dateEntries, setDateEntries] = useState<DateEntries>({});
  const [coverShift, setCoverShift] = useState("");

  // Edit
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<EditDraft | null>(null);
  const [editSaving, setEditSaving] = useState(false);

  // Export
  const [exportFrom, setExportFrom] = useState("");
  const [exportTo, setExportTo] = useState("");

  useEffect(() => {
    const u = sessionStorage.getItem("fisco_user");
    if (!u) { navigate("/"); return; }
    const parsed = JSON.parse(u) as StaffRow;
    setUser(parsed);
    db.getTimesheetsByStaff(parsed.id).then(setHistoryEntries).catch(() => {});
    db.getOrgs().then(setOrgs).catch(() => {});
  }, [navigate]);

  // ── Derived ───────────────────────────────────────────────────────────────────
  const rangeFrom = selectedWeek;
  const rangeTo = getSundayStr(selectedWeek);
  const activeDates = getDatesInRange(rangeFrom, rangeTo);

  const totalHours = activeDates.reduce(
    (sum, date) => sum + (dateEntries[date] || []).reduce(
      (s, e) => s + (e.orgId ? calcHours(e.resumption, e.closing) : 0), 0
    ), 0
  );

  const grouped = groupHistory(historyEntries);

  // ── Date entry handlers ───────────────────────────────────────────────────────
  const addDateEntry = (date: string) =>
    setDateEntries(prev => ({ ...prev, [date]: [...(prev[date] || []), newEntry()] }));

  const removeDateEntry = (date: string, localId: string) =>
    setDateEntries(prev => ({ ...prev, [date]: (prev[date] || []).filter(e => e.localId !== localId) }));

  const updateDateEntry = (date: string, localId: string, updates: Partial<DayEntry>) =>
    setDateEntries(prev => ({
      ...prev,
      [date]: (prev[date] || []).map(e => e.localId === localId ? { ...e, ...updates } : e),
    }));

  const handleOrgSelect = (date: string, localId: string, orgId: string) => {
    const org = orgs.find(o => o.id === orgId);
    if (org) updateDateEntry(date, localId, { orgId, orgName: org.name, orgPostcode: org.postcode ?? null });
  };

  // ── Submit ────────────────────────────────────────────────────────────────────
  const submitTimesheet = async () => {
    if (!user) return;
    const rows = activeDates.flatMap(date =>
      (dateEntries[date] || []).filter(e => e.orgId).map(e => {
        const hours = calcHours(e.resumption, e.closing);
        return {
          staff_id: user.id,
          full_name: user.full_name,
          gender: user.gender,
          place_of_work: e.orgPostcode ? `${e.orgName} (${e.orgPostcode})` : e.orgName,
          days_worked: [getDayName(date)],
          job_hours: String(hours),
          resumption_time: e.resumption,
          closing_time: e.closing,
          total_hours: hours,
          entry_date: date,
          cover_shift: coverShift || undefined,
        };
      })
    );

    if (rows.length === 0) { toast.error("Add at least one work entry before submitting"); return; }

    setLoading(true);
    try {
      for (const row of rows) await db.addTimesheet(row);
      setHistoryEntries(await db.getTimesheetsByStaff(user.id));
      setDateEntries({});
      setCoverShift("");
      toast.success(`${rows.length} ${rows.length === 1 ? "entry" : "entries"} submitted!`);
    } catch {
      toast.error("Failed to submit timesheet");
    } finally {
      setLoading(false);
    }
  };

  // ── Edit handlers ─────────────────────────────────────────────────────────────
  const startEdit = (entry: TimesheetRow) => {
    const matchedOrg = orgs.find(o => {
      const fmt = o.postcode ? `${o.name} (${o.postcode})` : o.name;
      return fmt === entry.place_of_work || o.name === entry.place_of_work;
    });
    setEditingId(entry.id);
    setEditDraft({
      orgId: matchedOrg?.id || "",
      orgName: matchedOrg?.name || entry.place_of_work,
      orgPostcode: matchedOrg?.postcode ?? null,
      resumption: entry.resumption_time,
      closing: entry.closing_time,
      coverShift: entry.cover_shift || "",
    });
  };

  const cancelEdit = () => { setEditingId(null); setEditDraft(null); };

  const saveEdit = async () => {
    if (!editingId || !editDraft || !user) return;
    const hours = calcHours(editDraft.resumption, editDraft.closing);
    const placeOfWork = editDraft.orgPostcode
      ? `${editDraft.orgName} (${editDraft.orgPostcode})`
      : editDraft.orgName;
    setEditSaving(true);
    try {
      await db.updateTimesheet(editingId, {
        place_of_work: placeOfWork,
        job_hours: String(hours),
        resumption_time: editDraft.resumption,
        closing_time: editDraft.closing,
        cover_shift: editDraft.coverShift || null,
        total_hours: hours,
      });
      setHistoryEntries(await db.getTimesheetsByStaff(user.id));
      setEditingId(null);
      setEditDraft(null);
      toast.success("Entry updated");
    } catch {
      toast.error("Failed to update entry");
    } finally {
      setEditSaving(false);
    }
  };

  const handleEditOrgSelect = (orgId: string) => {
    const org = orgs.find(o => o.id === orgId);
    if (org) setEditDraft(d => d ? { ...d, orgId, orgName: org.name, orgPostcode: org.postcode ?? null } : d);
  };

  // ── Export ────────────────────────────────────────────────────────────────────
  const handleExport = async () => {
    if (!user || historyEntries.length === 0) { toast.error("No entries to export"); return; }
    if (!exportFrom || !exportTo) { toast.error("Select a date range"); return; }
    const from = new Date(exportFrom);
    const to = new Date(exportTo);
    to.setHours(23, 59, 59);
    const filtered = historyEntries.filter(e => {
      const d = new Date(e.entry_date);
      return d >= from && d <= to;
    });
    if (filtered.length === 0) { toast.error("No entries in this date range"); return; }
    exportTimesheetXLSX(filtered, user, `${exportFrom}_to_${exportTo}`);
    toast.success("Timesheet downloaded!");
  };

  const logout = () => { sessionStorage.removeItem("fisco_user"); navigate("/"); };

  if (!user) return null;

  return (
    <div className="min-h-screen bg-background safe-bottom">
      {/* Header */}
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

          {/* ── SUBMIT TAB ── */}
          <TabsContent value="submit" className="space-y-3 mt-4">

            {/* Week selector */}
            <Card>
              <CardHeader className="pb-2 pt-3"><CardTitle className="text-base">Employee Time Record</CardTitle></CardHeader>
              <CardContent className="space-y-2 pb-3">
                <label className="text-sm font-medium text-muted-foreground">Select Week</label>
                <Select value={selectedWeek} onValueChange={setSelectedWeek}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {WEEK_OPTIONS.map(opt => (
                      <SelectItem key={opt.mondayStr} value={opt.mondayStr}>
                        {opt.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </CardContent>
            </Card>

            {/* Per-date day cards */}
            {activeDates.map(date => {
              const entries = dateEntries[date] || [];
              const dayTotal = entries.reduce((s, e) => s + (e.orgId ? calcHours(e.resumption, e.closing) : 0), 0);
              return (
                <Card key={date} className={entries.length === 0 ? "border-dashed opacity-60" : ""}>
                  <CardHeader className="pb-2 pt-3 px-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold">{getDayName(date)}</span>
                        <span className="text-xs text-muted-foreground">{formatShort(date)}</span>
                        {dayTotal > 0 && <Badge variant="secondary" className="text-xs px-1.5 py-0">{formatHours(dayTotal)}</Badge>}
                      </div>
                      <Button variant="ghost" size="sm" className="h-7 px-2 text-xs gap-1 text-primary" onClick={() => addDateEntry(date)}>
                        <Plus className="w-3 h-3" />Add
                      </Button>
                    </div>
                  </CardHeader>

                  {entries.length > 0 && (
                    <CardContent className="px-3 pb-3 space-y-2">
                      {entries.map((entry, idx) => {
                        const entryHours = calcHours(entry.resumption, entry.closing);
                        return (
                          <div key={entry.localId} className="bg-muted/40 rounded-lg p-2 space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-wide">Entry {idx + 1}</span>
                              <Button variant="ghost" size="icon" className="h-6 w-6 text-destructive" onClick={() => removeDateEntry(date, entry.localId)}>
                                <Trash2 className="w-3 h-3" />
                              </Button>
                            </div>

                            <Select value={entry.orgId} onValueChange={orgId => handleOrgSelect(date, entry.localId, orgId)}>
                              <SelectTrigger className="h-8 text-xs">
                                <SelectValue placeholder="Select workplace" />
                              </SelectTrigger>
                              <SelectContent className="max-h-64">
                                {orgs.length === 0 && <div className="px-3 py-2 text-xs text-muted-foreground">No organizations found</div>}
                                {orgs.map(org => (
                                  <SelectItem key={org.id} value={org.id} className="text-xs">
                                    {org.name}{org.postcode ? ` · ${org.postcode}` : ""}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>

                            <div className="grid grid-cols-2 gap-2">
                              <div className="space-y-0.5">
                                <label className="text-[10px] text-muted-foreground">From</label>
                                <Input type="time" value={entry.resumption} onChange={e => updateDateEntry(date, entry.localId, { resumption: e.target.value })} className="h-7 text-xs" />
                              </div>
                              <div className="space-y-0.5">
                                <label className="text-[10px] text-muted-foreground">To</label>
                                <Input type="time" value={entry.closing} onChange={e => updateDateEntry(date, entry.localId, { closing: e.target.value })} className="h-7 text-xs" />
                              </div>
                            </div>
                            {entryHours > 0 && (
                              <div className="flex items-center justify-end gap-1">
                                <span className="text-[10px] text-muted-foreground">Duration:</span>
                                <Badge variant="outline" className="text-xs px-1.5 py-0">{formatHours(entryHours)}</Badge>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </CardContent>
                  )}
                </Card>
              );
            })}

            {activeDates.length > 0 && (
              <Card>
                <CardContent className="p-3 space-y-3">
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-muted-foreground">Cover Shift (optional)</label>
                    <Input placeholder="Enter cover shift details" value={coverShift} onChange={e => setCoverShift(e.target.value)} />
                  </div>
                  <div className="bg-muted p-3 rounded-lg flex items-center justify-between">
                    <span className="text-sm font-medium">Total Hours</span>
                    <Badge className="text-base px-3 py-1">{formatHours(totalHours)}</Badge>
                  </div>
                  <Button onClick={submitTimesheet} disabled={loading || totalHours === 0} className="w-full h-12 text-base gap-2">
                    <Send className="w-4 h-4" />{loading ? "Submitting..." : "Submit Timesheet"}
                  </Button>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          {/* ── HISTORY TAB ── */}
          <TabsContent value="history" className="space-y-4 mt-4">
            <h3 className="text-sm font-semibold text-muted-foreground px-1">Your Entries ({historyEntries.length})</h3>

            {historyEntries.length === 0 && (
              <Card><CardContent className="p-6 text-center text-muted-foreground text-sm">No entries yet</CardContent></Card>
            )}

            {grouped.map(({ monthLabel, weeks }) => (
              <div key={monthLabel} className="space-y-3">
                {/* Month header */}
                <div className="flex items-center gap-2">
                  <div className="h-px flex-1 bg-border" />
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wide px-2">{monthLabel}</span>
                  <div className="h-px flex-1 bg-border" />
                </div>

                {weeks.map(({ weekStart, weekLabel, entries }) => (
                  <div key={weekStart} className="space-y-2">
                    {/* Week header */}
                    <p className="text-xs font-medium text-muted-foreground px-1">Week: {weekLabel}</p>

                    {entries.map(entry => (
                      <Card key={entry.id} className={entry.checked ? "opacity-70" : ""}>
                        <CardContent className="p-3 space-y-2">
                          {editingId === entry.id && editDraft ? (
                            /* ── Inline edit form ── */
                            <div className="space-y-2">
                              <p className="text-xs font-medium text-muted-foreground">
                                {entry.days_worked.join(", ")} · {formatShort(entry.entry_date)}
                              </p>
                              <Select value={editDraft.orgId} onValueChange={handleEditOrgSelect}>
                                <SelectTrigger className="h-8 text-xs"><SelectValue placeholder="Select workplace" /></SelectTrigger>
                                <SelectContent className="max-h-60">
                                  {orgs.map(org => (
                                    <SelectItem key={org.id} value={org.id} className="text-xs">
                                      {org.name}{org.postcode ? ` · ${org.postcode}` : ""}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                              <div className="grid grid-cols-2 gap-2">
                                <div className="space-y-0.5">
                                  <label className="text-[10px] text-muted-foreground">From</label>
                                  <Input type="time" value={editDraft.resumption} onChange={e => setEditDraft(d => d ? { ...d, resumption: e.target.value } : d)} className="h-7 text-xs" />
                                </div>
                                <div className="space-y-0.5">
                                  <label className="text-[10px] text-muted-foreground">To</label>
                                  <Input type="time" value={editDraft.closing} onChange={e => setEditDraft(d => d ? { ...d, closing: e.target.value } : d)} className="h-7 text-xs" />
                                </div>
                              </div>
                              {calcHours(editDraft.resumption, editDraft.closing) > 0 && (
                                <div className="flex items-center gap-1">
                                  <span className="text-[10px] text-muted-foreground">Duration:</span>
                                  <Badge variant="outline" className="text-xs px-1.5 py-0">{formatHours(calcHours(editDraft.resumption, editDraft.closing))}</Badge>
                                </div>
                              )}
                              <Input placeholder="Cover shift (optional)" value={editDraft.coverShift} onChange={e => setEditDraft(d => d ? { ...d, coverShift: e.target.value } : d)} className="h-7 text-xs" />
                              <div className="flex gap-2 pt-1">
                                <Button size="sm" className="flex-1 h-7 text-xs gap-1" onClick={saveEdit} disabled={editSaving}>
                                  <Check className="w-3 h-3" />{editSaving ? "Saving..." : "Save"}
                                </Button>
                                <Button size="sm" variant="outline" className="flex-1 h-7 text-xs gap-1" onClick={cancelEdit}>
                                  <X className="w-3 h-3" />Cancel
                                </Button>
                              </div>
                            </div>
                          ) : (
                            /* ── Normal view ── */
                            <>
                              <div className="flex items-start justify-between gap-2">
                                <p className="font-medium text-sm leading-tight">{entry.place_of_work}</p>
                                <div className="flex items-center gap-1 shrink-0">
                                  {entry.checked ? (
                                    <Badge className="text-xs bg-green-600 hover:bg-green-600">Checked</Badge>
                                  ) : (
                                    <Button variant="ghost" size="sm" className="h-6 px-2 text-xs gap-1" onClick={() => startEdit(entry)}>
                                      <Pencil className="w-3 h-3" />Edit
                                    </Button>
                                  )}
                                  <Badge variant="outline" className="text-xs">{formatShort(entry.entry_date)}</Badge>
                                </div>
                              </div>
                              <p className="text-xs text-muted-foreground">
                                {entry.days_worked.join(", ")} · {entry.resumption_time}–{entry.closing_time} · {formatHours(entry.total_hours)}
                              </p>
                              {entry.cover_shift && <p className="text-xs text-muted-foreground">Cover: {entry.cover_shift}</p>}
                            </>
                          )}
                        </CardContent>
                      </Card>
                    ))}
                  </div>
                ))}
              </div>
            ))}
          </TabsContent>

          {/* ── EXPORT TAB ── */}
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
