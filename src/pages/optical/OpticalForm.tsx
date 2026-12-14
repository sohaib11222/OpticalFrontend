import { useState } from "react";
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
import { OpticalAxisGoniometer } from "@/components/optical-axis-goniometer";
import { calculateAddition, copyEyeData, keratometryRadiusFromDiopters, transposeCylinder, vertexConvertedPower } from "@/lib/optical-calculations";
interface Values {
  recorded_on: string;
  practitioner: string;
  prescription_id: string;
  source_record_id: number | null;
  data: Record<string, string | number | null>;
}
const selectStyle =
  "flex h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm";
export default function OpticalForm({
  customerId,
  definition,
  record,
  onClose,
  onSaved,
}: {
  customerId: number;
  definition: OpticalDefinition;
  record?: OpticalRecord;
  onClose: () => void;
  onSaved: (record: OpticalRecord) => void;
}) {
  const [key] = useState(() => crypto.randomUUID());
  const { t, translateError, formatDate } = useTranslation();
  const [message, setMessage] = useState("");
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
  const save = handleSubmit(async (values) => {
    setMessage("");
    try {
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
            data: Object.fromEntries(
              Object.entries(values.data || {}).map(([field, value]) => [
                field,
                value === "" || value === undefined ? null : value,
              ]),
            ),
            creation_key: record ? undefined : key,
            version: record?.version,
          }),
        },
      );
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
  });
  const eyeForField = (name: string): "od" | "os" | null => {
    if (name.startsWith("od_") || name.includes("_od_") || name.endsWith("_od")) return "od";
    if (name.startsWith("os_") || name.includes("_os_") || name.endsWith("_os")) return "os";
    return null;
  };
  const fields = Object.entries(definition.fields);
  const usesEyePanels = ["optometry", "examination", "contact_lens"].includes(definition.kind);
  const odFields = fields.filter(([name]) => eyeForField(name) === "od");
  const osFields = fields.filter(([name]) => eyeForField(name) === "os");
  const sharedFields = fields.filter(([name]) => !eyeForField(name));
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
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open && !isSubmitting) onClose();
      }}
    >
      <SheetContent className="h-dvh w-screen max-w-none overflow-y-auto rounded-none border-l p-6 sm:max-w-none">
        <SheetHeader>
          <SheetTitle>
            {record
              ? t("optical.form.editDraft")
              : t("optical.form.newRecord", { kind: kindLabel() })}
          </SheetTitle>
          <SheetDescription>
            {t("optical.form.description")}
          </SheetDescription>
        </SheetHeader>
        <form onSubmit={save} className="mt-6 space-y-6">
          <fieldset disabled={isSubmitting} className="space-y-5">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <Label htmlFor="optical-date">
                  {t("optical.form.recordedOn")}
                </Label>
                <Input
                  id="optical-date"
                  type="date"
                  placeholder={t("optical.form.placeholderDate")}
                  {...register("recorded_on", {
                    required: t("optical.form.errors.recordedOnRequired"),
                  })}
                />
                {errors.recorded_on && (
                  <p role="alert">{errors.recorded_on.message}</p>
                )}
              </div>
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
            </div>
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
            {usesEyePanels ? (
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
            {canUsePrescriptionTools && (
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
            {definition.kind === "contact_lens" && (
              <section className="space-y-2 rounded-lg border bg-muted/20 p-4" aria-label={t("optical.tools.keratometryTitle")}>
                <div><h3 className="font-medium">{t("optical.tools.keratometryTitle")}</h3><p className="text-sm text-muted-foreground">{t("optical.tools.keratometryDescription")}</p></div>
                <div className="flex max-w-sm items-end gap-2"><div className="flex-1"><Label htmlFor="keratometry-diopters">{t("optical.tools.keratometryDiopters")}</Label><Input id="keratometry-diopters" type="number" min="0" step="0.01" value={keratometryDiopters} onChange={(event) => setKeratometryDiopters(event.target.value)} /></div><output className="min-w-24 pb-2 text-sm font-medium">{keratometryRadius === null ? "—" : `${keratometryRadius} mm`}</output></div>
                <Button type="button" variant="outline" size="sm" onClick={calculateVertexConversion}>{t("optical.tools.convertVertex")}</Button>
              </section>
            )}
          </fieldset>
          {message && (
            <p role="alert" className="text-destructive">
              {message}
            </p>
          )}
          <div className="flex gap-3">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? t("common.saving") : t("optical.form.saveDraft")}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={onClose}
            >
              {t("common.cancel")}
            </Button>
          </div>
        </form>
      </SheetContent>
    </Sheet>
  );
}
