import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useForm, useWatch } from "react-hook-form";
import { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { api } from "@/auth/session";
import { useTranslation } from "@/i18n";
import { ApiError } from "../../../../contracts/session";
import type { Customer } from "../../../../contracts/customers";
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
};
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
  const defaults = Object.fromEntries(
    Object.keys(FIELD_KEYS).map((key) => [
      key,
      customer?.[key as keyof Values] ?? "",
    ]),
  ) as Values;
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
  const formInput = (key: keyof Values, className = "") => (
    <div className={className} key={key}>
      <Label htmlFor={"customer-form-" + key}>{labelFor(key)}</Label>
      <Input
        id={"customer-form-" + key}
        type={inputType(key)}
        {...register(key)}
        aria-invalid={!!errors[key]}
        aria-describedby={errors[key] ? key + "-error" : undefined}
      />
      {errors[key] && (
        <p id={key + "-error"} role="alert" className="text-sm text-destructive">
          {errors[key]?.message}
        </p>
      )}
    </div>
  );
  const generateFiscalCode = async () => {
    setMessage("");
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
      setValue("fiscal_code", result.data.fiscal_code, { shouldDirty: true });
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to generate fiscal code.");
    }
  };
  const save = handleSubmit(async (values) => {
    setMessage("");
    setMessageKey(null);
    try {
      const matches = await api.post<{ data: Customer[] }>(
        "/customers/duplicate-check",
        { ...values, exclude_id: customer?.id },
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
            ...values,
            fiscal_code: values.fiscal_code || null,
            billing_fiscal_code: values.billing_fiscal_code || null,
            birth_municipality_id: values.birth_municipality_id ? Number(values.birth_municipality_id) : null,
            residence_municipality_id: values.residence_municipality_id ? Number(values.residence_municipality_id) : null,
            billing_municipality_id: values.billing_municipality_id ? Number(values.billing_municipality_id) : null,
            creation_key: creationKey,
            version: customer?.version,
            confirm_distinct: distinct,
          }),
        },
      );
      // Keep the embedded form in sync after a successful save.  The Sheet
      // variant closes immediately, while the workspace variant stays open.
      reset(
        Object.fromEntries(
          Object.keys(FIELD_KEYS).map((key) => [
            key,
            result.data[key as keyof Values] ?? "",
          ]),
        ) as Values,
      );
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
        <form noValidate onSubmit={save} className="space-y-4">
          <fieldset onChange={() => setDistinct(false)} disabled={isSubmitting} className="space-y-6">
            <section className="space-y-3">
              <h3 className="font-medium">{t("customers.section.personal")}</h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-6">
                {formInput("title")}
                {formInput("first_name")}
                {formInput("last_name")}
                {formInput("sex")}
                {formInput("phone")}
                {formInput("email")}
                {formInput("date_of_birth")}
                <div className="sm:col-span-2 xl:col-span-5 space-y-2">
                  <div className="flex flex-wrap items-end gap-2">
                    <div className="min-w-0 flex-1">{formInput("fiscal_code")}</div>
                    <Button type="button" variant="outline" onClick={() => void generateFiscalCode()}>
                      {t("customers.generateFiscalCode")}
                    </Button>
                    <HealthCardScanner
                      disabled={isSubmitting}
                      onScanned={(fiscalCode) => setValue("fiscal_code", fiscalCode, { shouldDirty: true })}
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">{t("customers.healthCardHint")}</p>
                </div>
              </div>
            </section>

            <section className="space-y-3 border-t pt-5">
              <h3 className="font-medium">{t("customers.section.birth")}</h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <TerritoryAutocomplete
                  kind="country"
                  label={labelFor("birth_country_code")}
                  value={formValues.birth_country_code}
                  initial={customer?.birth_country_code === "IT" ? "Italy" : customer?.birth_country_code}
                  disabled={isSubmitting}
                  onChange={(value) => setValue("birth_country_code", String(value ?? ""), { shouldDirty: true })}
                />
                <TerritoryAutocomplete
                  kind="municipality"
                  label={labelFor("birth_municipality_id")}
                  value={formValues.birth_municipality_id}
                  initial={customer?.birth_municipality?.name}
                  disabled={isSubmitting}
                  onChange={(value) => {
                    setValue("birth_municipality_id", value ? String(value) : "", { shouldDirty: true });
                    if (value) setValue("birth_country_code", "", { shouldDirty: true });
                  }}
                />
                {formInput("birth_place")}
                {formInput("birth_province_code")}
              </div>
            </section>

            <section className="space-y-3 border-t pt-5">
              <h3 className="font-medium">{t("customers.section.residence")}</h3>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                {formInput("street_address", "sm:col-span-2")}
                {formInput("city")}
                {formInput("postal_code")}
                <TerritoryAutocomplete
                  kind="country"
                  label={labelFor("residence_country_code")}
                  value={formValues.residence_country_code}
                  initial={customer?.residence_country_code === "IT" ? "Italy" : customer?.residence_country_code}
                  disabled={isSubmitting}
                  onChange={(value) => setValue("residence_country_code", String(value ?? ""), { shouldDirty: true })}
                />
                <TerritoryAutocomplete
                  kind="municipality"
                  label={labelFor("residence_municipality_id")}
                  value={formValues.residence_municipality_id}
                  initial={customer?.residence_municipality?.name}
                  disabled={isSubmitting}
                  onChange={(value) => setValue("residence_municipality_id", value ? String(value) : "", { shouldDirty: true })}
                />
                {formInput("residence_province_code")}
              </div>
            </section>

            <section className="space-y-3 border-t pt-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="font-medium">{t("customers.section.billing")}</h3>
                  <p className="text-sm text-muted-foreground">{t("customers.billingHint")}</p>
                </div>
                <Button type="button" variant="outline" onClick={() => setBillingOpen((open) => !open)}>
                  {billingOpen ? t("customers.hideBillingDetails") : t("customers.addBillingDetails")}
                </Button>
              </div>
              {billingOpen && <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
      <section aria-label={t("customers.profile")} className="rounded-lg border bg-card p-4 shadow-sm sm:p-6">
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
      <SheetContent className="w-full overflow-y-auto sm:max-w-xl">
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
