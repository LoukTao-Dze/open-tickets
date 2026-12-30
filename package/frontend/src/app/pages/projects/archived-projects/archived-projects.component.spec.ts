import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ProjectApiService } from '../../../services/project.service';
import { ConfirmDialogService } from '../../../shared/confirm-dialog/confirm-dialog.service';
import { ArchivedProjectsComponent } from './archived-projects.component';

describe('ArchivedProjectsComponent', () => {
  const projects = [
    { id: 'old', project_name: 'Old', isArchived: true, updatedAt: '2026-01-01T00:00:00Z' },
    { id: 'active', project_name: 'Active', isArchived: false },
    { id: 'new', project_name: 'New', isArchived: true, updatedAt: '2026-01-02T00:00:00Z' },
  ];

  async function render(archiveProject = vi.fn()) {
    await TestBed.configureTestingModule({
      imports: [ArchivedProjectsComponent],
      providers: [
        provideRouter([]),
        {
          provide: ProjectApiService,
          useValue: { getProjects: () => of(projects), archiveProject },
        },
        { provide: ConfirmDialogService, useValue: { confirm: () => of(true) } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(ArchivedProjectsComponent);
    fixture.detectChanges();
    const names = () =>
      [...fixture.nativeElement.querySelectorAll('li h2')].map((item) => item.textContent);
    const clickFirstUnarchive = () => {
      fixture.nativeElement.querySelector('li button').click();
      fixture.detectChanges();
    };
    return { fixture, names, clickFirstUnarchive };
  }

  it('lists archived projects newest first and removes one after unarchiving', async () => {
    const archiveProject = vi.fn(() => of({ ...projects[2], isArchived: false }));
    const { names, clickFirstUnarchive } = await render(archiveProject);
    expect(names()).toEqual(['New', 'Old']);

    clickFirstUnarchive();

    expect(archiveProject).toHaveBeenCalledWith('new', false);
    expect(names()).toEqual(['Old']);
  });

  it('keeps the project and shows an error when unarchiving fails', async () => {
    const { fixture, names, clickFirstUnarchive } = await render(
      vi.fn(() => throwError(() => new Error('failed'))),
    );

    clickFirstUnarchive();

    expect(names()).toEqual(['New', 'Old']);
    expect(fixture.nativeElement.textContent).toContain('Unable to unarchive the project.');
  });
});
