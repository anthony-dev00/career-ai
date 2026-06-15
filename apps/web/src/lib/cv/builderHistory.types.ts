export interface BuilderHistoryRecord {
  id?: number;
  sessionId: string;
  createdAt: string;
  templateId: string;
  sectionCompletion: Record<string, number>;
  title?: string;
  updatedAt?: string;
}
