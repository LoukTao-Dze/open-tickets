export enum SceneStatus {
  NotStart = 'not-start',
  InProgress = 'in-progress',
  Pass = 'pass',
}

export interface SceneInput {
  suiteId: string;
  sceneNo: string;
  test: string;
  status: SceneStatus;
  detailsIssue: string;
  expectedResult: string;
  action: string;
  dataTest: string;
  remark: string;
}

export interface TestSuite {
  id: string;
  projectId: string;
  name: string;
  description: string;
  createdAt: string;
  lastSceneUpdateAt: string | null;
  kanbanTicketIds: string[];
}

export interface SuiteInput {
  name: string;
  description: string;
  kanbanTicketIds: string[];
  projectId?: string;
}

export interface Scene extends Omit<SceneInput, 'suiteId'> {
  suiteId: string | null;
  id: string;
  projectId: string;
  createdAt: string;
}
