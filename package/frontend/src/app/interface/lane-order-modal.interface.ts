import type { KanbanColumn } from './kanban.interface';

export type LaneOrderItem = Pick<KanbanColumn, 'id' | 'name' | 'color'>;

export interface LaneOrderModalData {
  columns: LaneOrderItem[];
  isReadOnly: boolean;
}
