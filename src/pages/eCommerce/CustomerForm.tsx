import "./customer-desktop.css";
import "./customer-profile-desktop.css";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { api } from "@/auth/session";
import { useTranslation } from "@/i18n";
import { ApiError } from "../../../../contracts/session";
import type { Customer, Municipality } from "../../../../contracts/customers";
import { cityPostalCodes, generalCityPostalCode, postalValueForCity, type PostalOrigin } from "@/lib/customer-postal-code";
import { billingFields, billingOverrideFields, initialBillingOverrides, synchronizedBilling, type BillingField } from "@/lib/customer-billing-sync";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { TerritoryAutocomplete } from "@/components/territory-autocomplete";
import { HealthCardScanner } from "@/components/health-card-scanner";
import { isFiscalCodeDecode, type FiscalCodeDecode } from "@/lib/fiscal-code";
import { createDraftSaveGate } from "@/lib/customer-draft-save";
import { formatCustomerText, formattedCustomerFields, type FormattedCustomerField } from "@/lib/customer-text-format";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
type PostalMunicipality = Municipality & { postal_codes?: string[] };
type PostalSelection = { municipalityId: string; province: string; codes: string[] };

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
  profile_mobile: string;
  profile_notes: string;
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
  profile_mobile: "Optical CRM mobile",
  profile_notes: "Optical CRM notes",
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
  profile_mobile: "customers.field.profile_mobile",
  profile_notes: "customers.field.profile_notes",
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
      .map((key) => [key, String(customer?.[key as keyof Customer] ?? "")]),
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
  readOnly = false,
  identityMount,
  actionMount,
  hideInlineIdentity = false,
  registerSaveAndLeave,
}: {
  customer?: Customer;
  onClose: () => void;
  onSaved: (c: Customer) => void;
  /** Render the same complete editor in a customer workspace instead of a Sheet. */
  inline?: boolean;
  readOnly?: boolean;
  identityMount?: HTMLElement | null;
  actionMount?: HTMLElement | null;
  /** Hide the view-only identity fields when the workspace already shows them. */
  hideInlineIdentity?: boolean;
  registerSaveAndLeave?: (save: (() => Promise<boolean>) | null) => void;
}) {
  const { t, translateError } = useTranslation();
  const formId = useId();
  const [creationKey] = useState(() => crypto.randomUUID());
  const [message, setMessage] = useState("");
  const [messageKey, setMessageKey] = useState<string | null>(null);
  const [duplicates, setDuplicates] = useState<Customer[]>([]);
  const [distinct, setDistinct] = useState(false);
  const [billingOpen, setBillingOpen] = useState(() => inline || Boolean(customer && [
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
        profile_mobile: z.string().max(40),
        profile_notes: z.string().max(4000),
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
  const storedValues = useMemo(() => formValuesFor(customer), [customer]);
  const initialOverrides = useMemo(() => initialBillingOverrides(storedValues, customer?.billing_sync_overrides), [storedValues, customer?.billing_sync_overrides]);
  const billingOverrides = useRef(initialOverrides);
  const [billingOverrideCount, setBillingOverrideCount] = useState(initialOverrides.size);
  const defaults = useMemo(() => readOnly ? storedValues : synchronizedBilling(storedValues, initialOverrides), [storedValues, initialOverrides, readOnly]);
  const markBillingOverride = (key: keyof Values) => {
    if (!billingFields.includes(key as BillingField)) return;
    for (const field of billingOverrideFields(key as BillingField)) billingOverrides.current.add(field);
    setBillingOverrideCount(billingOverrides.current.size);
  };
  const [savePending, setSavePending] = useState(false);
  const [saveGate] = useState(createDraftSaveGate);
  const {
    register,
    handleSubmit,
    setError,
    clearErrors,
    setValue,
    reset,
    getValues,
    control,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: defaults,
  });
  const formValues = useWatch({ control }) ?? defaults;
  const isSaving = isSubmitting || savePending;
  const syncBilling = useCallback(() => {
    if (readOnly) return;
    const current = getValues();
    const synced = synchronizedBilling(current, billingOverrides.current);
    for (const field of billingFields) if (current[field] !== synced[field]) setValue(field, synced[field], { shouldDirty: true });
  }, [getValues, readOnly, setValue]);
  useEffect(() => { syncBilling(); }, [formValues, syncBilling]);
  const restoreBillingSync = () => {
    billingOverrides.current = new Set();
    setBillingOverrideCount(0);
    syncBilling();
  };
  const resetBilling = (values: Values, overrides?: readonly string[] | null) => {
    billingOverrides.current = initialBillingOverrides(values, overrides);
    setBillingOverrideCount(billingOverrides.current.size);
  };
  const postalOrigin = useRef<PostalOrigin>("untouched");
  const previousAutomaticPostal = useRef<string | null>(null);
  const [postalSelection, setPostalSelection] = useState<PostalSelection | null>(null);
  const [postalFilled, setPostalFilled] = useState(false);
  const [postalChoicesOpen, setPostalChoicesOpen] = useState(false);
  const postalLookupVersion = useRef(0);
  const savedMunicipality = customer?.residence_municipality;
  const savedMunicipalityId = savedMunicipality?.id;
  const savedIstat = savedMunicipality?.istat_code;
  const savedProvince = savedMunicipality?.province_code ?? "";
  useEffect(() => {
    // Review an existing saved address, without ever auto-filling it on open.
    if (readOnly || !savedIstat || savedMunicipalityId == null || defaults.residence_country_code !== "IT") return;
    const version = ++postalLookupVersion.current;
    const abort = new AbortController();
    const params = new URLSearchParams({ country: "IT", query: savedIstat, limit: "12" });
    void api.request<{ data: PostalMunicipality[] }>("/territories/municipalities?" + params, { signal: abort.signal })
      .then(({ data }) => {
        if (abort.signal.aborted || postalLookupVersion.current !== version) return;
        if (getValues("residence_country_code") !== "IT"
          || String(getValues("residence_municipality_id")) !== String(savedMunicipalityId)
          || getValues("residence_province_code") !== savedProvince) return;
        const entry = data.find((option) => option.id === savedMunicipalityId && option.istat_code === savedIstat && option.province_code === savedProvince);
        if (entry) setPostalSelection({ municipalityId: String(entry.id), province: savedProvince, codes: cityPostalCodes(entry.postal_codes) });
      })
      .catch(() => { /* Local CAP suggestions are optional; the postal field remains editable. */ });
    return () => abort.abort();
  }, [defaults.residence_country_code, getValues, readOnly, savedIstat, savedMunicipalityId, savedProvince]);

  const reviewPostalCity = (municipality?: PostalMunicipality, editingCity = false) => {
    ++postalLookupVersion.current;
    const codes = cityPostalCodes(municipality?.postal_codes);
    setPostalSelection(municipality
      ? { municipalityId: String(municipality.id), province: municipality.province_code ?? "", codes }
      : null);
    setPostalChoicesOpen(false);
    const current = getValues("postal_code");
    if (editingCity && postalOrigin.current === "automatic" && current) {
      // Do not display a stale CAP while no city is selected. Retain its origin in
      // this draft so an explicitly selected city with a shared CAP can keep it.
      previousAutomaticPostal.current = current;
    }
    const carried = municipality && current === "" && postalOrigin.current !== "manual"
      ? previousAutomaticPostal.current : null;
    if (!editingCity) previousAutomaticPostal.current = null;
    const change = postalValueForCity(carried ?? current, carried ? "automatic" : postalOrigin.current, codes);
    postalOrigin.current = change.origin;
    setPostalFilled(change.origin === "automatic");
    if (change.value !== current) setValue("postal_code", change.value, { shouldDirty: true, shouldValidate: true });
  };

  const resetResidencePostal = (values: Values) => {
    ++postalLookupVersion.current;
    postalOrigin.current = "untouched";
    previousAutomaticPostal.current = null;
    setPostalSelection((selection) =>
      values.residence_country_code === "IT" && selection?.municipalityId === String(values.residence_municipality_id)
      && selection?.province === values.residence_province_code ? selection : null,
    );
    setPostalFilled(false);
    setPostalChoicesOpen(false);
  };
  const editedText = useRef(new Set<FormattedCustomerField>());
  const commitText = (key: keyof Values) => {
    if (!formattedCustomerFields.includes(key as FormattedCustomerField) || !editedText.current.has(key as FormattedCustomerField)) return;
    const current = getValues(key);
    const formatted = formatCustomerText(current);
    if (current !== formatted) setValue(key, formatted, { shouldDirty: true });
  };
  const labelFor = (key: keyof Values) => labels[key];
  const inputType = (key: keyof Values) =>
    key === "date_of_birth"
      ? "date"
      : key === "email" || key === "billing_pec"
        ? "email"
        : key === "phone" || key === "secondary_phone" || key === "profile_mobile"
          ? "tel"
          : "text";
  const formInput = (key: keyof Values, className = "") => {
    const provinceCode = key === "birth_province_code" || key === "residence_province_code" || key === "billing_province_code";
    return <div className={className} key={key}>
      <Label htmlFor={"customer-form-" + key}>{provinceCode ? t("customers.provinceShort") : labelFor(key)}</Label>
      <Input
        aria-label={provinceCode ? labelFor(key) : undefined}
        id={"customer-form-" + key}
        form={formId}
        type={inputType(key)}
        readOnly={key === "fiscal_code"}
        maxLength={key === "birth_province_code" || key === "residence_province_code" || key === "billing_province_code" ? 3 : undefined}
        placeholder={provinceCode ? t("customers.provinceCodePlaceholder") : undefined}
        {...register(key, { onBlur: () => commitText(key), onChange: () => {
          if (formattedCustomerFields.includes(key as FormattedCustomerField)) editedText.current.add(key as FormattedCustomerField);
          markBillingOverride(key);
          markBirthEdit(key);
          if (key === "billing_city" || key === "billing_province_code") setValue("billing_municipality_id", "", { shouldDirty: true });
          if (key === "postal_code") {
            postalOrigin.current = "manual";
            previousAutomaticPostal.current = null;
            setPostalFilled(false);
          }
          if (key === "residence_province_code") reviewPostalCity();
        } })}
        aria-invalid={!!errors[key]}
        aria-describedby={errors[key] ? key + "-error" : key === "postal_code" && postalHint ? formId + "-postal-hint" : undefined}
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
        form={formId}
        className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring"
        {...register(key, { onChange: () => markBirthEdit(key) })}
      >
        {options.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select>
      {errors[key] && <p id={key + "-error"} role="alert" className="text-sm text-destructive">{errors[key]?.message}</p>}
    </div>
  );
  const [taxCodeError, setTaxCodeError] = useState("");
  const taxCodeRequest = useRef(0);
  const decodeRequest = useRef(0);
  const decodePending = useRef<Promise<void> | null>(null);
  const decodeFailure = useRef("");
  const fiscalModeRef = useRef<"automatic" | "entered">(customer?.fiscal_code ? "entered" : "automatic");
  const [fiscalMode, setFiscalMode] = useState(fiscalModeRef.current);
  const [decoding, setDecoding] = useState(false);
  const [decodedFiscal, setDecodedFiscal] = useState<FiscalCodeDecode | null>(null);
  const [identityEdited, setIdentityEdited] = useState(false);
  // Existing meaningful identity values and any subsequent human edit are
  // protected. Auto-filled fields can follow a new valid code in this draft.
  const protectedBirth = useRef(new Set<string>([
    ...(storedValues.date_of_birth ? ["date"] : []),
    ...(storedValues.sex ? ["sex"] : []),
    ...(storedValues.birth_municipality_id || storedValues.birth_place || storedValues.birth_province_code || (storedValues.birth_country_code && storedValues.birth_country_code !== "IT") ? ["place"] : []),
  ]));
  const markBirthEdit = (key: keyof Values) => {
    if (["first_name", "last_name", "date_of_birth", "sex", "birth_country_code", "birth_municipality_id", "birth_place", "birth_province_code"].includes(key)) setIdentityEdited(true);
    if (key === "date_of_birth") protectedBirth.current.add("date");
    if (key === "sex") protectedBirth.current.add("sex");
    if (["birth_country_code", "birth_municipality_id", "birth_place", "birth_province_code"].includes(key)) protectedBirth.current.add("place");
  };
  const enterMode = () => {
    fiscalModeRef.current = "entered";
    setFiscalMode("entered");
    ++taxCodeRequest.current;
  };
  const applyDecoded = (decoded: FiscalCodeDecode) => {
    setDecodedFiscal(decoded);
    if (!protectedBirth.current.has("sex")) setValue("sex", decoded.sex, { shouldDirty: true });
    if (!protectedBirth.current.has("date")) setValue("date_of_birth", decoded.date_of_birth ?? "", { shouldDirty: true });
    if (!protectedBirth.current.has("place")) {
      setValue("birth_country_code", decoded.birth_country?.code ?? (/^[A-M]/.test(decoded.place_code) ? "IT" : ""), { shouldDirty: true });
      setValue("birth_municipality_id", decoded.birth_municipality ? String(decoded.birth_municipality.id) : "", { shouldDirty: true });
      setValue("birth_place", decoded.birth_municipality?.name ?? "", { shouldDirty: true });
      setValue("birth_province_code", decoded.birth_municipality?.province_code ?? "", { shouldDirty: true });
    }
  };
  const requestFiscalDecode = (code: string, passive = false) => {
    const request = ++decodeRequest.current;
    setDecoding(true);
    const hint = protectedBirth.current.has("date") ? getValues("date_of_birth") : "";
    const pending = api.post<{ data: unknown }>("/customers/identity/health-card", { barcode: code, ...(hint ? { date_of_birth: hint } : {}) })
      .then(({ data }) => {
        if (decodeRequest.current !== request || getValues("fiscal_code").toUpperCase() !== code) return;
        if (!isFiscalCodeDecode(data) || data.fiscal_code !== code) {
          const message = t("customers.fiscalDecoderUnavailable");
          if (!passive) decodeFailure.current = message;
          setTaxCodeError(message);
          return;
        }
        setDistinct(false);
        applyDecoded(data);
      }).catch(error => {
        if (decodeRequest.current !== request) return;
        const message = error instanceof ApiError && error.status === 422 ? t("customers.fiscalInvalid") : error instanceof Error ? translateError(error.message) : t("customers.fiscalInvalid");
        if (!passive) decodeFailure.current = message;
        setTaxCodeError(message);
      }).finally(() => {
        if (decodeRequest.current === request) { decodePending.current = null; setDecoding(false); }
      });
    decodePending.current = pending;
  };
  const enterFiscalCode = (raw: string, scanned?: FiscalCodeDecode) => {
    enterMode();
    setDistinct(false);
    setIdentityEdited(false);
    const code = raw.trim().toUpperCase();
    setValue("fiscal_code", code, { shouldDirty: true });
    clearErrors("fiscal_code");
    setTaxCodeError("");
    decodeFailure.current = "";
    setDecodedFiscal(null);
    ++decodeRequest.current;
    decodePending.current = null;
    setDecoding(false);
    if (scanned && isFiscalCodeDecode(scanned) && scanned.fiscal_code === code) { applyDecoded(scanned); return; }
    if (code.length !== 16) return;
    requestFiscalDecode(code);
  };
  useEffect(() => () => { ++decodeRequest.current; ++taxCodeRequest.current; decodePending.current = null; }, []);
  // An earlier release could store a code without its decoded birth fields.
  // Repair missing fields when the record is opened for edit, without
  // changing the stored record or replacing values already supplied by staff.
  useEffect(() => {
    const code = (customer?.fiscal_code ?? "").trim().toUpperCase();
    if (readOnly || code.length !== 16 || getValues("fiscal_code").toUpperCase() !== code) return;
    const existing = getValues();
    if (!existing.date_of_birth || !existing.sex || (existing.birth_country_code === "IT" && !existing.birth_municipality_id)) {
      requestFiscalDecode(code, true);
    }
  // Run for each opened record, not for every keystroke or decoded field.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [readOnly, customer?.id, customer?.fiscal_code]);
  const useDecodedDetails = () => {
    if (!decodedFiscal) return;
    protectedBirth.current.delete("sex");
    if (decodedFiscal.date_of_birth) protectedBirth.current.delete("date");
    if (decodedFiscal.birth_municipality || decodedFiscal.birth_country) protectedBirth.current.delete("place");
    setDistinct(false);
    // Never discard a staff-supplied date just because the century is unknown.
    applyDecoded(decodedFiscal);
  };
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
      if (taxCodeRequest.current === requestId && fiscalModeRef.current === "automatic") {
        setValue("fiscal_code", result.data.fiscal_code, { shouldDirty: true });
        setTaxCodeError("");
      }
    } catch (error) {
      if (taxCodeRequest.current === requestId && fiscalModeRef.current === "automatic") {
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
    if (readOnly || !canGenerateFiscalCode || fiscalMode !== "automatic") return;
    const requestId = ++taxCodeRequest.current;
    const timer = window.setTimeout(() => { void generateFiscalCode(requestId); }, 300);
    return () => { window.clearTimeout(timer); if (taxCodeRequest.current === requestId) ++taxCodeRequest.current; };
  }, [canGenerateFiscalCode, generateFiscalCode, readOnly, fiscalMode]);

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
      ...(fiscalModeRef.current === "entered" && values.fiscal_code ? { preserve_fiscal_code: true } : {}),
      billing_fiscal_code: values.billing_fiscal_code || null,
      birth_municipality_id: values.birth_municipality_id ? Number(values.birth_municipality_id) : null,
      residence_municipality_id: values.residence_municipality_id ? Number(values.residence_municipality_id) : null,
      billing_municipality_id: values.billing_municipality_id ? Number(values.billing_municipality_id) : null,
      billing_sync_overrides: [...billingOverrides.current].sort(),
      custom_fields: profileCustomFields(values),
      replace_custom_fields: true,
    };
  };
  const persist = async (values: Values): Promise<boolean> => {
    if (readOnly) return false;
    const payload = customerPayload(synchronizedBilling(values, billingOverrides.current));
    // Preserve every existing imported value instead of trimming to the
    // established API cap when an extra field is added.
    if (Object.keys(payload.custom_fields).length > 20) {
      setMessageKey("customers.customFieldsLimit");
      return false;
    }
    try {
      const matches = await api.post<{ data: Customer[] }>(
        "/customers/duplicate-check",
        { ...payload, exclude_id: customer?.id },
      );
      setDuplicates(matches.data);
      if (matches.data.length && !distinct) {
        setMessageKey("customers.reviewMatches");
        return false;
      }
      const result = await api.request<{ data: Customer }>(
        "/customers" + (customer ? "/" + customer.id : ""),
        {
          method: customer ? "PATCH" : "POST",
          body: JSON.stringify({
            ...payload,
            creation_key: creationKey,
            version: customer?.version,
            confirm_distinct: distinct,
          }),
        },
      );
      // Keep the embedded form in sync after a successful save.  The Sheet
      // variant closes immediately, while the workspace variant stays open.
      const savedValues = formValuesFor(result.data);
      resetResidencePostal(savedValues);
      resetBilling(savedValues, result.data.billing_sync_overrides);
      reset(savedValues);
      toast.success(t("customers.saved"));
      onSaved(result.data);
      return true;
    } catch (e) {
      setMessage(e instanceof Error ? e.message : t("customers.saveFailed"));
      if (e instanceof ApiError)
        for (const [field, messages] of Object.entries(e.errors))
          if (field in FIELD_KEYS)
            setError(field as keyof Values, {
              message: translateError(messages[0]),
            });
      return false;
    }
  };
  const submit = (): Promise<boolean> => saveGate(async () => {
    if (readOnly) return false;
    setSavePending(true);
    setMessage("");
    setMessageKey(null);
    let saved = false;
    try {
      for (const field of formattedCustomerFields) commitText(field);
      if (decodePending.current) await decodePending.current;
      if (decodeFailure.current) {
        setMessage(decodeFailure.current);
        return false;
      }
      if (fiscalModeRef.current === "automatic" && canGenerateFiscalCode) {
        await generateFiscalCode(++taxCodeRequest.current);
      }
      syncBilling();
      await handleSubmit(async values => { saved = await persist(values); }, invalid => {
        const fields = Object.keys(invalid).map(key => labels[key as keyof Values]);
        setMessage(t("customers.invalidFields") + (fields.length ? " " + fields.join(", ") : ""));
      })();
      return saved;
    } catch (error) {
      setMessage(error instanceof Error ? translateError(error.message) : t("customers.saveFailed"));
      return false;
    } finally {
      setSavePending(false);
    }
  });
  const submitRef = useRef(submit);
  submitRef.current = submit;
  useEffect(() => {
    if (!registerSaveAndLeave || readOnly) return;
    registerSaveAndLeave(() => submitRef.current());
    return () => registerSaveAndLeave(null);
  }, [registerSaveAndLeave, readOnly]);
  const clearChecks = () => { setDistinct(false); };
  const cancel = () => {
    if (inline) {
      resetResidencePostal(defaults);
      resetBilling(storedValues, customer?.billing_sync_overrides);
      reset(defaults);
      setDuplicates([]);
      setMessage("");
      setMessageKey(null);
      clearChecks();
    }
    onClose();
  };
  const actions = !readOnly && (
    <div className="crm-profile-actions">
      <Button type="button" disabled={isSaving} onClick={() => void submit()} aria-busy={isSaving}>
        {isSaving ? t("common.saving") : t("customers.save")}
      </Button>
      <Button type="button" variant="outline" disabled={isSaving} onClick={cancel}>{t("common.cancel")}</Button>
      {actionMount && (message || messageKey) && <p role="alert" className="text-xs text-destructive break-words">{message || t(messageKey!)}</p>}
    </div>
  );
  const suggestedPostalCodes = !readOnly && formValues.residence_country_code === "IT"
    && postalSelection?.municipalityId === String(formValues.residence_municipality_id)
    && postalSelection?.province === formValues.residence_province_code
    ? postalSelection.codes : [];
  const generalPostal = generalCityPostalCode(suggestedPostalCodes);
  const generalPostalSelected = Boolean(generalPostal && formValues.postal_code === generalPostal);
  const postalMismatch = Boolean(formValues.postal_code && suggestedPostalCodes.length
    && !generalPostalSelected && !suggestedPostalCodes.includes(formValues.postal_code));
  const postalHint = generalPostalSelected ? t("customers.cap.generalCity")
    : postalMismatch ? t("customers.cap.preserved")
    : postalFilled && suggestedPostalCodes.length === 1 ? t("customers.cap.filled")
    : postalFilled && suggestedPostalCodes.length > 1 ? t("customers.cap.verifyStreet")
    : suggestedPostalCodes.length > 1 && !formValues.postal_code ? t("customers.cap.multiple") : "";
  const showPostalChoices = suggestedPostalCodes.length > 1 || postalMismatch;
  const identity = <fieldset className="crm-profile-identity" disabled={readOnly || isSaving} onChange={clearChecks}>
      <div className="crm-customer-identity-row crm-customer-identity-row-0" data-new-profile={!customer}>
      {formSelect("title", [["", "-"], ["Mr.", "Mr."], ["Ms.", "Ms."], ["Dr.", "Dr."], ["Prof.", "Prof."]])}
      {formInput("last_name")}
      {formInput("first_name")}
      {formSelect("customer_group", [["", "-"], ["active", t("customers.group.active")], ["ecommerce", t("customers.group.ecommerce")], ["occasional", t("customers.group.occasional")], ["inactive", t("customers.group.inactive")]])}
      {customer && <div>
        <Label htmlFor={formId + "-customer-code"}>{t("desktop.customerCode")}</Label>
        <Input id={formId + "-customer-code"} readOnly value={customer.id} />
      </div>}
      </div>
      <div className="crm-customer-identity-row crm-customer-identity-row-1">
      {formInput("street_address")}
                <div>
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
                    disabled={isSaving || readOnly}
                    onChange={(value) => {
                      setValue("residence_municipality_id", value ? String(value) : "", { shouldDirty: true });
                      if (!value) {
                        setValue("city", "", { shouldDirty: true });
                        reviewPostalCity(undefined, true);
                      }
                    }}
                    onSelected={(option) => {
                      if (!option) return;
                      if (getValues("residence_country_code") !== "IT") return;
                      const municipality = option as PostalMunicipality;
                      setValue("city", municipality.name, { shouldDirty: true });
                      setValue("residence_municipality_id", String(municipality.id), { shouldDirty: true });
                      setValue("residence_province_code", municipality.province_code ?? "", { shouldDirty: true });
                      setValue("residence_country_code", "IT", { shouldDirty: true });
                      clearChecks();
                      reviewPostalCity(municipality);
                    }}
                  /> : <div className="space-y-1"><Label htmlFor="customer-form-city">{labelFor("city")}</Label><Input id="customer-form-city" placeholder={t("customers.placeholder.foreignCity")} {...register("city")} /></div>}
                </div>

      {formInput("postal_code")}
      {formInput("residence_province_code")}
      {formInput("date_of_birth")}
      <div><Label htmlFor="customer-form-age">{t("customers.field.age")}</Label>
        <Input id="customer-form-age" readOnly value={age} />
      </div>
      {(postalHint || showPostalChoices) && <div className="crm-profile-cap-feedback">
        {postalHint && <p id={formId + "-postal-hint"} role="status" className="text-xs leading-tight text-muted-foreground">{postalHint}</p>}
        {(postalMismatch || generalPostalSelected) && <button type="button" aria-expanded={postalChoicesOpen} className="text-xs text-primary underline underline-offset-2" onClick={() => setPostalChoicesOpen(!postalChoicesOpen)}>{t("customers.cap.see")}</button>}
        {showPostalChoices && (!(postalMismatch || generalPostalSelected) || postalChoicesOpen) && (
          <select aria-label={t("customers.cap.choose")} className="crm-profile-cap-choices border border-input bg-background px-1"
            value={suggestedPostalCodes.includes(formValues.postal_code ?? "") ? formValues.postal_code : ""}
            onChange={(event) => {
              if (!suggestedPostalCodes.includes(event.target.value)) return;
              postalOrigin.current = "manual";
              setPostalFilled(false);
              clearChecks();
              setValue("postal_code", event.target.value, { shouldDirty: true, shouldValidate: true });
            }}>
            <option value="" disabled>{t("customers.cap.choose")}</option>
            {suggestedPostalCodes.map((code) => <option value={code} key={code}>{code}</option>)}
          </select>
        )}
      </div>}
      </div>
    </fieldset>;
  const memoInput = (key: "profile_notes" | "tags_attributes" | "confidential_notes") => <div className="crm-profile-memo">
      <Label htmlFor={"customer-form-" + key}>{labelFor(key)}</Label>
      <Textarea id={"customer-form-" + key} {...register(key)} aria-invalid={!!errors[key]} aria-describedby={errors[key] ? key + "-error" : undefined} />
      {errors[key] && <p id={key + "-error"} role="alert" className="text-sm text-destructive">{errors[key]?.message}</p>}
    </div>;
  const editor = (
        <form id={formId} noValidate onSubmit={(event) => { event.preventDefault(); void submit(); }} className="crm-customer-form crm-profile-form" data-readonly={readOnly}>
          {!(readOnly && hideInlineIdentity) && (identityMount ? createPortal(identity, identityMount) : identity)}
          <fieldset onChange={clearChecks} disabled={readOnly || isSaving} className="crm-profile-body">
            <div className="crm-profile-main">
              <section className="crm-profile-panel">
                <h3 className="crm-profile-band">{t("customers.section.personal")}</h3>
                <div className="crm-profile-grid">
                  {formSelect("sex", [["", "-"], ["male", t("customers.sex.male")], ["female", t("customers.sex.female")], ["other", t("customers.sex.other")]], "crm-profile-span-2")}
                <div className="crm-profile-span-5">
                  {formValues.birth_country_code === "IT" ? <TerritoryAutocomplete
                    key={"birth-municipality-" + formValues.birth_country_code}
                    kind="municipality"
                    label={labelFor("birth_municipality_id")}
                    value={formValues.birth_municipality_id}
                    initial={formValues.birth_place || (String(customer?.birth_municipality?.id ?? "") === formValues.birth_municipality_id ? customer?.birth_municipality?.name : "")}
                    synchronizeInitial
                    countryCode="IT"
                    placeholder={t("customers.placeholder.italianBirthMunicipality")}
                    emptyMessage={t("customers.territory.noItalianCities")}
                    loadErrorMessage={t("customers.territory.loadError")}
                    disabled={isSaving || readOnly}
                    onChange={(value) => {
                      markBirthEdit("birth_municipality_id");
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

                  {formInput("secondary_last_name", "crm-profile-span-3")}
                <div className="crm-profile-span-6">
                  <Label htmlFor="customer-form-fiscal_code">{labelFor("fiscal_code")}</Label>
                  <div className="crm-fiscal-control">
                    <Input id="customer-form-fiscal_code" readOnly={readOnly} maxLength={16} value={formValues.fiscal_code ?? ""}
                      onChange={event => enterFiscalCode(event.target.value)}
                      title={formValues.fiscal_code ?? ""}
                      aria-invalid={!readOnly && Boolean(taxCodeError || errors.fiscal_code)}
                      aria-describedby={!readOnly ? "customer-fiscal-code-help" : undefined} />
                    <input type="hidden" {...register("fiscal_code")} />
                    {!readOnly && <HealthCardScanner disabled={isSaving || readOnly} dateOfBirthHint={protectedBirth.current.has("date") ? formValues.date_of_birth : undefined} onScanned={(code, decoded) => enterFiscalCode(code, decoded)} />}
                  </div>
                </div>


                  {formInput("billing_vat_number", "crm-profile-span-2")}
                  {formInput("phone", "crm-profile-span-5")}
                  {formInput("secondary_phone", "crm-profile-span-5")}
                  {formInput("profile_mobile", "crm-profile-span-5")}
                  {formInput("fax", "crm-profile-span-3")}
                  {formInput("email", "crm-profile-span-7")}
                  {formInput("billing_pec", "crm-profile-span-5")}
                  {formInput("billing_recipient_code", "crm-profile-span-4")}
                  {formInput("profile_language", "crm-profile-span-2")}
                </div>
                {!readOnly && <p id="customer-fiscal-code-help" className="sr-only">{t("customers.taxCodeAutomaticHint")}</p>}
                {!readOnly && <div className="px-2 pb-1 text-xs">
                  {decoding && <p role="status">{t("customers.fiscalDecoding")}</p>}
                  {!decoding && formValues.fiscal_code && formValues.fiscal_code.length < 16 && <p className="text-muted-foreground">{t("customers.fiscalIncomplete")}</p>}
                  {(taxCodeError || errors.fiscal_code) && <p role="alert" className="text-destructive">{taxCodeError || errors.fiscal_code?.message}</p>}
                  {decodedFiscal && decodedFiscal.date_candidates.length > 1 && !decodedFiscal.date_candidates.includes(formValues.date_of_birth ?? "") && <div className="flex flex-wrap items-center gap-2">
                    <Label htmlFor={formId + "-birth-century"}>{t("customers.fiscalCentury")}</Label>
                    <select id={formId + "-birth-century"} className="border border-input bg-background px-1" style={{ width: "auto", maxWidth: "100%" }} disabled={isSaving} value="" onChange={event => {
                      if (decodedFiscal.date_candidates.includes(event.target.value)) {
                        markBirthEdit("date_of_birth");
                        setValue("date_of_birth", event.target.value, { shouldDirty: true });
                        // A confirmed century can disambiguate a historical
                        // municipality mapping. The server validates the hint.
                        requestFiscalDecode(decodedFiscal.fiscal_code, true);
                      }
                    }}>
                      <option value="">{t("customers.fiscalChooseDate")}</option>
                      {decodedFiscal.date_candidates.map(date => <option key={date} value={date}>{date}</option>)}
                    </select>
                  </div>}
                  {decodedFiscal && !decodedFiscal.birth_municipality && <p className="text-muted-foreground">{t("customers.fiscalPlaceUnresolved")}</p>}
                  {decodedFiscal && ((decodedFiscal.date_of_birth && formValues.date_of_birth !== decodedFiscal.date_of_birth)
                    || (formValues.date_of_birth && !decodedFiscal.date_candidates.includes(formValues.date_of_birth))
                    || formValues.sex !== decodedFiscal.sex
                    || (decodedFiscal.birth_municipality && String(decodedFiscal.birth_municipality.id) !== String(formValues.birth_municipality_id))
                    || (decodedFiscal.birth_country && decodedFiscal.birth_country.code !== formValues.birth_country_code)) &&
                    <div className="flex flex-wrap items-center gap-2">
                      <p role="status" className="text-muted-foreground">{t("customers.fiscalPreserved")}</p>
                      {((decodedFiscal.date_of_birth && formValues.date_of_birth !== decodedFiscal.date_of_birth)
                        || formValues.sex !== decodedFiscal.sex
                        || (decodedFiscal.birth_municipality && String(decodedFiscal.birth_municipality.id) !== String(formValues.birth_municipality_id))
                        || (decodedFiscal.birth_country && decodedFiscal.birth_country.code !== formValues.birth_country_code)) &&
                        <Button type="button" variant="outline" size="sm" disabled={isSaving} onClick={useDecodedDetails}>{t("customers.fiscalUseDecoded")}</Button>}
                    </div>}
                  {!decodedFiscal && identityEdited && fiscalMode === "entered" && formValues.fiscal_code && <p role="status" className="text-muted-foreground">{t("customers.fiscalPreserved")}</p>}
                  {canGenerateFiscalCode && <Button type="button" variant="outline" size="sm" disabled={isSaving || decoding} onClick={() => {
                    ++decodeRequest.current; decodePending.current = null; decodeFailure.current = ""; setDecodedFiscal(null); setTaxCodeError("");
                    fiscalModeRef.current = "automatic"; setFiscalMode("automatic");
                    void generateFiscalCode(++taxCodeRequest.current);
                  }}>{t("customers.generateFiscalCode")}</Button>}
                </div>}
              </section>

              <section className="crm-profile-panel">
                <div className="crm-profile-band crm-profile-band-actions">
                  <h3>{t("customers.section.billing")}</h3>
                  {!readOnly && <Button type="button" variant="outline" aria-expanded={billingOpen} onClick={() => setBillingOpen((open) => !open)}>
                    {billingOpen ? t("customers.hideBillingDetails") : t("customers.addBillingDetails")}
                  </Button>}
                </div>
                {billingOpen && <div className="crm-profile-grid">
                  {formInput("billing_street_address", "crm-profile-span-6")}
                  {formInput("billing_city", "crm-profile-span-5")}
                  {formInput("billing_postal_code", "crm-profile-span-2")}
                  {formInput("billing_province_code", "crm-profile-span-2")}
                  <div className="crm-profile-span-3"><TerritoryAutocomplete
                    kind="country"
                    label={labelFor("billing_country_code")}
                    value={formValues.billing_country_code}
                    initial={formValues.billing_country_code === "IT" ? "Italy" : formValues.billing_country_code}
                    synchronizeInitial
                    disabled={isSaving || readOnly}
                    onChange={(value) => {
                      markBillingOverride("billing_country_code");
                      if (String(value ?? "") !== getValues("billing_country_code")) {
                        setValue("billing_municipality_id", "", { shouldDirty: true });
                        setValue("billing_city", "", { shouldDirty: true });
                        setValue("billing_province_code", "", { shouldDirty: true });
                        setValue("billing_postal_code", "", { shouldDirty: true });
                      }
                      setValue("billing_country_code", String(value ?? ""), { shouldDirty: true });
                    }}
                  /></div>
                  <div className="crm-profile-span-3"><TerritoryAutocomplete
                    kind="municipality"
                    label={labelFor("billing_municipality_id")}
                    value={formValues.billing_municipality_id}
                    initial={formValues.billing_municipality_id ? formValues.billing_city || customer?.billing_municipality?.name : ""}
                    synchronizeInitial
                    countryCode={formValues.billing_country_code || "IT"}
                    disabled={isSaving || readOnly || Boolean(formValues.billing_country_code && formValues.billing_country_code !== "IT")}
                    onChange={(value) => {
                      markBillingOverride("billing_municipality_id");
                      setValue("billing_municipality_id", value ? String(value) : "", { shouldDirty: true });
                    }}
                    onSelected={(option) => {
                      if (!option) return;
                      const municipality = option as PostalMunicipality;
                      setValue("billing_country_code", "IT", { shouldDirty: true });
                      setValue("billing_city", municipality.name, { shouldDirty: true });
                      setValue("billing_province_code", municipality.province_code ?? "", { shouldDirty: true });
                      const codes = cityPostalCodes(municipality.postal_codes);
                      setValue("billing_postal_code", codes.length === 1 ? codes[0] : generalCityPostalCode(codes), { shouldDirty: true });
                    }}
                  /></div>

                  {formInput("billing_name", "crm-profile-span-9")}
                  {formInput("billing_fiscal_code", "crm-profile-span-6")}
                </div>}
                {!readOnly && billingOpen && <div className="flex flex-wrap items-center gap-2 px-2 pb-2 text-xs text-muted-foreground">
                  <span>{t("customers.billingHint")}</span>
                  {billingOverrideCount > 0 && <Button type="button" size="sm" variant="outline" onClick={restoreBillingSync} disabled={isSaving}>{t("customers.billingUsePersonal")}</Button>}
                </div>}
              </section>

              <section className="crm-profile-panel">
                <h3 className="sr-only">{t("customers.section.additional")}</h3>
                <div className="crm-profile-grid">
                  {formInput("occupation", "crm-profile-span-5")}
                  {formInput("vision_problem", "crm-profile-span-5")}
                  {formInput("referral_source", "crm-profile-span-4")}
                  {formInput("promotion", "crm-profile-span-4")}
                  {formInput("referred_by", "crm-profile-span-9")}
                  {formInput("hobby", "crm-profile-span-9")}
                </div>
              </section>
              <div className="crm-profile-memo-pair">
                {memoInput("profile_notes")}
                {memoInput("tags_attributes")}
              </div>
              <details className="crm-profile-panel">
                <summary className="crm-profile-band cursor-pointer">{t("customers.section.territory")}</summary>
                <div className="crm-profile-grid">
                <div className="crm-profile-span-6">
                  <TerritoryAutocomplete
                    kind="country"
                    label={labelFor("residence_country_code")}
                    value={formValues.residence_country_code}
                    initial={formValues.residence_country_code === "IT" ? "Italy" : formValues.residence_country_code}
                    loadAllOnOpen
                    placeholder={t("customers.placeholder.residenceCountry")}
                    emptyMessage={t("customers.territory.noCountries")}
                    loadErrorMessage={t("customers.territory.loadError")}
                    disabled={isSaving || readOnly}
                    onChange={(value) => {
                      if (!value || String(value) !== getValues("residence_country_code")) reviewPostalCity();
                      setValue("residence_country_code", String(value ?? ""), { shouldDirty: true });
                    }}
                    onSelected={(option) => {
                      if (!option) return;
                      const country = option as { code: string };
                      setValue("residence_country_code", country.code, { shouldDirty: true });
                      setValue("city", "", { shouldDirty: true });
                      setValue("residence_municipality_id", "", { shouldDirty: true });
                      setValue("residence_province_code", "", { shouldDirty: true });
                      clearChecks();
                      reviewPostalCity();
                    }}
                  />
                </div>
                <div className="crm-profile-span-6">
                  <TerritoryAutocomplete
                    kind="country"
                    label={labelFor("birth_country_code")}
                    value={formValues.birth_country_code}
                    initial={formValues.birth_country_code === "IT" ? "Italy" : formValues.birth_country_code}
                    loadAllOnOpen
                    placeholder={t("customers.placeholder.birthCountry")}
                    emptyMessage={t("customers.territory.noCountries")}
                    loadErrorMessage={t("customers.territory.loadError")}
                    disabled={isSaving || readOnly}
                    synchronizeInitial
                    onChange={(value) => { markBirthEdit("birth_country_code"); setValue("birth_country_code", String(value ?? ""), { shouldDirty: true }); }}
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

                  {formInput("birth_province_code", "crm-profile-span-6")}
                </div>
              </details>
            {importedExtras.length > 0 && <section className="crm-profile-panel">
              <h3 className="crm-profile-band">{t("customers.additionalInformation")}</h3>
              <dl className="mt-2 grid gap-2 sm:grid-cols-2">
                {importedExtras.map(([key, value]) => <div key={key} className="min-w-0 border border-border">
                  <dt className="bg-muted px-2 py-1 text-xs font-semibold break-words">{key}</dt>
                  <dd className="px-2 py-1 break-words">{value}</dd>
                </div>)}
              </dl>
            </section>}

            </div>
            <aside className="crm-profile-aside">
              {memoInput("confidential_notes")}
            </aside>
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
          {!actionMount && message && (
            <p role="alert" className="text-destructive">
              {message}
            </p>
          )}
          {!actionMount && messageKey && (
            <p role="alert" className="text-destructive">
              {t(messageKey)}
            </p>
          )}
          {actionMount && actions ? createPortal(actions, actionMount) : actions}
        </form>
  );
  if (inline) {
    return (
      <section aria-label={t("customers.profile")} className="crm-profile-sheet">
        {!readOnly && <p className="sr-only">{t("customers.formDescription")}</p>}
        {editor}
      </section>
    );
  }
  return (
    <Sheet
      open
      onOpenChange={(open) => {
        if (!open && !isSaving) onClose();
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
