import "./customer-desktop.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { api } from "@/auth/session";
import { useTranslation } from "@/i18n";
import { ApiError } from "../../../../contracts/session";
import type { Customer, Municipality } from "../../../../contracts/customers";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { TerritoryAutocomplete } from "@/components/territory-autocomplete";
import { HealthCardScanner } from "@/components/health-card-scanner";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
type Values = {
  first_name: string;
  last_name: string;
  date_of_birth: string;
  phone: string;
  email: string;
  street_address: string;
  city: string;
  postal_code: string;
  sex: string;
  title: string;
  fiscal_code: string;
  birth_country_code: string;
  birth_municipality_id: string;
  birth_place: string;
  birth_province_code: string;
  residence_country_code: string;
  residence_municipality_id: string;
  residence_province_code: string;
  billing_name: string;
  billing_fiscal_code: string;
  billing_vat_number: string;
  billing_pec: string;
  billing_recipient_code: string;
  billing_street_address: string;
  billing_city: string;
  billing_postal_code: string;
  billing_country_code: string;
  billing_municipality_id: string;
  billing_province_code: string;
  secondary_last_name: string;
  customer_group: string;
  secondary_phone: string;
  fax: string;
  profile_language: string;
  occupation: string;
  vision_problem: string;
  hobby: string;
  referral_source: string;
  promotion: string;
  referred_by: string;
  tags_attributes: string;
  confidential_notes: string;
};

type ProfileExtraField = Exclude<keyof Values,
  | "first_name" | "last_name" | "date_of_birth" | "phone" | "email" | "street_address" | "city" | "postal_code" | "sex" | "title" | "fiscal_code"
  | "birth_country_code" | "birth_municipality_id" | "birth_place" | "birth_province_code" | "residence_country_code" | "residence_municipality_id" | "residence_province_code"
  | "billing_name" | "billing_fiscal_code" | "billing_vat_number" | "billing_pec" | "billing_recipient_code" | "billing_street_address" | "billing_city" | "billing_postal_code" | "billing_country_code" | "billing_municipality_id" | "billing_province_code"
>;

const PROFILE_EXTRA_STORAGE_KEYS: Record<ProfileExtraField, string> = {
  secondary_last_name: "Secondary last name",
  customer_group: "Customer group",
  secondary_phone: "Phone 2",
  fax: "Fax",
  profile_language: "Preferred language",
  occupation: "Occupation",
  vision_problem: "Vision problem",
  hobby: "Hobby",
  referral_source: "Referral source",
  promotion: "Promotion",
  referred_by: "Referred by",
  tags_attributes: "Tags / attributes",
  confidential_notes: "Confidential notes",
};
const FIELD_KEYS: Record<keyof Values, string> = {
  first_name: "customers.field.first_name",
  last_name: "customers.field.last_name",
  date_of_birth: "customers.field.date_of_birth",
  phone: "customers.field.phone",
  email: "customers.field.email",
  street_address: "customers.field.street_address",
  city: "customers.field.city",
  postal_code: "customers.field.postal_code",
  sex: "customers.field.sex",
  title: "customers.field.title",
  fiscal_code: "customers.field.fiscal_code",
  birth_country_code: "customers.field.birth_country_code",
  birth_municipality_id: "customers.field.birth_municipality_id",
  birth_place: "customers.field.birth_place",
  birth_province_code: "customers.field.birth_province_code",
  residence_country_code: "customers.field.residence_country_code",
  residence_municipality_id: "customers.field.residence_municipality_id",
  residence_province_code: "customers.field.residence_province_code",
  billing_name: "customers.field.billing_name",
  billing_fiscal_code: "customers.field.billing_fiscal_code",
  billing_vat_number: "customers.field.billing_vat_number",
  billing_pec: "customers.field.billing_pec",
  billing_recipient_code: "customers.field.billing_recipient_code",
  billing_street_address: "customers.field.billing_street_address",
  billing_city: "customers.field.billing_city",
  billing_postal_code: "customers.field.billing_postal_code",
  billing_country_code: "customers.field.billing_country_code",
  billing_municipality_id: "customers.field.billing_municipality_id",
  billing_province_code: "customers.field.billing_province_code",
  secondary_last_name: "customers.field.secondary_last_name",
  customer_group: "customers.field.customer_group",
  secondary_phone: "customers.field.secondary_phone",
  fax: "customers.field.fax",
  profile_language: "customers.field.profile_language",
  occupation: "customers.field.occupation",
  vision_problem: "customers.field.vision_problem",
  hobby: "customers.field.hobby",
  referral_source: "customers.field.referral_source",
  promotion: "customers.field.promotion",
  referred_by: "customers.field.referred_by",
  tags_attributes: "customers.field.tags_attributes",
  confidential_notes: "customers.field.confidential_notes",
};

