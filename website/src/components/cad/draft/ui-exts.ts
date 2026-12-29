/** Seznam rozšíření GUI 2D výkresu (pořadí = pořadí skupin na pásu). Balíky upravují jen své soubory ui-*.tsx. */
import { annotUi } from "./ui-annot";
import { editUi } from "./ui-edit";
import { ioUi } from "./ui-io";
import { layoutUi } from "./ui-layout";
import { sourceUi } from "./ui-source";
import { homeUi } from "./w27vykres2d/home-ribbon";
import { moreUi } from "./w27vykres2d/more-ribbon";
import type { DraftUiExt } from "./ui-ext";

export const UI_EXTS: DraftUiExt[] = [moreUi, editUi, annotUi, layoutUi, ioUi, sourceUi, homeUi];
