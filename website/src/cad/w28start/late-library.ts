/** VE28-11: katalog normálií pro textové příkazy (agent-catalog.ts) – na webu se naplní spolu s rozborem příkazů (fill-agent.ts). */
import type * as M from "../library";

export let GROUPS: typeof M.GROUPS;
export let LIBRARY: typeof M.LIBRARY;
export let familyById: typeof M.familyById;
export let loadFavorites: typeof M.loadFavorites;
export let loadLibRecent: typeof M.loadLibRecent;
export let search: typeof M.search;
export let setFavorite: typeof M.setFavorite;

export function fill(m: typeof M): void {
  ({ GROUPS, LIBRARY, familyById, loadFavorites, loadLibRecent, search, setFavorite } = m);
}
