import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { ChangeDetectorRef, Component, Input, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ConfirmDialogService } from '../../shared/confirm-dialog/confirm-dialog.service';

interface User {
  id: string;
  username: string;
  role: string;
  first_name: string | null;
  last_name: string | null;
  display_name: string | null;
  image_url: string | null;
  needsActivation: boolean;
}

interface UserForm {
  username: string;
  role: string;
  firstName: string;
  lastName: string;
  displayName: string;
  imageUrl: string;
}

@Component({
  selector: 'app-users',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './users.component.html',
  styleUrl: './users.component.scss',
})
export class UsersComponent implements OnInit {
  @Input({ required: true }) roles: readonly { id: string; label: string }[] = [];
  private readonly http = inject(HttpClient);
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
    this.http.get<{ data: User[] }>('/api/users').subscribe({
      next: (response) => {
        this.users = response.data;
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
    const body = { ...this.form, imageUrl: this.form.imageUrl || undefined };
    const request = this.editingId
      ? this.http.put(`/api/users/${this.editingId}`, body)
      : this.http.post('/api/users', body);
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
        this.http.delete(`/api/users/${user.id}`).subscribe({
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
    this.http.post<{ token: string }>(`/api/users/${user.id}/activation`, {}).subscribe({
      next: ({ token }) => {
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
