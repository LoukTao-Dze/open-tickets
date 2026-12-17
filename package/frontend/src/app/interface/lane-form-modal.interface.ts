import type { KanbanColumn } from './kanban.interface';

export interface LaneFormModalData {
  column: KanbanColumn | null;
  isReadOnly: boolean;
}
