import { NextResponse } from "next/server";
import { issuedInvoicesSession } from "@/lib/data/issued-invoices";
import { isUuid } from "@/lib/jobs/mapping";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** PDF dobropisu (vlastní soubor v úložišti, ne doklad zakázky): GET /api/issued-invoices/file/<id dobropisu>. */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const s = await issuedInvoicesSession();
  if (!s) return NextResponse.json({ error: "Bez oprávnění." }, { status: 403 });
  const { id } = await params;
  if (!isUuid(id)) return NextResponse.json({ error: "Doklad nenalezen." }, { status: 404 });
  const { data } = await s.db.from("invoices").select("number, storage_path, credit_note_of").eq("id", id).maybeSingle();
  const row = data as { number: string | null; storage_path: string | null; credit_note_of: string | null } | null;
  if (!row?.credit_note_of || !row.storage_path) return NextResponse.json({ error: "Doklad nenalezen." }, { status: 404 });
  const { data: blob, error } = await s.db.storage.from("job-files").download(row.storage_path);
  if (error || !blob) return NextResponse.json({ error: "Soubor v úložišti nenalezen." }, { status: 404 });
  const name = `Dobropis-${String(row.number ?? "").replace(/[^\w.-]+/g, "_")}.pdf`;
  const download = new URL(req.url).searchParams.get("download") === "1";
  return new NextResponse(new Uint8Array(await blob.arrayBuffer()), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${download ? "attachment" : "inline"}; filename="${name}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
