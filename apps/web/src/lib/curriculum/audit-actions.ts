/**
 * Audit action constants for the curriculum module.
 *
 * This file is intentionally free of Prisma imports so it can be
 * safely imported by client components ("use client").
 */
export const CurriculumAuditAction = {
  MEMBER_INVITED: "curriculum.member_invited",
  MEMBER_REMOVED: "curriculum.member_removed",
  MEMBER_SUSPENDED: "curriculum.member_suspended",
  MEMBER_UNSUSPENDED: "curriculum.member_unsuspended",
  ROLE_CHANGED: "curriculum.role_changed",
  IDD_CHANGED: "curriculum.idd_changed",
  CLASS_CREATED: "curriculum.class_created",
  STUDENT_ENROLLED: "curriculum.student_enrolled",
  STUDENT_REMOVED: "curriculum.student_removed",
  CURRICULUM_ASSIGNED: "curriculum.curriculum_assigned",
  ORG_NAME_UPDATED: "curriculum.org_name_updated",
  ORG_TIMEZONE_UPDATED: "curriculum.org_timezone_updated",
  JOIN_CODE_GENERATED: "curriculum.join_code_generated",
  JOIN_CODE_DISABLED: "curriculum.join_code_disabled",
  STUDENT_SELF_ENROLLED: "curriculum.student_self_enrolled",
  TEMPLATE_SUBSCRIBED: "curriculum.template_subscribed",
  TEMPLATE_UNSUBSCRIBED: "curriculum.template_unsubscribed",
  VIDEO_REPLACED: "curriculum.video_replaced",
} as const;

export type CurriculumAuditActionType =
  (typeof CurriculumAuditAction)[keyof typeof CurriculumAuditAction];
