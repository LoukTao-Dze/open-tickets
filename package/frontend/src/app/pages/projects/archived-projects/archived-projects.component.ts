import { Component, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { KanbanProject } from '../../../interface/kanban.interface';
import { ProjectApiService } from '../../../services/project.service';
import { ConfirmDialogService } from '../../../shared/confirm-dialog/confirm-dialog.service';
import { formatUpdatedAt, sortByLatestUpdate } from '../project-time.util';

@Component({
  selector: 'app-archived-projects',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './archived-projects.component.html',
  styleUrl: './archived-projects.component.scss',
})
export class ArchivedProjectsComponent implements OnInit {
  readonly projects = signal<KanbanProject[]>([]);
  readonly loading = signal(true);
  readonly loadFailed = signal(false);
  readonly pendingId = signal<string | null>(null);
  readonly errorMessage = signal('');
  readonly formatUpdatedAt = formatUpdatedAt;

  constructor(
    private readonly projectApi: ProjectApiService,
    private readonly confirmDialog: ConfirmDialogService,
  ) {}

  ngOnInit(): void {
    this.loadProjects();
  }

  loadProjects(): void {
    this.loading.set(true);
    this.loadFailed.set(false);
    this.projectApi.getProjects().subscribe({
      next: (projects) => {
        this.projects.set(sortByLatestUpdate(projects.filter((project) => project.isArchived)));
        this.loading.set(false);
      },
      error: (error: unknown) => {
        console.error('Failed to load archived projects', error);
        this.loadFailed.set(true);
        this.loading.set(false);
      },
    });
  }

  onUnarchiveProject(project: KanbanProject): void {
    this.confirmDialog
      .confirm({
        title: 'Unarchive project?',
        message: `Really unarchive ${project.project_name}?`,
        confirmText: 'Unarchive',
        config: { confirmColor: 'warning' },
      })
      .subscribe((confirmed) => {
        if (confirmed) {
          this.unarchive(project.id);
        }
      });
  }

  private unarchive(projectId: string): void {
    this.pendingId.set(projectId);
    this.errorMessage.set('');
    const fail = () => {
      this.errorMessage.set('Unable to unarchive the project. Please try again.');
      this.pendingId.set(null);
    };
    this.projectApi.archiveProject(projectId, false).subscribe({
      next: (updatedProject) => {
        if (updatedProject.isArchived !== false) {
          fail();
          return;
        }
        this.projects.update((projects) => projects.filter((item) => item.id !== projectId));
        this.pendingId.set(null);
      },
      error: fail,
    });
  }
}
