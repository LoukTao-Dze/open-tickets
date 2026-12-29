import type {
  KanbanColumnId,
  KanbanMeta,
  LanePriority,
  TicketOptionCategory,
} from './kanban.interface';

export interface KanbanTicketPayload {
  columnId: KanbanColumnId;
  title: string;
  detail?: string;
  priority: string;
  projectId: string;
  assigneeAlt: string;
  createDate?: string;
  updateDate?: string;
  taskType?: string;
  jobType?: string;
  meta?: KanbanMeta[];
}

export interface KanbanColumnPayload {
  name: string;
  color: string;
  priority?: LanePriority;
}

export interface TicketOptionPayload {
  category: TicketOptionCategory;
  label: string;
  icon: string | null;
}

export interface KanbanProjectPayload {
  name: string;
  description?: string;
  isDefault?: boolean;
  isEnabled?: boolean;
  priority?: string;
  deadline?: string;
  status?: string;
}

export interface ApiResponse<T> {
  message?: string;
  data: T;
}
