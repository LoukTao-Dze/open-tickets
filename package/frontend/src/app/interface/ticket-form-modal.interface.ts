import type { Observable } from 'rxjs';
import type {
  KanbanColumn,
  KanbanColumnId,
  KanbanMeta,
  KanbanPriority,
  KanbanProject,
  KanbanTicket,
} from './kanban.interface';

export enum TicketFormModalAction {
  ADD = 'ADD',
  EDIT = 'EDIT',
}

export interface TicketFormValue {
  columnId: KanbanColumnId;
  title: string;
  detail: string;
  priority: KanbanPriority;
  projectId: string;
  meta: KanbanMeta[];
  createDate: string;
  updateDate: string;
  assigneeAlt: string;
  taskType: string;
  jobType: string;
}

export interface LinkedSuite {
  id: string;
  name: string;
}

export interface TicketFormModalData {
  projects: KanbanProject[];
  columns: KanbanColumn[];
  action: TicketFormModalAction;
  ticket?: KanbanTicket;
  // Scene suites that reference the ticket; null when they could not be loaded.
  linkedSuites$?: Observable<LinkedSuite[] | null>;
}
