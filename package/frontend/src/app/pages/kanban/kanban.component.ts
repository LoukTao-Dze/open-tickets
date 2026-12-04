import { ChangeDetectorRef, Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { catchError, map, of } from 'rxjs';
import { ProjectApiService } from '../../services/project.service';
import { SceneService } from '../../services/scene.service';
import {
  CdkDrag,
  CdkDragDrop,
  CdkDropList,
  CdkDropListGroup,
  moveItemInArray,
  transferArrayItem,
} from '@angular/cdk/drag-drop';
import { MatDialog, MatDialogRef } from '@angular/material/dialog';
import {
  TicketFormModalAction,
  TicketFormModalComponent,
  TicketFormModalData,
  TicketFormValue,
} from './ticket-form-modal/ticket-form-modal.component';
import { KanbanColumn, KanbanProject, KanbanTicket, LanePriority } from '../../interface/kanban.interface';
import { KanbanApiService } from '../../services/kanban-api.service';
import { ConfirmDialogService } from '../../shared/confirm-dialog/confirm-dialog.service';
import { AuthService } from '../../services/auth.service';
import { isReadOnlyRole } from '../../shared/editor-roles';
import { LoadingOverlayComponent } from '../../shared/loading-overlay/loading-overlay.component';
import { ActivatedRoute } from '@angular/router';
import {
  LaneFormModalAction,
  LaneFormModalComponent,
  LaneFormModalData,
  LaneFormModalResult,
} from './lane-form-modal/lane-form-modal.component';
import {
  LaneOrderModalComponent,
  LaneOrderModalData,
} from './lane-order-modal/lane-order-modal.component';
import { TicketOptionsModalComponent } from './ticket-options-modal/ticket-options-modal.component';

const ALL_PROJECTS = 'all';
const PROJECT_NAME_MAX_LENGTH = 12;
const GUEST_TICKET_ID_PREFIX = 'guest-';
const LANE_DIALOG_WIDTH = '440px';
const LANE_DIALOG_MAX_WIDTH = 'calc(100vw - 32px)';

@Component({
  selector: 'app-kanban',
  standalone: true,
  imports: [CommonModule, CdkDropListGroup, CdkDropList, CdkDrag, LoadingOverlayComponent],
  templateUrl: './kanban.component.html',
  styleUrls: ['./kanban.component.scss'],
})
export class KanbanComponent implements OnInit, OnDestroy {
  readonly lanePriority = LanePriority;
  constructor(
    private dialog: MatDialog,
    private cdr: ChangeDetectorRef,
    private kanbanApi: KanbanApiService,
    private confirmDialog: ConfirmDialogService,
    private projectApi: ProjectApiService,
    private sceneApi: SceneService,
    private auth: AuthService,
    private route: ActivatedRoute,
  ) {}

  columns: KanbanColumn[] = [];
  allProjects: KanbanProject[] = [];

  selectedProject = ALL_PROJECTS;
  isLoading = false;
  // Deny by default: stays read-only until the server confirms a non-guest role.
  isReadOnly = true;
  linkError = '';
  private columnDialog: MatDialogRef<unknown> | null = null;
  private boardLoaded = false;
  private projectsLoaded = false;
  private pendingTicketId: string | null = null;

  get projects(): KanbanProject[] {
    return this.allProjects;
  }

  ngOnDestroy(): void {
    this.columnDialog?.close();
  }

  ngOnInit() {
    this.pendingTicketId = this.route.snapshot.queryParamMap.get('ticket');
    const session = this.auth.cachedSession;
    if (session) {
      this.isReadOnly = isReadOnlyRole(session.user.role);
    } else {
      console.error('Failed to resolve user role: no cached session.');
    }
    this.loadBoard();
    this.projectApi.getProjects().subscribe({
      next: (projects) => {
        this.allProjects = projects;
        this.projectsLoaded = true;
        this.openLinkedTicket();
        this.cdr.markForCheck();
      },
      error: (err) => {
        console.error('Failed to load projects', err);
        if (this.pendingTicketId)
          this.linkError = 'Could not load the linked card. Reload and try again.';
        this.cdr.markForCheck();
      },
    });
  }
  editColumn(column: KanbanColumn | null = null): void {
    if (this.isReadOnly || this.isLoading || this.columnDialog) return;
    const dialogRef = this.dialog.open<
      LaneFormModalComponent,
      LaneFormModalData,
      LaneFormModalResult
    >(LaneFormModalComponent, {
      panelClass: 'app-dialog-panel',
      width: LANE_DIALOG_WIDTH,
      maxWidth: LANE_DIALOG_MAX_WIDTH,
      autoFocus: 'input[formControlName="name"]',
      ariaLabelledBy: 'lane-dialog-title',
      ariaDescribedBy: 'lane-dialog-description',
      data: { column, isReadOnly: this.isReadOnly },
    });
    this.columnDialog = dialogRef;
    dialogRef.afterClosed().subscribe((change) => {
      if (this.columnDialog === dialogRef) this.columnDialog = null;
      if (change?.action === LaneFormModalAction.SAVED) {
        const existing = this.columns.find((item) => item.id === change.column.id);
        if (existing) {
          existing.name = change.column.name;
          existing.color = change.column.color;
          existing.priority = change.column.priority;
        } else {
          this.columns = [...this.columns, change.column];
        }
      } else if (change?.action === LaneFormModalAction.DELETED) {
        this.columns = this.columns.filter((item) => item.id !== change.id);
      }
      this.cdr.markForCheck();
    });
  }

  openReorderLanes(): void {
    if (this.isReadOnly || this.isLoading || this.columnDialog || this.columns.length < 2) return;
    const dialogRef = this.dialog.open<LaneOrderModalComponent, LaneOrderModalData, boolean>(
      LaneOrderModalComponent,
      {
        panelClass: 'app-dialog-panel',
        width: LANE_DIALOG_WIDTH,
        maxWidth: LANE_DIALOG_MAX_WIDTH,
        ariaLabelledBy: 'lane-order-title',
        ariaDescribedBy: 'lane-order-description',
        data: { columns: this.columns, isReadOnly: this.isReadOnly },
      },
    );
    this.columnDialog = dialogRef;
    dialogRef.afterClosed().subscribe((saved) => {
      if (this.columnDialog === dialogRef) this.columnDialog = null;
      if (saved) this.loadBoard();
    });
  }

  openTicketOptions(): void {
    if (this.isReadOnly || this.isLoading || this.columnDialog) return;
    const dialogRef = this.dialog.open(TicketOptionsModalComponent, {
      panelClass: 'app-dialog-panel',
      width: '560px',
      maxWidth: LANE_DIALOG_MAX_WIDTH,
      ariaLabelledBy: 'ticket-options-title',
      ariaDescribedBy: 'ticket-options-description',
    });
    this.columnDialog = dialogRef;
    dialogRef.afterClosed().subscribe(() => {
      if (this.columnDialog === dialogRef) this.columnDialog = null;
    });
  }

  private loadBoard() {
    this.kanbanApi.getBoard().subscribe({
      next: (columns) => {
        this.columns = columns;
        this.boardLoaded = true;
        this.openLinkedTicket();
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Failed to load kanban board', err);
        if (this.pendingTicketId)
          this.linkError = 'Could not load the linked card. Reload and try again.';
        this.cdr.markForCheck();
      },
    });
  }

  private openLinkedTicket(): void {
    if (!this.pendingTicketId || !this.boardLoaded || !this.projectsLoaded) return;
    const ticket = this.columns
      .flatMap((column) => column.tickets)
      .find((item) => item.id === this.pendingTicketId);
    this.pendingTicketId = null;
    if (!ticket) {
      this.linkError = 'This card was deleted or is not available to you.';
      return;
    }
    this.selectedProject = ticket.project.id;
    this.openEditTicketModal(ticket);
  }

  visibleTickets(column: KanbanColumn): KanbanTicket[] {
    if (this.selectedProject === ALL_PROJECTS) {
      return column.tickets;
    }
    return column.tickets.filter((ticket) => ticket.project.id === this.selectedProject);
  }

  onProjectChange(projectId: string) {
    this.selectedProject = projectId;
  }

  truncateProjectName(project: KanbanProject): string {
    if (project.project_name.length <= PROJECT_NAME_MAX_LENGTH) {
      return project.project_name;
    }
    return `${project.project_name.slice(0, PROJECT_NAME_MAX_LENGTH)}...`;
  }

  onTicketDropped(event: CdkDragDrop<KanbanTicket[]>) {
    if (event.previousContainer === event.container) {
      moveItemInArray(event.container.data, event.previousIndex, event.currentIndex);
      return;
    }

    const sourceColumn = this.columns.find(
      (column) => column.tickets === event.previousContainer.data,
    );
    const targetColumn = this.columns.find((column) => column.tickets === event.container.data);
    const previousColumnId = sourceColumn?.id;

    transferArrayItem(
      event.previousContainer.data,
      event.container.data,
      event.previousIndex,
      event.currentIndex,
    );

    if (sourceColumn) {
      sourceColumn.count = sourceColumn.tickets.length;
    }
    if (!targetColumn) {
      return;
    }

    targetColumn.count = targetColumn.tickets.length;
    const movedTicket = targetColumn.tickets[event.currentIndex];
    movedTicket.columnId = targetColumn.id;

    if (this.isReadOnly) {
      return;
    }

    this.kanbanApi.moveTicket(movedTicket.id, targetColumn.id).subscribe({
      error: (err) => {
        console.error('Failed to move ticket', err);
        this.loadBoard();
        if (previousColumnId) {
          movedTicket.columnId = previousColumnId;
        }
      },
    });
  }

  openAddTicketModal() {
    const dialogRef = this.dialog.open<
      TicketFormModalComponent,
      TicketFormModalData,
      TicketFormValue
    >(TicketFormModalComponent, {
      panelClass: 'app-dialog-panel',
      width: '480px',
      maxWidth: '90vw',
      autoFocus: 'first-heading',
      data: { projects: this.projects, columns: this.columns, action: TicketFormModalAction.ADD },
    });

    dialogRef.afterClosed().subscribe((value) => {
      if (value) {
        this.addTicket(value);
      }
    });
  }

  openEditTicketModal(ticket: KanbanTicket) {
    const dialogRef = this.dialog.open<
      TicketFormModalComponent,
      TicketFormModalData,
      TicketFormValue
    >(TicketFormModalComponent, {
      panelClass: 'app-dialog-panel',
      width: '480px',
      maxWidth: '90vw',
      autoFocus: 'first-heading',
      data: {
        projects: this.projects,
        columns: this.columns,
        action: TicketFormModalAction.EDIT,
        ticket,
        linkedSuites$: this.linkedSuites(ticket),
      },
    });

    dialogRef.afterClosed().subscribe((value) => {
      if (value) {
        setTimeout(() => this.updateTicket(ticket, value));
      }
    });
  }

  private linkedSuites(ticket: KanbanTicket) {
    return this.sceneApi.list(ticket.project.id).pipe(
      map(({ suites }) =>
        suites
          .filter((suite) => suite.kanbanTicketIds.includes(ticket.id))
          .map(({ id, name }) => ({ id, name })),
      ),
      catchError(() => of(null)),
    );
  }

  addTicket(value: TicketFormValue) {
    const targetColumn = this.columns.find((column) => column.id === value.columnId);
    if (!targetColumn) {
      return;
    }
    if (this.isReadOnly) {
      targetColumn.tickets.push(this.buildLocalTicket(value));
      targetColumn.count = targetColumn.tickets.length;
      this.cdr.detectChanges();
      return;
    }
    this.isLoading = true;
    this.cdr.detectChanges();

    this.kanbanApi.createTicket(value).subscribe({
      next: (ticket) => {
        targetColumn.tickets.push(ticket);
        targetColumn.count = targetColumn.tickets.length;
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Failed to create ticket', err);
        this.isLoading = false;
      },
    });
  }

  updateTicket(ticket: KanbanTicket, value: TicketFormValue) {
    if (this.isReadOnly) {
      this.applyTicketUpdate(ticket, { ...ticket, ...this.buildLocalTicket(value), id: ticket.id });
      return;
    }
    this.isLoading = true;
    this.cdr.detectChanges();
    this.kanbanApi.updateTicket(ticket.id, value).subscribe({
      next: (updatedTicket) => {
        this.applyTicketUpdate(ticket, updatedTicket);
        this.isLoading = false;
        this.cdr.detectChanges();
      },
      error: (err) => {
        console.error('Failed to update ticket', err);
        this.isLoading = false;
      },
    });
  }

  private applyTicketUpdate(ticket: KanbanTicket, updatedTicket: KanbanTicket) {
    const sourceColumn = this.columns.find((column) =>
      column.tickets.some((item) => item.id === ticket.id),
    );
    if (sourceColumn && sourceColumn.id !== updatedTicket.columnId) {
      sourceColumn.tickets = sourceColumn.tickets.filter((item) => item.id !== ticket.id);
      sourceColumn.count = sourceColumn.tickets.length;
      const targetColumn = this.columns.find((column) => column.id === updatedTicket.columnId);
      if (targetColumn) {
        targetColumn.tickets.push(updatedTicket);
        targetColumn.count = targetColumn.tickets.length;
      }
    } else {
      Object.assign(ticket, updatedTicket);
    }
    this.cdr.detectChanges();
  }

  private buildLocalTicket(value: TicketFormValue): KanbanTicket {
    const project = this.allProjects.find((item) => item.id === value.projectId);
    return {
      id: `${GUEST_TICKET_ID_PREFIX}10000`,
      columnId: value.columnId,
      title: value.title,
      priority: value.priority,
      project: project ?? { id: value.projectId, project_name: '' },
      meta: value.meta,
      assigneeAvatarUrl: '',
      assigneeAlt: value.assigneeAlt,
      detail: value.detail,
      createDate: value.createDate,
      updateDate: value.updateDate,
      taskType: value.taskType,
      jobType: value.jobType,
    };
  }

  private removeTicketFromColumn(ticket: KanbanTicket) {
    const column = this.columns.find((item) => item.id === ticket.columnId);
    if (column) {
      column.tickets = column.tickets.filter((item) => item.id !== ticket.id);
      column.count = column.tickets.length;
    }
    this.cdr.detectChanges();
  }

  deleteTicket(ticket: KanbanTicket) {
    this.confirmDialog
      .confirm({
        title: 'Delete ticket',
        message: `Are you sure you want to delete "${ticket.title}"? This cannot be undone.`,
        confirmText: 'Delete',
        config: { confirmColor: 'error' },
      })
      .subscribe((confirmed) => {
        if (!confirmed) {
          return;
        }
        this.isLoading = true;
        this.cdr.detectChanges();
        if (this.isReadOnly) {
          this.removeTicketFromColumn(ticket);
          return;
        }

        this.kanbanApi.deleteTicket(ticket.id).subscribe({
          next: () => {
            this.removeTicketFromColumn(ticket);
            this.isLoading = false;
            this.cdr.detectChanges();
          },
          error: (err) => {
            console.error('Failed to delete ticket', err);
            this.isLoading = false;
          },
        });
      });
  }
}