const PROFILE_EXTRA_FIELDS = Object.keys(PROFILE_EXTRA_STORAGE_KEYS) as ProfileExtraField[];

function formValuesFor(customer?: Customer): Values {
  const standard = Object.fromEntries(
    Object.keys(FIELD_KEYS)
      .filter((key) => !PROFILE_EXTRA_FIELDS.includes(key as ProfileExtraField))
      .map((key) => [key, customer?.[key as keyof Customer] ?? ""]),
  );
  const extras = Object.fromEntries(
    PROFILE_EXTRA_FIELDS.map((field) => [field, customer?.custom_fields?.[PROFILE_EXTRA_STORAGE_KEYS[field]] ?? ""]),
  );

  return {
    ...standard,
    ...extras,
    // The reference workflow is Italy-first. Keeping the country explicit
    // makes the municipality selector predictable for a new customer.
    residence_country_code: standard.residence_country_code || "IT",
    birth_country_code: standard.birth_country_code || "IT",
  } as Values;
}
export default function CustomerForm({
  customer,
  onClose,
  onSaved,
  inline = false,
}: {
  customer?: Customer;
  onClose: () => void;
  onSaved: (c: Customer) => void;
  /** Render the same complete editor in a customer workspace instead of a Sheet. */
  inline?: boolean;
}) {
  const { t, translateError } = useTranslation();
  const [creationKey] = useState(() => crypto.randomUUID());
  const [message, setMessage] = useState("");
  const [messageKey, setMessageKey] = useState<string | null>(null);
  const [duplicates, setDuplicates] = useState<Customer[]>([]);
  const [distinct, setDistinct] = useState(false);
  const [billingOpen, setBillingOpen] = useState(() => Boolean(customer && [
    customer.billing_name,
    customer.billing_fiscal_code,
    customer.billing_vat_number,
    customer.billing_pec,
    customer.billing_recipient_code,
    customer.billing_street_address,
    customer.billing_city,
  ].some(Boolean)));
  const schema = useMemo(
    () =>
      z.object({
        first_name: z
          .string()
          .trim()
          .min(1, t("customers.error.firstNameRequired"))
          .max(100),
        last_name: z
          .string()
          .trim()
          .min(1, t("customers.error.lastNameRequired"))
          .max(100),
        date_of_birth: z.string(),
        phone: z.string().max(40),
        email: z.union([z.email(), z.literal("")]),
        street_address: z.string().max(255),
        city: z.string().max(100),
        postal_code: z.string().max(32),
        sex: z.string().max(40),
        title: z.string().max(30),
        fiscal_code: z.union([z.string().trim().length(16), z.literal("")]),
        birth_country_code: z.string().max(2),
        birth_municipality_id: z.string(),
        birth_place: z.string().max(150),
        birth_province_code: z.string().max(3),
        residence_country_code: z.string().max(2),
        residence_municipality_id: z.string(),
        residence_province_code: z.string().max(3),
        billing_name: z.string().max(200),
        billing_fiscal_code: z.union([z.string().trim().length(16), z.literal("")]),
        billing_vat_number: z.string().max(32),
        billing_pec: z.union([z.email(), z.literal("")]),
        billing_recipient_code: z.string().max(7),
        billing_street_address: z.string().max(255),
        billing_city: z.string().max(100),
        billing_postal_code: z.string().max(32),
        billing_country_code: z.string().max(2),
        billing_municipality_id: z.string(),
        billing_province_code: z.string().max(3),
        secondary_last_name: z.string().max(100),
        customer_group: z.string().max(100),
        secondary_phone: z.string().max(40),
        fax: z.string().max(40),
        profile_language: z.string().max(60),
        occupation: z.string().max(120),
        vision_problem: z.string().max(255),
        hobby: z.string().max(120),
        referral_source: z.string().max(120),
        promotion: z.string().max(120),
        referred_by: z.string().max(150),
        tags_attributes: z.string().max(1000),
        confidential_notes: z.string().max(4000),
      }),
    [t],
  );
  const labels = useMemo(
    () =>
      Object.fromEntries(
        Object.entries(FIELD_KEYS).map(([key, labelKey]) => [
          key,
          t(labelKey),
        ]),
      ) as Record<keyof Values, string>,
    [t],
  );
  const defaults = useMemo(() => formValuesFor(customer), [customer]);
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    reset,
    control,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: defaults,
  });
  const formValues = useWatch({ control }) ?? defaults;
  const labelFor = (key: keyof Values) => labels[key];
  const inputType = (key: keyof Values) =>
    key === "date_of_birth"
      ? "date"
      : key === "email" || key === "billing_pec"
        ? "email"
        : key === "phone"
          ? "tel"
          : "text";
  const formInput = (key: keyof Values, className = "") => {
    const provinceCode = key === "birth_province_code" || key === "residence_province_code" || key === "billing_province_code";
    return <div className={className} key={key}>
      <Label htmlFor={"customer-form-" + key}>{labelFor(key)}</Label>
      <Input
        id={"customer-form-" + key}
        type={inputType(key)}
        readOnly={key === "fiscal_code"}
        maxLength={key === "birth_province_code" || key === "residence_province_code" || key === "billing_province_code" ? 3 : undefined}
        placeholder={provinceCode ? t("customers.provinceCodePlaceholder") : undefined}
        {...register(key)}
        aria-invalid={!!errors[key]}
        aria-describedby={errors[key] ? key + "-error" : undefined}
      />
      {errors[key] && (
        <p id={key + "-error"} role="alert" className="text-sm text-destructive">
          {errors[key]?.message}
        </p>
      )}
    </div>;
  };

  const formSelect = (key: keyof Values, options: Array<[string, string]>, className = "") => (
    <div className={className} key={key}>
      <Label htmlFor={"customer-form-" + key}>{labelFor(key)}</Label>
      <select
        id={"customer-form-" + key}
        className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
        {...register(key)}
      >
        {options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      {errors[key] && <p id={key + "-error"} role="alert" className="text-sm text-destructive">{errors[key]?.message}</p>}
    </div>
  );
  const [taxCodeError, setTaxCodeError] = useState("");
  const taxCodeRequest = useRef(0);
  // Italy is the default country in the form, not a fiscal place by itself.
  // A valid Italian Codice Fiscale can only be calculated once a mapped birth
  // municipality has been selected. Foreign fiscal-place mappings are not
  // currently part of the approved catalogue, so do not send a request that
  // the server must reject.
  const hasMappedItalianBirthPlace = formValues.birth_country_code === "IT"
    && Boolean(formValues.birth_municipality_id);
  const canGenerateFiscalCode = Boolean(
    (formValues.first_name ?? "").trim()
    && (formValues.last_name ?? "").trim()
    && formValues.date_of_birth
    && ["female", "f", "male", "m"].includes((formValues.sex ?? "").toLowerCase())
    && hasMappedItalianBirthPlace,
  );
  const generateFiscalCode = useCallback(async (requestId: number) => {
    try {
      const result = await api.post<{ data: { fiscal_code: string } }>(
        "/customers/identity/fiscal-code",
        {
          first_name: formValues.first_name,
          last_name: formValues.last_name,
          date_of_birth: formValues.date_of_birth,
          sex: formValues.sex,
          birth_country_code: formValues.birth_country_code || null,
          birth_municipality_id: formValues.birth_municipality_id
            ? Number(formValues.birth_municipality_id)
            : null,
        },
      );
      if (taxCodeRequest.current === requestId) {
        setValue("fiscal_code", result.data.fiscal_code, { shouldDirty: true });
        setTaxCodeError("");
      }
    } catch (error) {
      if (taxCodeRequest.current === requestId) {
        setTaxCodeError(error instanceof Error ? error.message : "Unable to generate fiscal code.");
      }
    }
  }, [
    formValues.birth_country_code,
    formValues.birth_municipality_id,
    formValues.date_of_birth,
    formValues.first_name,
    formValues.last_name,
    formValues.sex,
    setValue,
  ]);
  useEffect(() => {
    if (!canGenerateFiscalCode) return;
    const requestId = ++taxCodeRequest.current;
    const timer = window.setTimeout(() => { void generateFiscalCode(requestId); }, 300);
    return () => window.clearTimeout(timer);
  }, [canGenerateFiscalCode, generateFiscalCode]);

  const age = useMemo(() => {
    if (!formValues.date_of_birth) return "";
    const birth = new Date(formValues.date_of_birth + "T00:00:00");
    if (Number.isNaN(birth.getTime())) return "";
    const today = new Date();
    let years = today.getFullYear() - birth.getFullYear();
    if (today.getMonth() < birth.getMonth() || (today.getMonth() === birth.getMonth() && today.getDate() < birth.getDate())) years--;
    return years >= 0 ? String(years) : "";
  }, [formValues.date_of_birth]);

  const importedExtras = Object.entries(customer?.custom_fields ?? {}).filter(
    ([key]) => !Object.values(PROFILE_EXTRA_STORAGE_KEYS).includes(key),
  );
  const profileCustomFields = (values: Values) => {
    const combined = { ...(customer?.custom_fields ?? {}) };
    for (const field of PROFILE_EXTRA_FIELDS) {
      const key = PROFILE_EXTRA_STORAGE_KEYS[field];
      const value = values[field].trim();
      if (value) combined[key] = value;
      else delete combined[key];
    }
    return combined;
  };
  const customerPayload = (values: Values) => {
    const profile = Object.fromEntries(
      Object.entries(values)
        .filter(([key]) => !PROFILE_EXTRA_FIELDS.includes(key as ProfileExtraField))
        .map(([key, value]) => [key, value === "" ? null : value]),
    );

    return {
      ...profile,
      fiscal_code: values.fiscal_code || null,
      billing_fiscal_code: values.billing_fiscal_code || null,
      birth_municipality_id: values.birth_municipality_id ? Number(values.birth_municipality_id) : null,
      residence_municipality_id: values.residence_municipality_id ? Number(values.residence_municipality_id) : null,
      billing_municipality_id: values.billing_municipality_id ? Number(values.billing_municipality_id) : null,
      custom_fields: profileCustomFields(values),
      replace_custom_fields: true,
    };
  };
  const save = handleSubmit(async (values) => {
    setMessage("");
    setMessageKey(null);
    try {
      const matches = await api.post<{ data: Customer[] }>(
        "/customers/duplicate-check",
        { ...customerPayload(values), exclude_id: customer?.id },
      );
      setDuplicates(matches.data);
      if (matches.data.length && !distinct) {
        setMessageKey("customers.reviewMatches");
        return;
      }
      const result = await api.request<{ data: Customer }>(
        "/customers" + (customer ? "/" + customer.id : ""),
        {
          method: customer ? "PATCH" : "POST",
          body: JSON.stringify({
            ...customerPayload(values),
            creation_key: creationKey,
            version: customer?.version,
            confirm_distinct: distinct,
          }),
        },
      );
      // Keep the embedded form in sync after a successful save.  The Sheet
      // variant closes immediately, while the workspace variant stays open.
      reset(formValuesFor(result.data));
      onSaved(result.data);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : t("customers.saveFailed"));
      if (e instanceof ApiError)
        for (const [field, messages] of Object.entries(e.errors))
          if (field in FIELD_KEYS)
            setError(field as keyof Values, {
              message: translateError(messages[0]),
            });
    }
  });
  const editor = (
        <form noValidate onSubmit={save} className="crm-customer-form space-y-3">
          <fieldset onChange={() => { setDistinct(false); setTaxCodeError(""); }} disabled={isSubmitting} className="space-y-3">
            <section className="rounded-md border bg-muted/10 p-3">
              <h3 className="mb-3 font-medium">{t("customers.section.personal")}</h3>
              <div className="grid grid-cols-1 gap-x-3 gap-y-2 sm:grid-cols-6 xl:grid-cols-12">
                {formSelect("title", [["", "—"], ["Mr.", "Mr."], ["Ms.", "Ms."], ["Dr.", "Dr."], ["Prof.", "Prof."]], "xl:col-span-1")}
                {formInput("last_name", "xl:col-span-2")}
                {formInput("first_name", "xl:col-span-2")}
                {formInput("secondary_last_name", "xl:col-span-2")}
                {formSelect("customer_group", [["", "—"], ["active", t("customers.group.active")], ["ecommerce", t("customers.group.ecommerce")], ["occasional", t("customers.group.occasional")], ["inactive", t("customers.group.inactive")]], "xl:col-span-2")}
                <div className="xl:col-span-3">
                  <Label htmlFor="customer-form-fiscal_code">{labelFor("fiscal_code")}</Label>
                  <div className="flex gap-2">
                    <Input id="customer-form-fiscal_code" readOnly value={formValues.fiscal_code} aria-describedby="customer-fiscal-code-help" />
                    <input type="hidden" {...register("fiscal_code")} />
                    <HealthCardScanner disabled={isSubmitting} onScanned={(fiscalCode) => setValue("fiscal_code", fiscalCode, { shouldDirty: true })} />
                  </div>
                </div>

                {formSelect("sex", [["", "—"], ["male", t("customers.sex.male")], ["female", t("customers.sex.female")], ["other", t("customers.sex.other")]], "xl:col-span-1")}
                {formInput("street_address", "xl:col-span-3")}
                <div className="xl:col-span-3">
                  <TerritoryAutocomplete
                    kind="country"
                    label={labelFor("residence_country_code")}
                    value={formValues.residence_country_code}
                    initial={formValues.residence_country_code === "IT" ? "Italy" : formValues.residence_country_code}
                    loadAllOnOpen
                    placeholder={t("customers.placeholder.residenceCountry")}
                    emptyMessage={t("customers.territory.noCountries")}
                    loadErrorMessage={t("customers.territory.loadError")}
                    disabled={isSubmitting}
                    onChange={(value) => setValue("residence_country_code", String(value ?? ""), { shouldDirty: true })}
                    onSelected={(option) => {
                      if (!option) return;
                      const country = option as { code: string };
                      setValue("residence_country_code", country.code, { shouldDirty: true });
                      setValue("city", "", { shouldDirty: true });
                      setValue("residence_municipality_id", "", { shouldDirty: true });
                      setValue("residence_province_code", "", { shouldDirty: true });
                    }}
                  />
                </div>
                <div className="xl:col-span-3">
                  {formValues.residence_country_code === "IT" ? <TerritoryAutocomplete
                    key={"residence-city-" + formValues.residence_country_code}
                    kind="municipality"
                    label={labelFor("city")}
                    value={formValues.residence_municipality_id}
                    initial={customer?.residence_municipality?.name ?? formValues.city}
                    countryCode="IT"
                    placeholder={t("customers.placeholder.italianCity")}
                    emptyMessage={t("customers.territory.noItalianCities")}
                    loadErrorMessage={t("customers.territory.loadError")}
                    disabled={isSubmitting}
                    onChange={(value) => {
                      setValue("residence_municipality_id", value ? String(value) : "", { shouldDirty: true });
                      if (!value) setValue("city", "", { shouldDirty: true });
                    }}
                    onSelected={(option) => {
                      if (!option) return;
                      const municipality = option as Municipality;
                      setValue("city", municipality.name, { shouldDirty: true });
                      setValue("residence_municipality_id", String(municipality.id), { shouldDirty: true });
                      setValue("residence_province_code", municipality.province_code ?? "", { shouldDirty: true });
                      setValue("residence_country_code", "IT", { shouldDirty: true });
                    }}
                  /> : <div className="space-y-1"><Label htmlFor="customer-form-city">{labelFor("city")}</Label><Input id="customer-form-city" placeholder={t("customers.placeholder.foreignCity")} {...register("city")} /></div>}
                </div>
                {formInput("postal_code", "xl:col-span-1")}
                {formInput("residence_province_code", "xl:col-span-1")}

                {formInput("date_of_birth", "xl:col-span-2")}
                <div className="xl:col-span-1">
                  <Label htmlFor="customer-form-age">{t("customers.field.age")}</Label>
                  <Input id="customer-form-age" readOnly value={age} />
                </div>
                <div className="xl:col-span-2">
                  <TerritoryAutocomplete
                    kind="country"
                    label={labelFor("birth_country_code")}
                    value={formValues.birth_country_code}
                    initial={formValues.birth_country_code === "IT" ? "Italy" : formValues.birth_country_code}
                    loadAllOnOpen
                    placeholder={t("customers.placeholder.birthCountry")}
                    emptyMessage={t("customers.territory.noCountries")}
                    loadErrorMessage={t("customers.territory.loadError")}
                    disabled={isSubmitting}
                    onChange={(value) => setValue("birth_country_code", String(value ?? ""), { shouldDirty: true })}
                    onSelected={(option) => {
                      if (!option) return;
                      const country = option as { code: string };
                      setValue("birth_country_code", country.code, { shouldDirty: true });
                      setValue("birth_municipality_id", "", { shouldDirty: true });
                      setValue("birth_place", "", { shouldDirty: true });
                      setValue("birth_province_code", "", { shouldDirty: true });
                    }}
                  />
                </div>
                <div className="xl:col-span-4">
                  {formValues.birth_country_code === "IT" ? <TerritoryAutocomplete
                    key={"birth-municipality-" + formValues.birth_country_code}
                    kind="municipality"
                    label={labelFor("birth_municipality_id")}
                    value={formValues.birth_municipality_id}
                    initial={customer?.birth_municipality?.name ?? formValues.birth_place}
                    countryCode="IT"
                    placeholder={t("customers.placeholder.italianBirthMunicipality")}
                    emptyMessage={t("customers.territory.noItalianCities")}
                    loadErrorMessage={t("customers.territory.loadError")}
                    disabled={isSubmitting}
                    onChange={(value) => {
                      setValue("birth_municipality_id", value ? String(value) : "", { shouldDirty: true });
                      if (!value) setValue("birth_place", "", { shouldDirty: true });
                    }}
                    onSelected={(option) => {
                      if (!option) return;
                      const municipality = option as Municipality;
                      setValue("birth_municipality_id", String(municipality.id), { shouldDirty: true });
                      setValue("birth_place", municipality.name, { shouldDirty: true });
                      setValue("birth_province_code", municipality.province_code ?? "", { shouldDirty: true });
                      setValue("birth_country_code", "IT", { shouldDirty: true });
                    }}
                  /> : formInput("birth_place")}
                </div>
                {formInput("birth_province_code", "xl:col-span-1")}

                {formInput("phone", "xl:col-span-2")}
                {formInput("secondary_phone", "xl:col-span-2")}
                {formInput("fax", "xl:col-span-2")}
                {formInput("email", "xl:col-span-3")}
                <p id="customer-fiscal-code-help" className="self-end pb-2 text-xs text-muted-foreground xl:col-span-3">{t("customers.taxCodeAutomaticHint")}</p>
              </div>
              {canGenerateFiscalCode && taxCodeError && <p role="alert" className="mt-2 text-sm text-destructive">{taxCodeError}</p>}
            </section>

            <details className="rounded-md border bg-card p-3">
              <summary className="cursor-pointer font-medium">{t("customers.section.additional")}</summary>
              <div className="mt-3 grid grid-cols-1 gap-x-3 gap-y-2 sm:grid-cols-2 xl:grid-cols-4">
                {formInput("profile_language")}
                {formInput("occupation")}
                {formInput("vision_problem")}
                {formInput("hobby")}
                {formInput("referral_source")}
                {formInput("promotion")}
                {formInput("referred_by")}
                {formInput("tags_attributes")}
                {formInput("confidential_notes", "sm:col-span-2 xl:col-span-4")}
              </div>
            </details>

            {importedExtras.length > 0 && <section className="rounded-md border bg-card p-3">
              <h3 className="font-medium">{t("customers.additionalInformation")}</h3>
              <dl className="mt-2 grid gap-2 sm:grid-cols-2">
                {importedExtras.map(([key, value]) => <div key={key} className="min-w-0 border border-border">
                  <dt className="bg-muted px-2 py-1 text-xs font-semibold break-words">{key}</dt>
                  <dd className="px-2 py-1 break-words">{value}</dd>
                </div>)}
              </dl>
            </section>}
            <section className="space-y-3 rounded-md border bg-card p-3">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-medium">{t("customers.section.billing")}</h3>
                  <p className="text-sm text-muted-foreground">{t("customers.billingHint")}</p>
                </div>
                <Button type="button" variant="outline" onClick={() => setBillingOpen((open) => !open)}>
                  {billingOpen ? t("customers.hideBillingDetails") : t("customers.addBillingDetails")}
                </Button>
              </div>
              {billingOpen && <div className="grid grid-cols-1 gap-x-3 gap-y-2 sm:grid-cols-2 xl:grid-cols-4">
                  {formInput("billing_name", "sm:col-span-2")}
                  {formInput("billing_fiscal_code")}
                  {formInput("billing_vat_number")}
                  {formInput("billing_pec")}
                  {formInput("billing_recipient_code")}
                  {formInput("billing_street_address", "sm:col-span-2")}
                  {formInput("billing_city")}
                  {formInput("billing_postal_code")}
                  <TerritoryAutocomplete
                    kind="country"
                    label={labelFor("billing_country_code")}
                    value={formValues.billing_country_code}
                    initial={customer?.billing_country_code === "IT" ? "Italy" : customer?.billing_country_code}
                    disabled={isSubmitting}
                    onChange={(value) => setValue("billing_country_code", String(value ?? ""), { shouldDirty: true })}
                  />
                  <TerritoryAutocomplete
                    kind="municipality"
                    label={labelFor("billing_municipality_id")}
                    value={formValues.billing_municipality_id}
                    initial={customer?.billing_municipality?.name}
                    disabled={isSubmitting}
                    onChange={(value) => setValue("billing_municipality_id", value ? String(value) : "", { shouldDirty: true })}
                  />
                  {formInput("billing_province_code")}
                </div>}
            </section>
          </fieldset>
          {duplicates.length > 0 && (
            <div className="border rounded-lg p-4 space-y-3">
              <h3 className="font-semibold">
                {t("customers.possibleDuplicates")}
              </h3>
              <ul className="space-y-2">
                {duplicates.map((c) => (
                  <li key={c.id}>
                    <Link
                      className="underline"
                      target="_blank"
                      rel="noopener"
                      to={"/customers/" + c.id}
                    >
                      {c.first_name} {c.last_name}
                    </Link>
                    <p className="text-sm text-muted-foreground">
                      {c.email} · {c.phone} · {c.status}
                    </p>
                  </li>
                ))}
              </ul>
              <div className="flex items-start gap-2">
                <Checkbox
                  id="distinct-customer"
                  checked={distinct}
                  onCheckedChange={(v) => setDistinct(v === true)}
                />
                <Label htmlFor="distinct-customer">
                  {t("customers.confirmDistinct")}
                </Label>
              </div>
            </div>
          )}
          {message && (
            <p role="alert" className="text-destructive">
              {message}
            </p>
          )}
          {messageKey && (
            <p role="alert" className="text-destructive">
              {t(messageKey)}
            </p>
          )}
          <div className="flex gap-3">
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? t("common.saving") : t("customers.save")}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={isSubmitting}
              onClick={() => {
                if (inline) reset(defaults);
                else onClose();
              }}
            >
              {t("common.cancel")}
            </Button>
          </div>
        </form>
  );
  if (inline) {
    return (
      <section aria-label={t("customers.profile")} className="crm-customer-personal rounded-lg border bg-card p-4 shadow-sm sm:p-6">
        <div className="mb-6">
          <h2 className="text-lg font-semibold">{t("customers.profile")}</h2>
          <p className="text-sm text-muted-foreground">{t("customers.formDescription")}</p>
        </div>
        {editor}
      </section>
    );
  }
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open && !isSubmitting) onClose();
      }}
    >
      <SheetContent className="crm-customer-portal w-[calc(100vw-1.5rem)] overflow-y-auto sm:w-[94vw] sm:max-w-[1280px]">
        <SheetHeader>
          <SheetTitle>
            {customer ? t("customers.edit") : t("customers.new")}
          </SheetTitle>
          <SheetDescription>
            {t("customers.formDescription")}
          </SheetDescription>
        </SheetHeader>
        <div className="mt-6">{editor}</div>
      </SheetContent>
    </Sheet>
  );
}
