import type { EnumWorkspaceItemType } from '../enum/workspace.enum';
import type { StickyNoteColorOption } from '../shared/sticky-note-colors';

export interface ToolHubsButton {
  id: EnumWorkspaceItemType;
  icon: string;
  iconClass?: string;
  isActive?: boolean;
  openTool?: boolean;
}

export type InsertableWorkspaceItemType =
  | EnumWorkspaceItemType.STICKY_NOTE
  | EnumWorkspaceItemType.TEXT
  | EnumWorkspaceItemType.LINK
  | EnumWorkspaceItemType.CODE_SNIPPET
  | EnumWorkspaceItemType.IMAGE
  | EnumWorkspaceItemType.MARKDOWN;

export interface InsertToolEvent {
  type: InsertableWorkspaceItemType;
  color?: StickyNoteColorOption;
}
