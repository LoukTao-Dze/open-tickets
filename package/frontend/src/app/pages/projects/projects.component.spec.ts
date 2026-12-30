import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ChangeDetectorRef } from '@angular/core';
import { FormBuilder } from '@angular/forms';
import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { firstValueFrom, of, Subject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../../services/auth.service';
import { ProjectApiService } from '../../services/project.service';
import type { KanbanProject } from '../../interface/kanban.interface';
import type { ProjectMenuItem } from '../../interface/projects.interface';
import { ConfirmDialogService } from '../../shared/confirm-dialog/confirm-dialog.service';
import { ProjectsComponent } from './projects.component';

describe('ProjectsComponent workspace activation', () => {
  const project: ProjectMenuItem = {
    id: 'project-1',
    project_name: 'Workspace',
    description: 'Description',
    owner: 'Workspace team',
    initials: 'W',
    status: 'active',
    deadline: 'TBD',
    icon: 'dataset',
    tone: 'secondary',
    isEnabled: true,
  };

  function createComponent(confirmed: boolean) {
    const confirm = vi.fn(() => of(confirmed));
    const updateProject = vi.fn((_id: string, payload: { isEnabled?: boolean }) =>
      of({ ...project, isEnabled: payload.isEnabled } as KanbanProject),
    );
    const component = new ProjectsComponent(
      new FormBuilder(),
      { updateProject } as unknown as ProjectApiService,
      { confirm } as unknown as ConfirmDialogService,
      { markForCheck: vi.fn() } as unknown as ChangeDetectorRef,
      { cachedSession: null } as unknown as AuthService,
    );
    component.isReadOnly = false;
    component.projects = [{ ...project }];
    return { component, confirm, updateProject };
  }

  it('updates the rendered card without a change-detection expression error', async () => {
    await TestBed.configureTestingModule({
      imports: [ProjectsComponent],
      providers: [
        {
          provide: ProjectApiService,
          useValue: {
            getProjects: () => of([project]),
            updateProject: (_id: string, payload: { isEnabled?: boolean }) =>
              of({ ...project, isEnabled: payload.isEnabled }),
          },
        },
        { provide: ConfirmDialogService, useValue: { confirm: () => of(true) } },
        { provide: AuthService, useValue: { cachedSession: { user: { role: 'admin' } } } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(ProjectsComponent);
    fixture.detectChanges();

    expect(() => {
      fixture.componentInstance.toggleWorkspace(project);
      fixture.detectChanges();
    }).not.toThrow();
    expect(fixture.nativeElement.textContent).toContain('Workspace disabled');
    fixture.destroy();
  });

  it('matches the edit status value to a status dropdown option', () => {
    const { component } = createComponent(false);

    component.editProject(component.projects[0]);

    expect(component.projectForm.controls.status.value).toBe('Active');
  });

  it('does not disable a workspace when confirmation is declined', async () => {
    const { component, confirm, updateProject } = createComponent(false);

    component.toggleWorkspace(component.projects[0]);
    await new Promise<void>((resolve) => setTimeout(resolve, 0));

    expect(confirm).toHaveBeenCalledOnce();
    expect(updateProject).not.toHaveBeenCalled();
    expect(component.projects[0].isEnabled).toBe(true);
  });

  it('confirms disablement and re-enablement before persisting', async () => {
    const { component, confirm, updateProject } = createComponent(true);

    component.toggleWorkspace(component.projects[0]);
    await vi.waitFor(() =>
      expect(updateProject).toHaveBeenLastCalledWith('project-1', { isEnabled: false }),
    );

    expect(component.projects[0].isEnabled).toBe(false);

    component.toggleWorkspace(component.projects[0]);
    await vi.waitFor(() =>
      expect(updateProject).toHaveBeenLastCalledWith('project-1', { isEnabled: true }),
    );

    expect(confirm).toHaveBeenCalledTimes(2);
    expect(component.projects[0].isEnabled).toBe(true);
  });

  it('keeps the project card instance when its enabled state is updated', async () => {
    const updateResponse = new Subject<KanbanProject>();
    await TestBed.configureTestingModule({
      imports: [ProjectsComponent],
      providers: [
        {
          provide: ProjectApiService,
          useValue: {
            getProjects: () => of([project]),
            updateProject: () => updateResponse,
          },
        },
        { provide: ConfirmDialogService, useValue: { confirm: () => of(true) } },
        { provide: AuthService, useValue: { cachedSession: { user: { role: 'admin' } } } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(ProjectsComponent);
    fixture.detectChanges();
    const card = fixture.nativeElement.querySelector('.project-item');

    fixture.componentInstance.toggleWorkspace(project);
    updateResponse.next({ id: project.id, project_name: project.project_name, isEnabled: false });
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.project-item')).toBe(card);
    expect(fixture.nativeElement.textContent).toContain('Workspace disabled');
    fixture.destroy();
  });

  it('updates after the real confirmation dialog closes without NG0100', async () => {
    await TestBed.configureTestingModule({
      imports: [ProjectsComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: AuthService, useValue: { cachedSession: { user: { role: 'admin' } } } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(ProjectsComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne(`${environment.apiBaseUrl}/api/projects/get-projects`).flush({
      data: [project],
    });
    fixture.detectChanges();

    fixture.nativeElement.querySelector('[aria-label="Disable workspace"]').click();
    const dialog = TestBed.inject(MatDialog).openDialogs[0];
    const closed = firstValueFrom(dialog.afterClosed());
    dialog.close(true);
    await closed;
    expect(() => fixture.detectChanges()).not.toThrow();
    http
      .expectOne(`${environment.apiBaseUrl}/api/projects/update/project-1`)
      .flush({ data: { ...project, isEnabled: false } });

    expect(() => fixture.detectChanges()).not.toThrow();
    expect(fixture.nativeElement.textContent).toContain('Workspace disabled');
    http.verify();
    fixture.destroy();
  });

  it.each([true, false])(
    'sends an archive request only when confirmation is %s',
    async (confirmed) => {
      await TestBed.configureTestingModule({
        imports: [ProjectsComponent],
        providers: [
          provideHttpClient(),
          provideHttpClientTesting(),
          { provide: ConfirmDialogService, useValue: { confirm: () => of(confirmed) } },
          { provide: AuthService, useValue: { cachedSession: { user: { role: 'admin' } } } },
        ],
      }).compileComponents();
      const fixture = TestBed.createComponent(ProjectsComponent);
      const http = TestBed.inject(HttpTestingController);
      fixture.detectChanges();
      http.expectOne(`${environment.apiBaseUrl}/api/projects/get-projects`).flush({
        data: [project],
      });

      fixture.componentInstance.onArchiveProject(project);
      const url = `${environment.apiBaseUrl}/api/projects/project-1/archive`;
      if (confirmed) {
        const request = http.expectOne(url);
        expect(request.request.method).toBe('PATCH');
        expect(request.request.body).toEqual({ is_archive: true });
        expect(fixture.componentInstance.saving).toBe(true);
        const updatedAt = '2026-01-02T00:00:00Z';
        request.flush({ data: { ...project, isArchived: true, updatedAt } });
        fixture.detectChanges();
        expect(fixture.componentInstance.projects).toHaveLength(0);
        expect(fixture.componentInstance.archivedProjects[0]).toMatchObject({
          id: project.id,
          isArchived: true,
          updatedAt,
        });
        expect(fixture.nativeElement.querySelector('.activity-list strong').textContent).toBe(
          project.project_name,
        );
      } else {
        http.expectNone(url);
        fixture.detectChanges();
        expect(fixture.nativeElement.textContent).toContain('No archived projects.');
      }
      expect(fixture.componentInstance.saving).toBe(false);
      http.verify();
      fixture.destroy();
    },
  );

  it('shows an error and preserves the project when archiving fails', async () => {
    await TestBed.configureTestingModule({
      imports: [ProjectsComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ConfirmDialogService, useValue: { confirm: () => of(true) } },
        { provide: AuthService, useValue: { cachedSession: { user: { role: 'admin' } } } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(ProjectsComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne(`${environment.apiBaseUrl}/api/projects/get-projects`).flush({
      data: [project],
    });

    fixture.componentInstance.onArchiveProject(project);
    http
      .expectOne(`${environment.apiBaseUrl}/api/projects/project-1/archive`)
      .flush({}, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();

    expect(fixture.componentInstance.projects[0].isArchived).toBeUndefined();
    expect(fixture.componentInstance.saving).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('Unable to archive the project');
    http.verify();
    fixture.destroy();
  });

  it.each([true, false])('sends the requested archive value %s', (isArchive) => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const service = TestBed.inject(ProjectApiService);
    const http = TestBed.inject(HttpTestingController);

    service.archiveProject(project.id, isArchive).subscribe();
    const request = http.expectOne(`${environment.apiBaseUrl}/api/projects/project-1/archive`);
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({ is_archive: isArchive });
    request.flush({ data: { ...project, isArchived: isArchive } });
    http.verify();
  });

  it('moves an unarchived project back to the active list after the request succeeds', async () => {
    const archived = { ...project, isArchived: true };
    const updatedAt = '2026-01-03T00:00:00Z';
    await TestBed.configureTestingModule({
      imports: [ProjectsComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ConfirmDialogService, useValue: { confirm: () => of(true) } },
        { provide: AuthService, useValue: { cachedSession: { user: { role: 'admin' } } } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(ProjectsComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne(`${environment.apiBaseUrl}/api/projects/get-projects`).flush({
      data: [archived],
    });
    fixture.detectChanges();

    fixture.nativeElement.querySelector('[aria-label="Unarchive Workspace"]').click();
    const request = http.expectOne(`${environment.apiBaseUrl}/api/projects/project-1/archive`);
    expect(request.request.body).toEqual({ is_archive: false });
    expect(fixture.componentInstance.archivedProjects).toHaveLength(1);
    expect(fixture.componentInstance.projects).toHaveLength(0);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[aria-label="Unarchive Workspace"]').disabled).toBe(
      true,
    );

    request.flush({ data: { ...archived, isArchived: false, updatedAt } });
    fixture.detectChanges();
    expect(fixture.componentInstance.archivedProjects).toHaveLength(0);
    expect(fixture.componentInstance.projects).toEqual([
      expect.objectContaining({ id: project.id, isArchived: false, updatedAt }),
    ]);
    expect(fixture.nativeElement.querySelector('.project-item h3').textContent).toBe(
      project.project_name,
    );
    http.verify();
    fixture.destroy();
  });

  it('keeps both lists unchanged and reports an error if unarchiving fails', async () => {
    const archived = { ...project, isArchived: true };
    await TestBed.configureTestingModule({
      imports: [ProjectsComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ConfirmDialogService, useValue: { confirm: () => of(true) } },
        { provide: AuthService, useValue: { cachedSession: { user: { role: 'admin' } } } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(ProjectsComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne(`${environment.apiBaseUrl}/api/projects/get-projects`).flush({
      data: [archived],
    });

    fixture.componentInstance.onUnarchiveProject(fixture.componentInstance.archivedProjects[0]);
    http
      .expectOne(`${environment.apiBaseUrl}/api/projects/project-1/archive`)
      .flush({}, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(fixture.componentInstance.projects).toHaveLength(0);
    expect(fixture.componentInstance.archivedProjects).toHaveLength(1);
    expect(fixture.componentInstance.saving).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('Unable to unarchive the project');
    http.verify();
    fixture.destroy();
  });

  it('does not move the project when the returned archive state does not match the request', async () => {
    const archived = { ...project, isArchived: true };
    await TestBed.configureTestingModule({
      imports: [ProjectsComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ConfirmDialogService, useValue: { confirm: () => of(true) } },
        { provide: AuthService, useValue: { cachedSession: { user: { role: 'admin' } } } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(ProjectsComponent);
    const http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
    http.expectOne(`${environment.apiBaseUrl}/api/projects/get-projects`).flush({
      data: [archived],
    });

    fixture.componentInstance.onUnarchiveProject(fixture.componentInstance.archivedProjects[0]);
    http.expectOne(`${environment.apiBaseUrl}/api/projects/project-1/archive`).flush({
      data: archived,
    });
    expect(fixture.componentInstance.projects).toHaveLength(0);
    expect(fixture.componentInstance.archivedProjects).toHaveLength(1);
    expect(fixture.componentInstance.errorMessage).toBe(
      'Unable to unarchive the project. Please try again.',
    );
    http.verify();
    fixture.destroy();
  });

  it('renders only archived projects returned by the API', async () => {
    const archived = {
      ...project,
      id: 'archived-1',
      project_name: 'Archived workspace',
      isArchived: true,
      updatedAt: '2026-01-02T00:00:00Z',
    };
    const now = new Date('2026-01-02T02:00:00Z').getTime();
    const dateNow = vi.spyOn(Date, 'now').mockReturnValue(now);
    await TestBed.configureTestingModule({
      imports: [ProjectsComponent],
      providers: [
        { provide: ProjectApiService, useValue: { getProjects: () => of([project, archived]) } },
        { provide: ConfirmDialogService, useValue: { confirm: () => of(false) } },
        { provide: AuthService, useValue: { cachedSession: { user: { role: 'admin' } } } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(ProjectsComponent);
    fixture.detectChanges();

    const archiveList = fixture.nativeElement.querySelector('.activity-list');
    expect(archiveList.querySelectorAll('div')).toHaveLength(1);
    expect(archiveList.textContent).toContain('Archived workspace');
    expect(archiveList.textContent).toContain('2 hours ago');
    expect(fixture.componentInstance.projects.map((item) => item.id)).toEqual([project.id]);
    dateNow.mockRestore();
    fixture.destroy();
  });

  it('shows the three most recently updated archived projects', () => {
    const { component } = createComponent(false);
    const archived = (id: string, updatedAt?: string) => ({ ...project, id, updatedAt });
    component.archivedProjects = [
      archived('undated'),
      archived('oldest', '2026-01-01T00:00:00Z'),
      archived('newest', '2026-01-04T00:00:00Z'),
      archived('third', '2026-01-02T00:00:00Z'),
      archived('second', '2026-01-03T00:00:00Z'),
    ];

    expect(component.recentArchivedProjects.map((item) => item.id)).toEqual([
      'newest',
      'second',
      'third',
    ]);
    expect(component.archivedProjects).toHaveLength(5);
    expect(component.archivedProjects[0].id).toBe('undated');
  });

  it('formats updated time in minutes, hours, days, months and years', () => {
    const { component } = createComponent(false);
    const now = new Date('2026-12-29T00:00:00Z').getTime();
    const dateNow = vi.spyOn(Date, 'now').mockReturnValue(now);
    const day = 24 * 60 * 60 * 1000;
    const cases: Array<[number, string]> = [
      [0, 'few minute'],
      [59_999, 'few minute'],
      [-59_999, 'few minute'],
      [60_000, '1 minute ago'],
      [-60_000, 'in 1 minute'],
      [5 * 60 * 1000, '5 minutes ago'],
      [59 * 60 * 1000, '59 minutes ago'],
      [60 * 60 * 1000, '1 hour ago'],
      [2 * 60 * 60 * 1000, '2 hours ago'],
      [24 * 60 * 60 * 1000, '1 day ago'],
      [3 * day, '3 days ago'],
      [62 * day, '2 months ago'],
      [2 * 365.25 * day, '2 years ago'],
      [-2 * 60 * 1000, 'in 2 minutes'],
    ];
    for (const [elapsed, expected] of cases) {
      expect(component.formatUpdatedAt(new Date(now - elapsed).toISOString())).toBe(expected);
    }
    expect(component.formatUpdatedAt(undefined)).toBe('Update time unavailable');
    expect(component.formatUpdatedAt('invalid')).toBe('Update time unavailable');
    dateNow.mockRestore();
  });
});
