declare module "xlsx" {
  interface WorkBook {
    SheetNames: string[];
    Sheets: Record<string, WorkSheet>;
  }
  type WorkSheet = object;
  type SheetToJsonOpts = {
    /// header=1 returns the sheet as `unknown[][]` (array-of-arrays).
    /// Required for the bulk-invite parser which expects positional cells.
    header?: 1 | string[];
    defval?: unknown;
    blankrows?: boolean;
  };
  function read(data: unknown, opts?: { type?: string }): WorkBook;
  function write(
    workbook: WorkBook,
    opts: { type: "buffer" | "binary" | "base64" | "string"; bookType?: string },
  ): Buffer | string;
  const utils: {
    sheet_to_json<T = Record<string, unknown>>(
      ws: WorkSheet,
      opts?: SheetToJsonOpts,
    ): T[];
    aoa_to_sheet(data: unknown[][]): WorkSheet;
    book_new(): WorkBook;
    book_append_sheet(wb: WorkBook, ws: WorkSheet, name?: string): void;
  };
}
