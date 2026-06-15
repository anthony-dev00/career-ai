import type { AdminListItem } from "@/lib/admin/api/schemas";

export type { AdminListItem };

export interface AdminListClientProps {
  currentAdminId: string;
  canEdit: boolean;
}

export interface AdminInviteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export interface AdminRoleEditorProps {
  adminId: string;
  currentRole: AdminListItem["role"];
  disabled?: boolean;
}

export interface AdminOrgAssignmentEditorProps {
  adminId: string;
  assignedOrgCount: number;
}

export interface AdminDeactivateButtonProps {
  adminId: string;
  status: AdminListItem["status"];
  role: AdminListItem["role"];
  disabled?: boolean;
}

export interface AuditLogViewerProps {
  adminId?: string;
}
