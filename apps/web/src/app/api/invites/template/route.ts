/**
 * Reference template download for the bulk-invite UX.
 *
 * `GET /api/invites/template?role=STUDENT|TEACHER|ORG_ADMIN&format=csv|xlsx`
 *
 * Returns a 2-row file (header + sample) generated from the same column
 * spec the upload parser uses, so the reference file and the parser can
 * never drift. Authentication is required so we don't expose the column
 * list to anonymous traffic, but the *content* is the same for everyone
 * who is allowed to invite that role — there's nothing tenant-specific
 * in the template itself.
 */
import { NextResponse } from "next/server";
import { utils, write } from "xlsx";
import { z } from "zod";

import { getServerSession } from "@/lib/auth/server";
import { apiErrorResponse } from "@/lib/server/api-errors";
import {
  INVITE_TEMPLATES,
  buildReferenceTable,
  type InviteRole,
} from "@/lib/invites/template";

const querySchema = z.object({
  role: z.enum(["STUDENT", "TEACHER", "ORG_ADMIN"]),
  format: z.enum(["csv", "xlsx"]).default("csv"),
});

function csvSerialize(table: string[][]): string {
  // RFC 4180-ish: quote any cell containing comma, quote, CR, or LF;
  // double internal quotes. Keep it inline so we don't pull a CSV writer
  // dependency for two rows of static text.
  return table
    .map((row) =>
      row
        .map((cell) => {
          const needsQuote = /[",\r\n]/.test(cell);
          const escaped = cell.replace(/"/g, '""');
          return needsQuote ? `"${escaped}"` : escaped;
        })
        .join(","),
    )
    .join("\r\n") + "\r\n";
}

export async function GET(request: Request) {
  try {
    const session = await getServerSession("any");
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const url = new URL(request.url);
    const parsed = querySchema.safeParse({
      role: url.searchParams.get("role") ?? undefined,
      format: url.searchParams.get("format") ?? undefined,
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid query — role required (STUDENT|TEACHER|ORG_ADMIN), format optional (csv|xlsx)." },
        { status: 400 },
      );
    }

    const role: InviteRole = parsed.data.role;
    const template = INVITE_TEMPLATES[role];
    const table = buildReferenceTable(template);
    const baseFilename = `thorneai-invite-${role.toLowerCase()}`;

    if (parsed.data.format === "csv") {
      const body = csvSerialize(table);
      return new NextResponse(body, {
        status: 200,
        headers: {
          "Content-Type": "text/csv; charset=utf-8",
          "Content-Disposition": `attachment; filename="${baseFilename}.csv"`,
          "Cache-Control": "no-store",
        },
      });
    }

    const sheet = utils.aoa_to_sheet(table);
    const workbook = utils.book_new();
    utils.book_append_sheet(workbook, sheet, "Invites");
    const buffer = write(workbook, { type: "buffer", bookType: "xlsx" }) as Buffer;
    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "Content-Disposition": `attachment; filename="${baseFilename}.xlsx"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    return apiErrorResponse(error, {
      fallbackMessage: "Unable to build template.",
      logTag: "[invites/template][GET]",
    });
  }
}
