/** Class id from URLs under `/curriculum/classes/[classId]/…`. */
export function curriculumClassIdFromPathname(pathname: string): string | null {
  const m = pathname.match(/\/curriculum\/classes\/([^/]+)/);
  return m ? m[1] : null;
}
