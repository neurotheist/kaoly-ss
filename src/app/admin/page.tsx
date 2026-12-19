import DeskApp from "@/components/desk/DeskApp";
import { DESKS, type DeskKey, type State } from "@/lib/desk/types";

export const metadata = { title: "Administration desk · Brévane" };
const STATES: State[] = ["ready", "todo", "blocked", "wait", "closed", "done"];

export default async function Admin({ searchParams }: { searchParams: Promise<{ desk?: string; state?: string }> }) {
  const sp = await searchParams;
  const desk = DESKS.includes(sp.desk as DeskKey) ? (sp.desk as DeskKey) : "collections";
  const state = STATES.includes(sp.state as State) ? (sp.state as State) : undefined;
  return <DeskApp key={`${desk}-${state}`} initialDesk={desk} initialState={state} />;
}
