import { Injectable } from '@angular/core';
import type { ApiResponse, KanbanProjectPayload } from '../interface/kanban-api.interface';
import type {
  CreateProjectProgressLog,
  ProjectProgressLog,
  ProjectProgressLogsResponse,
} from '../interface/project.interface';
import { Observable, shareReplay, tap } from 'rxjs';
import { map } from 'rxjs/operators';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../environments/environment';
import { KanbanProject } from '../interface/kanban.interface';

export type {
  CreateProjectProgressLog,
  ProjectProgressLog,
  ProjectProgressLogsResponse,
} from '../interface/project.interface';

@Injectable({ providedIn: 'root' })
export class ProjectApiService {
  private readonly baseUrl = `${environment.apiBaseUrl}/api/projects`;
  private projectsCache$: Observable<KanbanProject[]> | null = null;

  constructor(private readonly httpClient: HttpClient) {}

  getProjects(): Observable<KanbanProject[]> {
    this.projectsCache$ ??= this.httpClient
      .get<ApiResponse<KanbanProject[]>>(`${this.baseUrl}/get-projects`)
      .pipe(
        map((response) => response.data),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    return this.projectsCache$;
  }

  clearProjectsCache(): void {
    this.projectsCache$ = null;
  }

  getProgressLogs(projectId: string): Observable<ProjectProgressLogsResponse> {
    return this.httpClient
      .get<ApiResponse<{ logs: ProjectProgressLog[]; canEdit: boolean }>>(
        `${this.baseUrl}/${encodeURIComponent(projectId)}/progress-logs`,
      )
      .pipe(map((response) => response.data));
  }

  createProgressLog(
    projectId: string,
    payload: CreateProjectProgressLog,
  ): Observable<ProjectProgressLog> {
    return this.httpClient
      .post<ApiResponse<ProjectProgressLog>>(
        `${this.baseUrl}/${encodeURIComponent(projectId)}/progress-logs`,
        payload,
      )
      .pipe(map((response) => response.data));
  }

  deleteProgressLog(projectId: string, logId: string): Observable<{ id: string }> {
    return this.httpClient
      .delete<ApiResponse<{ id: string }>>(
        `${this.baseUrl}/${encodeURIComponent(projectId)}/progress-logs/${encodeURIComponent(logId)}`,
      )
      .pipe(map((response) => response.data));
  }

  createProject(payload: KanbanProjectPayload): Observable<KanbanProject> {
    return this.httpClient
      .post<ApiResponse<KanbanProject>>(`${this.baseUrl}/projects`, payload)
      .pipe(
        map((response) => response.data),
        tap(() => this.clearProjectsCache()),
      );
  }

  updateProject(id: string, payload: Partial<KanbanProjectPayload>): Observable<KanbanProject> {
    return this.httpClient
      .put<ApiResponse<KanbanProject>>(`${this.baseUrl}/update/${id}`, payload)
      .pipe(
        map((response) => response.data),
        tap(() => this.clearProjectsCache()),
      );
  }

  archiveProject(id: string, isArchive: boolean): Observable<KanbanProject> {
    return this.httpClient
      .patch<ApiResponse<KanbanProject>>(`${this.baseUrl}/${encodeURIComponent(id)}/archive`, {
        is_archive: isArchive,
      })
      .pipe(
        map((response) => response.data),
        tap(() => this.clearProjectsCache()),
      );
  }

  deleteProject(id: string): Observable<{ id: string }> {
    return this.httpClient
      .delete<ApiResponse<{ id: string }>>(`${this.baseUrl}/delete/${id}`)
      .pipe(
        map((response) => response.data),
        tap(() => this.clearProjectsCache()),
      );
  }
}
