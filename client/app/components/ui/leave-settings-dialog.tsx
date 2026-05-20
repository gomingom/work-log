import { useEffect, useState } from "react";
import { Dialog as DialogPrimitive } from "radix-ui";

import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";

interface LeaveSettingsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  year: number;
  leaveDays: number;
  onSave: (leaveDays: number) => Promise<void>;
}

export function LeaveSettingsDialog({
  open,
  onOpenChange,
  year,
  leaveDays,
  onSave,
}: LeaveSettingsDialogProps) {
  const [draftDays, setDraftDays] = useState(String(leaveDays));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setDraftDays(String(leaveDays));
    setError(null);
    setSaving(false);
  }, [open, leaveDays]);

  const handleCancel = () => {
    onOpenChange(false);
  };

  const handleSave = async () => {
    const parsed = Number.parseInt(draftDays, 10);
    if (!Number.isInteger(parsed) || parsed < 0) {
      setError("0 이상의 정수를 입력해 주세요.");
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSave(parsed);
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "저장에 실패했습니다.");
    } finally {
      setSaving(false);
    }
  };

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
          className={cn(
            "fixed left-1/2 top-1/2 z-50 w-[min(calc(100vw-24px),400px)] -translate-x-1/2 -translate-y-1/2",
            "rounded-xl border bg-background p-4 shadow-lg outline-none",
            "data-[state=open]:animate-in data-[state=closed]:animate-out",
            "data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0",
            "data-[state=closed]:zoom-out-95 data-[state=open]:zoom-in-95 duration-200",
          )}
        >
          <DialogPrimitive.Title className="text-base font-semibold text-foreground">
            휴가 설정
          </DialogPrimitive.Title>
          <DialogPrimitive.Description className="mt-1 text-sm text-muted-foreground">
            {year}년 연차 및 휴가 관련 설정을 변경합니다.
          </DialogPrimitive.Description>

          <div className="mt-4 space-y-2">
            <label
              htmlFor="leave-days-input"
              className="text-sm font-medium text-foreground"
            >
              연차 일수
            </label>
            <input
              id="leave-days-input"
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              value={draftDays}
              onChange={(e) => {
                setDraftDays(e.target.value);
                setError(null);
              }}
              disabled={saving}
              className={cn(
                "flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-xs",
                "outline-none transition-[color,box-shadow]",
                "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
                "disabled:cursor-not-allowed disabled:opacity-50",
              )}
            />
            {error ? (
              <p className="text-sm text-destructive" role="alert">
                {error}
              </p>
            ) : null}
          </div>

          <div className="mt-6 flex justify-end gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={handleCancel}
              disabled={saving}
            >
              취소
            </Button>
            <Button
              type="button"
              onClick={() => void handleSave()}
              disabled={saving}
            >
              {saving ? "저장 중…" : "저장"}
            </Button>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
