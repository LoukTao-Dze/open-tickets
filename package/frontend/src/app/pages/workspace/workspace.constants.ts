import { CanvasConnectionAnchor } from '../../interface/workspace.interface';

export const MIN_ZOOM = 0.1;
export const MAX_ZOOM = 2;
export const ZOOM_STEP = 0.1;

/**
 * Proportional to wheel/pinch delta so zoom speed matches gesture speed.
 */
export const ZOOM_WHEEL_SENSITIVITY = 0.005;
export const MAX_ZOOM_WHEEL_DELTA = 80;

export const MINIMAP_BOUNDS_PADDING = 200;

export const STICKY_NOTE_SIZE = 200;
export const DEFAULT_TEXT_FONT_SIZE = 20;
export const DEFAULT_TEXT_COLOR = '#dfe2eb';
export const DEFAULT_TEXT_WIDTH = 200;
export const DEFAULT_TEXT_HEIGHT = 60;
export const DEFAULT_LINK_WIDTH = 256;
export const DEFAULT_LINK_HEIGHT = 64;
export const DEFAULT_CODE_SNIPPET_WIDTH = 320;
export const DEFAULT_CODE_SNIPPET_HEIGHT = 200;
export const DEFAULT_CODE_SNIPPET_FILE_NAME = 'untitled';
export const DEFAULT_CODE_SNIPPET_LANGUAGE = 'typescript';
export const SAVE_WHITEBOARD_DELAY_MS = 500;

export const GROUP_PADDING = 50;
export const DEFAULT_GROUP_COLOR = '#414752';
export const DEFAULT_MARKDOWN_WIDTH = 360;
export const DEFAULT_MARKDOWN_HEIGHT = 280;
export const DEFAULT_MARKDOWN_CONTENT = '# Untitled\n\nWrite **Markdown** here.';

export const CONNECTION_ANCHORS: CanvasConnectionAnchor[] = ['top', 'right', 'bottom', 'left'];
export const CONNECTION_ANCHOR_HIT_RADIUS = 12;
