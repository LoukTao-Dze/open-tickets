import { Location } from '@angular/common';
import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthProfile, AuthService } from '../../services/auth.service';

interface ProfileForm {
  firstName: string;
  lastName: string;
  displayName: string;
  imageUrl: string;
}

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [FormsModule],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.scss',
})
export class ProfileComponent implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly location = inject(Location);
  profile: AuthProfile | null = null;
  form: ProfileForm = this.emptyForm();
  loading = true;
  saving = false;
  loadError = '';
  saveError = '';
  saved = false;

  ngOnInit(): void {
    this.loadProfile();
  }

  goBack(): void {
    this.location.back();
  }

  loadProfile(): void {
    this.loading = true;
    this.loadError = '';
    this.auth.getProfile().subscribe({
      next: (profile) => {
        this.profile = profile;
        this.form = this.profileForm(profile);
        this.loading = false;
        this.changeDetector.markForCheck();
      },
      error: () => {
        this.loading = false;
        this.loadError = 'Could not load your profile. Try again.';
        this.changeDetector.markForCheck();
      },
    });
  }

  save(): void {
    if (this.saving || !this.profile) return;
    this.saving = true;
    this.saveError = '';
    this.saved = false;
    this.auth.updateProfile(this.form).subscribe({
      next: (profile) => {
        this.profile = profile;
        this.form = this.profileForm(profile);
        this.saving = false;
        this.saved = true;
        this.changeDetector.markForCheck();
      },
      error: () => {
        this.saving = false;
        this.saveError = 'Could not save your profile. Check the fields and try again.';
        this.changeDetector.markForCheck();
      },
    });
  }

  resetForm(): void {
    if (!this.profile || this.saving) return;
    this.form = this.profileForm(this.profile);
    this.saveError = '';
    this.saved = false;
  }

  private profileForm(profile: AuthProfile): ProfileForm {
    return {
      firstName: profile.first_name ?? '',
      lastName: profile.last_name ?? '',
      displayName: profile.display_name ?? '',
      imageUrl: profile.image_url ?? '',
    };
  }

  private emptyForm(): ProfileForm {
    return { firstName: '', lastName: '', displayName: '', imageUrl: '' };
  }
}
