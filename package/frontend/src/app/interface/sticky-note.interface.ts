export interface ContentSelectionPoint {
  path: number[];
  offset: number;
}

export interface ContentSelection {
  start: ContentSelectionPoint;
  end: ContentSelectionPoint;
}
