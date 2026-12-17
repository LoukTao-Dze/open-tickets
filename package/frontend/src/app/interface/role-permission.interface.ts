import type { MenuKey } from '../shared/menu-access';

export type ManagedRole = string;
export type ProjectAccess = 'none' | 'view' | 'edit';

export interface RolePermission {
  canEdit: boolean;
  // Projects missing from this map fall back to defaultAccess.
  projectAccess: Record<string, ProjectAccess>;
  defaultAccess: ProjectAccess;
  menuAccess: MenuKey[];
}

export type RolePermissionMap = Record<ManagedRole, RolePermission>;

export interface CustomRole {
  id: ManagedRole;
  label: string;
  description: string;
}

export interface NewRole {
  name: string;
  description: string;
  canEdit: boolean;
  defaultAccess: ProjectAccess;
}

export interface RolePermissionRecord extends RolePermission {
  role: ManagedRole;
  description: string | null;
  isSystem: boolean;
}

export interface RolePermissionsResponse {
  data: RolePermissionRecord[];
}

export interface CreatedRoleResponse {
  data: RolePermissionRecord;
}
