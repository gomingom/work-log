import * as React from "react";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Dialog as DialogPrimitive } from "radix-ui";

import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";

const ITEM_H = 40;
const VISIBLE_ROWS = 5;
const WHEEL_H = ITEM_H * VISIBLE_ROWS;
const SPACER = (WHEEL_H - ITEM_H) / 2;

const HOURS = Array.from({ length: 24 }, (_, i) => i);
/** 분은 10분 단위만 선택 */
const MINUTE_SLOTS = [0, 10, 20, 30, 40, 50] as const;

function snapToTenMinute(m: number): number {
  return Math.min(50, Math.max(0, Math.round(m / 10) * 10));
}

function minuteSlotIndexFromMinute(m: number): number {
  const slot = snapToTenMinute(m);
  const i = MINUTE_SLOTS.indexOf(slot as (typeof MINUTE_SLOTS)[number]);
  return i >= 0 ? i : 0;
}

export type TimePickerAnchorRect = Pick<
  DOMRect,
  "top" | "left" | "right" | "bottom" | "width" | "height"
>;

/** 표시용 · 피커 초기값용으로 `HH:mm` 정규화 (셀에 보이는 값과 동일하게 맞춤) */
export function coerceToHHmm(
  raw: string | undefined,
  fallback: string,
): string {
  const fbMatch = /^(\d{1,2})\s*:\s*(\d{1,2})$/.exec(fallback.trim());
  const fbH = fbMatch ? Math.min(23, Math.max(0, parseInt(fbMatch[1], 10))) : 7;
  const fbM = snapToTenMinute(
    fbMatch ? Math.min(59, Math.max(0, parseInt(fbMatch[2], 10))) : 20,
  );
  const paddedFb = `${String(fbH).padStart(2, "0")}:${String(fbM).padStart(2, "0")}`;

  if (raw == null || raw.trim() === "") return paddedFb;
  const match = /^(\d{1,2})\s*:\s*(\d{1,2})$/.exec(raw.trim());
  if (!match) return paddedFb;
  const h = Math.min(23, Math.max(0, parseInt(match[1], 10)));
  const m = snapToTenMinute(Math.min(59, Math.max(0, parseInt(match[2], 10))));
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function parseHHmm(s: string): { h: number; m: number } {
  const match = /^(\d{1,2})\s*:\s*(\d{1,2})$/.exec(s.trim());
  if (!match) return { h: 7, m: 20 };
  const h = Math.min(23, Math.max(0, parseInt(match[1], 10)));
  const m = snapToTenMinute(Math.min(59, Math.max(0, parseInt(match[2], 10))));
  return { h, m };
}

function pad2(n: number) {
  return String(n).padStart(2, "0");
}

function computeAnchoredPosition(
  anchor: TimePickerAnchorRect,
  panelWidth: number,
  panelHeight: number,
): { top: number; left: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const gap = 8;

  let left = anchor.right + gap;
  let top = anchor.top + anchor.height / 2 - panelHeight / 2;

  if (left + panelWidth > vw - gap) {
    left = anchor.left - panelWidth - gap;
  }
  if (left < gap) left = gap;

  if (top + panelHeight > vh - gap) top = vh - panelHeight - gap;
  if (top < gap) top = gap;

  return { left, top };
}

function WheelColumn({
  values,
  scrollRef,
  onPickIndex,
}: {
  values: number[];
  scrollRef: React.RefObject<HTMLDivElement | null>;
  onPickIndex?: (index: number) => void;
}) {
  const clickable = Boolean(onPickIndex);

  return (
    <div
      ref={scrollRef}
      className={cn(
        "h-full flex-1 overflow-y-auto overscroll-contain snap-y snap-mandatory",
        "[scrollbar-width:none] [-ms-overflow-style:none] [&::-webkit-scrollbar]:hidden",
      )}
    >
      <div style={{ height: SPACER }} aria-hidden />
      {values.map((v, i) => (
        <div
          key={v}
          role={clickable ? "button" : undefined}
          tabIndex={clickable ? 0 : undefined}
          className={cn(
            "flex h-10 shrink-0 snap-center items-center justify-center text-xl font-medium tabular-nums tracking-tight text-foreground",
            clickable &&
              "cursor-pointer select-none rounded-md outline-none hover:bg-muted/50 focus-visible:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring",
          )}
          onClick={
            onPickIndex
              ? (e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onPickIndex(i);
                }
              : undefined
          }
          onKeyDown={
            onPickIndex
              ? (e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    onPickIndex(i);
                  }
                }
              : undefined
          }
        >
          {pad2(v)}
        </div>
      ))}
      <div style={{ height: SPACER }} aria-hidden />
    </div>
  );
}

