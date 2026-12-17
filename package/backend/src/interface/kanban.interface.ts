import type { LanePriority } from '../modules/kanban/dto/column.dto';

export interface ColumnRow {
  id: string;
  name: string;
  color: string;
  status: string;
  priority: LanePriority;
}

export interface TicketRow {
  id: string;
  column_id: string;
  title: string;
  priority: string;
  detail: string | null;
  assignee_avatar_url: string;
  assignee_alt: string;
  alert: string | null;
  create_date: string | null;
  update_date: string | null;
  task_type: string | null;
  job_type: string | null;
  projects: { id: string; name: string } | null;
  kanban_ticket_meta:
    { icon: string; label: string; position: number }[] | null;
}

export interface ProjectRow {
  priority: string | null;
  deadline: string | null;
  status: string | null;
  id: string;
  name: string;
  description: string | null;
  is_default: boolean;
  created_at: string;
  updated_at: string;
}
