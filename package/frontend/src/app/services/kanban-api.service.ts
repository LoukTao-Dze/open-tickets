import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable, shareReplay, tap } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import type {
  ApiResponse,
  KanbanColumnPayload,
  KanbanTicketPayload,
  TicketOptionPayload,
} from '../interface/kanban-api.interface';
import {
  KanbanColumn,
  KanbanColumnId,
  KanbanTicket,
  KanbanTicketOptions,
  TicketOption,
} from '../interface/kanban.interface';

export type {
  ApiResponse,
  KanbanColumnPayload,
  KanbanProjectPayload,
  KanbanTicketPayload,
  TicketOptionPayload,
} from '../interface/kanban-api.interface';

@Injectable({ providedIn: 'root' })
export class KanbanApiService {
  private readonly baseUrl = `${environment.apiBaseUrl}/api/kanban`;
  private ticketOptionsCache$: Observable<KanbanTicketOptions> | null = null;
  private boardCache$: Observable<KanbanColumn[]> | null = null;

  constructor(private readonly httpClient: HttpClient) {}

  getTicketOptions(): Observable<KanbanTicketOptions> {
    this.ticketOptionsCache$ ??= this.httpClient
      .get<ApiResponse<KanbanTicketOptions>>(`${this.baseUrl}/ticket-options`)
      .pipe(
        map((response) => response.data),
        shareReplay({ bufferSize: 1, refCount: false }),
      );
    return this.ticketOptionsCache$;
  }

  clearCache(): void {
    this.clearTicketOptionsCache();
    this.clearBoardCache();
  }

  private clearTicketOptionsCache(): void {
    this.ticketOptionsCache$ = null;
  }

  private clearBoardCache(): void {
    this.boardCache$ = null;
  }

  listTicketOptions(): Observable<TicketOption[]> {
    return this.httpClient
      .get<ApiResponse<TicketOption[]>>(`${this.baseUrl}/ticket-options/manage`)
      .pipe(map((response) => response.data));
  }

  createTicketOption(payload: TicketOptionPayload): Observable<TicketOption> {
    return this.httpClient
      .post<ApiResponse<TicketOption>>(`${this.baseUrl}/ticket-options`, payload)
      .pipe(
        map((response) => response.data),
        tap(() => this.clearTicketOptionsCache()),
      );
  }

  updateTicketOption(id: string, payload: TicketOptionPayload): Observable<TicketOption> {
    return this.httpClient
      .put<ApiResponse<TicketOption>>(
        `${this.baseUrl}/ticket-options/${encodeURIComponent(id)}`,
        payload,
      )
      .pipe(
        map((response) => response.data),
        tap(() => this.clearTicketOptionsCache()),
      );
  }

  deleteTicketOption(id: string): Observable<{ id: string }> {
    return this.httpClient
      .delete<ApiResponse<{ id: string }>>(
        `${this.baseUrl}/ticket-options/${encodeURIComponent(id)}`,
      )
      .pipe(
        map((response) => response.data),
        tap(() => this.clearTicketOptionsCache()),
      );
  }

  getBoard(projectId?: string): Observable<KanbanColumn[]> {
    if (projectId) {
      return this.fetchBoard(projectId);
    }
    this.boardCache$ ??= this.fetchBoard().pipe(
      shareReplay({ bufferSize: 1, refCount: false }),
    );
    return this.boardCache$;
  }

  private fetchBoard(projectId?: string): Observable<KanbanColumn[]> {
    return this.httpClient
      .get<ApiResponse<KanbanColumn[]>>(`${this.baseUrl}/board`, {
        params: projectId ? { projectId } : {},
      })
      .pipe(map((response) => response.data));
  }

  createColumn(payload: KanbanColumnPayload): Observable<KanbanColumn> {
    return this.httpClient
      .post<ApiResponse<KanbanColumn>>(`${this.baseUrl}/columns`, payload)
      .pipe(
        map((response) => response.data),
        tap(() => this.clearBoardCache()),
      );
  }

  updateColumn(id: string, payload: KanbanColumnPayload): Observable<KanbanColumn> {
    return this.httpClient
      .put<ApiResponse<KanbanColumn>>(`${this.baseUrl}/columns/${encodeURIComponent(id)}`, payload)
      .pipe(
        map((response) => response.data),
        tap(() => this.clearBoardCache()),
      );
  }

  reorderColumns(columnIds: string[]): Observable<{ columnIds: string[] }> {
    return this.httpClient
      .put<ApiResponse<{ columnIds: string[] }>>(`${this.baseUrl}/columns/order`, { columnIds })
      .pipe(
        map((response) => response.data),
        tap(() => this.clearBoardCache()),
      );
  }

  deleteColumn(id: string): Observable<{ id: string }> {
    return this.httpClient
      .delete<ApiResponse<{ id: string }>>(`${this.baseUrl}/columns/${encodeURIComponent(id)}`)
      .pipe(
        map((response) => response.data),
        tap(() => this.clearBoardCache()),
      );
  }

  createTicket(payload: KanbanTicketPayload): Observable<KanbanTicket> {
    return this.httpClient
      .post<ApiResponse<KanbanTicket>>(`${this.baseUrl}/tickets`, payload)
      .pipe(
        map((response) => response.data),
        tap(() => this.clearBoardCache()),
      );
  }

  updateTicket(id: string, payload: Partial<KanbanTicketPayload>): Observable<KanbanTicket> {
    return this.httpClient
      .put<ApiResponse<KanbanTicket>>(`${this.baseUrl}/tickets/${id}`, payload)
      .pipe(
        map((response) => response.data),
        tap(() => this.clearBoardCache()),
      );
  }

  moveTicket(id: string, columnId: KanbanColumnId): Observable<KanbanTicket> {
    return this.httpClient
      .patch<ApiResponse<KanbanTicket>>(`${this.baseUrl}/tickets/${id}/column`, { columnId })
      .pipe(
        map((response) => response.data),
        tap(() => this.clearBoardCache()),
      );
  }

  deleteTicket(id: string): Observable<{ id: string }> {
    return this.httpClient
      .delete<ApiResponse<{ id: string }>>(`${this.baseUrl}/tickets/${id}`)
      .pipe(
        map((response) => response.data),
        tap(() => this.clearBoardCache()),
      );
  }
}