export function IosWheelTimePickerDialog({
  open,
  onOpenChange,
  title,
  initialHHmm,
  anchorRect,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  initialHHmm: string;
  anchorRect?: TimePickerAnchorRect | null;
  onConfirm: (hhmm: string) => void;
}) {
  const contentRef = useRef<HTMLDivElement>(null);
  const hourRef = useRef<HTMLDivElement>(null);
  const minRef = useRef<HTMLDivElement>(null);
  const suppressSnapRef = useRef(false);
  const [anchoredPos, setAnchoredPos] = useState<{
    left: number;
    top: number;
  } | null>(null);

  const layoutAnchored = useCallback(() => {
    if (!anchorRect || !contentRef.current) return;
    const el = contentRef.current;
    const { width, height } = el.getBoundingClientRect();
    setAnchoredPos(computeAnchoredPosition(anchorRect, width, height));
  }, [anchorRect]);

  useLayoutEffect(() => {
    if (!open || !anchorRect) {
      setAnchoredPos(null);
      return;
    }
    setAnchoredPos(computeAnchoredPosition(anchorRect, 288, 320));
    requestAnimationFrame(() => {
      layoutAnchored();
    });
  }, [open, anchorRect, layoutAnchored]);

  useEffect(() => {
    if (!open || !anchorRect) return;
    const onResize = () => layoutAnchored();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, [open, anchorRect, layoutAnchored]);

  /** 달력 등 바깥 스크롤 시 앵커가 어긋나므로 피커만 닫음 (휠 내부 스크롤은 제외) */
  useEffect(() => {
    if (!open || !anchorRect) return;
    const onScrollCapture = (e: Event) => {
      const node = e.target;
      if (!(node instanceof Node) || !contentRef.current) return;
      if (contentRef.current.contains(node)) return;
      onOpenChange(false);
    };
    document.addEventListener("scroll", onScrollCapture, true);
    return () => document.removeEventListener("scroll", onScrollCapture, true);
  }, [open, anchorRect, onOpenChange]);

  /** `applyScroll` / 클릭 스크롤과 동일: `scrollTop === index * ITEM_H`가 선택 행 중앙과 맞음 */
  const snapHour = useCallback(() => {
    const el = hourRef.current;
    if (!el) return;
    const idx = Math.min(
      23,
      Math.max(0, Math.round(el.scrollTop / ITEM_H)),
    );
    const target = idx * ITEM_H;
    if (Math.abs(el.scrollTop - target) > 0.5) {
      el.scrollTo({ top: target, behavior: "smooth" });
    }
  }, []);

  const snapMinute = useCallback(() => {
    const el = minRef.current;
    if (!el) return;
    const maxIdx = MINUTE_SLOTS.length - 1;
    const idx = Math.min(
      maxIdx,
      Math.max(0, Math.round(el.scrollTop / ITEM_H)),
    );
    const target = idx * ITEM_H;
    if (Math.abs(el.scrollTop - target) > 0.5) {
      el.scrollTo({ top: target, behavior: "smooth" });
    }
  }, []);

  const scrollHourToIndex = useCallback((index: number) => {
    const el = hourRef.current;
    if (!el) return;
    const i = Math.min(23, Math.max(0, index));
    el.scrollTo({ top: i * ITEM_H, behavior: "smooth" });
  }, []);

  const scrollMinuteToIndex = useCallback((index: number) => {
    const el = minRef.current;
    if (!el) return;
    const maxIdx = MINUTE_SLOTS.length - 1;
    const i = Math.min(maxIdx, Math.max(0, index));
    el.scrollTo({ top: i * ITEM_H, behavior: "smooth" });
  }, []);

  /** Portal/Presence 때문에 열린 직후 한두 프레임은 휠 ref가 비어 있을 수 있음 */
  useLayoutEffect(() => {
    if (!open) return;
    suppressSnapRef.current = true;
    const { h, m } = parseHHmm(initialHHmm);
    const minuteIdx = minuteSlotIndexFromMinute(m);
    let cancelled = false;
    let attempts = 0;
    const maxAttempts = 48;

    const applyScroll = (hel: HTMLDivElement, mel: HTMLDivElement) => {
      hel.scrollTop = h * ITEM_H;
      mel.scrollTop = minuteIdx * ITEM_H;
      window.setTimeout(() => {
        if (!cancelled) suppressSnapRef.current = false;
      }, 220);
    };

    const tick = () => {
      if (cancelled) return;
      const hel = hourRef.current;
      const mel = minRef.current;
      if (hel && mel) {
        applyScroll(hel, mel);
        return;
      }
      attempts += 1;
      if (attempts < maxAttempts) {
        requestAnimationFrame(tick);
      } else {
        suppressSnapRef.current = false;
      }
    };

    requestAnimationFrame(tick);
    return () => {
      cancelled = true;
    };
  }, [open, initialHHmm]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    let attachedHel: HTMLDivElement | null = null;
    let attachedMel: HTMLDivElement | null = null;
    let timeout: ReturnType<typeof setTimeout>;

    const scheduleSnap = () => {
      if (suppressSnapRef.current) return;
      clearTimeout(timeout);
      timeout = setTimeout(() => {
        snapHour();
        snapMinute();
      }, 140);
    };

    const tryAttach = () => {
      if (cancelled) return;
      const hel = hourRef.current;
      const mel = minRef.current;
      if (!hel || !mel) {
        requestAnimationFrame(tryAttach);
        return;
      }
      attachedHel = hel;
      attachedMel = mel;
      hel.addEventListener("scroll", scheduleSnap, { passive: true });
      mel.addEventListener("scroll", scheduleSnap, { passive: true });
    };

    requestAnimationFrame(tryAttach);

    return () => {
      cancelled = true;
      clearTimeout(timeout);
      if (attachedHel && attachedMel) {
        attachedHel.removeEventListener("scroll", scheduleSnap);
        attachedMel.removeEventListener("scroll", scheduleSnap);
      }
    };
  }, [open, snapHour, snapMinute]);

  const handleConfirm = () => {
    const hel = hourRef.current;
    const mel = minRef.current;
    const hh = hel
      ? Math.min(23, Math.max(0, Math.round(hel.scrollTop / ITEM_H)))
      : parseHHmm(initialHHmm).h;
    const maxMinIdx = MINUTE_SLOTS.length - 1;
    const minIdx = mel
      ? Math.min(maxMinIdx, Math.max(0, Math.round(mel.scrollTop / ITEM_H)))
      : minuteSlotIndexFromMinute(parseHHmm(initialHHmm).m);
    const mm = MINUTE_SLOTS[minIdx];
    onConfirm(`${pad2(hh)}:${pad2(mm)}`);
    onOpenChange(false);
  };

  const hasAnchor = Boolean(anchorRect);
  const anchoredFallback =
    anchorRect && computeAnchoredPosition(anchorRect, 288, 320);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay
          className={cn(
            "fixed inset-0 z-50 bg-black/40",
            "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
          )}
        />
        <DialogPrimitive.Content
          ref={contentRef}
          className={cn(
            "fixed z-50 grid max-h-[min(90vh,420px)] gap-0 overflow-hidden border bg-popover text-popover-foreground shadow-lg outline-none",
            "rounded-xl",
            hasAnchor
              ? "w-[min(calc(100vw-16px),288px)]"
              : "w-[min(calc(100vw-24px),320px)]",
            "data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0 data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 duration-200",
          )}
          style={
            hasAnchor && anchoredFallback
              ? {
                  left: anchoredPos?.left ?? anchoredFallback.left,
                  top: anchoredPos?.top ?? anchoredFallback.top,
                  transform: "none",
                }
              : { left: "50%", top: "50%", transform: "translate(-50%, -50%)" }
          }
          onOpenAutoFocus={(e) => e.preventDefault()}
          onCloseAutoFocus={(e) => e.preventDefault()}
        >
          <DialogPrimitive.Title className="sr-only">
            {title}
          </DialogPrimitive.Title>
          <DialogPrimitive.Description className="sr-only">
            시와 10분 단위 분을 스크롤하거나 항목을 클릭하여 선택한 뒤 확인을 누르세요.
          </DialogPrimitive.Description>

          <div className="flex items-center justify-between border-b px-3 py-2">
            <Button
              type="button"
              variant="ghost"
              className="text-muted-foreground"
              onClick={() => onOpenChange(false)}
            >
              취소
            </Button>
            <span className="text-sm font-semibold">{title}</span>
            <Button
              type="button"
              variant="ghost"
              className="font-semibold"
              onClick={handleConfirm}
            >
              확인
            </Button>
          </div>

          <div className="px-6 pb-6 pt-4">
            <div className="relative" style={{ height: WHEEL_H }}>
              <div
                className="pointer-events-none absolute inset-x-0 top-1/2 z-10 h-10 -translate-y-1/2 border-y border-border bg-muted/25"
                aria-hidden
              />
              <div
                className="pointer-events-none absolute inset-x-0 top-0 z-9 h-16 bg-linear-to-b from-popover to-transparent"
                aria-hidden
              />
              <div
                className="pointer-events-none absolute inset-x-0 bottom-0 z-9 h-16 bg-linear-to-t from-popover to-transparent"
                aria-hidden
              />

              <div className="relative z-0 flex h-full items-stretch justify-center gap-0">
                <WheelColumn
                  values={HOURS}
                  scrollRef={hourRef}
                  onPickIndex={scrollHourToIndex}
                />
                <div className="flex w-8 shrink-0 items-center justify-center text-2xl font-light leading-none text-muted-foreground">
                  :
                </div>
                <WheelColumn
                  values={[...MINUTE_SLOTS]}
                  scrollRef={minRef}
                  onPickIndex={scrollMinuteToIndex}
                />
              </div>
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
