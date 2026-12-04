import { HttpErrorResponse } from '@angular/common/http';
import { CommonModule } from '@angular/common';
import { ChangeDetectorRef, Component, DestroyRef, OnInit } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatDialogRef } from '@angular/material/dialog';
import { finalize } from 'rxjs';
import { TicketOption, TicketOptionCategory } from '../../../interface/kanban.interface';
import { KanbanApiService } from '../../../services/kanban-api.service';
import { ConfirmDialogService } from '../../../shared/confirm-dialog/confirm-dialog.service';

const OPTION_NAME_LENGTH = 40;
const OPTION_ICON_LENGTH = 80;
const ICON_PATTERN = /^[a-z0-9_]+$/;
const CONFLICT_STATUS = 409;

@Component({
  selector: 'app-ticket-options-modal',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './ticket-options-modal.component.html',
  styleUrls: ['./ticket-options-modal.component.scss'],
})
export class TicketOptionsModalComponent implements OnInit {
  readonly categories: { value: TicketOptionCategory; label: string }[] = [
    { value: 'priority', label: 'Priority' },
    { value: 'task_type', label: 'Task type' },
    { value: 'job_type', label: 'Job type' },
    { value: 'meta', label: 'Meta' },
  ];
  readonly form = new FormGroup({
    label: new FormControl('', {
      nonNullable: true,
      validators: [
        Validators.required,
        Validators.pattern(/\S/),
        Validators.maxLength(OPTION_NAME_LENGTH),
      ],
    }),
    icon: new FormControl('', { nonNullable: true }),
  });
  category: TicketOptionCategory = 'priority';
  options: TicketOption[] = [];
  editing: TicketOption | null = null;
  loading = false;
  loaded = false;
  error = '';

  constructor(
    private readonly api: KanbanApiService,
    readonly dialogRef: MatDialogRef<TicketOptionsModalComponent>,
    private readonly confirmDialog: ConfirmDialogService,
    private readonly cdr: ChangeDetectorRef,
    private readonly destroyRef: DestroyRef,
  ) {}

  get visibleOptions(): TicketOption[] {
    return this.options.filter((option) => option.category === this.category);
  }

  ngOnInit(): void {
    this.loadOptions();
  }

  loadOptions(): void {
    this.loading = true;
    this.error = '';
    this.api
      .listTicketOptions()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.finish()),
      )
      .subscribe({
        next: (options) => {
          this.options = options;
          this.loaded = true;
        },
        error: () => {
          this.error = 'Could not load options. Try again.';
        },
      });
  }

  selectCategory(category: TicketOptionCategory): void {
    if (this.loading || !this.loaded) return;
    this.category = category;
    this.cancelEdit();
  }

  edit(option: TicketOption): void {
    this.editing = option;
    this.form.reset({ label: option.label, icon: option.icon ?? '' });
    this.error = '';
  }

  cancelEdit(): void {
    this.editing = null;
    this.form.reset({ label: '', icon: '' });
    this.error = '';
    const icon = this.form.controls.icon;
    icon.setValidators(
      this.category === 'meta'
        ? [
            Validators.required,
            Validators.pattern(ICON_PATTERN),
            Validators.maxLength(OPTION_ICON_LENGTH),
          ]
        : [],
    );
    icon.updateValueAndValidity();
  }

  save(): void {
    if (this.loading || !this.loaded) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const payload = {
      category: this.category,
      label: value.label.trim(),
      icon: this.category === 'meta' ? value.icon : null,
    };
    const request = this.editing
      ? this.api.updateTicketOption(this.editing.id, payload)
      : this.api.createTicketOption(payload);
    this.loading = true;
    this.dialogRef.disableClose = true;
    this.error = '';
    request
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.finish()),
      )
      .subscribe({
        next: (saved) => {
          this.options = this.editing
            ? this.options.map((option) => (option.id === saved.id ? saved : option))
            : [...this.options, saved];
          this.cancelEdit();
        },
        error: (error: unknown) => {
          this.error =
            error instanceof HttpErrorResponse && error.status === CONFLICT_STATUS
              ? 'An option with this name already exists in this category.'
              : 'Could not save this option. Your changes are kept; try again.';
        },
      });
  }

  delete(option: TicketOption): void {
    if (this.loading) return;
    this.confirmDialog
      .confirm({
        title: 'Delete option',
        message:
          `Delete "${option.label}"? Existing tickets keep their current value.` +
          (this.visibleOptions.length === 1
            ? ' Add another option in this category before creating or editing tickets.'
            : ''),
        confirmText: 'Delete',
        config: { confirmColor: 'error' },
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((confirmed) => {
        if (confirmed && !this.loading) this.remove(option);
      });
  }

  private remove(option: TicketOption): void {
    this.loading = true;
    this.dialogRef.disableClose = true;
    this.error = '';
    this.api
      .deleteTicketOption(option.id)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.finish()),
      )
      .subscribe({
        next: () => {
          this.options = this.options.filter((item) => item.id !== option.id);
          if (this.editing?.id === option.id) this.cancelEdit();
        },
        error: () => {
          this.error = 'Could not delete this option. Reload and try again.';
        },
      });
  }

  private finish(): void {
    this.loading = false;
    this.dialogRef.disableClose = false;
    this.cdr.markForCheck();
  }
}
