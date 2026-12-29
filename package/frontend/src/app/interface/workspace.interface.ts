import { EnumWorkspaceItemType } from '../enum/workspace.enum';

export type CanvasItemType = EnumWorkspaceItemType;

export interface CanvasItemBase {
  projectId: string;
  id?: number;
  type: CanvasItemType;
  x: number;
  y: number;
  zIndex: number;
  groupId?: number | null;
}

export interface WorkspaceGroup {
  id: number;
  name: string;
  project_id: string;
  color: string;
}

export interface StickyNoteItem extends CanvasItemBase {
  type: EnumWorkspaceItemType.STICKY_NOTE;
  label: string;
  content: string;
  bgColor: string;
  textColor: string;
  rotation: number;
  icon: string;
  width: number;
  height: number;
  fontSize?: number;
  isBack?: boolean;
}

export interface UploadedImageItem extends CanvasItemBase {
  type: EnumWorkspaceItemType.IMAGE;
  fileName: string;
  imageUrl: string;
  imageAlt: string;
  width: number;
  height: number;
  statusIcon: string;
  statusIconClass: string;
  grayscaleHover: boolean;
}

export interface CodeSnippetItem extends CanvasItemBase {
  type: EnumWorkspaceItemType.CODE_SNIPPET;
  fileName: string;
  code: string;
  language: string;
  width: number;
  height: number;
}

export interface TextItem extends CanvasItemBase {
  type: EnumWorkspaceItemType.TEXT;
  content: string;
  fontSize: number;
  color: string;
  width: number;
  height: number;
}

export interface LinkItem extends CanvasItemBase {
  type: EnumWorkspaceItemType.LINK;
  url: string;
  title: string;
  width: number;
  height: number;
}

export interface MarkdownItem extends CanvasItemBase {
  type: EnumWorkspaceItemType.MARKDOWN;
  content: string;
  width: number;
  height: number;
}

export type WorkspaceCanvasItem =
  StickyNoteItem | UploadedImageItem | CodeSnippetItem | TextItem | LinkItem | MarkdownItem;

export interface Whiteboard {
  id: string;
  name: string;
  items: WorkspaceCanvasItem[];
}

export interface WorkspaceProject {
  id: string;
  name: string;
  description: string;
  created_at: string;
  updated_at: string;
  default: boolean;
  is_enabled: boolean;
}

export type CanvasConnectionAnchor = 'top' | 'right' | 'bottom' | 'left';

export interface CanvasConnection {
  id: number;
  projectId: string;
  sourceItemId: number;
  sourceItemType: CanvasItemType;
  sourceAnchor: CanvasConnectionAnchor | null;
  targetItemId: number;
  targetItemType: CanvasItemType;
  targetAnchor: CanvasConnectionAnchor | null;
  color: string;
  strokeWidth: number;
}

export interface SaveCanvasItemResponse {
  data: {
    id: number;
  };
}

export interface ViewportState {
  boardId: string;
  zoom: number;
  panX: number;
  panY: number;
}

export interface CanvasPoint {
  x: number;
  y: number;
}

export interface CanvasBounds extends CanvasPoint {
  width: number;
  height: number;
}

export interface ConnectionPath {
  id: number | 'preview';
  path: string;
  connection: CanvasConnection;
  color: string;
  strokeWidth: number;
  markerSize: number;
  selected: boolean;
}
