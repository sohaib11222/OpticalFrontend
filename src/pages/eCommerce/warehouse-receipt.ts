export type ReceiptScanLine = {
  id: number;
  product_sku: string;
  ordered_quantity: number;
  received_quantity: number;
  product?: { sku?: string | null; barcode?: string | null; internal_barcode?: string | null; internal_code?: string | null } | null;
};

export function matchReceiptScan(input: string, lines: ReceiptScanLine[]) {
  const code = input.trim();
  if (!code || code.length > 100 || /[\x00-\x1f\x7f]/.test(code)) return { kind: "invalid" } as const;
  const identities = lines.filter(line => {
    const codes = [line.product?.barcode, line.product?.internal_barcode, line.product?.internal_code];
    const sku = [line.product?.sku, line.product_sku];
    return codes.includes(code) || sku.some(value => value?.toUpperCase() === code.toUpperCase());
  });
  if (identities.length === 0) return { kind: "unknown" } as const;
  if (identities.length > 1) return { kind: "ambiguous" } as const;
  const line = identities[0];
  if (line.ordered_quantity <= line.received_quantity) return { kind: "complete" } as const;
  return { kind: "matched", id: line.id } as const;
}

