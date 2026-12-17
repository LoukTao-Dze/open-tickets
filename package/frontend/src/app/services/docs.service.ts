import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../environments/environment';
import type { GuideResponse, UserGuide } from '../interface/docs.interface';

export type { GuideResponse, UserGuide } from '../interface/docs.interface';

@Injectable({ providedIn: 'root' })
export class DocsService {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiBaseUrl}/api/docs`;

  load() {
    return this.http.get<GuideResponse>(this.url, { withCredentials: true });
  }

  save(guide: UserGuide) {
    return this.http.put<GuideResponse>(this.url, guide, { withCredentials: true });
  }
}
