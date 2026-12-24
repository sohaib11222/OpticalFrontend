// Frontend guidance only. The server validates and scans the actual bytes.
export function validInitialProductPhoto(file: {name: string; type: string; size: number}) {
  return /\.(jpe?g|png|webp)$/i.test(file.name)
    && (!file.type || ["image/jpeg", "image/png", "image/webp"].includes(file.type))
    && file.size > 0 && file.size <= 10 * 1024 * 1024;
}

export type CompleteProductSection = "general" | "attributes" | "pricing";

export function completeProductErrorSection(keys: string[]): CompleteProductSection | undefined {
  const parsed = keys.map(key => key.replace(/^details\./, ""));
  const general = ["name","sku","barcode","brand","product_line","model","color","material","optical_attributes","warranty_months","tags","supplier_id","description","category_id","warehouse_category"];
  if (parsed.some(key => general.includes(key))) return "general";
  if (parsed.some(key => key.startsWith("warehouse_attributes"))) return "attributes";
  if (parsed.some(key => ["price","cost","low_stock_threshold","max_stock_threshold","minimum_selling_price","sale_price","vat_rate"].includes(key))) return "pricing";
}
