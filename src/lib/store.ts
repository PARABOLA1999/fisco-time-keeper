import { Staff, Job, JobAssignment, TimesheetEntry } from "@/types";

const get = <T>(key: string, fallback: T): T => {
  try {
    const v = localStorage.getItem(key);
    return v ? JSON.parse(v) : fallback;
  } catch { return fallback; }
};
const set = (key: string, val: unknown) => localStorage.setItem(key, JSON.stringify(val));

// Initialize with a default admin
const initStaff = (): Staff[] => {
  const existing = get<Staff[]>("fisco_staff", []);
  if (existing.length === 0) {
    const admin: Staff = {
      id: "admin-1",
      fullName: "Admin User",
      code: "ADMIN001",
      gender: "MALE",
      role: "admin",
      createdAt: new Date().toISOString(),
    };
    set("fisco_staff", [admin]);
    return [admin];
  }
  return existing;
};

export const store = {
  // Staff
  getStaff: (): Staff[] => initStaff(),
  addStaff: (s: Omit<Staff, "id" | "createdAt">): Staff => {
    const staff = get<Staff[]>("fisco_staff", []);
    const newStaff: Staff = { ...s, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
    set("fisco_staff", [...staff, newStaff]);
    return newStaff;
  },
  removeStaff: (id: string) => {
    set("fisco_staff", get<Staff[]>("fisco_staff", []).filter(s => s.id !== id));
  },
  findByCode: (code: string): Staff | undefined => {
    return get<Staff[]>("fisco_staff", []).find(s => s.code.toUpperCase() === code.toUpperCase());
  },

  // Jobs
  getJobs: (): Job[] => get("fisco_jobs", []),
  addJob: (j: Omit<Job, "id" | "createdAt">): Job => {
    const jobs = get<Job[]>("fisco_jobs", []);
    const newJob: Job = { ...j, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
    set("fisco_jobs", [...jobs, newJob]);
    return newJob;
  },
  removeJob: (id: string) => {
    set("fisco_jobs", get<Job[]>("fisco_jobs", []).filter(j => j.id !== id));
  },

  // Assignments
  getAssignments: (): JobAssignment[] => get("fisco_assignments", []),
  addAssignment: (a: Omit<JobAssignment, "id" | "assignedAt">): JobAssignment => {
    const assignments = get<JobAssignment[]>("fisco_assignments", []);
    const newA: JobAssignment = { ...a, id: crypto.randomUUID(), assignedAt: new Date().toISOString() };
    set("fisco_assignments", [...assignments, newA]);
    return newA;
  },
  removeAssignment: (id: string) => {
    set("fisco_assignments", get<JobAssignment[]>("fisco_assignments", []).filter(a => a.id !== id));
  },

  // Timesheets
  getTimesheets: (): TimesheetEntry[] => get("fisco_timesheets", []),
  addTimesheet: (t: Omit<TimesheetEntry, "id" | "createdAt">): TimesheetEntry => {
    const ts = get<TimesheetEntry[]>("fisco_timesheets", []);
    const newT: TimesheetEntry = { ...t, id: crypto.randomUUID(), createdAt: new Date().toISOString() };
    set("fisco_timesheets", [...ts, newT]);
    return newT;
  },
  getTimesheetsByStaff: (staffId: string): TimesheetEntry[] => {
    return get<TimesheetEntry[]>("fisco_timesheets", []).filter(t => t.staffId === staffId);
  },
  removeTimesheet: (id: string) => {
    set("fisco_timesheets", get<TimesheetEntry[]>("fisco_timesheets", []).filter(t => t.id !== id));
  },
};
