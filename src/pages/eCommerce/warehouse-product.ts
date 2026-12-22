import type { Product } from "../../../../contracts/commerce";

type Label = readonly [string, string];
type Language = string;
const categories = {
  optical_frames: ["Optical frames", "Montature da vista"],
  sunglasses: ["Sunglasses", "Occhiali da sole"],
  ophthalmic_lenses: ["Ophthalmic lenses", "Lenti oftalmiche"],
  contact_lenses: ["Contact lenses", "Lenti a contatto"],
  contact_lens_solutions: ["Contact lens solutions", "Soluzioni per lenti a contatto"],
  accessories_spare_parts: ["Accessories and spare parts", "Accessori e ricambi"],
  other_products: ["Other products", "Altri prodotti"],
} as const satisfies Record<string, Label>;
export type WarehouseCategory = keyof typeof categories;
export const warehouseCategories = Object.keys(categories) as WarehouseCategory[];
export function warehouseCopy(language: Language, english: string, italian: string) {
  return language === "it" ? italian : english;
}
export function readWarehouseCategory(value: string | null | undefined) {
  return warehouseCategories.find((key) => key === value) ?? "";
}
export function warehouseCategoryLabel(category: WarehouseCategory, language: Language) {
  return categories[category][language === "it" ? 1 : 0];
}
export function warehouseProductUrl(path: string, category: WarehouseCategory | "") {
  return category ? path + "?warehouse_category=" + category : path;
}

const labels = {
  manufacturer: ["Manufacturer", "Produttore"], colour_code: ["Colour code", "Codice colore"],
  gender: ["Gender category", "Genere"], frame_size: ["Frame size (mm)", "Calibro (mm)"],
  bridge_size: ["Bridge size (mm)", "Ponte (mm)"], temple_length: ["Temple length (mm)", "Lunghezza asta (mm)"],
  frame_shape: ["Frame shape", "Forma montatura"], frame_type: ["Frame type", "Tipo di montatura"],
  mounting_type: ["Mounting type", "Tipo di montaggio"], lens_colour: ["Lens colour", "Colore lente"],
  polarisation: ["Polarisation", "Polarizzazione"], lens_type: ["Lens type", "Tipo di lente"],
  refractive_index: ["Refractive index", "Indice di rifrazione"], sphere: ["Sphere (D)", "Sfera (D)"],
  cylinder: ["Cylinder (D)", "Cilindro (D)"], axis: ["Axis (°)", "Asse (°)"],
  addition: ["Addition (D)", "Addizione (D)"], diameter: ["Diameter (mm)", "Diametro (mm)"],
  coatings: ["Coatings", "Trattamenti"], photochromic: ["Photochromic options", "Opzioni fotocromatiche"],
  base_curve: ["Base curve (mm)", "Curva base (mm)"], lenses_per_box: ["Lenses per box", "Lenti per confezione"],
  volume: ["Volume (mL)", "Volume (ml)"], pack_size: ["Pack size", "Formato confezione"],
  geometry: ["Geometry", "Geometria"], replacement_frequency: ["Replacement frequency", "Ricambio"],
  addition_grade: ["Multifocal addition grade", "Addizione multifocale"],
  subcategory: ["Subcategory", "Sottocategoria"], notes: ["Warehouse notes", "Note di magazzino"],
} as const satisfies Record<string, Label>;

export type WarehouseAttribute = keyof typeof labels;
const power = ["sphere", "cylinder", "axis", "addition", "diameter"] as const;
const frame = ["colour_code", "gender", "frame_size", "bridge_size", "temple_length", "frame_shape", "frame_type", "mounting_type"] as const;
const byCategory: Record<WarehouseCategory, readonly WarehouseAttribute[]> = {
  optical_frames: frame,
  sunglasses: [...frame, "lens_colour", "polarisation"],
  ophthalmic_lenses: ["lens_type", "refractive_index", ...power, "coatings", "photochromic"],
  contact_lenses: [...power, "base_curve", "lenses_per_box", "geometry", "replacement_frequency", "addition_grade"],
  contact_lens_solutions: ["volume", "pack_size"],
  accessories_spare_parts: ["subcategory", "pack_size"],
  other_products: [],
};

export function warehouseFields(category: WarehouseCategory | ""): readonly WarehouseAttribute[] {
  return category ? ["manufacturer", ...byCategory[category], "notes"] : [];
}
export function warehouseFieldLabel(key: WarehouseAttribute, language: Language) {
  return labels[key][language === "it" ? 1 : 0];
}

const decimalAttributes = new Set<WarehouseAttribute>([
  "frame_size", "bridge_size", "temple_length", "refractive_index", "sphere", "cylinder",
  "addition", "diameter", "base_curve", "volume",
]);

// Italian decimal commas are normalized only for numeric fields; free-text values remain intact.
export function warehouseDecimal(value: string) {
  return /^[+-]?\d+,\d+$/.test(value.trim()) ? value.trim().replace(",", ".") : value.trim();
}

export function prepareWarehouseAttributes(
  category: WarehouseCategory | "",
  attributes: Partial<Record<WarehouseAttribute, string>>,
): Partial<Record<WarehouseAttribute, string>> {
  return Object.fromEntries(warehouseFields(category).flatMap(key => {
    const text = attributes[key]?.trim();
    if (!text) return [];
    return [[key, decimalAttributes.has(key) ? warehouseDecimal(text) : text]];
  }));
}

export type WarehouseProduct = Product & {
  warehouse_category?: WarehouseCategory | null;
  warehouse_attributes?: Partial<Record<WarehouseAttribute, string>> | null;
  internal_code?: string | null;
  internal_barcode?: string | null;
  max_stock_threshold?: number | null;
  minimum_selling_price_minor?: number | null;
  sale_price_minor?: number | null;
  supplier_list_price_minor?: number | null;
  vat_rate?: string | number | null;
  markup_percent?: string | number | null;
  profit_margin_percent?: string | number | null;
  front_image_id?: number | null;
  side_image_id?: number | null;
};
