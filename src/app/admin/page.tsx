import Link from "next/link";
import DeskApp from "@/components/desk/DeskApp";
import { AdminHome } from "@/components/admin/AdminHome";
import { DESKS, type DeskKey, type State } from "@/lib/desk/types";

export const metadata = { title: "Back office · Brévane" };
const STATES: State[] = ["ready", "todo", "blocked", "wait", "closed", "done"];

export default async function Admin({ searchParams }: { searchParams: Promise<{ desk?: string; state?: string }> }) {
  const sp = await searchParams;
  // no desk asked for: the simple front door (one card per job); the full desks open on click
  if (!sp.desk) return <AdminHome />;
  const desk = DESKS.includes(sp.desk as DeskKey) ? (sp.desk as DeskKey) : "priority";
  const state = STATES.includes(sp.state as State) ? (sp.state as State) : undefined;
  return (
    <>
      <div className="mx-auto max-w-[1500px] px-4 pt-3 sm:px-6"><Link href="/admin" className="text-sm text-sky-700 hover:underline">← Back office overview</Link></div>
      <DeskApp key={`${desk}-${state}`} initialDesk={desk} initialState={state} />
    </>
  );
}
