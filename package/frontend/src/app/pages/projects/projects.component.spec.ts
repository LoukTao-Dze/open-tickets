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
});
