import type { ProjectAccess } from '../modules/roles/dto/update-role-permissions.dto';

export interface StoredPermission {
  can_edit?: boolean;
  default_access: ProjectAccess;
  project_access: Record<string, ProjectAccess> | null;
}
