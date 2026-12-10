"use client";

import { useCallback, useEffect, useRef } from "react";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

type Img = { id: string; url: string };

const SWIPE_PX = 50;

/** Full-screen viewer: arrows, keyboard (← → Esc) and touch swipe move between images. */
export function ImageLightbox({ images, index, alt, onIndex, onClose }: {
  images: Img[]; index: number; alt: string; onIndex: (i: number) => void; onClose: () => void;
}) {
  const count = images.length;
  const touchX = useRef<number | null>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  const go = useCallback((delta: number) => onIndex((index + delta + count) % count), [index, count, onIndex]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      else if (e.key === "ArrowLeft" && count > 1) go(-1);
      else if (e.key === "ArrowRight" && count > 1) go(1);
    };
    window.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    closeRef.current?.focus();
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [go, onClose, count]);

  const img = images[index];
  if (!img) return null;
  const nav = "absolute top-1/2 -translate-y-1/2 grid size-11 place-items-center rounded-full bg-white/10 text-white backdrop-blur hover:bg-white/20 focus-visible:outline-2 focus-visible:outline-white";

  return (
    <div
      role="dialog" aria-modal="true" aria-label={`${alt} images`}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/90 select-none"
      onClick={onClose}
      onTouchStart={(e) => { touchX.current = e.touches[0]?.clientX ?? null; }}
      onTouchEnd={(e) => {
        const start = touchX.current;
        touchX.current = null;
        if (start === null || count < 2) return;
        const dx = (e.changedTouches[0]?.clientX ?? start) - start;
        if (Math.abs(dx) >= SWIPE_PX) go(dx < 0 ? 1 : -1); // swipe left → next
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={img.url} alt={`${alt} — image ${index + 1} of ${count}`} draggable={false}
        className="max-h-[90vh] max-w-[94vw] object-contain" onClick={(e) => e.stopPropagation()} />

      <button ref={closeRef} type="button" aria-label="Close" onClick={onClose} className={`${nav} !top-4 right-4 !translate-y-0`}>
        <X className="size-5" aria-hidden />
      </button>
      {count > 1 && (
        <>
          <button type="button" aria-label="Previous image" onClick={(e) => { e.stopPropagation(); go(-1); }} className={`${nav} left-3`}>
            <ChevronLeft className="size-6" aria-hidden />
          </button>
          <button type="button" aria-label="Next image" onClick={(e) => { e.stopPropagation(); go(1); }} className={`${nav} right-3`}>
            <ChevronRight className="size-6" aria-hidden />
          </button>
          <p className="absolute bottom-4 left-1/2 -translate-x-1/2 rounded-full bg-white/10 px-3 py-1 text-sm text-white" aria-live="polite">
            {index + 1} / {count}
          </p>
        </>
      )}
    </div>
  );
}
