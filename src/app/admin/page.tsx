import Link from "next/link";
import { logout } from "./actions";
import { RegCard, type Reg } from "./reg-card";
import { requireAdmin } from "@/lib/auth";
import { naira } from "@/lib/config";
import { sql } from "@/lib/db";

export const metadata = { title: "Admin · Wonderfest", robots: { index: false } };
export const dynamic = "force-dynamic";

const TABS = [
  ["pending", "Awaiting payment"],
  ["paid", "Paid"],
  ["all", "All"],
] as const;

const KINDS = [
  ["all", "Everyone"],
  ["kids", "Kids"],
  ["teens", "Teens"],
] as const;

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string; q?: string; kind?: string }> }) {
  await requireAdmin();
  const sp = await searchParams;
  const tab = TABS.some(([t]) => t === sp.tab) ? sp.tab! : "pending";
  const kind = KINDS.some(([k]) => k === sp.kind) ? sp.kind! : "all";
  const q = (sp.q ?? "").trim();
  const href = (t: string, k: string) => `/admin?tab=${t}&kind=${k}${q ? `&q=${encodeURIComponent(q)}` : ""}`;
  const like = `%${q}%`;
  const db = sql();

  const [stats] = (await db`
    select
      count(*)::int as total,
      count(*) filter (where status = 'paid')::int as paid,
      coalesce(sum(amount) filter (where status = 'paid'), 0)::int as revenue,
      (select count(*)::int from attendees a join registrations r on r.id = a.registration_id where r.status = 'paid' and (${kind} = 'all' or r.kind = ${kind})) as expected,
      (select count(*)::int from attendees a join registrations r on r.id = a.registration_id where r.checked_in_at is not null and (${kind} = 'all' or r.kind = ${kind})) as in_room
    from registrations where (${kind} = 'all' or kind = ${kind})`) as { total: number; paid: number; revenue: number; expected: number; in_room: number }[];

  const breakdown = (await db`
    select r.kind, r.status, count(distinct r.id)::int as regs, count(a.id)::int as people
    from registrations r left join attendees a on a.registration_id = r.id
    group by r.kind, r.status`) as { kind: string; status: string; regs: number; people: number }[];
  const sum = (f: (b: (typeof breakdown)[number]) => boolean) => breakdown.filter(f).reduce((n, b) => n + b.people, 0);
  const peopleBy = (k: string, t: string) => sum((b) => (k === "all" || b.kind === k) && (t === "all" || b.status === t));
  const noun = kind === "teens" ? "teens" : kind === "kids" ? "children" : "children & teens";

  const regs = (await db`
    select r.id, r.ref, r.kind, r.email, r.contact_name, r.contact_phone, r.guardian_name, r.guardian_phone,
           r.member_status, r.amount, r.status, r.code, r.paid_at, r.created_at, r.checked_in_at,
           coalesce(json_agg(json_build_object('name', a.name, 'age', a.age) order by a.name) filter (where a.id is not null), '[]') as people
    from registrations r left join attendees a on a.registration_id = r.id
    where (${tab} = 'all' or r.status = ${tab})
      and (${kind} = 'all' or r.kind = ${kind})
      and (${q} = '' or r.ref ilike ${like} or r.contact_name ilike ${like} or r.email ilike ${like}
           or r.contact_phone ilike ${like} or r.code ilike ${like}
           or exists (select 1 from attendees x where x.registration_id = r.id and x.name ilike ${like}))
    group by r.id
    order by r.created_at desc
    limit 200`) as Reg[];

  const pending = stats.total - stats.paid;

  return (
    <div className="min-h-dvh bg-snow">
      <header className="sticky top-0 z-30 bg-pine text-white">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4">
          <span className="font-display text-2xl leading-none">WONDER<span className="text-gold">FEST</span> <span className="text-white/50">Admin</span></span>
          <div className="flex items-center gap-1">
            <Link href="/admin/checkin" className="flex h-10 items-center bg-berry px-4 text-xs font-semibold uppercase tracking-[0.1em]">Check-in</Link>
            <form action={logout}><button className="h-10 px-3 text-xs text-white/60 hover:text-white">Sign out</button></form>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 pb-16 pt-5">
        <dl className="grid grid-cols-2 gap-px border-[1.5px] border-pine bg-pine sm:grid-cols-4">
          <Stat k="Awaiting" v={pending} accent />
          <Stat k="Paid" v={stats.paid} />
          <Stat k="Revenue" v={naira(stats.revenue)} />
          <Stat k="In the room" v={`${stats.in_room} / ${stats.expected}`} />
        </dl>

        <nav className="mt-5 flex gap-2" aria-label="Kids or teens">
          {KINDS.map(([k, label]) => (
            <Link
              key={k} href={href(tab, k)} aria-current={kind === k ? "page" : undefined}
              className={["flex h-11 flex-1 items-center justify-center gap-2 border-[1.5px] border-pine text-xs font-semibold uppercase tracking-[0.1em] sm:flex-none sm:px-6", kind === k ? "bg-pine text-white" : "bg-white text-pine hover:bg-pine/5"].join(" ")}
            >
              {label}<span className="font-display text-lg leading-none opacity-80">{peopleBy(k, tab)}</span>
            </Link>
          ))}
        </nav>

        <form className="mt-3 flex gap-2" role="search">
          <input type="hidden" name="tab" value={tab} />
          <input type="hidden" name="kind" value={kind} />
          <input
            name="q" defaultValue={q} placeholder="Search name, ref, phone, email, code" aria-label="Search"
            className="h-12 min-w-0 flex-1 rounded-none border-[1.5px] border-pine bg-white px-3.5 text-base outline-none focus:border-berry focus:ring-4 focus:ring-berry/15"
          />
          <button className="h-12 bg-pine px-5 text-xs font-semibold uppercase tracking-[0.1em] text-white">Search</button>
        </form>

        <nav className="mt-4 flex gap-1 overflow-x-auto border-b-[3px] border-pine" aria-label="Filter">
          {TABS.map(([t, label]) => (
            <Link
              key={t} href={href(t, kind)}
              className={["shrink-0 px-4 py-3 text-xs font-semibold uppercase tracking-[0.1em]", tab === t ? "bg-pine text-white" : "text-mute hover:text-pine"].join(" ")}
              aria-current={tab === t ? "page" : undefined}
            >
              {label} <span className="ml-1 opacity-60">{peopleBy(kind, t)}</span>
            </Link>
          ))}
        </nav>

        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-[0.1em]">
          <span className="text-mute">Export CSV</span>
          {([["paid", "Paid"], ["pending", "Unpaid"], ["all", "All"]] as const).map(([st, label]) => (
            <a key={st} href={`/admin/export?status=${st}&kind=${kind}`} download className="flex h-9 items-center border-[1.5px] border-pine px-3 text-pine hover:bg-pine hover:text-white">
              {label} · {noun === "children & teens" ? "everyone" : noun}
            </a>
          ))}
        </div>

        <p className="mt-3 text-sm text-mute">
          Showing {regs.length} registration{regs.length === 1 ? "" : "s"} · {regs.reduce((n, r) => n + r.people.length, 0)} {noun}
          {tab !== "all" ? ` · ${tab === "paid" ? "paid" : "awaiting payment"}` : ""}
        </p>

        <ul className="mt-4 space-y-3">
          {regs.map((r) => <RegCard key={r.id} r={r} />)}
        </ul>
        {regs.length === 0 && (
          <p className="mt-10 text-center text-mute">{q ? "No matches." : tab === "pending" ? "Nothing waiting. All caught up." : "Nothing here yet."}</p>
        )}
      </main>
    </div>
  );
}

function Stat({ k, v, accent }: { k: string; v: string | number; accent?: boolean }) {
  return (
    <div className={["p-4", accent ? "bg-berry text-white" : "bg-white"].join(" ")}>
      <dt className="text-[11px] uppercase tracking-[0.16em] opacity-65">{k}</dt>
      <dd className="mt-1 font-display text-4xl leading-none">{v}</dd>
    </div>
  );
}
