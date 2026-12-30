import { Routes } from '@angular/router';
import { authGuard } from './guards/auth.guard';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'login' },
  {
    path: 'login/activate/:token',
    loadComponent: () => import('./pages/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'login',
    loadComponent: () => import('./pages/login/login.component').then((m) => m.LoginComponent),
  },
  {
    path: 'profile',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/profile/profile.component').then((m) => m.ProfileComponent),
  },
  {
    path: 'kanban',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/kanban/kanban.component').then((m) => m.KanbanComponent),
  },
  {
    path: 'projects',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/projects/projects.component').then((m) => m.ProjectsComponent),
  },
  {
    path: 'projects/archived',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/projects/archived-projects/archived-projects.component').then(
        (m) => m.ArchivedProjectsComponent,
      ),
  },
  {
    path: 'progress',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/progress/progress.component').then((m) => m.ProgressComponent),
  },
  {
    path: 'scenes',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/scenes/scenes.component').then((m) => m.ScenesComponent),
  },
  {
    path: 'workspace',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/workspace/workspace.component').then((m) => m.WorkspaceComponent),
  },
  {
    path: 'files',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/page-placeholder/page-placeholder.component').then(
        (m) => m.PagePlaceholderComponent,
      ),
    data: { title: 'Files Storage' },
  },
  {
    path: 'roles',
    canActivate: [authGuard],
    loadComponent: () => import('./pages/roles/roles.component').then((m) => m.RolesComponent),
  },
  {
    path: 'settings',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/page-placeholder/page-placeholder.component').then(
        (m) => m.PagePlaceholderComponent,
      ),
    data: { title: 'Settings' },
  },
  {
    path: 'support',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/page-placeholder/page-placeholder.component').then(
        (m) => m.PagePlaceholderComponent,
      ),
    data: { title: 'Support' },
  },
  {
    path: 'docs',
    canActivate: [authGuard],
    canDeactivate: [(component: { canLeave: () => Promise<boolean> }) => component.canLeave()],
    loadComponent: () => import('./pages/docs/docs.component').then((m) => m.DocsComponent),
  },
  { path: '**', redirectTo: 'kanban' },
];
