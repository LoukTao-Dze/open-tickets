import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, map, shareReplay, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import type { ApiResponse } from '../interface/kanban-api.interface';
import type {
  Scene,
  SceneInput,
  SceneStatus,
  SuiteInput,
  TestSuite,
} from '../interface/scene.interface';

export type { Scene, SceneInput, SuiteInput, TestSuite } from '../interface/scene.interface';
export { SceneStatus } from '../interface/scene.interface';

type ProjectSceneList = { scenes: Scene[]; suites: TestSuite[]; canEdit: boolean };

@Injectable({ providedIn: 'root' })
export class SceneService {
  private readonly listCache = new Map<string, Observable<ProjectSceneList>>();

  constructor(private readonly http: HttpClient) {}

  private url(projectId: string): string {
    return `${environment.apiBaseUrl}/api/projects/${encodeURIComponent(projectId)}/scenes`;
  }

  private suiteUrl(projectId: string): string {
    return `${environment.apiBaseUrl}/api/projects/${encodeURIComponent(projectId)}/test-suites`;
  }

  list(projectId: string, refresh = false): Observable<ProjectSceneList> {
    if (refresh) this.listCache.delete(projectId);
    const cached = this.listCache.get(projectId);
    if (cached) return cached;

    const request = this.http
      .get<ApiResponse<ProjectSceneList>>(this.url(projectId))
      .pipe(
        map((response) => response.data),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    this.listCache.set(projectId, request);
    return request;
  }

  clearCache(projectId?: string): void {
    if (projectId !== undefined) this.listCache.delete(projectId);
    else this.listCache.clear();
  }

  createSuite(projectId: string, suite: SuiteInput) {
    return this.http
      .post<ApiResponse<TestSuite>>(this.suiteUrl(projectId), suite)
      .pipe(
        map((response) => response.data),
        tap(() => this.clearCache(projectId)),
      );
  }

  updateSuite(projectId: string, suiteId: string, suite: SuiteInput) {
    return this.http
      .put<ApiResponse<TestSuite>>(
        `${this.suiteUrl(projectId)}/${encodeURIComponent(suiteId)}`,
        suite,
      )
      .pipe(
        map((response) => response.data),
        tap(() => this.clearCache(projectId)),
      );
  }

  deleteSuite(projectId: string, suiteId: string) {
    return this.http
      .delete<ApiResponse<{ id: string }>>(
        `${this.suiteUrl(projectId)}/${encodeURIComponent(suiteId)}`,
      )
      .pipe(
        map((response) => response.data),
        tap(() => this.clearCache(projectId)),
      );
  }

  create(projectId: string, scene: SceneInput) {
    return this.http
      .post<ApiResponse<Scene>>(this.url(projectId), scene)
      .pipe(
        map((response) => response.data),
        tap(() => this.clearCache(projectId)),
      );
  }

  update(projectId: string, sceneId: string, scene: SceneInput) {
    return this.http
      .put<ApiResponse<Scene>>(`${this.url(projectId)}/${encodeURIComponent(sceneId)}`, scene)
      .pipe(
        map((response) => response.data),
        tap(() => this.clearCache(projectId)),
      );
  }

  delete(projectId: string, sceneId: string) {
    return this.http
      .delete<ApiResponse<{ id: string }>>(`${this.url(projectId)}/${encodeURIComponent(sceneId)}`)
      .pipe(
        map((response) => response.data),
        tap(() => this.clearCache(projectId)),
      );
  }

  updateStatus(projectId: string, sceneId: string, status: SceneStatus) {
    return this.http
      .patch<ApiResponse<Scene>>(`${this.url(projectId)}/${encodeURIComponent(sceneId)}/status`, {
        status,
      })
      .pipe(
        map((response) => response.data),
        tap(() => this.clearCache(projectId)),
      );
  }
}
