import type { MenuKey } from '../modules/roles/dto/update-role-permissions.dto';

export interface RolePermissionRow {
  role: string;
  description: string | null;
  can_edit: boolean;
  default_access: string;
  project_access: Record<string, string> | null;
  menu_access: MenuKey[];
}
