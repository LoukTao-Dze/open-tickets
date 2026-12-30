export interface ProjectRow {
  priority?: string;
  deadline?: string;
  id: string;
  name: string;
  description: string | null;
  is_default: boolean;
  is_enabled: boolean;
  is_archived: boolean;
  created_at: string;
  updated_at: string;
  status?: string;
}

export interface ProgressLogRow {
  id: string;
  project_id: string;
  log_date: string;
  details: string;
  created_by: string;
  created_at: string;
}
