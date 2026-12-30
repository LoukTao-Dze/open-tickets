import { CommonModule } from '@angular/common';
import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { formatUpdatedAt, sortByLatestUpdate } from './project-time.util';
import { KanbanProject } from '../../interface/kanban.interface';
import { ConfirmDialogService } from '../../shared/confirm-dialog/confirm-dialog.service';
import { ProjectApiService } from '../../services/project.service';
import { AuthService } from '../../services/auth.service';
import { isReadOnlyRole } from '../../shared/editor-roles';
import { LoadingOverlayComponent } from '../../shared/loading-overlay/loading-overlay.component';
import type { ProjectFilter, ProjectMenuItem } from '../../interface/projects.interface';

const GUEST_PROJECT_ID_PREFIX = 'guest-';
const RECENT_ARCHIVED_LIMIT = 3;

const PROJECT_DETAILS: Record<string, Omit<ProjectMenuItem, 'id' | 'project_name'>> = {
  'Database Migration Cluster': {
    description: 'Shifting monolithic legacy storage to distributed micro-service architecture.',
    owner: 'Alex Rivera (Lead)',
    initials: 'AL',
    status: 'active',
    deadline: 'OCT 24',
    icon: 'database',
    tone: 'secondary',
  },
  'Zero-Trust Auth Layer': {
    description: 'Implementing mutual TLS and biometric verification for core services.',
    owner: 'Maria Chen',
    initials: 'MK',
    status: 'review',
    deadline: 'NOV 12',
    icon: 'shield_person',
    tone: 'tertiary',
  },
};

@Component({
  selector: 'app-projects',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, LoadingOverlayComponent, RouterLink],
  templateUrl: './projects.component.html',
  styleUrl: './projects.component.scss',
})
export class ProjectsComponent implements OnInit {
  readonly projectForm;
  readonly formatUpdatedAt = formatUpdatedAt;
  projects: ProjectMenuItem[] = [];
  archivedProjects: ProjectMenuItem[] = [];
  filter: ProjectFilter = 'all';
  submitted = false;
  loading = true;
  saving = false;
  errorMessage = '';
  editingProjectId: string | null = null;
  isReadOnly = true;

  constructor(
    private readonly formBuilder: FormBuilder,
    private readonly projectApi: ProjectApiService,
    private readonly confirmDialog: ConfirmDialogService,
    private readonly cdr: ChangeDetectorRef,
    private readonly auth: AuthService,
  ) {
    this.projectForm = this.formBuilder.nonNullable.group({
      name: ['', [Validators.required, Validators.maxLength(80)]],
      description: ['', [Validators.required, Validators.maxLength(240)]],
      priority: ['P1 - High'],
      deadline: [''],
      status: ['Planning'],
    });
  }

  ngOnInit(): void {
    const session = this.auth.cachedSession;
    if (session) {
      this.isReadOnly = isReadOnlyRole(session.user.role);
    } else {
      console.error('Failed to resolve user role: no cached session.');
    }
    this.loadProjects();
  }

