import type { SceneStatus } from '../modules/scenes/dto/scene.dto';

export interface TestSuiteRow {
  id: string;
  project_id: string;
  name: string;
  description: string;
  created_at: string;
  last_scene_update_at: string | null;
  kanban_ticket_ids: string[];
}

export interface SceneRow {
  id: string;
  project_id: string;
  suite_id: string | null;
  scene_no: string;
  test: string;
  status: SceneStatus;
  details_issue: string | null;
  expected_result: string | null;
  action: string | null;
  data_test: string | null;
  remark: string | null;
  created_at: string;
}
