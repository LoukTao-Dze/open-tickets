import { ChangeDetectorRef, Component, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { of, switchMap } from 'rxjs';
import { AuthService } from '../../services/auth.service';
import { ConfirmDialogService } from '../../shared/confirm-dialog/confirm-dialog.service';
import { LoadingService } from '../../services/loading.service';

type LoginMethod = 'google' | 'token' | 'username';

@Component({
  selector: 'app-login',
  standalone: true,
  templateUrl: './login.component.html',
  styleUrl: './login.component.scss',
})
export class LoginComponent {
  private readonly router = inject(Router);
  private readonly confirmDialog = inject(ConfirmDialogService);
  private readonly auth = inject(AuthService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly loading = inject(LoadingService);
  private readonly route = inject(ActivatedRoute);

  selectedMethod: LoginMethod = 'google';
  activationToken = this.route.snapshot.paramMap.get('token');
  username = '';
  usernameChecked = false;
  needsActivation = false;
  isTokenVisible = false;
  isPasswordVisible = false;
  isNewPasswordVisible = false;
  isConfirmPasswordVisible = false;
  statusMessage = '';
  isSubmitting = false;

  constructor() {
    if (this.activationToken) {
      // Remove the one-time secret from the address bar and browser history.
      window.history.replaceState(window.history.state, '', '/login');
    }
  }

  checkUsername(input: HTMLInputElement, event: SubmitEvent): void {
    event.preventDefault();
    if (this.isSubmitting) return;
    this.isSubmitting = true;
    this.statusMessage = '';
    this.username = input.value.trim();
    this.auth.usernameStatus(this.username).subscribe({
      next: (status) => {
        this.isSubmitting = false;
        this.usernameChecked = status.exists;
        this.needsActivation = status.needsActivation;
        if (!status.exists) this.statusMessage = 'Username not found.';
        this.cdr.detectChanges();
      },
      error: () => {
        this.isSubmitting = false;
        this.statusMessage = 'Could not check username. Check it and try again.';
        this.cdr.detectChanges();
      },
    });
  }

  submitPassword(input: HTMLInputElement, event: SubmitEvent): void {
    event.preventDefault();
    if (this.isSubmitting) return;
    this.isSubmitting = true;
    this.statusMessage = '';
    this.auth
      .loginWithPassword(this.username, input.value)
      .pipe(switchMap(() => this.auth.getSession()))
      .subscribe({
        next: () => {
          input.value = '';
          void this.router.navigateByUrl('/workspace');
        },
        error: () => {
          input.value = '';
          this.isSubmitting = false;
          this.statusMessage = 'Could not sign in. Check your username and password and try again.';
          this.cdr.detectChanges();
        },
      });
  }

  activate(input: HTMLInputElement, confirmation: HTMLInputElement, event: SubmitEvent): void {
    event.preventDefault();
    if (this.isSubmitting || !this.activationToken) return;
    if (input.value !== confirmation.value) {
      this.statusMessage = 'Passwords do not match.';
      return;
    }
    this.isSubmitting = true;
    this.auth.activate(this.activationToken, input.value).subscribe({
      next: () => {
        input.value = '';
        confirmation.value = '';
        this.activationToken = null;
        this.selectedMethod = 'username';
        this.statusMessage = 'Password set. Sign in with your username.';
        this.isSubmitting = false;
        this.cdr.detectChanges();
      },
      error: () => {
        input.value = '';
        confirmation.value = '';
        this.statusMessage = 'Could not set password. Check the link and try again.';
        this.isSubmitting = false;
        this.cdr.detectChanges();
      },
    });
  }

  selectMethod(method: LoginMethod): void {
    this.selectedMethod = method;
    this.isPasswordVisible = false;
    this.statusMessage = '';
  }

  continueWithGoogle(): void {
    const isImplemented = false;
    if (isImplemented) {
      return;
    }
    this.showSignInFailed('Sign-in failed', 'Google sign-in is not implemented.', 'OK');
  }

  submitToken(inputToken: HTMLInputElement, event: SubmitEvent): void {
    event.preventDefault();
    if (this.isSubmitting) return;
    const trimmedToken = inputToken.value.trim();
    if (!trimmedToken) {
      this.statusMessage = 'Enter an access token to continue.';
      this.cdr.detectChanges();
      return;
    }
    this.isSubmitting = true;
    this.statusMessage = '';
    this.loading.open();
    this.auth
      .loginWithToken(trimmedToken)
      .pipe(switchMap((response) => ('token' in response ? of(response) : this.auth.getSession())))
      .subscribe({
        next: (response) => {
          inputToken.value = '';
          if ('token' in response) {
            this.loading.close();
            this.isSubmitting = false;
            this.confirmDialog
              .confirm({
                title: 'Access token created',
                message: `Keep this token private. Paste it into the access token field to sign in.\n\n${response.token}`,
                confirmText: 'Close',
                config: { disableClose: true },
              })
              .subscribe();
            this.cdr.detectChanges();
            return;
          }
          this.router.navigateByUrl('/workspace');
          this.loading.close();
        },
        error: (error: unknown) => {
          inputToken.value = '';
          this.handleSignInError(error);
        },
      });
  }

  private handleSignInError(error: unknown): void {
    if (error instanceof HttpErrorResponse && error.status === 401) {
      this.statusMessage = 'Invalid or expired access token.';
    } else if (error instanceof HttpErrorResponse && error.status === 429) {
      this.statusMessage = 'Too many sign-in attempts. Please try again in a minute.';
    } else {
      this.statusMessage = 'Unable to sign in. Please check your connection and cookie settings.';
    }
    this.showSignInFailed('Sign-in failed', this.statusMessage, 'Try again');
    this.isSubmitting = false;
    this.loading.close();
    this.cdr.detectChanges();
  }

  private showSignInFailed(title: string, message: string, confirmText: string): void {
    this.confirmDialog
      .confirm({
        title,
        message,
        confirmText,
        config: { confirmColor: 'error', disableClose: true },
      })
      .subscribe();
  }
}
