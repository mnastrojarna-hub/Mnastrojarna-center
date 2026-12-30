"use client";
/** Tlačítko „Vzhled razítka…“ (vlna 28): editor se stáhne, až když ho někdo otevře. */
import dynamic from "next/dynamic";
import { useState, type ComponentProps } from "react";
import { tr } from "@/cad/i18n";
import { cn } from "@/lib/cn";
import { CadIcon } from "../cad-icons";

const Designer = dynamic(() => import("./title-designer"), { ssr: false });
type Props = Omit<ComponentProps<typeof Designer>, "onClose"> & { children?: React.ReactNode; className?: string; mark?: string };

export function OpenDesigner({ children, className, onApply, mark = "", ...rest }: Props) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" data-title-design={mark} onClick={() => setOpen(true)} className={cn("inline-flex min-h-[34px] items-center gap-2 rounded-md border border-ink-700/20 bg-white px-2.5 text-[12.5px] font-medium hover:border-brand hover:text-brand", className)}>
        {children ?? (
          <>
            <CadIcon name="edit" className="h-4 w-4" />
            {tr("Vzhled razítka…")}
          </>
        )}
      </button>
      {open && (
        <Designer
          {...rest}
          onApply={(d, t) => {
            setOpen(false);
            onApply(d, t);
          }}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
