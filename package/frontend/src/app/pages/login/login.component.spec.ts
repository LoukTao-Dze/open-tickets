import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import { AuthService } from '../../services/auth.service';
import { ConfirmDialogService } from '../../shared/confirm-dialog/confirm-dialog.service';
import { LoginComponent } from './login.component';

describe('LoginComponent', () => {
  const confirm = vi.fn(() => of(false));
  const auth = {
    loginWithToken: vi.fn(),
    getSession: vi.fn(),
    usernameStatus: vi.fn(),
    loginWithPassword: vi.fn(),
    activate: vi.fn(),
  };
  const session = {
    user: {
      user_id: 'mock-user',
      username: 'mock-user',
      auth_provider: 'token' as const,
      role: 'guest' as const,
    },
    expires_at: '2026-10-30T00:00:00Z',
  };
  const tokenInput = (value: string) => Object.assign(document.createElement('input'), { value });
  const submitEvent = () => new Event('submit', { cancelable: true }) as SubmitEvent;

  beforeEach(async () => {
    vi.clearAllMocks();
    auth.loginWithToken.mockReturnValue(of(session));
    auth.getSession.mockReturnValue(of(session));
    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]),
        { provide: ConfirmDialogService, useValue: { confirm } },
        { provide: AuthService, useValue: auth },
      ],
    }).compileComponents();
  });

  afterEach(() => vi.restoreAllMocks());

  it('logs in and verifies the server session before navigating', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const component = TestBed.createComponent(LoginComponent).componentInstance;
    const event = submitEvent();
    await component.submitToken(tokenInput(' signed-jwt '), event);
    expect(event.defaultPrevented).toBe(true);
    expect(auth.loginWithToken).toHaveBeenCalledWith('signed-jwt');
    expect(auth.getSession).toHaveBeenCalledOnce();
    expect(navigate).toHaveBeenCalledWith('/workspace');
    // The form stays locked after success while the app navigates away.
    expect(component.isSubmitting).toBe(true);
  });

  it('rejects empty input without calling the backend', async () => {
    const component = TestBed.createComponent(LoginComponent).componentInstance;
    await component.submitToken(tokenInput('  '), submitEvent());
    expect(auth.loginWithToken).not.toHaveBeenCalled();
    expect(component.statusMessage).toContain('Enter an access token');
  });

  it.each(['-bypass guest 7 test-secret', '-bypass admin 7 test-secret'])(
    'submits %s to the backend and navigates only after session verification',
    async (command) => {
      const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
      const component = TestBed.createComponent(LoginComponent).componentInstance;
      const input = tokenInput(` ${command} `);
      component.submitToken(input, submitEvent());
      expect(auth.loginWithToken).toHaveBeenCalledWith(command);
      expect(auth.getSession).toHaveBeenCalledOnce();
      expect(navigate).toHaveBeenCalledWith('/workspace');
      expect(input.value).toBe('');
    },
  );

  it('displays the issued token without checking a session or navigating', () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
    auth.loginWithToken.mockReturnValue(of({ token: 'signed-guest-jwt' }));
    const component = TestBed.createComponent(LoginComponent).componentInstance;
    const input = tokenInput('-bypass guest 7');
    component.submitToken(input, submitEvent());
    expect(auth.loginWithToken).toHaveBeenCalledWith('-bypass guest 7');
    expect(auth.getSession).not.toHaveBeenCalled();
    expect(navigate).not.toHaveBeenCalled();
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Access token created',
        message: expect.stringContaining('signed-guest-jwt'),
      }),
    );
    expect(input.value).toBe('');
    expect(component.isSubmitting).toBe(false);
  });

  it.each([
    [401, 'Invalid or expired'],
    [429, 'Too many sign-in attempts'],
    [503, 'Unable to sign in'],
    [0, 'Unable to sign in'],
  ])('stays on login for HTTP %s', async (status, message) => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
    auth.loginWithToken.mockReturnValue(throwError(() => new HttpErrorResponse({ status })));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const component = TestBed.createComponent(LoginComponent).componentInstance;
    await component.submitToken(tokenInput('jwt'), submitEvent());
    expect(navigate).not.toHaveBeenCalled();
    expect(auth.getSession).not.toHaveBeenCalled();
    expect(component.statusMessage).toContain(message);
    expect(component.isSubmitting).toBe(false);
  });

  it('shows a sign-in failed popup when loginWithToken errors', async () => {
    auth.loginWithToken.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 401 })));
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const component = TestBed.createComponent(LoginComponent).componentInstance;
    await component.submitToken(tokenInput('jwt'), submitEvent());
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Sign-in failed',
        message: 'Invalid or expired access token.',
      }),
    );
  });

  it('does not navigate if the browser did not accept the session cookie', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl');
    auth.getSession.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 401 })));
    const component = TestBed.createComponent(LoginComponent).componentInstance;
    await component.submitToken(tokenInput('jwt'), submitEvent());
    expect(navigate).not.toHaveBeenCalled();
    expect(component.statusMessage).toBeTruthy();
  });

  it('prevents duplicate submissions while waiting', async () => {
    const pending = new Subject<typeof session>();
    auth.loginWithToken.mockReturnValue(pending);
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const component = TestBed.createComponent(LoginComponent).componentInstance;
    const first = component.submitToken(tokenInput('jwt'), submitEvent());
    await component.submitToken(tokenInput('jwt'), submitEvent());
    expect(auth.loginWithToken).toHaveBeenCalledOnce();
    expect(component.isSubmitting).toBe(true);
    pending.next(session);
    pending.complete();
    await first;
    expect(auth.loginWithToken).toHaveBeenCalledOnce();
    expect(component.isSubmitting).toBe(true);
  });

  it('allows switching methods and toggling token visibility', () => {
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('.google-button')).toBeTruthy();
    element.querySelectorAll<HTMLButtonElement>('.method-switch button')[2].click();
    fixture.detectChanges();
    const tokenInput = element.querySelector<HTMLInputElement>('#access-token');
    expect(tokenInput?.type).toBe('password');
    element.querySelector<HTMLButtonElement>('.visibility-button')?.click();
    fixture.detectChanges();
    expect(tokenInput?.type).toBe('text');
  });

  it('only offers sign-in for existing users and directs new users to activation', () => {
    const component = TestBed.createComponent(LoginComponent).componentInstance;
    auth.usernameStatus.mockReturnValueOnce(of({ exists: false, needsActivation: false }));
    component.checkUsername(tokenInput('unknown'), submitEvent());
    expect(component.usernameChecked).toBe(false);
    expect(component.statusMessage).toContain('not found');
    auth.usernameStatus.mockReturnValueOnce(of({ exists: true, needsActivation: true }));
    component.checkUsername(tokenInput('new-user'), submitEvent());
    expect(component.usernameChecked).toBe(true);
    expect(component.needsActivation).toBe(true);
  });

  it('signs in with an existing user and verifies the session', () => {
    const component = TestBed.createComponent(LoginComponent).componentInstance;
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    auth.loginWithPassword.mockReturnValue(of(session));
    component.username = 'member';
    const input = tokenInput('my long password');
    component.submitPassword(input, submitEvent());
    expect(auth.loginWithPassword).toHaveBeenCalledWith('member', 'my long password');
    expect(auth.getSession).toHaveBeenCalledOnce();
    expect(navigate).toHaveBeenCalledWith('/workspace');
    expect(input.value).toBe('');
  });

  it('toggles login password visibility without clearing the password', () => {
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.componentInstance.selectedMethod = 'username';
    fixture.componentInstance.usernameChecked = true;
    fixture.componentInstance.username = 'member';
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const password = element.querySelector<HTMLInputElement>('#password')!;
    password.value = 'my password';

    element.querySelector<HTMLButtonElement>('[aria-label="Show password"]')!.click();
    fixture.detectChanges();
    expect(password.type).toBe('text');
    expect(password.value).toBe('my password');

    element.querySelector<HTMLButtonElement>('[aria-label="Hide password"]')!.click();
    fixture.detectChanges();
    expect(password.type).toBe('password');
    expect(password.value).toBe('my password');
  });

  it('sets a password only when confirmation matches', () => {
    const component = TestBed.createComponent(LoginComponent).componentInstance;
    component.activationToken = 'a'.repeat(32);
    const password = tokenInput('a long password');
    const confirmation = tokenInput('different password');
    component.activate(password, confirmation, submitEvent());
    expect(auth.activate).not.toHaveBeenCalled();
    confirmation.value = password.value;
    auth.activate.mockReturnValue(of(undefined));
    component.activate(password, confirmation, submitEvent());
    expect(auth.activate).toHaveBeenCalledWith('a'.repeat(32), 'a long password');
    expect(component.activationToken).toBeNull();
    expect(component.selectedMethod).toBe('username');
  });

  it('toggles new and confirmation password visibility independently', () => {
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.componentInstance.activationToken = 'a'.repeat(32);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const password = element.querySelector<HTMLInputElement>('#new-password')!;
    const confirmation = element.querySelector<HTMLInputElement>('#confirm-password')!;
    password.value = 'new password';
    confirmation.value = 'new password';

    element.querySelector<HTMLButtonElement>('[aria-label="Show new password"]')!.click();
    fixture.detectChanges();
    expect(password.type).toBe('text');
    expect(confirmation.type).toBe('password');
    expect(password.value).toBe('new password');

    element.querySelector<HTMLButtonElement>('[aria-label="Show confirmation password"]')!.click();
    element.querySelector<HTMLButtonElement>('[aria-label="Hide new password"]')!.click();
    fixture.detectChanges();
    expect(password.type).toBe('password');
    expect(confirmation.type).toBe('text');
    expect(confirmation.value).toBe('new password');
  });

  it('shows a sign-in failed dialog for Google sign-in', () => {
    const fixture = TestBed.createComponent(LoginComponent);
    fixture.detectChanges();
    fixture.nativeElement.querySelector('.google-button').click();
    expect(confirm).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Sign-in failed',
        message: 'Google sign-in is not implemented.',
      }),
    );
  });
});
