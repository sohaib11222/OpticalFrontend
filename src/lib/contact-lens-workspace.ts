type Value = string | boolean;
export type LensFields = Record<string,Value>;
export type LensCheck = {data:string;commento:string;es:boolean;sostituzione:boolean};
export type LensControls = {dx:LensCheck[];sx:LensCheck[]};
export type LensWorkspace = {version:1;fields:LensFields;controls:LensControls};
type OpticalData = Record<string, string | number | boolean | null>;

const has = (o:object,k:string) => Object.prototype.hasOwnProperty.call(o,k);
const legacyKeys: Record<string,string> = {};
for (const [side,eye] of [["dx","od"], ["sx","os"]]) {
  for (const [key,old] of Object.entries({r1mm:"r1_mm",r2mm:"r2_mm",axr2:"r2_axis",pup:"pupil_diameter",palp:"eyelid_aperture",but:"but_seconds",schirmer:"schirmer_mm"})) {
    legacyKeys["pre_"+side+"_"+key] = eye+"_"+old;
  }
  for (const [key,old] of Object.entries({s:"power",c:"cylinder",a:"axis",rb1:"base_curve",diam:"diameter"})) {
    legacyKeys["len_"+side+"_"+key] = eye+"_"+old;
  }
}

export function readLensWorkspace(data:OpticalData):LensWorkspace|null {
  const raw = data.lens_workspace;
  let model:LensWorkspace = {version:1,fields:{},controls:{dx:[],sx:[]}};
  if (raw != null) {
    if (typeof raw !== "string") return null;
    try {
      const parsed = JSON.parse(raw);
      if (!parsed || parsed.version !== 1 || !parsed.fields || Array.isArray(parsed.fields)
        || !Array.isArray(parsed.controls?.dx) || !Array.isArray(parsed.controls?.sx)) return null;
      model = parsed as LensWorkspace;
    } catch { return null; }
  }
  const fields = {...model.fields};
  for (const [key,old] of Object.entries(legacyKeys)) {
    if (data[old] != null) fields[key] = String(data[old]);
    else if (raw != null) delete fields[key];
  }
  return {...model,fields};
}

export function serializeLensWorkspace(model:LensWorkspace, data:OpticalData):OpticalData {
  const output = {...data};
  const fields = Object.fromEntries(Object.entries(model.fields).filter(([name,value])=>value!=="" || /^serv_\d+_barcode$/.test(name)));
  for (const [key,old] of Object.entries(legacyKeys)) {
    if (has(model.fields,key)) {
      const value = model.fields[key];
      output[old] = value === "" ? null : Number(value);
      delete fields[key];
    }
  }
  output.lens_workspace = JSON.stringify({...model,fields});
  return output;
}

export function lensTransfer(fields:LensFields, from:string, to:string, keys:string[]) {
  return Object.fromEntries(keys.flatMap(key=>has(fields,from+"_"+key) ? [[to+"_"+key,fields[from+"_"+key]]] : [])) as LensFields;
}
