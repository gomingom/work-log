import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";
import type { DateStatus } from "./dateType";
import type { TimePickerAnchorRect } from "./IosWheelTimePickerDialog";

interface BulkStatusAction {
  key: DateStatus;
  label: string;
}

interface SelectionToolsPanelProps {
  selectedDateKeys: string[];
  selectionPanelTab: "time" | "status";
  onChangeTab: (tab: "time" | "status") => void;
  onClearSelection: () => void;
  bulkTimeEligibleCount: number;
  onOpenBulkTimePicker: (
    which: "start" | "end",
    anchorEl?: HTMLElement | null,
  ) => void;
  bulkStatusActions: BulkStatusAction[];
  getStatusActionCount: (status: DateStatus) => number;
  onApplyStatusBulk: (status: DateStatus) => void;
  anchorRect: TimePickerAnchorRect | null;
}

const VIEWPORT_GAP = 8;

export function SelectionToolsPanel({
  selectedDateKeys,
  selectionPanelTab,
  onChangeTab,
  onClearSelection,
  bulkTimeEligibleCount,
  onOpenBulkTimePicker,
  bulkStatusActions,
  getStatusActionCount,
  onApplyStatusBulk,
  anchorRect,
}: SelectionToolsPanelProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const [panelHeight, setPanelHeight] = useState(0);
  const [viewportHeight, setViewportHeight] = useState(() =>
    typeof window !== "undefined" ? window.innerHeight : 0,
  );

  useLayoutEffect(() => {
    const el = panelRef.current;
    if (!el) return;
    const update = () => setPanelHeight(el.offsetHeight);
    update();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [anchorRect, selectionPanelTab, selectedDateKeys.length]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const onResize = () => setViewportHeight(window.innerHeight);
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  if (selectedDateKeys.length === 0) return null;

  const computeAnchoredTop = (): number => {
    if (!anchorRect) return 0;
    let top = anchorRect.top;
    if (panelHeight > 0 && viewportHeight > 0) {
      if (top + panelHeight > viewportHeight - VIEWPORT_GAP) {
        top = viewportHeight - panelHeight - VIEWPORT_GAP;
      }
      if (top < VIEWPORT_GAP) top = VIEWPORT_GAP;
    }
    return top;
  };

  const panelStyle: CSSProperties | undefined = anchorRect
    ? {
        position: "fixed",
        top: computeAnchoredTop(),
        left: anchorRect.right + 10,
        width: "min(28rem, calc(100vw - 1.5rem))",
        maxHeight: `calc(100vh - ${VIEWPORT_GAP * 2}px)`,
        overflowY: "auto",
        zIndex: 40,
      }
    : undefined;

  return (
    <div
      ref={panelRef}
      className={cn(
        "rounded-lg border bg-card text-card-foreground shadow-sm",
        !anchorRect && "mt-8",
      )}
      style={panelStyle}
    >
      <div
        role="tablist"
        className="flex flex-wrap items-end justify-between gap-2 border-b bg-muted/40 px-1 pt-1"
        aria-label="선택된 날짜 도구"
      >
        <div className="flex gap-1">
          <button
            type="button"
            role="tab"
            aria-selected={selectionPanelTab === "time"}
            onClick={() => onChangeTab("time")}
            className={cn(
              "rounded-t-md px-4 py-2 text-sm font-medium transition-colors",
              selectionPanelTab === "time"
                ? "border border-b-0 border-transparent bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            시간 수정
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={selectionPanelTab === "status"}
            onClick={() => onChangeTab("status")}
            className={cn(
              "rounded-t-md px-4 py-2 text-sm font-medium transition-colors",
              selectionPanelTab === "status"
                ? "border border-b-0 border-transparent bg-background text-foreground shadow-sm"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            근무 형태
          </button>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="mb-0.5 shrink-0 text-muted-foreground hover:text-foreground"
          title="Escape 키로도 선택을 해제할 수 있습니다"
          onClick={onClearSelection}
        >
          선택 취소
        </Button>
      </div>

      {selectionPanelTab === "time" ? (
        <div role="tabpanel" className="space-y-4 p-4" aria-label="시간 수정">
          <p className="text-muted-foreground text-sm">
            선택 {selectedDateKeys.length}일 — 일괄 또는 날짜별로 출근·퇴근 시간을
            바꿀 수 있습니다.
          </p>
          <div className="flex flex-col gap-2 rounded-md border border-dashed bg-muted/25 p-3 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-sm font-medium">일괄 적용</span>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={bulkTimeEligibleCount === 0}
                className="bg-green-50 hover:bg-green-100 disabled:opacity-50 dark:bg-green-950/40"
                onClick={(e) => onOpenBulkTimePicker("start", e.currentTarget)}
              >
                출근 일괄
                {bulkTimeEligibleCount > 0 ? ` (${bulkTimeEligibleCount}일)` : ""}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={bulkTimeEligibleCount === 0}
                className="bg-fuchsia-50 hover:bg-fuchsia-100 disabled:opacity-50 dark:bg-fuchsia-950/40"
                onClick={(e) => onOpenBulkTimePicker("end", e.currentTarget)}
              >
                퇴근 일괄
                {bulkTimeEligibleCount > 0 ? ` (${bulkTimeEligibleCount}일)` : ""}
              </Button>
            </div>
          </div>
          {bulkTimeEligibleCount === 0 && selectedDateKeys.length > 0 ? (
            <p className="text-muted-foreground text-xs">
              일괄 시간은 주말이 아니고 연차·휴일로 표시되지 않은 선택 날에만
              적용됩니다.
            </p>
          ) : null}
        </div>
      ) : (
        <div
          role="tabpanel"
          className="space-y-4 p-4"
          aria-label="근무 형태 일괄"
        >
          <p className="text-muted-foreground text-sm">
            선택 {selectedDateKeys.length}일에 근무 형태를 한 번에 적용합니다.
            우클릭 메뉴와 같은 규칙으로, 적용할 수 없는 날(예: 주말에 연차)은
            건너뜁니다.
          </p>
          <div className="flex flex-wrap gap-2">
            {bulkStatusActions.map((a) => {
              const count = getStatusActionCount(a.key);
              return (
                <Button
                  key={a.key}
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={count === 0}
                  onClick={() => onApplyStatusBulk(a.key)}
                >
                  {a.label}
                  {count > 0 ? ` · ${count}일` : ""}
                </Button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
