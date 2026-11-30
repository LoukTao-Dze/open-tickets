import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { finalize, Observable, of, shareReplay, tap } from 'rxjs';

export interface AuthSession {
  user: {
    user_id: string;
    username: string;
    auth_provider: 'token' | 'bypass' | 'password';
    role: string;
  };
  expires_at: string;
}

export interface AuthProfile {
  user_id: string;
  username: string;
  role: string;
  first_name: string | null;
  last_name: string | null;
  display_name: string | null;
  image_url: string | null;
}

export interface ProfileUpdate {
  firstName: string;
  lastName: string;
  displayName: string;
  imageUrl: string | null;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  // Same-origin path (proxied by the dev server / Vercel rewrite) keeps the session cookie first-party.
  private readonly baseUrl = '/api/auth';

  private sessionCache: AuthSession | null = null;
  private pendingSession: Observable<AuthSession> | null = null;
  readonly sessionVersion = signal(0);
  readonly profile = signal<AuthProfile | null>(null);

  // Expired or missing sessions must not grant UI permissions; this getter never requests data.
  get cachedSession(): AuthSession | null {
    return this.sessionCache && new Date(this.sessionCache.expires_at).getTime() > Date.now()
      ? this.sessionCache
      : null;
  }

  loginWithToken(token: string): Observable<AuthSession | { token: string }> {
    this.clearSession();
    return this.http.post<AuthSession | { token: string }>(
      `${this.baseUrl}/login/token`,
      { token },
      { withCredentials: true },
    );
  }

  usernameStatus(username: string): Observable<{ exists: boolean; needsActivation: boolean }> {
    return this.http.post<{ exists: boolean; needsActivation: boolean }>(
      `${this.baseUrl}/username/status`,
      { username },
    );
  }

  loginWithPassword(username: string, password: string): Observable<AuthSession> {
    this.clearSession();
    return this.http.post<AuthSession>(
      `${this.baseUrl}/login/password`,
      { username, password },
      { withCredentials: true },
    );
  }

  activate(token: string, password: string): Observable<void> {
    return this.http.post<void>(`${this.baseUrl}/activate`, { token, password });
  }

  // Cached until expires_at (a revoked session is only noticed after that or on logout); concurrent calls share one request.
  getSession(): Observable<AuthSession> {
    const session = this.cachedSession;
    if (session) {
      return of(session);
    }
    this.pendingSession ??= this.http
      .get<AuthSession>(`${this.baseUrl}/session`, { withCredentials: true })
      .pipe(
        tap((session) => {
          this.sessionCache = session;
          this.sessionVersion.update((version) => version + 1);
        }),
        finalize(() => (this.pendingSession = null)),
        shareReplay(1),
      );
    return this.pendingSession;
  }

  getProfile(): Observable<AuthProfile> {
    return this.http
      .get<AuthProfile>(`${this.baseUrl}/profile`, { withCredentials: true })
      .pipe(tap((profile) => this.profile.set(profile)));
  }

  updateProfile(update: ProfileUpdate): Observable<AuthProfile> {
    return this.http
      .put<AuthProfile>(`${this.baseUrl}/profile`, update, { withCredentials: true })
      .pipe(tap((profile) => this.profile.set(profile)));
  }

  logout(): Observable<void> {
    this.clearSession();
    return this.http.post<void>(`${this.baseUrl}/logout`, {}, { withCredentials: true });
  }

  private clearSession(): void {
    this.sessionCache = null;
    this.pendingSession = null;
    this.profile.set(null);
    this.sessionVersion.update((version) => version + 1);
  }
}
