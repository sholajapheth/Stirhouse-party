import { isAdmin } from "@/lib/auth";
import { sql } from "@/lib/db";

export const dynamic = "force-dynamic";

const cell = (v: unknown) => {
  let s = v == null ? "" : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // stop spreadsheet formula injection
  return `"${s.replace(/"/g, '""')}"`;
};

/** CSV of registrations, one row per child/teen. ?status=paid|pending|all & kind=kids|teens|all */
export async function GET(req: Request) {
  if (!(await isAdmin())) return new Response("Unauthorized", { status: 401 });
  const url = new URL(req.url);
  const p = url.searchParams.get("status");
  const k = url.searchParams.get("kind");
  const status = p === "paid" || p === "pending" ? p : "all";
  const kind = k === "kids" || k === "teens" ? k : "all";

  const rows = (await sql()`
    select r.ref, r.kind, r.status, r.code, r.contact_name, r.contact_phone, r.email, r.guardian_name, r.guardian_phone,
           r.member_status, r.amount, r.created_at, r.paid_at, r.checked_in_at, a.name as person, a.age
    from registrations r left join attendees a on a.registration_id = r.id
    where (${status} = 'all' or r.status = ${status}) and (${kind} = 'all' or r.kind = ${kind})
    order by r.created_at, r.ref, a.name`) as Record<string, unknown>[];

  const head = ["Ref", "Type", "Payment", "Code", "Contact name", "Phone", "Email", "Guardian", "Guardian phone", "Membership", "Amount (registration)", "Registered", "Paid at", "Checked in", "Child/Teen name", "Age"];
  const lines = [head.map(cell).join(",")];
  for (const r of rows) {
    lines.push([r.ref, r.kind, r.status === "paid" ? "Paid" : "Unpaid", r.code, r.contact_name, r.contact_phone, r.email, r.guardian_name, r.guardian_phone,
      r.member_status, r.amount, r.created_at, r.paid_at, r.checked_in_at, r.person, r.age].map(cell).join(","));
  }
  const name = `wonderfest-${status === "pending" ? "unpaid" : status}-${kind}-${new Date().toISOString().slice(0, 10)}.csv`;
  return new Response("﻿" + lines.join("\r\n"), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="${name}"`, "cache-control": "no-store" },
  });
}
