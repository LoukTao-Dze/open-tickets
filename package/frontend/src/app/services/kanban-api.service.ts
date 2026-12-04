import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { environment } from '../../environments/environment';
import {
  KanbanColumn,
  KanbanColumnId,
  KanbanMeta,
  KanbanProject,
  KanbanTicket,
  KanbanTicketOptions,
  LanePriority,
  TicketOption,
  TicketOptionCategory,
} from '../interface/kanban.interface';

export interface KanbanTicketPayload {
  columnId: KanbanColumnId;
  title: string;
  detail?: string;
  priority: string;
  projectId: string;
  assigneeAlt: string;
  createDate?: string;
  updateDate?: string;
  taskType?: string;
  jobType?: string;
  meta?: KanbanMeta[];
}

export interface KanbanColumnPayload {
  name: string;
  color: string;
  priority?: LanePriority;
}

export interface TicketOptionPayload {
  category: TicketOptionCategory;
  label: string;
  icon: string | null;
}

export interface KanbanProjectPayload {
  name: string;
  description?: string;
  isDefault?: boolean;
  priority?: string;
  deadline?: string;
  status?: string;
}

export interface ApiResponse<T> {
  message?: string;
  data: T;
}

@Injectable({ providedIn: 'root' })
export class KanbanApiService {
  private readonly baseUrl = `${environment.apiBaseUrl}/api/kanban`;

  constructor(private readonly httpClient: HttpClient) {}

  getTicketOptions(): Observable<KanbanTicketOptions> {
    return this.httpClient
      .get<ApiResponse<KanbanTicketOptions>>(`${this.baseUrl}/ticket-options`)
      .pipe(map((response) => response.data));
  }

  listTicketOptions(): Observable<TicketOption[]> {
    return this.httpClient
      .get<ApiResponse<TicketOption[]>>(`${this.baseUrl}/ticket-options/manage`)
      .pipe(map((response) => response.data));
  }

  createTicketOption(payload: TicketOptionPayload): Observable<TicketOption> {
    return this.httpClient
      .post<ApiResponse<TicketOption>>(`${this.baseUrl}/ticket-options`, payload)
      .pipe(map((response) => response.data));
  }

  updateTicketOption(id: string, payload: TicketOptionPayload): Observable<TicketOption> {
    return this.httpClient
      .put<ApiResponse<TicketOption>>(
        `${this.baseUrl}/ticket-options/${encodeURIComponent(id)}`,
        payload,
      )
      .pipe(map((response) => response.data));
  }

  deleteTicketOption(id: string): Observable<{ id: string }> {
    return this.httpClient
      .delete<ApiResponse<{ id: string }>>(
        `${this.baseUrl}/ticket-options/${encodeURIComponent(id)}`,
      )
      .pipe(map((response) => response.data));
  }

  getBoard(projectId?: string): Observable<KanbanColumn[]> {
    return this.httpClient
      .get<ApiResponse<KanbanColumn[]>>(`${this.baseUrl}/board`, {
        params: projectId ? { projectId } : {},
      })
      .pipe(map((response) => response.data));
  }

  createColumn(payload: KanbanColumnPayload): Observable<KanbanColumn> {
    return this.httpClient
      .post<ApiResponse<KanbanColumn>>(`${this.baseUrl}/columns`, payload)
      .pipe(map((response) => response.data));
  }

  updateColumn(id: string, payload: KanbanColumnPayload): Observable<KanbanColumn> {
    return this.httpClient
      .put<ApiResponse<KanbanColumn>>(`${this.baseUrl}/columns/${encodeURIComponent(id)}`, payload)
      .pipe(map((response) => response.data));
  }

  reorderColumns(columnIds: string[]): Observable<{ columnIds: string[] }> {
    return this.httpClient
      .put<ApiResponse<{ columnIds: string[] }>>(`${this.baseUrl}/columns/order`, { columnIds })
      .pipe(map((response) => response.data));
  }

  deleteColumn(id: string): Observable<{ id: string }> {
    return this.httpClient
      .delete<ApiResponse<{ id: string }>>(`${this.baseUrl}/columns/${encodeURIComponent(id)}`)
      .pipe(map((response) => response.data));
  }

  createTicket(payload: KanbanTicketPayload): Observable<KanbanTicket> {
    return this.httpClient
      .post<ApiResponse<KanbanTicket>>(`${this.baseUrl}/tickets`, payload)
      .pipe(map((response) => response.data));
  }

  updateTicket(id: string, payload: Partial<KanbanTicketPayload>): Observable<KanbanTicket> {
    return this.httpClient
      .put<ApiResponse<KanbanTicket>>(`${this.baseUrl}/tickets/${id}`, payload)
      .pipe(map((response) => response.data));
  }

  moveTicket(id: string, columnId: KanbanColumnId): Observable<KanbanTicket> {
    return this.httpClient
      .patch<ApiResponse<KanbanTicket>>(`${this.baseUrl}/tickets/${id}/column`, { columnId })
      .pipe(map((response) => response.data));
  }

  deleteTicket(id: string): Observable<{ id: string }> {
    return this.httpClient
      .delete<ApiResponse<{ id: string }>>(`${this.baseUrl}/tickets/${id}`)
      .pipe(map((response) => response.data));
  }
}
