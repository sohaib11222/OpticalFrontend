import { useRef, useState } from "react";
import { isFiscalCodeDecode, type FiscalCodeDecode } from "@/lib/fiscal-code";
import { api } from "@/auth/session";
import { useTranslation } from "@/i18n";
import { ApiError } from "../../../contracts/session";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * Supports the common USB/Bluetooth keyboard-wedge health-card scanner. The
 * raw barcode exists only in component state and is sent once for parsing; it
 * is never persisted by the API.
 */
export function HealthCardScanner({ onScanned, disabled, dateOfBirthHint }: { onScanned: (fiscalCode: string, decoded: FiscalCodeDecode) => void; disabled?: boolean; dateOfBirthHint?: string }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [barcode, setBarcode] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const inFlight = useRef(false);

  const scan = async () => {
    if (inFlight.current || disabled || !barcode.trim()) return;
    inFlight.current = true;
    setBusy(true);
    setMessage("");
    try {
      const result = await api.post<{ data: FiscalCodeDecode }>("/customers/identity/health-card", { barcode, ...(dateOfBirthHint ? { date_of_birth: dateOfBirthHint } : {}) });
      if (!isFiscalCodeDecode(result.data)) {
        setMessage(t("customers.fiscalDecoderUnavailable"));
        return;
      }
      onScanned(result.data.fiscal_code, result.data);
      setBarcode("");
      setOpen(false);
    } catch (error) {
      setMessage(error instanceof ApiError && error.status === 422 ? t("customers.healthCard.error") : error instanceof Error ? error.message : t("customers.healthCard.error"));
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  };

  return (
    <>
      <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => setOpen(true)}>
        {t("customers.healthCard.scan")}
      </Button>
      <Dialog open={open} onOpenChange={(value) => {
        if (inFlight.current) return;
        setOpen(value);
        if (!value) { setBarcode(""); setMessage(""); }
      }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("customers.healthCard.title")}</DialogTitle>
            <DialogDescription>{t("customers.healthCard.description")}</DialogDescription>
          </DialogHeader>
          <Label htmlFor="health-card-barcode">{t("customers.healthCard.input")}</Label>
          <Input
            id="health-card-barcode"
            autoFocus
            value={barcode}
            onChange={(event) => setBarcode(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && barcode.trim()) {
                event.preventDefault();
                void scan();
              }
            }}
            disabled={busy}
          />
          {message && <p role="alert" className="text-sm text-destructive">{message}</p>}
          <Button type="button" disabled={busy || !barcode.trim()} onClick={() => void scan()}>
            {busy ? "Reading…" : "Use scanned code"}
          </Button>
        </DialogContent>
      </Dialog>
    </>
  );
}
