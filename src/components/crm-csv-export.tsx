import { forwardRef, useId, type ComponentPropsWithoutRef } from "react";
import { FileDown } from "lucide-react";
import {
  Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import "./crm-csv-export.css";

export const CsvExportButton = forwardRef<HTMLButtonElement, ComponentPropsWithoutRef<"button">>(
  ({ children, className, type = "button", ...props }, ref) => (
    <button ref={ref} type={type} className={cn("crm-csv-export-button", className)} {...props}>
      <FileDown aria-hidden="true" />{children}
    </button>
  ),
);
CsvExportButton.displayName = "CsvExportButton";

type CsvDateRangeDialogProps = {
  title: string;
  description?: string;
  caption: string;
  cancelLabel: string;
  busyLabel: string;
  fromLabel: string;
  toLabel: string;
  from: string;
  to: string;
  onFrom: (value: string) => void;
  onTo: (value: string) => void;
  fromRequired?: boolean;
  toRequired?: boolean;
  busy: boolean;
  triggerDisabled?: boolean;
  submitDisabled?: boolean;
  error?: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: () => void;
};

export function CsvDateRangeDialog({
  title, description, caption, cancelLabel, busyLabel, fromLabel, toLabel,
  from, to, onFrom, onTo, fromRequired = true, toRequired = false,
  busy, triggerDisabled, submitDisabled, error, open, onOpenChange, onSubmit,
}: CsvDateRangeDialogProps) {
  const id = useId();
  return (
    <Dialog open={open} onOpenChange={(next) => { if (!busy) onOpenChange(next); }}>
      <DialogTrigger asChild>
        <CsvExportButton disabled={busy || triggerDisabled}>{caption}</CsvExportButton>
      </DialogTrigger>
      <DialogContent className="crm-csv-export-dialog sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription className={!description ? "sr-only" : undefined}>
            {description || title}
          </DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={(event) => { event.preventDefault(); if (!busy && !submitDisabled) onSubmit(); }}>
          <DialogBody>
          <div className="crm-csv-range-fields">
            <label htmlFor={id + "-from"}>
              <span>{fromLabel}</span>
              <input id={id + "-from"} type="date" value={from} required={fromRequired} disabled={busy}
                onChange={(event) => onFrom(event.target.value)} />
            </label>
            <label htmlFor={id + "-to"}>
              <span>{toLabel}</span>
              <input id={id + "-to"} type="date" value={to} required={toRequired} disabled={busy}
                onChange={(event) => onTo(event.target.value)} />
            </label>
          </div>
          {error && <p className="crm-csv-export-error" role="alert">{error}</p>}
          </DialogBody>
          <DialogFooter>
            <button type="button" className="crm-csv-export-button" disabled={busy} onClick={() => onOpenChange(false)}>
              {cancelLabel}
            </button>
            <CsvExportButton type="submit" className="crm-csv-export-primary" disabled={busy || submitDisabled}>
              {busy ? busyLabel : caption}
            </CsvExportButton>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
