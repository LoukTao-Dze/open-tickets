import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { KanbanApiService } from './kanban-api.service';

describe('KanbanApiService', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }),
  );
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('shares and caches the unfiltered board request', () => {
    const service = TestBed.inject(KanbanApiService);
    const http = TestBed.inject(HttpTestingController);

    service.getBoard().subscribe();
    service.getBoard().subscribe();
    http.expectOne('/api/kanban/board').flush({ data: [] });

    service.getBoard().subscribe();
    http.expectNone('/api/kanban/board');
  });

  it('reloads the board after a ticket mutation', () => {
    const service = TestBed.inject(KanbanApiService);
    const http = TestBed.inject(HttpTestingController);

    service.getBoard().subscribe();
    http.expectOne('/api/kanban/board').flush({ data: [] });

    service.deleteTicket('ticket-1').subscribe();
    http.expectOne('/api/kanban/tickets/ticket-1').flush({ data: { id: 'ticket-1' } });

    service.getBoard().subscribe();
    http.expectOne('/api/kanban/board').flush({ data: [] });
  });

  it('reloads ticket options after an option mutation', () => {
    const service = TestBed.inject(KanbanApiService);
    const http = TestBed.inject(HttpTestingController);

    service.getTicketOptions().subscribe();
    service.getTicketOptions().subscribe();
    http.expectOne('/api/kanban/ticket-options').flush({ data: {} });

    service.getTicketOptions().subscribe();
    http.expectNone('/api/kanban/ticket-options');

    service.deleteTicketOption('option-1').subscribe();
    http.expectOne('/api/kanban/ticket-options/option-1').flush({ data: { id: 'option-1' } });

    service.getTicketOptions().subscribe();
    http.expectOne('/api/kanban/ticket-options').flush({ data: {} });
  });
});
