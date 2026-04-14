
-- Organizations table
CREATE TABLE public.organizations (
  id UUID NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  name TEXT NOT NULL,
  address TEXT,
  details TEXT,
  created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now()
);

ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Allow public read of organizations" ON public.organizations FOR SELECT USING (true);
CREATE POLICY "Allow public insert of organizations" ON public.organizations FOR INSERT WITH CHECK (true);
CREATE POLICY "Allow public update of organizations" ON public.organizations FOR UPDATE USING (true);
CREATE POLICY "Allow public delete of organizations" ON public.organizations FOR DELETE USING (true);

CREATE TRIGGER update_organizations_updated_at BEFORE UPDATE ON public.organizations FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Add organization_id to jobs
ALTER TABLE public.jobs ADD COLUMN organization_id UUID REFERENCES public.organizations(id) ON DELETE SET NULL;
