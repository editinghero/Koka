import { useEffect, useRef } from "react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { AppearanceControls } from "@/components/AppearanceControls";

export function ThemePopup({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const openedAtRef = useRef(0);

  useEffect(() => {
    if (open) {
      openedAtRef.current = performance.now();
    }
  }, [open]);

  function guardImmediateDismiss(e: Event) {
    if (performance.now() - openedAtRef.current < 350) {
      e.preventDefault();
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        data-testid="theme-appearance-popup"
        onPointerDownOutside={guardImmediateDismiss}
        onInteractOutside={guardImmediateDismiss}
        className="max-h-[86vh] w-[calc(100vw-1.5rem)] max-w-2xl overflow-y-auto rounded-2xl p-5 sm:p-6"
      >
        <DialogHeader className="text-left">
          <DialogTitle className="font-display text-base font-semibold">
            Appearance
          </DialogTitle>
          <DialogDescription className="text-xs">
            Typography and palette presets.
          </DialogDescription>
        </DialogHeader>
        <div className="-mt-2">
          <AppearanceControls />
        </div>
      </DialogContent>
    </Dialog>
  );
}
