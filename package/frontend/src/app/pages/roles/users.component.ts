import { HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, Input, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { User, UsersService } from '../../services/users.service';
import { ConfirmDialogService } from '../../shared/confirm-dialog/confirm-dialog.service';
import type { UserForm } from '../../interface/users.interface';

@Component({
  selector: 'app-users',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './users.component.html',
  styleUrl: './users.component.scss',
})
export class UsersComponent implements OnInit {
  @Input({ required: true }) roles: readonly { id: string; label: string }[] = [];
  private readonly usersService = inject(UsersService);
  private readonly confirm = inject(ConfirmDialogService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  users: User[] = [];
  form: UserForm = this.emptyForm();
  editingId: string | null = null;
  isEditing = false;
  busy = false;
  error = '';
  loadFailed = false;
  loading = true;
  activationLink = '';

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.error = '';
    this.loadFailed = false;
    this.loading = true;
    this.usersService.list().subscribe({
      next: (users) => {
        this.users = users;
        this.loading = false;
        this.changeDetector.markForCheck();
      },
      error: () => {
        this.error = 'Could not load users. Try again.';
        this.loadFailed = true;
        this.loading = false;
        this.changeDetector.markForCheck();
      },
    });
  }

  add(): void {
    this.editingId = null;
    this.form = this.emptyForm();
    this.isEditing = true;
    this.error = '';
    this.activationLink = '';
  }

  edit(user: User): void {
    this.editingId = user.id;
    this.form = {
      username: user.username,
      role: user.role,
      firstName: user.first_name ?? '',
      lastName: user.last_name ?? '',
      displayName: user.display_name ?? '',
      imageUrl: user.image_url ?? '',
    };
    this.isEditing = true;
    this.error = '';
    this.activationLink = '';
  }

  save(): void {
    if (this.busy) return;
    this.busy = true;
    this.error = '';
    const payload = { ...this.form, imageUrl: this.form.imageUrl || undefined };
    const request = this.editingId
      ? this.usersService.update(this.editingId, payload)
      : this.usersService.create(payload);
    request.subscribe({
      next: () => {
        this.busy = false;
        this.isEditing = false;
        this.load();
        this.changeDetector.markForCheck();
      },
      error: (error: unknown) => {
        this.busy = false;
        this.error =
          error instanceof HttpErrorResponse && error.status === 409
            ? 'Username already exists or role is no longer available.'
            : 'Could not save user. Check the fields and try again.';
        this.changeDetector.markForCheck();
      },
    });
  }

  remove(user: User): void {
    this.confirm
      .confirm({
        title: 'Delete user?',
        message: `Delete ${user.username}? They will no longer be able to sign in.`,
        confirmText: 'Delete',
        config: { confirmColor: 'error' },
      })
      .subscribe((confirmed) => {
        if (!confirmed) return;
        this.usersService.remove(user.id).subscribe({
          next: () => {
            this.activationLink = '';
            this.load();
            this.changeDetector.markForCheck();
          },
          error: () => {
            this.error = 'Could not delete user. Try again.';
            this.changeDetector.markForCheck();
          },
        });
      });
  }

  createLink(user: User): void {
    this.activationLink = '';
    this.error = '';
    this.usersService.createActivationToken(user.id).subscribe({
      next: (token) => {
        this.activationLink = `${window.location.origin}/login/activate/${token}`;
        this.changeDetector.markForCheck();
      },
      error: () => {
        this.error = 'Could not create an activation link. Try again.';
        this.changeDetector.markForCheck();
      },
    });
  }

  private emptyForm(): UserForm {
    return { username: '', role: '', firstName: '', lastName: '', displayName: '', imageUrl: '' };
  }
}
