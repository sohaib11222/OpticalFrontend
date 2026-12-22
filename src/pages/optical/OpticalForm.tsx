import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { createDraftSaveGate, type RegisterDraftSave } from "@/lib/customer-draft-save";
import ContactLensWorkbench from "./ContactLensWorkbench";
import { readLensWorkspace, serializeLensWorkspace } from "@/lib/contact-lens-workspace";
import OpticalRecordPicker from "@/components/optical-record-picker";
import { Controller, useForm, useWatch } from "react-hook-form";
import { api } from "@/auth/session";
import { useApiResource } from "@/hooks/use-api-resource";
import { useTranslation } from "@/i18n";
import { ApiError } from "../../../../contracts/session";
import type { Page } from "../../../../contracts/customers";
import type {
  OpticalDefinition,
  OpticalField,
  OpticalRecord,
} from "../../../../contracts/optical";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { addRecallDays, decimalAcuity, sphereFromAddition } from "@/lib/clinical-entry";
import { formatClinicalTenths, optometryAdditionPrefill, recallIntervalDays } from "@/lib/optometry-entry";
import { OpticalAxisGoniometer } from "@/components/optical-axis-goniometer";
import { calculateAddition, copyEyeData, keratometryRadiusFromDiopters, transposeCylinder, vertexConvertedPower } from "@/lib/optical-calculations";
type Path = `data.${string}`;
interface Values {
  recorded_on: string;
  practitioner: string;
  prescription_id: string;
  source_record_id: number | null;
  data: Record<string, string | number | boolean | null>;
}
const selectStyle =
  "flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm";
