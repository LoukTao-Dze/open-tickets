import { Location } from '@angular/common';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthProfile } from '../../services/auth.service';
import { ProfileComponent } from './profile.component';

const PROFILE: AuthProfile = {
  user_id: 'user-1',
  username: 'ticket-user',
  role: 'member',
  first_name: 'Ada',
  last_name: 'Lovelace',
  display_name: 'Ada',
  image_url: null,
};

describe('ProfileComponent', () => {
  let fixture: ComponentFixture<ProfileComponent>;
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProfileComponent],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    }).compileComponents();
    fixture = TestBed.createComponent(ProfileComponent);
    http = TestBed.inject(HttpTestingController);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('navigates back to the previous page', () => {
    http.expectOne('/api/auth/profile').flush(PROFILE);
    const back = vi.spyOn(TestBed.inject(Location), 'back').mockImplementation(() => undefined);
    fixture.nativeElement.querySelector('.back-button').click();
    expect(back).toHaveBeenCalled();
  });

  it('loads read-only account identity and saves editable personal details', async () => {
    const loadRequest = http.expectOne('/api/auth/profile');
    expect(loadRequest.request.method).toBe('GET');
    loadRequest.flush(PROFILE);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('ticket-user');
    expect(fixture.nativeElement.textContent).toContain('member');
    expect(fixture.nativeElement.querySelector('input[name="firstName"]').value).toBe('Ada');

    fixture.componentInstance.form = {
      firstName: 'Grace',
      lastName: '',
      displayName: 'Grace Hopper',
      imageUrl: 'https://images.example/avatar.png',
    };
    fixture.componentInstance.save();
    const saveRequest = http.expectOne('/api/auth/profile');
    expect(saveRequest.request.method).toBe('PUT');
    expect(saveRequest.request.body).toEqual({
      firstName: 'Grace',
      lastName: '',
      displayName: 'Grace Hopper',
      imageUrl: 'https://images.example/avatar.png',
    });
    saveRequest.flush({
      ...PROFILE,
      first_name: 'Grace',
      last_name: null,
      display_name: 'Grace Hopper',
    });
    fixture.detectChanges();
    expect(fixture.componentInstance.saved).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('Profile saved.');
    expect(fixture.nativeElement.textContent).not.toContain('Save user');
  });

});
