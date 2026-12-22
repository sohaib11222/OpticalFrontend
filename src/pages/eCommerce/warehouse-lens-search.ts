import { readLensWorkspace } from "../../lib/contact-lens-workspace";
import type { OpticalRecord } from "../../../../contracts/optical";

export type LensMode = "ophthalmic_lenses" | "contact_lenses";
export type LensUse = "distance" | "intermediate" | "near" | "progressive" | "fitted" | "trial";
type Pair = readonly [string, string];
type Options = readonly (readonly [string, string, string])[];
export type LensFilterKey = "sphere" | "cylinder" | "axis" | "addition" | "refractive_index" | "base_curve" |
  "diameter" | "lenses_per_box" | "lens_type" | "coatings" | "geometry" | "replacement_frequency" |
  "addition_grade" | "code" | "model" | "brand" | "name";
export type LensFilters = Partial<Record<LensFilterKey, string>>;
export type LensField = { key: LensFilterKey; label: Pair; placeholder?: string; options?: Options };
export const lensOptionSets = {
  lens_type: [["single_vision", "Single vision", "Monofocale"], ["progressive", "Progressive", "Progressiva"], ["occupational", "Occupational", "Occupazionale"], ["bifocal", "Bifocal", "Bifocale"]],
  coatings: [["anti_reflective", "Anti-reflective", "Antiriflesso"], ["photochromic", "Photochromic", "Fotocromatico"], ["hard_coat", "Hard coat", "Indurente"]],
  geometry: [["spherical", "Spherical", "Sferica"], ["toric", "Toric", "Torica"], ["multifocal", "Multifocal", "Multifocale"]],
  replacement_frequency: [["daily", "Daily", "Giornaliera"], ["monthly", "Monthly", "Mensile"], ["fortnightly", "Fortnightly", "Quindicinale"], ["quarterly", "Quarterly", "Trimestrale"], ["annual", "Annual", "Annuale"], ["custom", "Custom", "Su misura"]],
  addition_grade: [["low", "Low", "Bassa"], ["medium", "Medium", "Media"], ["high", "High", "Alta"]],
} as const satisfies Record<string, Options>;
const power: LensField[] = [
  {key:"sphere",label:["Sphere / power","Sfera / diottrie"],placeholder:"-2.50"},
  {key:"cylinder",label:["Cylinder","Cilindro"],placeholder:"-0.75"},
  {key:"axis",label:["Axis (°)","Asse (°)"],placeholder:"180"},
];
export const lensFields: Record<LensMode, LensField[]> = {
  ophthalmic_lenses: [
    ...power,
    {key:"lens_type",label:["Lens type","Tipo lente"],options:lensOptionSets.lens_type},
    {key:"addition",label:["Addition","Addizione"],placeholder:"+2.00"},
    {key:"refractive_index",label:["Refractive index","Indice"],placeholder:"1.60"},
    {key:"coatings",label:["Treatment","Trattamento"],options:lensOptionSets.coatings},
    {key:"code",label:["Product code or barcode","Codice articolo o barcode"]},
  ],
  contact_lenses: [
    {key:"replacement_frequency", label:["Replacement frequency","Ricambio"], options:lensOptionSets.replacement_frequency},
    {key:"geometry",label:["Geometry","Geometria"],options:lensOptionSets.geometry},
    ...power,
    {key:"base_curve",label:["Base curve (BC)","Curva base (BC)"],placeholder:"8.70"},
    {key:"diameter",label:["Diameter (DIA)","Diametro (DIA)"],placeholder:"14.50"},
    {key:"addition_grade",label:["Multifocal addition grade","Addizione multifocale"],options:lensOptionSets.addition_grade},
    {key:"lenses_per_box",label:["Lenses per pack","Lenti per confezione"],placeholder:"30"},
    {key:"code",label:["Product code or barcode","Codice articolo o barcode"]},
  ],
};
const numeric = new Set<LensFilterKey>(["sphere","cylinder","axis","addition","refractive_index","base_curve","diameter","lenses_per_box"]);
export const isDecimalLensField = (key:LensFilterKey) => numeric.has(key);
export function formatWarehouseLensValue(key: LensFilterKey, value: string, it: boolean) {
  const item = lensFields.ophthalmic_lenses.concat(lensFields.contact_lenses).find(field => field.key === key);
  const choice = item?.options?.find(([id,en,italian]) => [id,en.toLowerCase(),italian.toLowerCase()].includes(value.toLowerCase()));
  return choice ? choice[it ? 2 : 1] : it && numeric.has(key) ? value.replace(".",",") : value;
}
export function prepareLensSearch(input: LensFilters) {
  const filters: LensFilters = {};
  const invalid: LensFilterKey[] = [];
  for (const [key, raw] of Object.entries(input) as [LensFilterKey, string | undefined][]) {
    let value = raw?.trim() ?? "";
    if (!value) continue;
    if (numeric.has(key)) {
      value = value.replace(/^[−–]/, "-").replace(",", ".");
      const number = Number(value);
      const valid = /^[+-]?\d{1,4}(?:\.\d{1,3})?$/.test(value)
        && (key !== "axis" || (Number.isInteger(number) && number >= 0 && number <= 180))
        && (key !== "lenses_per_box" || (Number.isInteger(number) && number >= 1 && number <= 9999))
        && (key !== "refractive_index" || (number >= 1 && number <= 3))
        && (!["diameter", "base_curve"].includes(key) || number > 0)
        && (!["sphere","cylinder","addition"].includes(key) || Math.abs(number) < 100);
      if (!valid) {
        invalid.push(key);
        continue;
      }
      value = String(number);
    }
    filters[key] = value;
  }
  return {filters, invalid};
}

