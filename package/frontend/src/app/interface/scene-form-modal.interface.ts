import type { Observable } from 'rxjs';
import type { Scene, SceneInput, SceneStatus, TestSuite } from './scene.interface';

export interface SceneFormModalData {
  scene?: Scene;
  suites: TestSuite[];
  statuses: { value: SceneStatus; label: string }[];
  suiteId: string;
  save: (scene: SceneInput) => Observable<Scene>;
}
