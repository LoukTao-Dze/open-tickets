export type KanbanPriority = string;

export type TicketOptionCategory = 'priority' | 'task_type' | 'job_type' | 'meta';

export interface TicketOption {
  id: string;
  category: TicketOptionCategory;
  label: string;
  icon: string | null;
}

export type KanbanColumnId = string;

export enum LanePriority {
  TODO = 'todo',
  FAIL = 'fail',
  COMPLETE = 'complete',
}

export interface KanbanMeta {
  icon: string;
  label: string;
}

export interface KanbanTicketOptions {
  priorities: KanbanPriority[];
  taskTypes: string[];
  jobTypes: string[];
  meta: KanbanMeta[];
}

export interface KanbanProject {
  id: string;
  project_name: string;
  description?: string | null;
  isDefault?: boolean;
  isEnabled?: boolean;
  isArchived?: boolean;
  priority?: string;
  deadline?: string | null;
  status?: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface KanbanTicket {
  id: string;
  columnId: KanbanColumnId;
  title: string;
  priority: KanbanPriority;
  project: KanbanProject;
  meta: KanbanMeta[];
  assigneeAvatarUrl: string;
  assigneeAlt: string;
  alert?: string;
  detail?: string;
  createDate?: string;
  updateDate?: string;
  taskType?: string;
  jobType?: string;
}

export interface KanbanColumn {
  id: KanbanColumnId;
  name: string;
  color: string;
  priority: LanePriority;
  count: number;
  status: string;
  tickets: KanbanTicket[];
}