  private loadProjects(): void {
    this.loading = true;
    this.projectApi.getProjects().subscribe({
      next: (projects) => {
        const menuItems = projects.map((project, index) => this.toMenuItem(project, index));
        this.projects = menuItems.filter((project) => !project.isArchived);
        this.archivedProjects = menuItems.filter((project) => project.isArchived);
        console.info('[DEBUGGER] ->> this.archivedProjects', this.archivedProjects);
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: (error) => {
        console.error('Failed to load projects', error);
        this.loading = false;
        this.cdr.markForCheck();
      },
    });
  }

  get visibleProjects(): ProjectMenuItem[] {
    return this.filter === 'all'
      ? this.projects
      : this.projects.filter((p) => p.status === this.filter);
  }

  get recentArchivedProjects(): ProjectMenuItem[] {
    return sortByLatestUpdate(this.archivedProjects).slice(0, RECENT_ARCHIVED_LIMIT);
  }

  setFilter(filter: ProjectFilter): void {
    this.filter = filter;
  }

  trackProjectById(_index: number, project: ProjectMenuItem): string {
    return project.id;
  }

  createProject(): void {
    this.submitted = true;
    if (this.projectForm.invalid) {
      this.projectForm.markAllAsTouched();
      return;
    }

    const value = this.projectForm.getRawValue();
    this.saving = true;
    this.errorMessage = '';
    const payload = {
      name: value.name,
      description: value.description,
      priority: value.priority,
      deadline: value.deadline,
      status: value.status,
    };
    if (this.isReadOnly) {
      this.saveProjectLocally(payload, value.deadline);
      return;
    }
    if (this.editingProjectId) {
      this.projectApi.updateProject(this.editingProjectId, payload).subscribe({
        next: (project) => this.replaceProject(project),
        error: () => this.handleProjectRequestError('update'),
      });
      return;
    }

    this.projectApi.createProject(payload).subscribe({
      next: (project) => {
        const menuItem = this.toMenuItem(project, 0, value.deadline);
        this.projects = [menuItem, ...this.projects];
        this.resetForm();
        this.saving = false;
      },
      error: () => this.handleProjectRequestError('create'),
    });
  }

  editProject(project: ProjectMenuItem): void {
    this.editingProjectId = project.id;
    this.errorMessage = '';
    this.submitted = false;
    const status = this.normalizeProjectStatus(project.status);
    this.projectForm.setValue({
      name: project.project_name,
      description: project.description,
      priority: project.priority ?? '',
      deadline: project.deadline,
      status: status.charAt(0).toUpperCase() + status.slice(1),
    });
  }

  cancelEdit(): void {
    this.resetForm();
  }

  onArchiveProject(project: ProjectMenuItem): void {
    this.confirmDialog
      .confirm({
        title: 'Archive project?',
        message: `Really archive ${project.project_name}?`,
        confirmText: 'Archive',
        config: { confirmColor: 'warning' },
      })
      .subscribe((confirmed) => {
        if (!confirmed) {
          return;
        }

        this.archiveProject(project, true);
      });
  }

  archiveProject(project: ProjectMenuItem, isArchived: boolean): void {
    this.saving = true;
    this.errorMessage = '';
    const action = isArchived ? 'archive' : 'unarchive';
    this.projectApi.archiveProject(project.id, isArchived).subscribe({
      next: (updatedProject) => {
        if (updatedProject.isArchived !== isArchived) {
          this.handleProjectRequestError(action);
          this.cdr.markForCheck();
          return;
        }
        if (isArchived) {
          this.projects = this.projects.filter((item) => item.id !== project.id);
          this.archivedProjects = [
            { ...project, isArchived: true, updatedAt: updatedProject.updatedAt },
            ...this.archivedProjects,
          ];
        } else {
          this.archivedProjects = this.archivedProjects.filter((item) => item.id !== project.id);
          this.projects = [
            { ...project, isArchived: false, updatedAt: updatedProject.updatedAt },
            ...this.projects,
          ];
        }

        if (this.editingProjectId === project.id) {
          this.resetForm();
        }
        this.saving = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.handleProjectRequestError(action);
        this.cdr.markForCheck();
      },
    });
    this.cdr.markForCheck();
  }

  onUnarchiveProject(project: ProjectMenuItem): void {
    this.confirmDialog
      .confirm({
        title: 'Unarchive project?',
        message: `Really unarchive ${project.project_name}?`,
        confirmText: 'Unarchive',
        config: { confirmColor: 'warning' },
      })
      .subscribe((confirmed) => {
        if (!confirmed) {
          return;
        }
        this.archiveProject(project, false);
      });
  }

  toggleWorkspace(project: ProjectMenuItem): void {
    const isEnabled = project.isEnabled === false;
    const updateWorkspace = () => {
      if (this.isReadOnly) {
        this.setWorkspaceEnabled(project.id, isEnabled);
        return;
      }

      this.errorMessage = '';
      this.projectApi.updateProject(project.id, { isEnabled }).subscribe({
        next: (updatedProject) => {
          this.setWorkspaceEnabled(project.id, updatedProject.isEnabled ?? isEnabled);
          this.cdr.markForCheck();
        },
        error: () => this.handleProjectRequestError('update'),
      });
    };
    this.saving = true;
    this.confirmDialog
      .confirm({
        title: `${isEnabled ? 'Enable' : 'Disable'} workspace?`,
        message: `${isEnabled ? 'Enable' : 'Disable'} ${project.project_name}? 
        This will mark the workspace as ${isEnabled ? 'enabled' : 'disabled'}.`,
        confirmText: isEnabled ? 'Enable' : 'Disable',
        config: { confirmColor: 'warning' },
      })
      .subscribe((confirmed) => {
        if (confirmed) {
          updateWorkspace();
        }
        this.saving = false;
        this.cdr.markForCheck();
      });
  }

  private setWorkspaceEnabled(projectId: string, isEnabled: boolean): void {
    this.projects = this.projects.map((project) =>
      project.id === projectId ? { ...project, isEnabled } : project,
    );
  }

  deleteProject(project: ProjectMenuItem): void {
    this.confirmDialog
      .confirm({
        title: 'Delete project?',
        message: `Really delete ${project.project_name}? This cannot be undone.`,
        confirmText: 'Delete',
        config: { confirmColor: 'error' },
      })
      .subscribe((confirmed) => {
        if (!confirmed) {
          return;
        }

        if (this.isReadOnly) {
          this.removeProject(project);
          return;
        }

        this.saving = true;
        this.errorMessage = '';
        this.projectApi.deleteProject(project.id).subscribe({
          next: () => this.removeProject(project),
          error: () => this.handleProjectRequestError('delete'),
        });
      });
  }

  private removeProject(project: ProjectMenuItem): void {
    this.projects = this.projects.filter((item) => item.id !== project.id);
    if (this.editingProjectId === project.id) {
      this.resetForm();
    }
    this.saving = false;
  }

  private saveProjectLocally(
    payload: {
      name: string;
      description: string;
      priority: string;
      deadline: string;
      status: string;
    },
    deadline: string,
  ): void {
    const existingProject = this.projects.find((item) => item.id === this.editingProjectId);
    const project: KanbanProject = {
      ...existingProject,
      id: existingProject?.id ?? `${GUEST_PROJECT_ID_PREFIX}${crypto.randomUUID()}`,
      project_name: payload.name,
      description: payload.description,
      priority: payload.priority,
      deadline: payload.deadline,
      status: payload.status,
    };
    if (existingProject) {
      this.replaceProject(project);
      return;
    }
    this.projects = [this.toMenuItem(project, 0, deadline), ...this.projects];
    this.resetForm();
    this.saving = false;
  }

  private replaceProject(project: KanbanProject): void {
    const index = this.projects.findIndex((item) => item.id === project.id);
    const updatedProject = this.toMenuItem(project, index);
    this.projects[index] = {
      ...updatedProject,
    };
    this.resetForm();
    this.saving = false;
  }

  private handleProjectRequestError(action: string): void {
    this.errorMessage = `Unable to ${action} the project. Please try again.`;
    this.saving = false;
  }

  private resetForm(): void {
    this.projectForm.reset({
      name: '',
      description: '',
      priority: 'P1 - High',
      deadline: '',
      status: 'Planning',
    });
    this.submitted = false;
    this.editingProjectId = null;
  }

  private toMenuItem(project: KanbanProject, index: number, deadline = 'TBD'): ProjectMenuItem {
    const detail = PROJECT_DETAILS[project.project_name];
    if (detail) {
      return { ...project, ...detail, isEnabled: project.isEnabled ?? true };
    }
    const initials = project.project_name
      .split(' ')
      .slice(0, 2)
      .map((word) => word[0])
      .join('')
      .toUpperCase();
    return {
      ...project,
      isEnabled: project.isEnabled ?? true,
      description:
        project.description ??
        'Operational project workspace for planning, delivery, and service coordination.',
      owner: 'Workspace team',
      initials,
      status: this.normalizeProjectStatus(project.status),
      deadline: project.deadline ? project.deadline : deadline.toUpperCase(),
      icon: 'dataset',
      tone: this.normalizeProjectStatus(project.status) === 'active' ? 'secondary' : 'primary',
    };
  }

  private normalizeProjectStatus(status: string | undefined): Exclude<ProjectFilter, 'all'> {
    const normalizedStatus = status?.trim().toLowerCase();
    return normalizedStatus === 'active' || normalizedStatus === 'review'
      ? normalizedStatus
      : 'planning';
  }
}
