import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ProjectApiService } from './project.service';

describe('ProjectApiService', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }),
  );
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('shares and caches the project request', () => {
    const service = TestBed.inject(ProjectApiService);
    const http = TestBed.inject(HttpTestingController);
    const projects = [{ id: 'project-1', project_name: 'Open Ticket' }];
    const received: unknown[] = [];

    service.getProjects().subscribe((value) => received.push(value));
    service.getProjects().subscribe((value) => received.push(value));

    http.expectOne('/api/projects/get-projects').flush({ data: projects });
    service.getProjects().subscribe((value) => received.push(value));

    expect(received).toEqual([projects, projects, projects]);
    http.expectNone('/api/projects/get-projects');
  });

  it('reloads projects after the cache is cleared', () => {
    const service = TestBed.inject(ProjectApiService);
    const http = TestBed.inject(HttpTestingController);

    service.getProjects().subscribe();
    http.expectOne('/api/projects/get-projects').flush({ data: [] });
    service.clearProjectsCache();
    service.getProjects().subscribe();

    http.expectOne('/api/projects/get-projects').flush({ data: [] });
  });
});