export default function OpticalForm({
  customerId,
  definition,
  record,
  customerName,
  onClose,
  onSaved,
  inline = false,
  readOnly = false,
  lensTab = 0,
  onLensTab,
  lensCommands,
  onLensDocuments,
  registerSaveAndLeave,
}: {
  customerId: number;
  definition: OpticalDefinition;
  record?: OpticalRecord;
  customerName?: string;
  onClose: () => void;
  onSaved: (record: OpticalRecord) => void;
  inline?: boolean;
  readOnly?: boolean;
  lensTab?: number;
  onLensTab?: (tab: number) => void;
  lensCommands?: ReactNode;
  onLensDocuments?: () => void;
  registerSaveAndLeave?: RegisterDraftSave;
}) {
  const [key] = useState(() => crypto.randomUUID());
  const isLensWorkbench = inline && definition.kind === "contact_lens";
  const [lensModel, setLensModel] = useState(() => isLensWorkbench ? readLensWorkspace(record?.data ?? {}) : null);
  const { t, translateError, formatDate } = useTranslation();
  const [message, setMessage] = useState("");
  const [activeUsage, setActiveUsage] = useState<"distance" | "intermediate" | "near">("distance");
  const [rxPage, setRxPage] = useState(1);
  const [keratometryDiopters, setKeratometryDiopters] = useState("");
  const links =
    definition.kind === "glasses" || definition.kind === "contact_lens";
  const kindLabel = () => {
    const key = "optical.kind." + definition.kind;
    const translated = t(key);
    return translated === key ? definition.label : translated;
  };
  const fieldLabel = (name: string, field: OpticalField) => {
    const key = "optical.field." + name;
    const translated = t(key);
    return translated === key ? field.label : translated;
  };
  const unitLabel = (unit?: string) => {
    if (!unit) return "";
    const key = "optical.unit." + unit;
    const translated = t(key);
    return translated === key ? unit : translated;
  };
  const optionLabel = (value: string) => {
    const key = "optical.option." + value;
    const translated = t(key);
    return translated === key ? value.replace(/_/g, " ") : translated;
  };
  const prescriptions = useApiResource<Page<OpticalRecord>>(
    "/customers/" +
      customerId +
      "/optical?kind=prescription&status=finalized&page=" +
      rxPage,
  );
  const {
    register,
    control,
    handleSubmit,
    getValues,
    reset,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    defaultValues: {
      recorded_on:
        record?.recorded_on.slice(0, 10) ||
        new Date().toLocaleDateString("en-CA"),
      practitioner: record?.practitioner || "",
      source_record_id: record?.source_record_id || null,
      prescription_id: record?.prescription_id
        ? String(record.prescription_id)
        : "",
      data: record?.data || {},
    },
  });
  const data = useWatch({ control, name: "data" }) ?? {};
  const canUsePrescriptionTools = ["optometry", "examination", "prescription"].includes(definition.kind);
  const transposeEye = (eye: "od" | "os") => {
    const result = transposeCylinder(data[`${eye}_sphere`], data[`${eye}_cylinder`], data[`${eye}_axis`]);
    if (!result) { setMessage(t("optical.tools.transposeMissing")); return; }
    setValue(`data.${eye}_sphere`, result.sphere, { shouldDirty: true });
    setValue(`data.${eye}_cylinder`, result.cylinder, { shouldDirty: true });
    setValue(`data.${eye}_axis`, result.axis, { shouldDirty: true });
    setMessage("");
  };
  const calculateAdditions = () => {
    let changed = false;
    (["od", "os"] as const).forEach((eye) => {
      const addition = calculateAddition(data[`${eye}_sphere`], data[`near_${eye}_sphere`]);
      if (addition !== null) { setValue(`data.${eye}_add`, addition, { shouldDirty: true }); changed = true; }
    });
    setMessage(changed ? "" : t("optical.tools.additionMissing"));
  };
  const copyOdToOs = () => {
    const copied = copyEyeData(data, "od", "os");
    Object.entries(copied).forEach(([field, value]) => {
      if (field.startsWith("os_")) setValue(`data.${field}`, value, { shouldDirty: true });
    });
    setMessage("");
  };
  const calculateVertexConversion = () => {
    let changed = false;
    (["od", "os"] as const).forEach((eye) => {
      const converted = vertexConvertedPower(data[`${eye}_spectacle_power`], data.vertex_distance);
      if (converted !== null) { setValue(`data.${eye}_vertex_converted_power`, converted, { shouldDirty: true }); changed = true; }
    });
    setMessage(changed ? "" : t("optical.tools.vertexMissing"));
  };
  const keratometryRadius = keratometryRadiusFromDiopters(keratometryDiopters);
  const [saveGate] = useState(createDraftSaveGate);
  const formRef = useRef<HTMLFormElement>(null);
  const saveDraft = () => saveGate(async () => {
    if (readOnly) return false;
    setMessage("");
    if (formRef.current && !formRef.current.checkValidity()) {
      const invalid = formRef.current.querySelector<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input:invalid, select:invalid, textarea:invalid");
      setMessage(invalid?.validationMessage || t("optical.error.saveFailed"));
      return false;
    }
    let saved = false;
    await handleSubmit(async (values) => {
    try {
      let clinicalData = Object.fromEntries(
        Object.entries(values.data || {}).map(([field, value]) => [
          field,
          value === "" || value === undefined ? null : value,
        ]),
      ) as Values["data"];
      if (isLensWorkbench) {
        if (!lensModel) { setMessage(t("optical.error.saveFailed")); return; }
        clinicalData = serializeLensWorkspace(lensModel, clinicalData);
      }
      if (definition.kind === "optometry") {
        const pairedPd = (right: string, left: string) => {
          const a = Number(clinicalData[right]);
          const b = Number(clinicalData[left]);
          return Number.isFinite(a) && Number.isFinite(b) && a > 0 && b > 0 ? Number((a + b).toFixed(2)) : null;
        };
        // Preserve the legacy binocular PD fields used by existing documents
        // and integrations while deriving them from the prototype's half-PD
        // table at save time.
        clinicalData.pd_binocular = pairedPd("pd_monocular_od", "pd_monocular_os") ?? clinicalData.pd_binocular ?? null;
        clinicalData.pd_near = pairedPd("near_pd_od", "near_pd_os") ?? clinicalData.pd_near ?? null;
      }
      const result = await api.request<{ data: OpticalRecord }>(
        "/customers/" +
          customerId +
          "/optical/" +
          (record?.id || definition.kind),
        {
          method: record ? "PATCH" : "POST",
          body: JSON.stringify({
            // Keep the clinical dictionary values in the required nested
            // array.  Do not spread form internals into the API payload.
            recorded_on: values.recorded_on,
            practitioner: values.practitioner,
            prescription_id: values.prescription_id
              ? Number(values.prescription_id)
              : null,
            source_record_id: values.source_record_id || null,
            data: clinicalData,
            creation_key: record ? undefined : key,
            version: record?.version,
          }),
        },
      );
      saved = true;
      onSaved(result.data);
    } catch (e) {
      setMessage(
        e instanceof Error
          ? translateError(e.message)
          : t("optical.error.saveFailed"),
      );
      if (e instanceof ApiError)
        for (const [field, errors] of Object.entries(e.errors))
          setError(field as "recorded_on", {
            message: translateError(errors[0]),
          });
    }
    }, () => { setMessage(t("optical.error.saveFailed")); })();
    return saved;
  });
  const latestSave = useRef(saveDraft);
  latestSave.current = saveDraft;
  useEffect(() => {
    if (!registerSaveAndLeave || readOnly) return;
    registerSaveAndLeave(() => latestSave.current());
    return () => registerSaveAndLeave(null);
  }, [registerSaveAndLeave, readOnly]);
  const save = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void saveDraft();
  };
  const eyeForField = (name: string): "od" | "os" | null => {
    if (name.startsWith("od_") || name.includes("_od_") || name.endsWith("_od")) return "od";
    if (name.startsWith("os_") || name.includes("_os_") || name.endsWith("_os")) return "os";
    return null;
  };
  const objectiveMethods = ["autorefractor", "retinoscopy_distance", "retinoscopy_near"];
  const pdRows = [["pd_monocular_od", "pd_binocular", "pd_monocular_os"], ["near_pd_od", "pd_near", "near_pd_os"]];
  const acuityRows = [["va_natural_od", "va_natural_binocular", "va_natural_os"], ["va_corrected_od", "va_corrected_binocular", "va_corrected_os"]];
  const examinationGridKeys = [...pdRows.flat(), ...acuityRows.flat()];
  const fields = Object.entries(definition.fields).filter(([name]) =>
    definition.kind !== "examination" ||
    (!examinationGridKeys.includes(name) && !objectiveMethods.some((method) => name.startsWith(method + "_"))));
  const [recallDays, setRecallDays] = useState(() => {
    const date = inline ? record?.recorded_on.slice(0, 10) : undefined;
    return {
      first: String(recallIntervalDays(date, record?.data.next_recall_1) ?? ""),
      second: String(recallIntervalDays(date, record?.data.next_recall_2) ?? ""),
    };
  });
  const applyRecallDays = (slot: "first" | "second") => {
    const date = addRecallDays(getValues("recorded_on"), recallDays[slot]);
    if (!date) { setMessage(t("optical.examination.invalidRecallDays")); return; }
    setValue(slot === "first" ? "data.next_recall_1" : "data.next_recall_2", date, { shouldDirty: true });
    setMessage("");
  };
  const examLabel = (key: string) => t("optical.examination." + key);
  const [intermediateAdd, setIntermediateAdd] = useState({ od: "", os: "" });
  const applySphereAddition = (range: "intermediate" | "near", eye: "od" | "os") => {
    const add = range === "near" ? getValues("data." + eye + "_add" as `data.${string}`) : intermediateAdd[eye];
    const target = sphereFromAddition(getValues("data." + eye + "_sphere" as `data.${string}`), add);
    if (target === null) { setMessage(examLabel("invalidAddition")); return; }
    setValue(`data.${range}_${eye}_sphere`, target, { shouldDirty: true });
    setMessage("");
  };
  const acuityProps = (name: string) => register(("data." + name) as `data.${string}`, {
    setValueAs: decimalAcuity,
    validate: (value) => value == null || typeof value === "number" && Number.isFinite(value) || examLabel("invalidAcuity"),
  });
  const acuityEntry = (name: string, label: string) => inline && readOnly
    ? <Input aria-label={label} className="min-w-16" type="text" name={"data." + name}
      value={formatClinicalTenths(data[name])} readOnly />
    : <Input aria-label={label} aria-invalid={!!errors.data?.[name]} type="text" placeholder="0.8 / 8/10"
      className="min-w-16" {...acuityProps(name)} />;
  const examCell = (name: string, label: string) => {
    const field = definition.fields[name];
    if (!field) return null;
    const controls = register(("data." + name) as `data.${string}`, {
      setValueAs: (value) => value === "" || value == null ? null : field.type === "number" ? Number(value) : value,
    });
    const error = errors.data?.[name]?.message;
    return <>
      {name.startsWith("va_") ? acuityEntry(name, label) : field.type === "select" ? (
        <select aria-label={label} aria-invalid={!!error} className={selectStyle} {...controls}>
          <option value="">—</option>
          {field.options?.map((value) => <option key={value} value={value}>{optionLabel(value)}</option>)}
        </select>
      ) : <Input aria-label={label} aria-invalid={!!error} className="min-w-20" type="number" min={field.min} max={field.max} step={field.step} {...controls} />}
      {error && <p className="mt-1 text-xs text-destructive" role="alert">{error}</p>}
    </>;
  };
  const examTable = (title: string, cols: string[], rows: Array<{ label: string; names: string[]; ariaLabel?: string }>) => (
    <section className="crm-clinical-grid min-w-0 border">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <caption className="crm-clinical-caption text-start font-semibold">{title}</caption>
          <thead><tr><td />{cols.map((label) => <th key={label} scope="col" className="px-1 pb-1 text-center text-xs">{label}</th>)}</tr></thead>
          <tbody>{rows.map(({ label, names, ariaLabel }) => <tr key={label}>
            <th scope="row" className="whitespace-nowrap pe-2 text-start text-xs">{label}</th>
            {names.map((name, index) => <td key={name} className="p-1">{examCell(name, ariaLabel ? ariaLabel + " · " + cols[index] : [title, label, cols[index]].join(" · "))}</td>)}
          </tr>)}</tbody>
        </table>
      </div>
    </section>
  );
  const renderExaminationGrids = () => {
    const measures = ["sphere", "cylinder", "axis", "prism", "base"];
    const methodRows = (method: string, range?: string) => (["od", "os"] as const).map((eye) => ({
      label: (range ? examLabel(range) + " · " : "") + eye.toUpperCase(),
      names: measures.map((measure) => method + "_" + eye + "_" + measure),
    }));
    const eyeCols = ["OD", examLabel("binocular"), "OS"];
    if (inline) {
      const methods = (method: "autorefractor" | "retinoscopy") => <section className="crm-sheet-method">
        <h3>{examLabel(method)}</h3>
        <div className="crm-sheet-method-pair">
          {(["od", "os"] as const).map((eye) => <div key={eye}>
            {examTable(
              (eye === "od" ? t("optical.form.rightEye") : t("optical.form.leftEye")),
              measures.map(examLabel),
              (method === "autorefractor" ? [{id: method, label: t("optical.sheetUi.measurement")}]
                : [{id:"retinoscopy_distance",label:examLabel("distance")},{id:"retinoscopy_near",label:examLabel("near")}]).map((r) => ({
                  label: r.label,
                  ariaLabel: examLabel(method) + " · " + (method === "retinoscopy" ? r.label + " · " : "") + eye.toUpperCase(),
                  names: measures.map((metric) => r.id + "_" + eye + "_" + metric),
                }))
            )}
          </div>)}
        </div>
      </section>;
      return <section className="crm-sheet-method" aria-label={examLabel("objective")}>
        {methods("autorefractor")}
        <div className="crm-sheet-method-pair">
          {examTable(examLabel("pd"), [examLabel("total"), "OD", "OS"], pdRows.map((names,index) => ({label:examLabel(index ? "near" : "distance"),names:[names[1],names[0],names[2]]})))}
          {examTable(examLabel("acuity"), eyeCols, acuityRows.map((names,index) => ({label:examLabel(index ? "corrected" : "uncorrected"),names})))}
        </div>
        {methods("retinoscopy")}
      </section>;
    }

    return <section className="space-y-3" aria-label={examLabel("objective")}>
      {examTable(examLabel("autorefractor"), measures.map(examLabel), methodRows("autorefractor"))}
      <div className="grid gap-3 xl:grid-cols-2">
        {examTable(examLabel("pd"), ["½ OD", examLabel("total"), "½ OS"], pdRows.map((names, index) => ({ label: examLabel(index ? "near" : "distance"), names })))}
        {examTable(examLabel("acuity"), eyeCols, acuityRows.map((names, index) => ({ label: examLabel(index ? "corrected" : "uncorrected"), names })))}
      </div>
      {examTable(examLabel("retinoscopy"), measures.map(examLabel), [...methodRows("retinoscopy_distance", "distance"), ...methodRows("retinoscopy_near", "near")])}
    </section>;
  };

  const lensGridKeys = new Set(["od", "os"].flatMap((eye) =>
    ["power","cylinder","axis","base_curve","diameter","r1_mm","r2_mm","r2_axis","pupil_diameter","eyelid_aperture","but_seconds","schirmer_mm"].map((name) => eye + "_" + name)));
  const editableNonGrid = ([name]: [string, OpticalField]) =>
    !inline || (definition.kind === "contact_lens" ? !lensGridKeys.has(name) :
      definition.kind === "examination" ? name !== "observations" : true);

  const usesEyePanels = ["optometry", "examination", "contact_lens"].includes(definition.kind);
  const odFields = fields.filter(editableNonGrid).filter(([name]) => eyeForField(name) === "od");
  const osFields = fields.filter(editableNonGrid).filter(([name]) => eyeForField(name) === "os");
  const sharedFields = fields.filter(editableNonGrid).filter(([name]) => !eyeForField(name));
  const renderFields = (entries: Array<[string, OpticalField]>, columns = "sm:grid-cols-2", includeGoniometers = true) => (
    <div className={"grid gap-3 " + columns}>
      {entries.map(([name, field]) => {
        const path = ("data." + name) as `data.${string}`;
        const props = register(path, {
          setValueAs: (value) =>
            value === "" || value == null
              ? null
              : field.type === "number"
                ? Number(value)
                : value,
        });
        const label = fieldLabel(name, field) + (field.unit ? " (" + unitLabel(field.unit) + ")" : "");
        const error = errors.data?.[name]?.message;
        const showGoniometer = includeGoniometers && definition.kind === "optometry" && field.type === "number" && name.endsWith("_axis");
        return (
          <div key={name} className={field.type === "textarea" ? columns.includes("grid-cols-3") ? "sm:col-span-3" : "sm:col-span-2" : ""}>
            <Label htmlFor={"optical-" + name}>{label}</Label>
            {field.type === "select" ? (
              <select id={"optical-" + name} className={selectStyle} {...props}>
                <option value="">{t("optical.notRecorded")}</option>
                {field.options?.map((value) => <option key={value} value={value}>{optionLabel(value)}</option>)}
              </select>
            ) : field.type === "boolean" ? (
              <label className="mt-2 flex min-h-9 items-center gap-2 rounded-md border border-input px-3 text-sm">
                <input id={"optical-" + name} type="checkbox" {...props} />
                {t("common.yes")}
              </label>
            ) : field.type === "textarea" ? (
              <Textarea id={"optical-" + name} maxLength={field.maxLength} placeholder={t("optical.form.placeholderTextarea")} {...props} />
            ) : (
              <Input
                id={"optical-" + name}
                type={field.type}
                min={field.min}
                max={field.max}
                step={field.step}
                maxLength={field.maxLength}
                placeholder={field.type === "number" ? t("optical.form.placeholderNumber") : field.type === "date" ? t("optical.form.placeholderDate") : t("optical.form.placeholderText")}
                {...props}
              />
            )}
            {showGoniometer && <OpticalAxisGoniometer id={`optical-${name}-goniometer`} value={data[name]} disabled={isSubmitting} onChange={(axis) => setValue(path, axis, { shouldDirty: true })} />}
            {error && <p role="alert" className="text-sm text-destructive">{translateError(String(error))}</p>}
          </div>
        );
      })}
    </div>
  );
  const renderEyeGoniometer = (eye: "od" | "os") => {
    const name = `${eye}_axis`;
    if (definition.kind !== "optometry" || !definition.fields[name]) return null;
    const path = (`data.${name}`) as `data.${string}`;
    return <div className="mb-4 flex justify-center"><OpticalAxisGoniometer id={`optical-${name}-goniometer`} value={data[name]} disabled={isSubmitting} onChange={(axis) => setValue(path, axis, { shouldDirty: true })} /></div>;
  };
  const optometryText = (key: string, fallback: string) => {
    const translated = t("optical.optometry." + key);
    return translated === "optical.optometry." + key ? fallback : translated;
  };
  const inlineActions = () => !readOnly && <div className="crm-sheet-inline-actions">
    <button className="crm-sheet-command" type="button" disabled={isSubmitting} onClick={onClose}>{t("common.cancel")}</button>
    <button className="crm-sheet-command" type="submit" disabled={isSubmitting}>{isSubmitting ? t("common.saving") : t("optical.form.saveDraft")}</button>
    {definition.kind === "optometry" && <button className="crm-sheet-command" type="button" disabled={isSubmitting} onClick={() => window.print()}>{optometryText("printPdf", "Print / PDF")}</button>}
  </div>;
  const recordedDateField = () => <div className={inline ? "crm-sheet-field" : undefined}>
    <Label htmlFor="optical-date">{t("optical.form.recordedOn")}</Label>
    <Input id="optical-date" type="date" disabled={inline && (readOnly || isSubmitting)}
      placeholder={t("optical.form.placeholderDate")} {...register("recorded_on", {required: t("optical.form.errors.recordedOnRequired")})} />
    {errors.recorded_on && <p role="alert">{errors.recorded_on.message}</p>}
  </div>;
  const renderOptometrySheet = () => {
    const usage = [
      { id: "distance", label: optometryText("distance", "Distance"), od: "od", os: "os", odPd: "pd_monocular_od", osPd: "pd_monocular_os" },
      { id: "intermediate", label: optometryText("intermediate", "Intermediate"), od: "intermediate_od", os: "intermediate_os", odPd: "intermediate_pd_od", osPd: "intermediate_pd_os" },
      { id: "near", label: optometryText("near", "Near"), od: "near_od", os: "near_os", odPd: "near_pd_od", osPd: "near_pd_os" },
    ] as const;
    const input = (name: string, type: "number" | "text" | "date" = "number", label = name, className = "h-9 min-w-0 rounded-none border-0 bg-transparent px-2 text-center shadow-none focus-visible:ring-1", onCommit?: (value: string) => void) => {
      const registration = register(("data." + name) as Path, {
        setValueAs: (value) => value === "" || value == null ? null : type === "number" ? Number(value) : value,
      });
      return (
      <Input
        aria-label={label}
        type={type}
        min={type === "number" ? (name.endsWith("axis") ? 0 : undefined) : undefined}
        max={type === "number" && name.endsWith("axis") ? 180 : undefined}
        step={type === "number" ? (name.endsWith("axis") ? 1 : definition.fields[name]?.step || 0.25) : undefined}
        className={className}
        {...registration}
        onBlur={(event) => {
          void registration.onBlur(event);
          onCommit?.(event.currentTarget.value);
        }}
        onFocus={() => {
          const match = usage.find((row) => name === `${row.od}_axis` || name === `${row.os}_axis`);
          if (match) setActiveUsage(match.id);
        }}
      />
    );
    };
    const select = (name: string, options: Array<[string, string]>, label = name) => (
      <select
        aria-label={label}
        className="h-9 w-full min-w-0 appearance-none bg-transparent px-2 text-center text-sm outline-none focus-visible:ring-1 focus-visible:ring-ring"
        {...register(("data." + name) as `data.${string}`)}
      >
        <option value="">—</option>
        {options.map(([value, text]) => <option key={value} value={value}>{text}</option>)}
      </select>
    );
    const value = (name: string) => {
      const raw = data[name];
      if (raw === "" || raw === null || raw === undefined || typeof raw === "boolean") return null;
      const parsed = Number(raw);
      return Number.isFinite(parsed) ? parsed : null;
    };
    const totalPd = (od: string, os: string) => {
      const right = value(od);
      const left = value(os);
      return right === null || left === null ? "—" : (right + left).toFixed(1);
    };
    const active = usage.find((row) => row.id === activeUsage) ?? usage[0];
    const axisConvention = data.axis_convention === "international" ? "international" : "tabo";
    const toggleConvention = () => {
      const next = axisConvention === "tabo" ? "international" : "tabo";
      usage.forEach((row) => {
        const name = `${row.os}_axis`;
        const axis = value(name);
        if (axis !== null) setValue(("data." + name) as `data.${string}`, axis === 0 ? 180 : 180 - axis, { shouldDirty: true });
      });
      setValue("data.axis_convention", next, { shouldDirty: true });
    };
    const transposeAll = () => {
      let incomplete = false;
      let changed = false;
      usage.forEach((row) => ([row.od, row.os] as const).forEach((eye) => {
        const sphere = value(`${eye}_sphere`);
        const cylinder = value(`${eye}_cylinder`);
        const axis = value(`${eye}_axis`);
        if (cylinder === null || cylinder === 0) return;
        if (sphere === null || axis === null) { incomplete = true; return; }
        const result = transposeCylinder(sphere, cylinder, axis);
        if (!result) { incomplete = true; return; }
        setValue(("data." + eye + "_sphere") as `data.${string}`, result.sphere, { shouldDirty: true });
        setValue(("data." + eye + "_cylinder") as `data.${string}`, result.cylinder, { shouldDirty: true });
        setValue(("data." + eye + "_axis") as `data.${string}`, result.axis, { shouldDirty: true });
        changed = true;
      }));
      setMessage(incomplete ? t("optical.tools.transposeMissing") : changed ? optometryText("transposeComplete", "Transposition applied.") : optometryText("nothingToTranspose", "No cylinders to transpose."));
    };
    const baseHorizontal: Array<[string, string]> = [["in", optometryText("baseIn", "In")], ["out", optometryText("baseOut", "Out")]];
    const baseVertical: Array<[string, string]> = [["up", optometryText("baseUp", "Up")], ["down", optometryText("baseDown", "Down")]];
    const dominance: Array<[string, string]> = [["od", "OD"], ["os", "OS"], ["balanced", optometryText("notDefined", "Not defined")]];
    const source: Array<[string, string]> = [["in_house", optometryText("sourceInHouse", "In-house")], ["eye_doctor", optometryText("sourceEyeDoctor", "Eye doctor")], ["previous_glasses", optometryText("sourcePreviousGlasses", "Previous glasses")]];

    if (inline) {
      const measured = (name: string) => data[name] !== null && data[name] !== undefined && data[name] !== "";
      const derivedAdd = (range: "intermediate" | "near", eye: "od" | "os") => {
        const distance = value(eye + "_sphere");
        const other = value(range + "_" + eye + "_sphere");
        const existing = value(eye + "_add");
        return range === "near" && existing !== null ? existing.toFixed(2) :
          distance !== null && other !== null ? (other - distance).toFixed(2) : "";
      };
      const prefillAddition = (range: "intermediate" | "near", eye: "od" | "os", raw: string) => {
        const fieldsAt = (prefix: string) => ({
          sphere: getValues(("data." + prefix + "_sphere") as Path),
          cylinder: getValues(("data." + prefix + "_cylinder") as Path),
          axis: getValues(("data." + prefix + "_axis") as Path),
        });
        const target = range + "_" + eye;
        for (const [field, next] of Object.entries(optometryAdditionPrefill(fieldsAt(eye), fieldsAt(target), raw))) {
          setValue(("data." + target + "_" + field) as Path, next, { shouldDirty: true });
        }
      };
      const measureLabels = [
        ["sphere", "SPH"], ["cylinder", "CYL"], ["axis", t("optical.sheetUi.axis")],
      ] as const;
      const dial = (eye: "od" | "os") => <OpticalAxisGoniometer
        id={"optometry-" + eye + "-" + active.id + "-axis-dial"}
        value={data[(eye === "od" ? active.od : active.os) + "_axis"]}
        disabled={isSubmitting || readOnly}
        mirrored={eye === "os" && axisConvention === "international"}
        onChange={(axis) => setValue(("data." + (eye === "od" ? active.od : active.os) + "_axis") as Path, axis, {shouldDirty:true})}
      />;
      const eyeSheet = (eye: "od" | "os") => (
        <section className="crm-sheet-eye">
          <div className="crm-sheet-dial">{dial(eye)}</div>
          <table className="crm-sheet-table">
            <caption>{eye === "od" ? optometryText("rightEye", "Right eye") : optometryText("leftEye", "Left eye")} ({eye.toUpperCase()})</caption>
            <thead><tr><th scope="col">{optometryText("use", "Use")}</th><th scope="col">ADD</th>
              {measureLabels.map(([metric,label]) => <th scope="col" key={metric}>{label}</th>)}
              <th scope="col">{t("optical.sheetUi.prism")}</th><th scope="col">{t("optical.sheetUi.base")}</th>
            </tr></thead>
            <tbody>{usage.map((row) => {
              const prefix = eye === "od" ? row.od : row.os;
              const label = row.label + " ADD · " + eye.toUpperCase();
              return <tr key={row.id} data-distance-current={row.id === activeUsage || undefined}>
                <th scope="row">{row.label}</th>
                <td>{row.id === "distance" ? "" : readOnly ? derivedAdd(row.id, eye) :
                  <div className="crm-sheet-add">
                    {row.id === "near" ? input(eye + "_add", "number", label, undefined, (raw) => prefillAddition("near", eye, raw)) :
                      <Input type="text" inputMode="decimal" aria-label={label} value={intermediateAdd[eye]} onBlur={(event) => prefillAddition("intermediate", eye, event.currentTarget.value)} onChange={(event) => setIntermediateAdd((previous) => ({...previous,[eye]:event.target.value}))} />}
                    <button type="button" className="crm-sheet-command" title={examLabel("applyAddition") + " · " + label} aria-label={examLabel("applyAddition") + " · " + label} onClick={() => applySphereAddition(row.id as "intermediate" | "near", eye)}>=</button>
                  </div>}
                </td>
                {measureLabels.map(([metric]) => <td key={metric}>{input(prefix + "_" + metric, "number", row.label + " " + prefix + " " + metric)}</td>)}
                <td className="crm-sheet-reserved" aria-label={t("optical.sheetUi.usePrismFields")} />
                <td className="crm-sheet-reserved" aria-label={t("optical.sheetUi.usePrismFields")} />
              </tr>;
            })}</tbody>
          </table>
          <table className="crm-sheet-table crm-sheet-prism-table">
            <thead><tr>{[
              optometryText("prismHorizontal","Prism H"), optometryText("baseHorizontal","Base H"),
              optometryText("prismVertical","Prism V"), optometryText("baseVertical","Base V"),
            ].map((label) => <th scope="col" key={label}>{label}</th>)}</tr></thead>
            <tbody><tr><td>{input("ph_"+eye)}</td><td>{select("ph_base_"+eye,baseHorizontal)}</td><td>{input("pv_"+eye)}</td><td>{select("pv_base_"+eye,baseVertical)}</td></tr></tbody>
          </table>
        </section>
      );
      const recalled = (slot: "first" | "second", index: number) => {
        const recallName = "next_recall_" + index;
        const intervalLabel = examLabel(slot === "first" ? "firstRecallDays" : "secondRecallDays");
        const interval = recallIntervalDays(getValues("recorded_on"), data[recallName]);
        return <>
          <div className="crm-sheet-field">
            <Label>{index === 1 ? optometryText("nextRecall", "Next recall") : t("optical.sheetUi.secondRecall")}</Label>
            <div className="crm-sheet-recall-value">
              {readOnly ? <output aria-label={intervalLabel} title={intervalLabel}>{interval ?? ""}</output> :
                <Input type="text" inputMode="numeric" id={"recall-days-" + slot} aria-label={intervalLabel} title={intervalLabel}
                  value={recallDays[slot]} onChange={(event) => setRecallDays((current) => ({...current,[slot]:event.target.value}))}
                  onBlur={(event) => {
                    const field = ("data." + recallName) as Path;
                    if (getValues(field)) return;
                    const date = addRecallDays(getValues("recorded_on"), event.currentTarget.value);
                    if (date) setValue(field, date, { shouldDirty: true });
                  }} />}
              {input(recallName, "date", recallName)}
              {!readOnly && <button className="crm-sheet-command" type="button" aria-label={examLabel("applyDays")} title={examLabel("applyDays")} onClick={() => applyRecallDays(slot)}>=</button>}
            </div>
          </div>
          <div className="crm-sheet-field"><Label>{optometryText("reason", "Reason")}</Label>{input("next_recall_reason_" + index, "text")}</div>
        </>;
      };
      return <section className="crm-optometry-sheet crm-sheet-optometry" aria-label={t("optical.form.clinicalMeasurements")}>
        <div className="crm-sheet-opt-grid">
          <aside className="crm-sheet-opt-controls">
            {inlineActions()}
            {recordedDateField()}
            <div className="crm-sheet-field"><Label htmlFor="optical-practitioner">{t("optical.form.practitioner")}</Label><Input id="optical-practitioner" maxLength={150} {...register("practitioner", {required: t("optical.form.errors.practitionerRequired")})} />{errors.practitioner && <p role="alert">{errors.practitioner.message}</p>}</div>
            <div className="crm-sheet-distance-controls" aria-label={t("optical.sheetUi.distanceSelection")}>
              {usage.map((r) => <button className="crm-sheet-command" type="button" key={r.id} aria-pressed={activeUsage === r.id} onClick={() => setActiveUsage(r.id)}>{r.label}</button>)}
            </div>
          </aside>
          {eyeSheet("od")}{eyeSheet("os")}
          <section className="crm-sheet-pd">
            <div className="crm-sheet-convention">
              <div className="crm-sheet-field"><Label>{t("optical.sheetUi.axisConvention")}</Label>
                <output>{axisConvention === "tabo" ? "TABO" : t("optical.option.international")}</output>
              </div>
              {!readOnly && <div className="crm-sheet-tools">
                <button type="button" className="crm-sheet-command" onClick={transposeAll}>{optometryText("transpose","Transpose")}</button>
                <button type="button" className="crm-sheet-command" onClick={toggleConvention}>TABO / Int.</button>
                <button type="button" className="crm-sheet-command" onClick={copyOdToOs} aria-label={t("optical.tools.copyOdToOs")} title={t("optical.tools.copyOdToOs")}>OD → OS</button>
              </div>}
            </div>
            <table className="crm-sheet-table">
              <caption>{examLabel("pd")}</caption>
              <thead><tr><th scope="col">{examLabel("total")}</th><th scope="col">OD</th><th scope="col">OS</th></tr></thead>
              <tbody>{usage.map((row) => <tr key={row.id}>
                <td>{totalPd(row.odPd,row.osPd) === "-" ? (row.id === "distance" && measured("pd_binocular") ? String(data.pd_binocular) : row.id === "near" && measured("pd_near") ? String(data.pd_near) : "") : totalPd(row.odPd,row.osPd)}</td>
                <td>{input(row.odPd,"number",row.label + " " + row.od + " half PD")}</td>
                <td>{input(row.osPd,"number",row.label + " " + row.os + " half PD")}</td>
              </tr>)}</tbody>
            </table>
          </section>
        </div>
        <div className="crm-sheet-opt-secondary">
          {examTable(optometryText("visualAcuity","Visual acuity"), ["OD",optometryText("binocular","Binocular"),"OS"], acuityRows.map((names, index) => ({label:examLabel(index ? "corrected" : "uncorrected"),names})))}
          <table className="crm-sheet-table">
            <thead><tr><th scope="col">{optometryText("phorias","Phorias")}</th><th scope="col">{examLabel("uncorrected")}</th><th scope="col">{examLabel("corrected")}</th></tr></thead>
            <tbody>{(["distance","near"] as const).map(range => <tr key={range}><th scope="row">{examLabel(range)}</th><td>{input(range+"_phoria_natural","text")}</td><td>{input(range+"_phoria_corrected","text")}</td></tr>)}</tbody>
          </table>
          <table className="crm-sheet-table">
            <thead><tr><th scope="col">{optometryText("dominance","Dominance")}</th><th scope="col">{optometryText("eye","Eye")}</th></tr></thead>
            <tbody>{(["distance","near"] as const).map(range => <tr key={range}><th scope="row">{examLabel(range)}</th><td>{select(range+"_dominance",dominance)}</td></tr>)}</tbody>
          </table>
        </div>
        <label className="crm-sheet-check"><input type="checkbox" checked={data.current_glasses === true || data.current_glasses === 1 || data.current_glasses === "1"} onChange={(event) => setValue("data.current_glasses", event.target.checked, {shouldDirty:true})} />{optometryText("currentGlasses","Current glasses")}</label>
        <div className="crm-sheet-opt-bottom">
          <div>
            <div className="crm-sheet-prescriber">
              <div className="crm-sheet-field"><Label>{optometryText("prescribedBy","Prescribed by")}</Label>{input("prescribed_by","text")}</div>
              <div className="crm-sheet-field"><Label>{optometryText("date","Date")}</Label>{input("prescription_date","date")}</div>
              <div className="crm-sheet-field"><Label>{optometryText("checkedBy","Checked by")}</Label>{input("checked_by","text")}</div>
            </div>
            <div className="crm-sheet-recalls">{recalled("first",1)}{recalled("second",2)}</div>
          </div>
          <div className="crm-sheet-field crm-sheet-notes"><Label htmlFor="optical-notes">{optometryText("notes","Notes")}</Label><Textarea id="optical-notes" {...register("data.notes")} /></div>
        </div>
        <details className="crm-sheet-extra" open={readOnly && (["source","measurement_context","pd_binocular","pd_near","distance_phoria","near_phoria","ocular_dominance"].some(measured)) ? true : undefined}>
          <summary>{t("optical.sheetUi.additionalMeasurements")}</summary>
          {renderFields(fields.filter(([name]) => ["source","measurement_context","pd_binocular","pd_near","distance_phoria","near_phoria","ocular_dominance"].includes(name)))}
          {!readOnly && <div className="crm-sheet-tools"><button type="button" className="crm-sheet-command" onClick={calculateAdditions}>{t("optical.tools.calculateAdditions")}</button></div>}
        </details>
      </section>;
    }
    return <section className="crm-optometry-sheet mx-auto max-w-[1120px] space-y-5 text-foreground" aria-label={t("optical.form.clinicalMeasurements")}>
      <header className="border-b pb-4">
        <h2 className="text-xl font-semibold tracking-tight">VistaExpress <span className="text-muted-foreground">360</span></h2>
        <p className="text-sm text-muted-foreground">{optometryText("singlePrescription", "OPTOMETRIC RECORD · SINGLE PRESCRIPTION")}</p>
      </header>
      <div className="grid gap-3 sm:grid-cols-[1fr_1fr]">
        <div className="space-y-1"><Label htmlFor="optical-customer">{optometryText("customer", "Customer")}</Label><Input id="optical-customer" readOnly value={customerName || `${optometryText("customer", "Customer")} #${customerId}`} /></div>
        <div className="space-y-1"><Label htmlFor="optical-date">{optometryText("date", "Date")}</Label><Input id="optical-date" type="date" {...register("recorded_on", { required: t("optical.form.errors.recordedOnRequired") })} /></div>
      </div>
      <div className="flex flex-wrap items-end justify-end gap-2">
        <Label htmlFor="optical-active-axis" className="pb-2">{optometryText("editAxisFor", "Edit axis for")}</Label>
        <select id="optical-active-axis" value={activeUsage} onChange={(event) => setActiveUsage(event.target.value as (typeof usage)[number]["id"])} className={selectStyle + " w-40"}>
          {usage.map((row) => <option key={row.id} value={row.id}>{row.label}</option>)}
        </select>
      </div>
      <section className="grid gap-6 xl:grid-cols-2">
        {(["od", "os"] as const).map((eye) => {
          const field = eye === "od" ? active.od : active.os;
          const isLeft = eye === "os";
          return <section key={eye} className={"relative flex flex-col items-center px-2 " + (eye === "od" ? "xl:border-r xl:pr-8" : "xl:pl-2")}>
            <div className="w-full max-w-[320px]">
              <OpticalAxisGoniometer
                id={`optometry-${eye}-${active.id}-axis-dial`}
                value={data[`${field}_axis`]}
                disabled={isSubmitting}
                mirrored={isLeft && axisConvention === "international"}
                onChange={(axis) => setValue(("data." + field + "_axis") as `data.${string}`, axis, { shouldDirty: true })}
              />
            </div>
            <h3 className="mt-1 text-base font-bold uppercase">{eye === "od" ? optometryText("rightEye", "RIGHT EYE") : optometryText("leftEye", "LEFT EYE")}</h3>
            {isLeft && <div className="absolute right-0 top-1 flex flex-col gap-1"><Button type="button" size="sm" className="h-auto min-h-0 px-2 py-1 text-[11px]" onClick={toggleConvention}>{axisConvention === "tabo" ? "TABO / International" : "International / TABO"}</Button><Button type="button" size="sm" className="h-auto min-h-0 px-2 py-1 text-[11px]" onClick={transposeAll}>{optometryText("transpose", "TRANSPOSE")}</Button></div>}
          </section>;
        })}
      </section>
      <div className="overflow-x-auto border">
        <table className="w-full min-w-[850px] border-collapse text-sm">
          <thead><tr className="bg-muted/30"><th rowSpan={2} className="border p-2">{optometryText("use", "Use")}</th><th colSpan={4} className="border p-2">{optometryText("rightEye", "RIGHT EYE")}</th><th colSpan={4} className="border p-2">{optometryText("leftEye", "LEFT EYE")}</th><th rowSpan={2} className="border p-2">PD<br />mm</th></tr><tr className="bg-muted/30">{["SPH", "CYL", "AXIS", "½ PD", "SPH", "CYL", "AXIS", "½ PD"].map((label, index) => <th key={index} className="border p-2">{label}</th>)}</tr></thead>
          <tbody>{usage.map((row) => <tr key={row.id} className={row.id === activeUsage ? "bg-primary/5" : ""}><th className="border p-2 text-left">{row.label}</th>{[row.od, row.os].flatMap((eye) => ["sphere", "cylinder", "axis"].map((metric) => <td key={`${eye}-${metric}`} className="border p-0">{input(`${eye}_${metric}`, "number", `${row.label} ${eye} ${metric}`)}</td>).concat([<td key={`${eye}-pd`} className="border p-0">{input(eye === row.od ? row.odPd : row.osPd, "number", `${row.label} ${eye} half PD`)}</td>]))}<td className="border p-2 text-center font-medium">{totalPd(row.odPd, row.osPd)}</td></tr>)}</tbody>
        </table>
      </div>
      <div className="grid gap-2 sm:grid-cols-2" aria-label={examLabel("applyAddition")}>
        {(["od", "os"] as const).map((eye) => <div className="crm-clinical-grid grid grid-cols-[1fr_auto] gap-1 p-1.5" key={eye}>
          {(["intermediate", "near"] as const).map((range) => {
            const label = (range === "near" ? examLabel("near") : optometryText("intermediate", "Intermediate")) + " ADD · " + eye.toUpperCase();
            return <div key={range} className="contents">
              {range === "near" ? input(eye + "_add", "number", label) :
                <Input type="text" inputMode="decimal" aria-label={label} placeholder={label} value={intermediateAdd[eye]} onChange={(event) => setIntermediateAdd((previous) => ({ ...previous, [eye]: event.target.value }))} />}
              <Button type="button" variant="outline" onClick={() => applySphereAddition(range, eye)}>{examLabel("applyAddition")} · {label}</Button>
            </div>;
          })}
        </div>)}
      </div>
      <section className="space-y-2"><h3 className="text-sm font-bold uppercase">{optometryText("prisms", "PRISMS")}</h3><div className="grid gap-5 lg:grid-cols-2">{(["od", "os"] as const).map((eye) => <div key={eye} className="overflow-hidden border"><div className="border-b bg-muted/30 p-2 text-center text-sm font-semibold">{eye === "od" ? optometryText("rightEye", "RIGHT EYE") : optometryText("leftEye", "LEFT EYE")}</div><div className="grid grid-cols-4"><Label className="border-b border-r p-2 text-center text-xs">{optometryText("prismHorizontal", "PRISM H (Δ)")}</Label><Label className="border-b border-r p-2 text-center text-xs">{optometryText("baseHorizontal", "Base H")}</Label><Label className="border-b border-r p-2 text-center text-xs">{optometryText("prismVertical", "PRISM V (Δ)")}</Label><Label className="border-b p-2 text-center text-xs">{optometryText("baseVertical", "Base V")}</Label><div className="border-r">{input(`ph_${eye}`, "number")}</div><div className="border-r">{select(`ph_base_${eye}`, baseHorizontal)}</div><div className="border-r">{input(`pv_${eye}`, "number")}</div><div>{select(`pv_base_${eye}`, baseVertical)}</div></div></div>)}</div></section>
      <section className="grid gap-4 xl:grid-cols-[1.55fr_1.45fr_1fr]">
        <div className="overflow-hidden border"><table className="w-full text-sm"><thead><tr className="bg-muted/30"><th className="border p-2">{optometryText("visualAcuity", "Visual acuity")}</th><th className="border p-2">OD</th><th className="border p-2">{optometryText("binocular", "Binocular")}</th><th className="border p-2">OS</th></tr></thead><tbody>{[["natural", optometryText("uncorrected", "Uncorrected"), "va_natural_od", "va_natural_binocular", "va_natural_os"], ["corrected", optometryText("corrected", "Corrected"), "va_corrected_od", "va_corrected_binocular", "va_corrected_os"]].map((row) => <tr key={row[0]}><th className="border p-2 text-left">{row[1]}</th>{row.slice(2).map((name) => <td key={name} className="border p-0">{acuityEntry(name, fieldLabel(name, definition.fields[name]))}{errors.data?.[name]?.message && <p role="alert" className="text-xs text-destructive">{errors.data[name]?.message}</p>}</td>)}</tr>)}</tbody></table></div>
        <div className="overflow-hidden border"><table className="w-full text-sm"><thead><tr className="bg-muted/30"><th className="border p-2">{optometryText("phorias", "Phorias")}</th><th className="border p-2">{optometryText("uncorrected", "Uncorrected")}</th><th className="border p-2">{optometryText("corrected", "Corrected")}</th></tr></thead><tbody>{[["distance", optometryText("distance", "Distance")], ["near", optometryText("near", "Near")]].map(([range, label]) => <tr key={range}><th className="border p-2 text-left">{label}</th><td className="border p-0">{input(`${range}_phoria_natural`, "text")}</td><td className="border p-0">{input(`${range}_phoria_corrected`, "text")}</td></tr>)}</tbody></table></div>
        <div className="overflow-hidden border"><table className="w-full text-sm"><thead><tr className="bg-muted/30"><th className="border p-2">{optometryText("dominance", "Dominance")}</th><th className="border p-2">{optometryText("eye", "Eye")}</th></tr></thead><tbody>{[["distance", optometryText("distance", "Distance")], ["near", optometryText("near", "Near")]].map(([range, label]) => <tr key={range}><th className="border p-2 text-left">{label}</th><td className="border p-0">{select(`${range}_dominance`, dominance)}</td></tr>)}</tbody></table></div>
      </section>
      <section className="grid gap-4 xl:grid-cols-[1fr_1.85fr]">
        <div className="space-y-4 border border-border p-3">
          <label className="flex min-h-10 items-center gap-2 border border-input bg-muted/20 px-3 text-sm font-medium"><input type="checkbox" checked={data.current_glasses === true || data.current_glasses === 1 || data.current_glasses === "1"} onChange={(event) => setValue("data.current_glasses", event.target.checked, { shouldDirty: true })} />{optometryText("currentGlasses", "Current glasses")}</label>
          <div className="grid grid-cols-2 gap-3"><div className="space-y-1"><Label>{optometryText("prescribedBy", "Prescribed by")}</Label>{input("prescribed_by", "text", "prescribed_by", "h-10 rounded-none border border-input bg-background px-3 shadow-sm")}</div><div className="space-y-1"><Label>{optometryText("date", "Date")}</Label>{input("prescription_date", "date", "prescription_date", "h-10 rounded-none border border-input bg-background px-3 shadow-sm")}</div></div>
          <div className="space-y-1"><Label>{optometryText("checkedBy", "Checked by")}</Label>{input("checked_by", "text", "checked_by", "h-10 rounded-none border border-input bg-background px-3 shadow-sm")}</div>
          <div className="grid grid-cols-2 gap-3"><div className="space-y-1"><Label>{optometryText("nextRecall", "Next recall")}</Label>{input("next_recall_1", "date", "next_recall_1", "h-10 rounded-none border border-input bg-background px-3 shadow-sm")}</div><div className="space-y-1"><Label>{optometryText("reason", "Reason")}</Label>{input("next_recall_reason_1", "text", "next_recall_reason_1", "h-10 rounded-none border border-input bg-background px-3 shadow-sm")}</div><div className="space-y-1"><Label>{optometryText("nextRecall", "Next recall")}</Label>{input("next_recall_2", "date", "next_recall_2", "h-10 rounded-none border border-input bg-background px-3 shadow-sm")}</div><div className="space-y-1"><Label>{optometryText("reason", "Reason")}</Label>{input("next_recall_reason_2", "text", "next_recall_reason_2", "h-10 rounded-none border border-input bg-background px-3 shadow-sm")}</div></div>
          <div className="grid gap-3 sm:grid-cols-2">
            {(["first", "second"] as const).map((slot) => <div className="space-y-1" key={slot}>
              <Label htmlFor={"recall-days-" + slot}>{examLabel(slot === "first" ? "firstRecallDays" : "secondRecallDays")}</Label>
              <div className="flex gap-2">
                <Input type="text" inputMode="numeric" id={"recall-days-" + slot} value={recallDays[slot]} onChange={(event) => setRecallDays((current) => ({ ...current, [slot]: event.target.value }))} />
                <Button type="button" variant="outline" onClick={() => applyRecallDays(slot)}>{examLabel("applyDays")}</Button>
              </div>
            </div>)}
          </div>
          <div className="grid gap-3 sm:grid-cols-2"><div className="space-y-1"><Label>{t("optical.form.practitioner")}</Label><Input className="h-10 rounded-none border border-input bg-background px-3 shadow-sm" {...register("practitioner", { required: t("optical.form.errors.practitionerRequired") })} /></div><div className="space-y-1"><Label>{optometryText("measurementContext", "Measurement context")}</Label><Input className="h-10 rounded-none border border-input bg-background px-3 shadow-sm" {...register("data.measurement_context")} /></div></div>
        </div>
        <div className="space-y-1"><Label>{optometryText("notes", "Notes")}</Label><Textarea className="min-h-64 resize-y rounded-none border border-input bg-background shadow-sm" {...register("data.notes")} /></div>
      </section>
      <p className="text-xs text-muted-foreground">{optometryText("instruction", "Select Distance, Intermediate or Near to link the axis dials to the corresponding row. Total PD is calculated from both half-PDs. Transposition applies to all complete rows.")}</p>
      <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" size="sm" onClick={calculateAdditions}>{t("optical.tools.calculateAdditions")}</Button><Button type="button" variant="outline" size="sm" onClick={copyOdToOs}>{t("optical.tools.copyOdToOs")}</Button></div>
      <fieldset className="flex flex-wrap items-center gap-4 border-t pt-4"><legend className="pr-3 text-sm font-semibold">{optometryText("source", "Source")}</legend>{source.map(([sourceValue, label]) => <label key={sourceValue} className="flex items-center gap-2 text-sm"><input type="radio" value={sourceValue} {...register("data.source")} />{label}</label>)}</fieldset>
    </section>;
  };
  const form = (
        <form ref={formRef} onSubmit={save} className={inline ? "crm-sheet-form crm-sheet-form--" + definition.kind : definition.kind === "optometry" ? "space-y-6" : "mt-6 space-y-6"} data-sheet-readonly={inline && readOnly || undefined}>
          {inline && definition.kind === "examination" && <aside className="crm-sheet-exam-controls">{inlineActions()}{recordedDateField()}</aside>}
          {isLensWorkbench && <ContactLensWorkbench
            customerId={customerId} model={lensModel} onChange={setLensModel} tab={lensTab} onTab={onLensTab ?? (() => {})}
            editing={!readOnly && !isSubmitting} controls={readOnly ? lensCommands : lensModel ? inlineActions() : <button type="button" className="crm-sheet-command" onClick={onClose}>{t("common.cancel")}</button>}
            onDocuments={onLensDocuments}
            operator={<label className="cl-field"><span>{t("optical.form.practitioner")}</span><input
              readOnly={readOnly || isSubmitting} maxLength={150} {...register("practitioner", {required:t("optical.form.errors.practitionerRequired")})} />
              {errors.practitioner && <small role="alert">{errors.practitioner.message}</small>}</label>}
            date={recordedDateField()}
          />}
          <fieldset disabled={isSubmitting || readOnly} className={inline ? "crm-sheet-fields" : "space-y-5"}>
            {definition.kind === "optometry" ? renderOptometrySheet() : <>
            {inline && definition.kind === "examination" && renderExaminationGrids()}
            <div className={inline ? "crm-sheet-link-meta" : "contents"}>
            {!isLensWorkbench && <div className={inline ? "crm-sheet-meta-fields" : "grid sm:grid-cols-2 gap-4"}>
              {(!inline || definition.kind !== "examination") && recordedDateField()}
              <div>
                <Label htmlFor="optical-practitioner">
                  {t("optical.form.practitioner")}
                </Label>
                <Input
                  id="optical-practitioner"
                  maxLength={150}
                  placeholder={t("optical.form.placeholderText")}
                  {...register("practitioner", {
                    required: t("optical.form.errors.practitionerRequired"),
                  })}
                />
                {errors.practitioner && (
                  <p role="alert">{errors.practitioner.message}</p>
                )}
              </div>
            </div>}
            {["examination", "prescription"].includes(definition.kind) && (
              <Controller
                name="source_record_id"
                control={control}
                render={({ field }) => (
                  <OpticalRecordPicker
                    customerId={customerId}
                    value={field.value}
                    onChange={field.onChange}
                    kinds={
                      definition.kind === "examination"
                        ? ["optometry"]
                        : ["optometry", "examination"]
                    }
                    finalized
                    label={t("optical.form.sourceRecordLabel")}
                  />
                )}
              />
            )}
            {links && (
              <div className="space-y-2">
                <Label htmlFor="optical-rx">
                  {t("optical.form.linkedPrescriptionLabel")}
                </Label>
                <select
                  id="optical-rx"
                  className={selectStyle}
                  {...register("prescription_id")}
                >
                  <option value="">
                    {t("optical.form.noLinkedPrescription")}
                  </option>
                  {record?.prescription_id &&
                    !prescriptions.data?.data.some(
                      (r) => r.id === record.prescription_id,
                    ) && (
                      <option value={record.prescription_id}>
                        {t("optical.form.prescriptionOption", {
                          id: record.prescription_id,
                        })}
                      </option>
                    )}
                  {prescriptions.data?.data.map((rx) => (
                    <option
                      key={rx.id}
                      value={rx.id}
                      disabled={rx.amendment?.status === "finalized"}
                    >
                      {t("optical.form.prescriptionOptionLine", {
                        id: rx.id,
                        date: formatDate(rx.recorded_on),
                        revision: rx.revision,
                      })}
                      {rx.amendment?.status === "finalized"
                        ? t("optical.supersededSuffix")
                        : ""}
                    </option>
                  ))}
                </select>
                {prescriptions.error && (
                  <p role="alert">{translateError(prescriptions.error)}</p>
                )}
                <div className="flex gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={rxPage <= 1}
                    onClick={() => setRxPage((p) => p - 1)}
                  >
                    {t("optical.form.previousPrescriptions")}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={rxPage >= (prescriptions.data?.last_page || 1)}
                    onClick={() => setRxPage((p) => p + 1)}
                  >
                    {t("optical.form.morePrescriptions")}
                  </Button>
                </div>
              </div>
            )}
            </div>
            {!inline && definition.kind === "examination" && renderExaminationGrids()}
            {inline && definition.kind === "examination" && <div className="crm-sheet-field crm-sheet-notes"><Label htmlFor="optical-observations">{t("optical.field.observations")}</Label><Textarea id="optical-observations" maxLength={definition.fields.observations?.maxLength} {...register("data.observations")} /></div>}
            {usesEyePanels ? (inline ?
              <details className="crm-sheet-extra">
                <summary>{t("optical.sheetUi.additionalMeasurements")}</summary>
                <div className="crm-sheet-method-pair">
                  <section><h3>{t("optical.form.rightEye")}</h3>{renderFields(odFields,"sm:grid-cols-3",false)}</section>
                  <section><h3>{t("optical.form.leftEye")}</h3>{renderFields(osFields,"sm:grid-cols-3",false)}</section>
                </div>
                {!!sharedFields.length && <section><h3>{t("optical.form.sharedMeasurements")}</h3>{renderFields(sharedFields,"sm:grid-cols-2")}</section>}
              </details> :
              <section className="space-y-4" aria-label={t("optical.form.clinicalMeasurements")}>
                <div className="grid gap-4 xl:grid-cols-2">
                  <section className="rounded-lg border bg-card p-4">
                    <h3 className="mb-4 font-semibold">{t("optical.form.rightEye")}</h3>
                    {renderEyeGoniometer("od")}
                    {renderFields(odFields, "sm:grid-cols-3", false)}
                  </section>
                  <section className="rounded-lg border bg-card p-4">
                    <h3 className="mb-4 font-semibold">{t("optical.form.leftEye")}</h3>
                    {renderEyeGoniometer("os")}
                    {renderFields(osFields, "sm:grid-cols-3", false)}
                  </section>
                </div>
                {!!sharedFields.length && (
                  <section className="rounded-lg border bg-muted/20 p-4">
                    <h3 className="mb-4 font-semibold">{t("optical.form.sharedMeasurements")}</h3>
                    {renderFields(sharedFields, "sm:grid-cols-2")}
                  </section>
                )}
              </section>
            ) : renderFields(fields)}
            {canUsePrescriptionTools && !readOnly && (
              <section className="space-y-3 rounded-lg border bg-muted/20 p-4" aria-label={t("optical.tools.title")}>
                <div><h3 className="font-medium">{t("optical.tools.title")}</h3><p className="text-sm text-muted-foreground">{t("optical.tools.description")}</p></div>
                <div className="flex flex-wrap gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={() => transposeEye("od")}>{t("optical.tools.transposeOd")}</Button>
                  <Button type="button" variant="outline" size="sm" onClick={() => transposeEye("os")}>{t("optical.tools.transposeOs")}</Button>
                  <Button type="button" variant="outline" size="sm" onClick={calculateAdditions}>{t("optical.tools.calculateAdditions")}</Button>
                  <Button type="button" variant="outline" size="sm" onClick={copyOdToOs}>{t("optical.tools.copyOdToOs")}</Button>
                </div>
              </section>
            )}
            {definition.kind === "contact_lens" && !readOnly && (
              <section className="space-y-2 rounded-lg border bg-muted/20 p-4" aria-label={t("optical.tools.keratometryTitle")}>
                <div><h3 className="font-medium">{t("optical.tools.keratometryTitle")}</h3><p className="text-sm text-muted-foreground">{t("optical.tools.keratometryDescription")}</p></div>
                <div className="flex max-w-sm items-end gap-2"><div className="flex-1"><Label htmlFor="keratometry-diopters">{t("optical.tools.keratometryDiopters")}</Label><Input id="keratometry-diopters" type="number" min="0" step="0.01" value={keratometryDiopters} onChange={(event) => setKeratometryDiopters(event.target.value)} /></div><output className="min-w-24 pb-2 text-sm font-medium">{keratometryRadius === null ? "—" : `${keratometryRadius} mm`}</output></div>
                <Button type="button" variant="outline" size="sm" onClick={calculateVertexConversion}>{t("optical.tools.convertVertex")}</Button>
              </section>
            )}
            </>}
          </fieldset>
          {message && (
            <p role="alert" className="text-destructive">
              {message}
            </p>
          )}
          {!readOnly && !inline && <div className={inline ? "crm-sheet-form-actions" : "flex flex-wrap gap-3"}>
            {definition.kind === "optometry" && <Button type="button" variant="outline" onClick={() => window.print()}>{optometryText("printPdf", "Print / PDF")}</Button>}
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? t("common.saving") : t("optical.form.saveDraft")}
            </Button>
            {!inline && definition.kind === "optometry" && !record && <Button type="button" variant="secondary" disabled={isSubmitting} onClick={() => {
              setRecallDays({ first: "", second: "" });
              setIntermediateAdd({ od: "", os: "" });
              reset({ recorded_on: new Date().toLocaleDateString("en-CA"), practitioner: "", prescription_id: "", source_record_id: null, data: {} });
              setActiveUsage("distance");
              setMessage("");
            }}>{optometryText("newPrescription", "New prescription")}</Button>}
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={onClose}
            >
              {t("common.cancel")}
            </Button>
          </div>}
        </form>
  );
  if (inline) return form;
  return (
    <Sheet open onOpenChange={(open) => { if (!open && !isSubmitting) onClose(); }}>
      <SheetContent className="h-dvh w-screen max-w-none overflow-y-auto rounded-none border-l p-4 sm:max-w-none sm:p-6">
        <SheetHeader className={definition.kind === "optometry" ? "sr-only" : undefined}>
          <SheetTitle>{record ? t("optical.form.editDraft") : t("optical.form.newRecord", { kind: kindLabel() })}</SheetTitle>
          <SheetDescription>{t("optical.form.description")}</SheetDescription>
        </SheetHeader>
        {form}
      </SheetContent>
    </Sheet>
  );
}
