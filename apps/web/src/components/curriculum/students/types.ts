export type SortField = "name" | "email" | "enrolledAt";
export type SortDir = "asc" | "desc";

export interface RemoveTarget {
  userId: string;
  name: string;
}
