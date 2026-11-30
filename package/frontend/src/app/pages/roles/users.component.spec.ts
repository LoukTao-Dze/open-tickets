import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ConfirmDialogService } from '../../shared/confirm-dialog/confirm-dialog.service';
import { UsersComponent } from './users.component';

@Component({
  imports: [UsersComponent],
  template: '<app-users [roles]="roles" />',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
class UsersHostComponent {
  readonly roles = [{ id: 'user', label: 'User' }];
}

describe('UsersComponent', () => {
  let http: HttpTestingController;
  const user = {
    id: 'user-id',
    username: 'member',
    role: 'user',
    first_name: null,
    last_name: null,
    display_name: null,
    image_url: null,
    needsActivation: true,
  };
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [UsersComponent, UsersHostComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: ConfirmDialogService, useValue: { confirm: () => of(true) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
  });
  afterEach(() => http.verify());

  it('renders the list after an asynchronous response inside an OnPush parent', async () => {
    const fixture = TestBed.createComponent(UsersHostComponent);
    fixture.autoDetectChanges();
    const request = http.expectOne('/api/users');
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Loading users');

    request.flush({ data: [user] });
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('member');
    expect(fixture.nativeElement.textContent).not.toContain('Loading users');
  });

  it('renders a loading error after an asynchronous response inside an OnPush parent', async () => {
    const fixture = TestBed.createComponent(UsersHostComponent);
    fixture.autoDetectChanges();
    const request = http.expectOne('/api/users');
    await fixture.whenStable();

    request.flush({}, { status: 500, statusText: 'Server error' });
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain('Could not load users');
    expect(fixture.nativeElement.textContent).not.toContain('Loading users');
  });

  it('renders an activation link after the request completes', async () => {
    const fixture = TestBed.createComponent(UsersHostComponent);
    const element = fixture.nativeElement as HTMLElement;
    fixture.autoDetectChanges();
    http.expectOne('/api/users').flush({ data: [user] });
    await fixture.whenStable();
    const button = Array.from(element.querySelectorAll('button')).find((element) =>
      element.textContent?.includes('Activation link'),
    );
    expect(button).toBeDefined();
    button?.click();
    await fixture.whenStable();
    http.expectOne('/api/users/user-id/activation').flush({ token: 'a'.repeat(32) });
    await fixture.whenStable();
    expect(element.querySelector<HTMLInputElement>('#activation-link')?.value).toContain(
      `/login/activate/${'a'.repeat(32)}`,
    );
  });

  it('creates users with only username and role and displays a one-time link', () => {
    const fixture = TestBed.createComponent(UsersComponent);
    fixture.componentRef.setInput('roles', [{ id: 'user', label: 'User' }]);
    fixture.detectChanges();
    http.expectOne('/api/users').flush({ data: [] });
    const component = fixture.componentInstance;
    component.add();
    component.form.username = 'member';
    component.form.role = 'user';
    component.save();
    const create = http.expectOne('/api/users');
    expect(create.request.body).toEqual(
      expect.objectContaining({ username: 'member', role: 'user' }),
    );
    create.flush({ data: user });
    http.expectOne('/api/users').flush({ data: [user] });
    component.createLink(user);
    http.expectOne('/api/users/user-id/activation').flush({ token: 'a'.repeat(32) });
    expect(component.activationLink).toContain(`/login/activate/${'a'.repeat(32)}`);
  });

  it('edits and deletes an existing user', () => {
    const fixture = TestBed.createComponent(UsersComponent);
    fixture.componentRef.setInput('roles', [{ id: 'user', label: 'User' }]);
    fixture.detectChanges();
    http.expectOne('/api/users').flush({ data: [user] });
    const component = fixture.componentInstance;
    component.edit(user);
    component.form.displayName = 'Member';
    component.save();
    const update = http.expectOne('/api/users/user-id');
    expect(update.request.method).toBe('PUT');
    expect(update.request.body.displayName).toBe('Member');
    update.flush({});
    http.expectOne('/api/users').flush({ data: [user] });
    component.remove(user);
    http.expectOne('/api/users/user-id').flush(null);
    http.expectOne('/api/users').flush({ data: [] });
    expect(component.users).toEqual([]);
  });
});
