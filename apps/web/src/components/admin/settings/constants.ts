import type { AdminListItem } from "./types";

export const ROLE_BADGE_COLORS: Record<AdminListItem["role"], string> = {
  OWNER: "bg-purple-100 text-purple-800",
  ADMIN: "bg-blue-100 text-blue-800",
  CONTENT_MANAGER: "bg-green-100 text-green-800",
  ACCOUNT_MANAGER: "bg-orange-100 text-orange-800",
  SUPPORT: "bg-gray-100 text-gray-800",
};

export const ROLE_LABELS: Record<AdminListItem["role"], string> = {
  OWNER: "Owner",
  ADMIN: "Admin",
  CONTENT_MANAGER: "Content Manager",
  ACCOUNT_MANAGER: "Account Manager",
  SUPPORT: "Support",
};

export const STATUS_BADGE_COLORS: Record<AdminListItem["status"], string> = {
  ACTIVE: "bg-emerald-100 text-emerald-800",
  DEACTIVATED: "bg-red-100 text-red-800",
};

export const ADMIN_ROLES_INVITABLE: AdminListItem["role"][] = [
  "ADMIN",
  "CONTENT_MANAGER",
  "ACCOUNT_MANAGER",
  "SUPPORT",
];
