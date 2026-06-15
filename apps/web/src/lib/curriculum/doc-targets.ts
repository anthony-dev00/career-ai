/**
 * Stable synthetic target id for organization-scoped lesson docs.
 *
 * We don't have a dedicated org-lesson table yet, so ORG overlays are
 * keyed by organization + source master lesson. This lets the doc layer
 * resolve MASTER -> ORG -> CLASS without introducing another relational
 * model first.
 */
export function buildOrgLessonDocTargetId(
  organizationId: string,
  sourceLessonId: string,
): string {
  return `${organizationId}:${sourceLessonId}`;
}
