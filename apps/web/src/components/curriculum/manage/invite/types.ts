export type BulkResultEntry = {
  email: string;
  status: "sent" | "already_exists" | "forbidden";
  message?: string;
};

export type BulkResultSummary = {
  results: BulkResultEntry[];
  summary: {
    sent: number;
    alreadyExists: number;
    forbidden: number;
    total: number;
  };
};
