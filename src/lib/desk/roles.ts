import type { DeskKey } from "./types";

/** Who signs at each desk. The Direction (CEO, CFO) can sign anywhere and is the only one who lifts a rule or changes a time standard.
 *  Identity is a role label sent by the screen: server-side session identity arrives with the governance patch (see README). */
export const DESK_ROLE: Record<DeskKey, string> = {
  collections: "Collections specialist (human)",
  billing: "Billing assistant (human)",
  quotes: "Sales administrator (human)",
  service: "Customer service rep (human)",
  warranties: "Parts & warranty buyer (human)",
};
export const DIRECTION = ["Marion Kone (CEO)", "Lina Poirier (DAF)"] as const;
export const isDirection = (by?: string) => !!by && (DIRECTION as readonly string[]).includes(by);
export const canSign = (desk: DeskKey, by?: string) => !!by && (by === DESK_ROLE[desk] || isDirection(by));
