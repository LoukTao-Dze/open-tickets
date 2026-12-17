export interface ProjectProgressLog {
  id: string;
  projectId: string;
  date: string;
  details: string;
  createdBy: string;
  createdAt: string;
}

export interface ProjectProgressLogsResponse {
  logs: ProjectProgressLog[];
  canEdit: boolean;
}

export interface CreateProjectProgressLog {
  date: string;
  details: string;
}
