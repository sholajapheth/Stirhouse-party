import Link from "next/link";
import { CLOSED_MESSAGE } from "@/lib/config";

export function Closed() {
  return (
    <div className="relative border-[1.5px] border-berry bg-field p-6 text-center">
      <p className="font-display text-4xl">Registration closed</p>
      <p className="mt-3 text-[15px] leading-relaxed text-mute">{CLOSED_MESSAGE}</p>
      <Link href="/" className="mt-5 inline-flex h-12 items-center bg-berry px-6 text-sm font-semibold uppercase tracking-[0.1em] text-on-berry">Back to home</Link>
    </div>
  );
}