export function lensFiltersFromRecord(record: OpticalRecord, mode: LensMode, use: LensUse, eye: "od" | "os"): LensFilters | null {
  if (record.status !== "finalized" || record.amendment?.status === "finalized" || !record.data) return null;
  const d = record.data;
  const take = (value: unknown) => typeof value === "number" || typeof value === "string" ? String(value).trim() || undefined : undefined;
  let filters: LensFilters;
  if (mode === "ophthalmic_lenses" && (record.kind === "prescription" || record.kind === "optometry")) {
    if (use !== "distance" && use !== "intermediate" && use !== "near" && use !== "progressive") return null;
    const prefix = use === "intermediate" || use === "near" ? use + "_" + eye : eye;
    filters = {sphere:take(d[prefix+"_sphere"]), cylinder:take(d[prefix+"_cylinder"]), axis:take(d[prefix+"_axis"])};
    if (use === "progressive") {
      if (record.kind !== "prescription" || d.prescription_type !== "progressive") return null;
      filters.addition = take(d[eye+"_add"]);
      if (!filters.addition) return null;
      filters.lens_type = "progressive";
    }
  } else if (mode === "contact_lenses" && record.kind === "contact_lens" && (use === "fitted" || use === "trial")) {
    const lens = readLensWorkspace(d)?.fields;
    const prefix = (use === "trial" ? "pro_" : "len_") + (eye === "od" ? "dx_" : "sx_");
    const lensType = take(lens?.[prefix+"tipo"] ?? (use === "fitted" ? d.lens_type : null));
    // A material/softness value is not an explicit geometry; don't turn “soft” into “spherical”.
    const geometry = lensType?.toLowerCase();
    const explicitGeometry = geometry && (["toric","torica","morbida torica","soft toric"].includes(geometry) ? "toric"
      : ["multifocal","multifocale"].includes(geometry) ? "multifocal"
      : ["spherical","sferica"].includes(geometry) ? "spherical" : undefined);
    filters = {
      sphere:take(lens?.[prefix+"s"] ?? (use === "fitted" ? d[eye+"_power"] : null)),
      cylinder:take(lens?.[prefix+"c"] ?? (use === "fitted" ? d[eye+"_cylinder"] : null)),
      axis:take(lens?.[prefix+"a"] ?? (use === "fitted" ? d[eye+"_axis"] : null)),
      base_curve:take(lens?.[prefix+"rb1"] ?? (use === "fitted" ? d[eye+"_base_curve"] : null)),
      diameter:take(lens?.[prefix+"diam"] ?? (use === "fitted" ? d[eye+"_diameter"] : null)),
      geometry:explicitGeometry || undefined,
      replacement_frequency:take(lens?.[prefix+"durata"] ?? (use === "fitted" ? d.replacement_frequency : null)),
      code:take(lens?.[prefix+"barcode"]),
    };
    if (!filters.code) {
      filters.name = take(lens?.[prefix+"prodotto"]);
      filters.model = filters.name || use === "trial" ? undefined : take(d.model);
      filters.brand = take(lens?.[prefix+"marca"] ?? (use === "fitted" ? d.brand : null));
    }
  } else return null;
  if (filters.sphere == null) return null;
  const cleaned = prepareLensSearch(Object.fromEntries(Object.entries(filters).filter((entry):entry is [string,string] => entry[1] != null)));
  return cleaned.invalid.length ? null : cleaned.filters;
}
