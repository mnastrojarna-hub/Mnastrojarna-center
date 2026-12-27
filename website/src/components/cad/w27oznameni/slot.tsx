"use client";
/** Místa společného zásobníku: krátká hláška, otázka a poznámka se do něj vkládají odkudkoli z aplikace. */
import { useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/cn";

export type SlotName = "toast" | "question" | "question2" | "note";
const places = new Map<SlotName, HTMLElement>();
const subs = new Set<() => void>();
export const slotRef: Record<SlotName, (el: HTMLElement | null) => void> = Object.fromEntries(
  (["toast", "question", "question2", "note"] as const).map((n) => [
    n,
    (el: HTMLElement | null) => {
      if (el) places.set(n, el);
      else places.delete(n);
      subs.forEach((f) => f());
    },
  ]),
) as Record<SlotName, (el: HTMLElement | null) => void>;

export function StackSlot({ name, children }: { name: SlotName; children: React.ReactNode }) {
  const el = useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => void subs.delete(f);
    },
    () => places.get(name) ?? null,
    () => null,
  );
  return el ? createPortal(children, el) : null;
}

/** krátká hláška – stejně vypadá i stojí ve 3D, ve výkresu a ve 2D */
export function Toast({ text, className }: { text: string | null; className?: string }) {
  if (!text) return null;
  return (
    <StackSlot name="toast">
      <div data-toast role="status" aria-live="polite" className={cn("cad-hlaska cad-zas-hlaska", className)}>
        {text}
      </div>
    </StackSlot>
  );
}
