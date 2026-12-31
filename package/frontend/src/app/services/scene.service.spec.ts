import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { SceneService } from './scene.service';

describe('SceneService', () => {
  beforeEach(() =>
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    }),
  );
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('shares the scene list per project', () => {
    const service = TestBed.inject(SceneService);
    const http = TestBed.inject(HttpTestingController);
    const response = { data: { scenes: [], suites: [], canEdit: true } };

    service.list('project-1').subscribe();
    service.list('project-1').subscribe();
    http.expectOne('/api/projects/project-1/scenes').flush(response);

    service.list('project-1').subscribe();
    http.expectNone('/api/projects/project-1/scenes');

    service.list('project-2').subscribe();
    http.expectOne('/api/projects/project-2/scenes').flush(response);
  });

  it('invalidates only the changed project list', () => {
    const service = TestBed.inject(SceneService);
    const http = TestBed.inject(HttpTestingController);
    const response = { data: { scenes: [], suites: [], canEdit: true } };

    service.list('project-1').subscribe();
    http.expectOne('/api/projects/project-1/scenes').flush(response);
    service.list('project-2').subscribe();
    http.expectOne('/api/projects/project-2/scenes').flush(response);

    service.delete('project-1', 'scene-1').subscribe();
    http.expectOne('/api/projects/project-1/scenes/scene-1').flush({ data: { id: 'scene-1' } });

    service.list('project-1').subscribe();
    http.expectOne('/api/projects/project-1/scenes').flush(response);
    service.list('project-2').subscribe();
    http.expectNone('/api/projects/project-2/scenes');
  });
});
