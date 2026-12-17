import type { CanvasConnectionAnchor } from '../modules/canvas/dto/canvas-connection.dto';

export interface CanvasItemPayload {
  id?: string;
  projectId: string;
  type: string;
  x: number;
  y: number;
  zIndex: number;
  [key: string]: unknown;
}

export interface CanvasGroupRecord {
  id: number;
  name: string;
  project_id: string;
  color: string;
}

export interface CanvasConnectionRecord {
  id: number;
  project_id: string;
  source_item_id: number;
  source_item_type: string;
  source_anchor?: CanvasConnectionAnchor | null;
  target_item_id: number;
  target_item_type: string;
  target_anchor?: CanvasConnectionAnchor | null;
  color: string;
  stroke_width: number;
}
