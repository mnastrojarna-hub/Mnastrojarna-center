import * as React from "react";
import { cn } from "@/lib/utils";
import { parseInline, parseMarkdown } from "@/lib/ai/assistant/markdown";

/** Odpověď AI asistenta: tučné písmo, seznamy a hlavně tabulky (přehledy) místo holého textu. */
function Inline({ text }: { text: string }) {
  return (
    <>
      {parseInline(text).map((s, i) => s.bold ? <strong key={i} className="font-semibold">{s.text}</strong>
        : s.code ? <code key={i} className="rounded bg-black/5 px-1 py-0.5 text-[0.85em] dark:bg-white/10">{s.text}</code>
        : s.italic ? <em key={i}>{s.text}</em> : <React.Fragment key={i}>{s.text}</React.Fragment>)}
    </>
  );
}

export function AssistantMarkdown({ text }: { text: string }) {
  const blocks = React.useMemo(() => parseMarkdown(text), [text]);
  return (
    <div className="space-y-2.5" data-testid="assistant-answer">
      {blocks.map((b, i) => {
        if (b.type === "h") return <div key={i} className={cn("font-semibold", b.level <= 2 ? "text-base" : "text-sm")}><Inline text={b.text} /></div>;
        if (b.type === "p") return <p key={i} className="whitespace-pre-wrap"><Inline text={b.text} /></p>;
        if (b.type === "code") return <pre key={i} className="overflow-x-auto rounded-lg bg-black/5 p-2 text-xs dark:bg-white/10">{b.text}</pre>;
        if (b.type !== "table") {
          const L = b.type;
          return (
            <L key={i} className={cn("space-y-1 pl-5", b.type === "ul" ? "list-disc" : "list-decimal")}>
              {b.items.map((it, j) => <li key={j} className="whitespace-pre-wrap"><Inline text={it} /></li>)}
            </L>
          );
        }
        return (
          <div key={i} className="overflow-x-auto rounded-lg border bg-background/70">
            <table className="w-full border-collapse text-[13px]">
              <thead>
                <tr className="border-b bg-muted/50 text-left">
                  {b.head.map((h, j) => <th key={j} className={cn("whitespace-nowrap px-2.5 py-1.5 font-semibold", b.align[j] === "right" && "text-right")}><Inline text={h} /></th>)}
                </tr>
              </thead>
              <tbody>
                {b.rows.map((r, j) => (
                  <tr key={j} className="border-b last:border-0">
                    {b.head.map((_, k) => <td key={k} className={cn("px-2.5 py-1.5 align-top", b.align[k] === "right" && "whitespace-nowrap text-right tabular-nums")}><Inline text={r[k] ?? ""} /></td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      })}
    </div>
  );
}
