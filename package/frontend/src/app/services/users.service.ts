import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, map } from 'rxjs';
import type { User, UserPayload } from '../interface/users.interface';

const USERS_ENDPOINT = '/api/users';

export type { User, UserPayload } from '../interface/users.interface';

@Injectable({ providedIn: 'root' })
export class UsersService {
  private readonly http = inject(HttpClient);

  list(): Observable<User[]> {
    return this.http.get<{ data: User[] }>(USERS_ENDPOINT).pipe(map((response) => response.data));
  }

  create(payload: UserPayload): Observable<unknown> {
    return this.http.post(USERS_ENDPOINT, payload);
  }

  update(userId: string, payload: UserPayload): Observable<unknown> {
    return this.http.put(`${USERS_ENDPOINT}/${userId}`, payload);
  }

  remove(userId: string): Observable<unknown> {
    return this.http.delete(`${USERS_ENDPOINT}/${userId}`);
  }

  createActivationToken(userId: string): Observable<string> {
    return this.http
      .post<{ token: string }>(`${USERS_ENDPOINT}/${userId}/activation`, {})
      .pipe(map((response) => response.token));
  }
}
