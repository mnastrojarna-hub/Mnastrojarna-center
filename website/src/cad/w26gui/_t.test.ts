import {it} from "vitest"; import { visibleExt } from "../ext/index";
it("x",()=>{console.log(visibleExt().map(d=>`${d.tab}|${d.group}|${d.ext}|${d.label}|${d.big?"B":""}`).join("\n"))});
