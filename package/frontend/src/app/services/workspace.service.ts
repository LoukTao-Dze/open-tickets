import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { forkJoin, Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import {
  CanvasConnection,
  SaveCanvasItemResponse,
  WorkspaceCanvasItem,
  WorkspaceGroup,
  WorkspaceProject,
} from '../interface/workspace.interface';

@Injectable({ providedIn: 'root' })
export class WorkspaceService {
  private readonly canvasUrl = `${environment.apiBaseUrl}/api/canvas`;
  private readonly projectsUrl = `${environment.apiBaseUrl}/api/projects`;

  constructor(private readonly http: HttpClient) {}

  getWorkspace(selectedProjectId: string): Observable<{
    items: { data: WorkspaceCanvasItem[] };
    connections: { data: CanvasConnection[] };
    groups: { data: WorkspaceGroup[]; canEdit: boolean };
  }> {
    const params = { projectId: selectedProjectId };
    return forkJoin({
      items: this.http.get<{ data: WorkspaceCanvasItem[] }>(
        `${this.canvasUrl}/get-canvas-item`,
        { params },
      ),
      connections: this.http.get<{ data: CanvasConnection[] }>(
        `${this.canvasUrl}/connections`,
        { params },
      ),
      groups: this.http.get<{ data: WorkspaceGroup[]; canEdit: boolean }>(
        `${this.canvasUrl}/groups`,
        { params },
      ),
    });
  }

  getProjects(): Observable<{ data: WorkspaceProject[] }> {
    return this.http.get<{ data: WorkspaceProject[] }>(this.projectsUrl);
  }

  deleteCanvasItems(projectId: string, items: { id?: number; type: string }[]) {
    return this.http.post<{ deletedCount: number }>(
      `${this.canvasUrl}/delete-canvas-items`,
      { projectId, items },
    );
  }

  updateGroup(projectId: string, group: WorkspaceGroup, name: string, color: string) {
    return this.http.post<{ data: WorkspaceGroup }>(`${this.canvasUrl}/groups/update`, {
      projectId,
      groupId: group.id,
      name,
      color,
    });
  }

  ungroup(projectId: string, groupId: number) {
    return this.http.post<{ groupId: number }>(`${this.canvasUrl}/groups/ungroup`, {
      projectId,
      groupId,
    });
  }

  createGroup(projectId: string, items: { id?: number; type: string }[], name: string) {
    return this.http.post<{ data: WorkspaceGroup }>(`${this.canvasUrl}/groups`, {
      projectId,
      items,
      name,
    });
  }

  moveGroup(projectId: string, groupId: number, dx: number, dy: number) {
    return this.http.post(`${this.canvasUrl}/groups/move`, {
      projectId,
      groupId,
      dx,
      dy,
    });
  }

  saveCanvasItem(payload: WorkspaceCanvasItem) {
    return this.http.post<SaveCanvasItemResponse>(`${this.canvasUrl}/save-canvas-item`, payload);
  }

  updateConnection(projectId: string, connectionId: number, color: string, strokeWidth: number) {
    return this.http.post<{ data: CanvasConnection }>(
      `${this.canvasUrl}/connections/update`,
      { projectId, connectionId, color, strokeWidth },
    );
  }

  deleteConnection(projectId: string, connectionId: number) {
    return this.http.post<{ id: number }>(`${this.canvasUrl}/connections/delete`, {
      projectId,
      connectionId,
    });
  }

  createConnection(payload: {
    projectId: string;
    sourceItemId: number;
    sourceItemType: string;
    sourceAnchor: string;
    targetItemId: number;
    targetItemType: string;
    targetAnchor: string;
  }) {
    return this.http.post<{ data: CanvasConnection }>(`${this.canvasUrl}/connections`, payload);
  }
}
