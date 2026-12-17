import type { Observable } from 'rxjs';
import type { SuiteInput, TestSuite } from './scene.interface';

export interface SuiteFormModalData {
  suite?: TestSuite;
  projectId: string;
  projects: { id: string; project_name: string }[];
  save: (suite: SuiteInput) => Observable<TestSuite>;
}
