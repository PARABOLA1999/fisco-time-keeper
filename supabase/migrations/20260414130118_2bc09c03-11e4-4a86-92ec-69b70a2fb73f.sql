
-- Create role enum
CREATE TYPE public.staff_role AS ENUM ('staff', 'admin');
CREATE TYPE public.gender_type AS ENUM ('MALE', 'FEMALE');

-- Staff table
CREATE TABLE public.staff (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  full_name TEXT NOT NULL,
  code TEXT NOT NULL UNIQUE,
  gender gender_type NOT NULL DEFAULT 'MALE',
  role staff_role NOT NULL DEFAULT 'staff',
  phone TEXT,
  email TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Jobs table
CREATE TABLE public.jobs (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  location TEXT NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Job assignments
CREATE TABLE public.job_assignments (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  job_id UUID NOT NULL REFERENCES public.jobs(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES public.staff(id) ON DELETE CASCADE,
  assigned_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Timesheet entries
CREATE TABLE public.timesheet_entries (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  staff_id UUID NOT NULL REFERENCES public.staff(id) ON DELETE CASCADE,
  full_name TEXT NOT NULL,
  place_of_work TEXT NOT NULL,
  gender gender_type NOT NULL,
  days_worked TEXT[] NOT NULL,
  job_hours TEXT NOT NULL,
  resumption_time TEXT NOT NULL,
  closing_time TEXT NOT NULL,
  cover_shift TEXT,
  total_hours NUMERIC NOT NULL DEFAULT 0,
  entry_date DATE NOT NULL,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

-- Enable RLS
ALTER TABLE public.staff ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.job_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.timesheet_entries ENABLE ROW LEVEL SECURITY;

-- Staff table: anyone can read (for login), no auth required for code lookup
CREATE POLICY "Allow public read of staff for login" ON public.staff FOR SELECT USING (true);
CREATE POLICY "Allow public insert of staff" ON public.staff FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow public update of staff" ON public.staff FOR UPDATE USING (true);
CREATE POLICY "Allow public delete of staff" ON public.staff FOR DELETE USING (true);

-- Jobs: public access for now (admin-managed app)
CREATE POLICY "Allow public read of jobs" ON public.jobs FOR SELECT USING (true);
CREATE POLICY "Allow public insert of jobs" ON public.jobs FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow public update of jobs" ON public.jobs FOR UPDATE USING (true);
CREATE POLICY "Allow public delete of jobs" ON public.jobs FOR DELETE USING (true);

-- Job assignments: public access
CREATE POLICY "Allow public read of assignments" ON public.job_assignments FOR SELECT USING (true);
CREATE POLICY "Allow public insert of assignments" ON public.job_assignments FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow public delete of assignments" ON public.job_assignments FOR DELETE USING (true);

-- Timesheet entries: public access
CREATE POLICY "Allow public read of timesheets" ON public.timesheet_entries FOR SELECT USING (true);
CREATE POLICY "Allow public insert of timesheets" ON public.timesheet_entries FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow public delete of timesheets" ON public.timesheet_entries FOR DELETE USING (true);

-- Timestamp trigger
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = public;

CREATE TRIGGER update_staff_updated_at BEFORE UPDATE ON public.staff FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_jobs_updated_at BEFORE UPDATE ON public.jobs FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
CREATE TRIGGER update_timesheet_updated_at BEFORE UPDATE ON public.timesheet_entries FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Insert default admin
INSERT INTO public.staff (full_name, code, gender, role) VALUES ('Admin User', 'ADMIN001', 'MALE', 'admin');
