import { supabase } from "@/integrations/supabase/client";

export type StaffRow = {
  id: string;
  full_name: string;
  code: string;
  gender: "MALE" | "FEMALE";
  role: "staff" | "admin";
  dbs: boolean;
  active: boolean;
  phone: string | null;
  email: string | null;
  created_at: string;
};

export type OrgRow = {
  id: string;
  name: string;
  address: string | null;
  postcode: string | null;
  details: string | null;
  created_at: string;
};

export type JobRow = {
  id: string;
  title: string;
  description: string | null;
  location: string;
  organization_id: string | null;
  start_date: string | null;
  end_date: string | null;
  dbs_required: boolean;
  created_at: string;
};

export type JobAssignmentRow = {
  id: string;
  job_id: string;
  staff_id: string;
  assigned_at: string;
};

export type TimesheetRow = {
  id: string;
  staff_id: string;
  full_name: string;
  place_of_work: string;
  gender: "MALE" | "FEMALE";
  days_worked: string[];
  job_hours: string;
  resumption_time: string;
  closing_time: string;
  cover_shift: string | null;
  total_hours: number;
  entry_date: string;
  checked: boolean;
  created_at: string;
};

export const db = {
  // Staff
  async getStaff(): Promise<StaffRow[]> {
    const { data, error } = await supabase.from("staff").select("*").order("created_at");
    if (error) throw error;
    return (data ?? []) as StaffRow[];
  },
  async addStaff(s: { full_name: string; code: string; gender: "MALE" | "FEMALE"; role: "staff" | "admin"; dbs?: boolean }): Promise<StaffRow> {
    const { data, error } = await supabase.from("staff").insert(s).select().single();
    if (error) throw error;
    return data as StaffRow;
  },
  /** Soft-delete: sets active=false rather than removing the row */
  async removeStaff(id: string) {
    const { error } = await supabase.from("staff").update({ active: false }).eq("id", id);
    if (error) throw error;
  },
  async updateStaff(id: string, fields: Partial<{ full_name: string; code: string; gender: "MALE" | "FEMALE"; role: "staff" | "admin"; dbs: boolean; active: boolean }>): Promise<StaffRow> {
    const { data, error } = await supabase.from("staff").update(fields).eq("id", id).select().single();
    if (error) throw error;
    return data as StaffRow;
  },
  async findByCode(code: string): Promise<StaffRow | null> {
    const { data, error } = await supabase.from("staff").select("*").ilike("code", code).maybeSingle();
    if (error) throw error;
    return data as StaffRow | null;
  },

  // Organizations
  async getOrgs(): Promise<OrgRow[]> {
    const { data, error } = await supabase.from("organizations").select("*").order("name");
    if (error) throw error;
    return (data ?? []) as OrgRow[];
  },
  async addOrg(o: { name: string; address?: string; postcode?: string; details?: string }): Promise<OrgRow> {
    const { data, error } = await supabase.from("organizations").insert(o).select().single();
    if (error) throw error;
    return data as OrgRow;
  },
  async updateOrg(id: string, fields: Partial<{ name: string; address: string | null; postcode: string | null; details: string | null }>): Promise<OrgRow> {
    const { data, error } = await supabase.from("organizations").update(fields).eq("id", id).select().single();
    if (error) throw error;
    return data as OrgRow;
  },
  async removeOrg(id: string) {
    const { error } = await supabase.from("organizations").delete().eq("id", id);
    if (error) throw error;
  },

  // Jobs
  async getJobs(): Promise<JobRow[]> {
    const { data, error } = await supabase.from("jobs").select("*").order("created_at");
    if (error) throw error;
    return (data ?? []) as JobRow[];
  },
  async addJob(j: { title: string; location: string; description?: string; organization_id?: string; start_date?: string; end_date?: string; dbs_required?: boolean }): Promise<JobRow> {
    const { data, error } = await supabase.from("jobs").insert(j).select().single();
    if (error) throw error;
    return data as JobRow;
  },
  async updateJob(id: string, fields: Partial<{ title: string; description: string | null; start_date: string | null; end_date: string | null; dbs_required: boolean }>): Promise<JobRow> {
    const { data, error } = await supabase.from("jobs").update(fields).eq("id", id).select().single();
    if (error) throw error;
    return data as JobRow;
  },
  async removeJob(id: string) {
    const { error } = await supabase.from("jobs").delete().eq("id", id);
    if (error) throw error;
  },

  // Assignments
  async getAssignments(): Promise<JobAssignmentRow[]> {
    const { data, error } = await supabase.from("job_assignments").select("*").order("assigned_at");
    if (error) throw error;
    return (data ?? []) as JobAssignmentRow[];
  },
  async addAssignment(a: { job_id: string; staff_id: string }): Promise<JobAssignmentRow> {
    const { data, error } = await supabase.from("job_assignments").insert(a).select().single();
    if (error) throw error;
    return data as JobAssignmentRow;
  },
  async removeAssignment(id: string) {
    const { error } = await supabase.from("job_assignments").delete().eq("id", id);
    if (error) throw error;
  },

  // Timesheets
  async getTimesheets(): Promise<TimesheetRow[]> {
    const { data, error } = await supabase.from("timesheet_entries").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []) as TimesheetRow[];
  },
  async addTimesheet(t: {
    staff_id: string; full_name: string; place_of_work: string; gender: "MALE" | "FEMALE";
    days_worked: string[]; job_hours: string; resumption_time: string; closing_time: string;
    cover_shift?: string; total_hours: number; entry_date: string;
  }): Promise<TimesheetRow> {
    const { data, error } = await supabase.from("timesheet_entries").insert(t).select().single();
    if (error) throw error;
    return data as TimesheetRow;
  },
  async getTimesheetsByStaff(staffId: string): Promise<TimesheetRow[]> {
    const { data, error } = await supabase.from("timesheet_entries").select("*").eq("staff_id", staffId).order("entry_date", { ascending: false });
    if (error) throw error;
    return (data ?? []) as TimesheetRow[];
  },
  async updateTimesheet(id: string, t: {
    place_of_work?: string; job_hours?: string; resumption_time?: string;
    closing_time?: string; cover_shift?: string | null; total_hours?: number;
  }): Promise<TimesheetRow> {
    const { data, error } = await supabase.from("timesheet_entries").update(t).eq("id", id).select().single();
    if (error) throw error;
    return data as TimesheetRow;
  },
  async markChecked(ids: string[]): Promise<void> {
    const { error } = await supabase.from("timesheet_entries").update({ checked: true }).in("id", ids);
    if (error) throw error;
  },
  async removeTimesheet(id: string) {
    const { error } = await supabase.from("timesheet_entries").delete().eq("id", id);
    if (error) throw error;
  },
};
