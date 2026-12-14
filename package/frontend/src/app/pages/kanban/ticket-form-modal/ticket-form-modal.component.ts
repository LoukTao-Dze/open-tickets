import { ChangeDetectorRef, Component, DestroyRef, Inject, OnInit, Optional } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import {
  KanbanColumnId,
  KanbanColumn,
  KanbanMeta,
  KanbanPriority,
  KanbanProject,
  KanbanTicket,
} from '../../../interface/kanban.interface';
import { KanbanApiService } from '../../../services/kanban-api.service';

export interface TicketFormValue {
  columnId: KanbanColumnId;
  title: string;
  detail: string;
  priority: KanbanPriority;
  projectId: string;
  meta: KanbanMeta[];
  createDate: string;
  updateDate: string;
  assigneeAlt: string;
  taskType: string;
  jobType: string;
}

export interface LinkedSuite {
  id: string;
  name: string;
}

export interface TicketFormModalData {
  projects: KanbanProject[];
  columns: KanbanColumn[];
  action: TicketFormModalAction;
  ticket?: KanbanTicket;
  // Scene suites that reference the ticket; null when they could not be loaded.
  linkedSuites$?: Observable<LinkedSuite[] | null>;
}

export enum TicketFormModalAction {
  ADD = 'ADD',
  EDIT = 'EDIT',
}

const TODAY = new Date().toISOString().slice(0, 10);

@Component({
  selector: 'app-ticket-form-modal',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, RouterLink],
  templateUrl: './ticket-form-modal.component.html',
  styleUrls: ['./ticket-form-modal.component.scss'],
})
export class TicketFormModalComponent implements OnInit {
  readonly projects: KanbanProject[];
  readonly columns: KanbanColumn[];
  readonly isEditMode: boolean;
  readonly linkedSuites$?: Observable<LinkedSuite[] | null>;
  readonly ticketProjectId?: string;
  priorities: KanbanPriority[] = [];
  taskTypes: string[] = [];
  jobTypes: string[] = [];
  ticketMetaItems: KanbanMeta[] = [];
  optionsLoading = true;
  optionsError = '';

  form: FormGroup;

  constructor(
    private fb: FormBuilder,
    private dialogRef: MatDialogRef<TicketFormModalComponent, TicketFormValue>,
    private kanbanApi: KanbanApiService,
    private destroyRef: DestroyRef,
    private cdr: ChangeDetectorRef,
    @Optional() @Inject(MAT_DIALOG_DATA) data: TicketFormModalData | null,
  ) {
    this.projects = data?.projects ?? [];
    this.columns = data?.columns ?? [];
    const ticket = data?.ticket;
    const createDate = new Date(ticket?.createDate ?? TODAY).toISOString().slice(0, 10);
    const updateDate = new Date(ticket?.updateDate ?? TODAY).toISOString().slice(0, 10);
    this.isEditMode = data?.action === TicketFormModalAction.EDIT;
    this.linkedSuites$ = data?.linkedSuites$;
    this.ticketProjectId = data?.ticket?.project.id;
    this.form = this.fb.group({
      columnId: this.fb.control<KanbanColumnId>(ticket?.columnId ?? this.columns[0]?.id ?? '', [
        Validators.required,
      ]),
      title: this.fb.control(ticket?.title ?? '', [Validators.required, Validators.maxLength(300)]),
      detail: this.fb.control(ticket?.detail ?? '', [Validators.maxLength(2000)]),
      priority: this.fb.control<KanbanPriority | null>(ticket?.priority ?? null, [
        Validators.required,
      ]),
      projectId: this.fb.control(ticket?.project.id ?? this.projects[0]?.id ?? '', [
        Validators.required,
      ]),
      meta: this.fb.control<KanbanMeta | null>(ticket?.meta?.[0] ?? null, [Validators.required]),
      createDate: this.fb.control(createDate, [Validators.required]),
      updateDate: this.fb.control(updateDate, [Validators.required]),
      assigneeAlt: this.fb.control(ticket?.assigneeAlt ?? '', [
        Validators.required,
        Validators.maxLength(80),
      ]),
      taskType: this.fb.control(ticket?.taskType ?? null, [Validators.required]),
      jobType: this.fb.control(ticket?.jobType ?? null, [Validators.required]),
    });
    this.form.get('createDate')?.disable();
    this.form.get('updateDate')?.disable();
  }

  ngOnInit(): void {
    this.loadOptions();
  }

  loadOptions(): void {
    this.optionsLoading = true;
    this.optionsError = '';
    this.kanbanApi
      .getTicketOptions()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (options) => {
          if (
            !options.priorities.length ||
            !options.taskTypes.length ||
            !options.jobTypes.length ||
            !options.meta.length
          ) {
            this.optionsError =
              'Ticket options are incomplete. Add the missing options from the board and try again.';
          } else {
            const current = this.form.getRawValue();
            this.priorities =
              current.priority && !options.priorities.includes(current.priority)
                ? [...options.priorities, current.priority]
                : options.priorities;
            this.taskTypes =
              current.taskType && !options.taskTypes.includes(current.taskType)
                ? [...options.taskTypes, current.taskType]
                : options.taskTypes;
            this.jobTypes =
              current.jobType && !options.jobTypes.includes(current.jobType)
                ? [...options.jobTypes, current.jobType]
                : options.jobTypes;
            this.ticketMetaItems =
              current.meta && !options.meta.some((meta) => this.compareMeta(meta, current.meta))
                ? [...options.meta, current.meta]
                : options.meta;
            this.form.patchValue({
              priority: current.priority ?? options.priorities[0],
              taskType: current.taskType ?? options.taskTypes[0],
              jobType: current.jobType ?? options.jobTypes[0],
              meta: current.meta ?? options.meta[0],
            });
          }
          this.optionsLoading = false;
          this.cdr.markForCheck();
        },
        error: () => {
          this.optionsLoading = false;
          this.optionsError = 'Could not load ticket options. Try again.';
          this.cdr.markForCheck();
        },
      });
  }

  compareMeta(first: KanbanMeta | null, second: KanbanMeta | null): boolean {
    return first?.icon === second?.icon && first?.label === second?.label;
  }

  onCancel() {
    this.dialogRef.close();
  }

  onSubmit() {
    if (this.optionsLoading || this.optionsError) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const formValue = this.form.getRawValue();
    this.dialogRef.close({ ...formValue, meta: [formValue.meta] } as TicketFormValue);
  }
}
