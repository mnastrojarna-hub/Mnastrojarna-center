/** Na webu stojí před agent.ts pro všechny, kdo ho opravdu stahují (scripts/rezy-startu.mjs): zároveň naplní late-agent.ts. */
import * as real from "../agent";
import * as library from "../library";
import { fill } from "./late-agent";
import { fill as fillLibrary } from "./late-library";

fill(real);
fillLibrary(library);
export * from "../agent";
