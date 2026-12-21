import { useRef } from "react";
import { useTranslation } from "@/i18n";
import { Button } from "./button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "./dialog";

export function ActionConfirmation({ open, title, description, action, danger = false, busy, onClose, onConfirm }: {
  open: boolean; title: string; description: string; action: string; danger?: boolean; busy?: boolean;
  onClose: () => void; onConfirm: () => void;
}) {
  const { t } = useTranslation();
  const cancel = useRef<HTMLButtonElement>(null);
  return <Dialog open={open} onOpenChange={next => { if (!next && !busy) onClose(); }}>
    <DialogContent className="max-w-md" onOpenAutoFocus={event => { event.preventDefault(); cancel.current?.focus(); }}>
      <DialogHeader><DialogTitle>{title}</DialogTitle></DialogHeader>
      <DialogDescription className="crm-dialog__body">{description}</DialogDescription>
      <DialogFooter>
        <Button type="button" ref={cancel} variant="outline" disabled={busy} onClick={onClose}>{t("common.cancel")}</Button>
        <Button type="button" variant={danger ? "destructive" : "default"} disabled={busy} onClick={onConfirm}>{action}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}