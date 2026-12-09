import { useState } from "react";
import { api } from "@/auth/session";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/**
 * Supports the common USB/Bluetooth keyboard-wedge health-card scanner. The
 * raw barcode exists only in component state and is sent once for parsing; it
 * is never persisted by the API.
 */
export function HealthCardScanner({ onScanned, disabled }: { onScanned: (fiscalCode: string) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  const [barcode, setBarcode] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const scan = async () => {
    setBusy(true);
    setMessage("");
    try {
      const result = await api.post<{ data: { fiscal_code: string } }>("/customers/identity/health-card", { barcode });
      onScanned(result.data.fiscal_code);
      setBarcode("");
      setOpen(false);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "The health card could not be read.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => setOpen(true)}>
        Scan health card
      </Button>
      <Dialog open={open} onOpenChange={(value) => !busy && setOpen(value)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Scan Italian health card</DialogTitle>
            <DialogDescription>Use a connected barcode scanner or paste the scanned value. Only a valid Codice Fiscale is returned; the raw barcode is not stored.</DialogDescription>
          </DialogHeader>
          <Label htmlFor="health-card-barcode">Scanner input</Label>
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
