"use client";

import { useRef, type CSSProperties, type PointerEvent } from "react";

/** Where a dragged row would land: before or after the row under the pointer. */
export interface DropAt {
  element: HTMLElement;
  side: "before" | "after";
}

/** A drag in progress: how far the row moved, and where it would drop. */
export interface DragStep {
  dy: number;
  over: DropAt | null;
}

/** How far the pointer moves before a press on the handle becomes a drag, in px: a tap stays a tap (it focuses the handle). */
const START_AFTER = 4;

/**
 * The drop place for a pointer at `y`, among `rows` in order (the dragged row left out): before
 * the first row whose middle is below the pointer, else after the last row.
 */
export function dropAt(rows: HTMLElement[], y: number): DropAt | null {
  for (const element of rows) {
    const box = element.getBoundingClientRect();
    if (y < box.top + box.height / 2) return { element, side: "before" };
  }
  const last = rows.at(-1);
  return last ? { element: last, side: "after" } : null;
}

/** The index a row moves to, from its own index and the row it drops before or after. */
export function dropIndex(from: number, over: number, side: "before" | "after"): number {
  if (side === "before") return over > from ? over - 1 : over;
  return over < from ? over + 1 : over;
}

interface Options {
  /** The rows the drag can drop on, in order, without the dragged row. */
  rows: () => HTMLElement[];
  /** Each step of the drag; null when the drag ends. */
  onStep: (step: DragStep | null) => void;
  /** The drop. */
  onDrop: (at: DropAt) => void;
  onStart?: () => void;
  disabled?: boolean;
}

/** The style a lifted row takes while it moves with the pointer: white, raised, tilted a little (HSA-528). */
export const liftedStyle = (dy: number): CSSProperties => ({ transform: `translateY(${dy}px) rotate(-1deg)`, position: "relative", zIndex: 20 });

/**
 * A drag by a row's handle with pointer events (HSA-528), so a mouse, a pen and a finger all drag
 * the same way: an iPad does not start an HTML drag from a touch. The handle takes the pointer
 * until the drag ends; `touch-action: none` keeps a finger on the handle from scrolling the page.
 */
export function usePointerDrag({ rows, onStep, onDrop, onStart, disabled = false }: Options) {
  const press = useRef<{ id: number; y: number; started: boolean; over: DropAt | null } | null>(null);
  const end = (drop: boolean) => {
    const now = press.current;
    press.current = null;
    if (!now?.started) return;
    onStep(null);
    if (drop && now.over) onDrop(now.over);
  };
  return {
    style: { touchAction: "none" } as CSSProperties,
    onPointerDown: (event: PointerEvent<HTMLElement>) => {
      if (disabled || event.button !== 0) return;
      press.current = { id: event.pointerId, y: event.clientY, started: false, over: null };
      try {
        event.currentTarget.setPointerCapture?.(event.pointerId);
      } catch {
        // A dispatched event has no live pointer to take: the handle gets its events all the same.
      }
    },
    onPointerMove: (event: PointerEvent<HTMLElement>) => {
      const now = press.current;
      if (!now || now.id !== event.pointerId) return;
      const dy = event.clientY - now.y;
      if (!now.started) {
        if (Math.abs(dy) < START_AFTER) return;
        now.started = true;
        onStart?.();
      }
      event.preventDefault();
      now.over = dropAt(rows(), event.clientY);
      onStep({ dy, over: now.over });
    },
    onPointerUp: (event: PointerEvent<HTMLElement>) => {
      if (press.current?.id === event.pointerId) end(true);
    },
    onPointerCancel: () => end(false),
    // The handle lost the pointer before a pointerup (the system took it, or the handle left the
    // page): the drag ends as a cancelled one, so a row is never left lifted. After a pointerup the
    // press is already over, so this does nothing.
    onLostPointerCapture: () => end(false),
  };
}
