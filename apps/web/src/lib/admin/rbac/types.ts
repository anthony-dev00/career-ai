import type { AdminRole } from "@thorneai/db";
import type { PERMISSIONS } from "./constants";

export type AdminPermission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export interface AdminRbacContext {
  adminId: string;
  role: AdminRole;
  assignedOrganizationIds: string[];
}
