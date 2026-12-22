import { CrmLoading } from "@/components/ui/crm-loading";
import { useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { api, useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import { useApiResource } from "@/hooks/use-api-resource";
import { Checkbox } from "@/components/ui/checkbox";
import type { ShopSettings as Settings } from "../../../../contracts/commerce";
import { ApiError } from "../../../../contracts/session";
import { AccountSecurityPanel } from "./AccountSecurity";
import "./shop-settings-desktop.css";

const identityFields = [
  ["name", "settings.fields.businessName", 150, true],
  ["phone", "settings.fields.businessPhone", 40, true],
  ["address_line1", "settings.fields.streetAddress", 255, true],
  ["address_line2", "settings.fields.addressLine2", 255, false],
  ["city", "settings.fields.city", 100, true],
  ["postal_code", "settings.fields.postalCode", 32, true],
  ["country", "settings.fields.country", 100, true],
  ["timezone", "settings.fields.businessTimezone", 80, true],
] as const;

const notifications = [
  ["stock", "settings.notifyLowStock"],
  ["orders", "settings.notifyOrders"],
  ["imports", "settings.notifyImports"],
  ["agenda", "settings.notifyAgenda"],
] as const;

type Values = Record<(typeof identityFields)[number][0] | "currency" | "stock_location", string> & {
  notification_preferences: Record<(typeof notifications)[number][0], boolean>;
};

export default function ShopSettings() {
  const { t, translateError } = useTranslation();
  const { user } = useSession();
  const r = useApiResource<Settings>("/shop/settings");
  const [saved, setSaved] = useState(false);
  const write = user?.permissions.includes("shop.update") ?? false;

  function refreshSettings() {
    setSaved(false);
    r.reload();
  }

  return (
    <section className="shop-settings-desk" aria-labelledby="shop-settings-title">
      <h1 id="shop-settings-title">{t("nav.shopSettings")}</h1>
      {r.error && <p role="alert" className="ss-error ss-status">{translateError(r.error)}</p>}
      {r.data ? (
        <>
          <SettingsForm
            key={`${r.data.data.shop.settings_version}:${r.data.data.currency_locked}`}
            settings={r.data}
            write={write}
            loading={r.loading}
            reload={refreshSettings}
            clearSaved={() => setSaved(false)}
            saved={() => { setSaved(true); r.reload(); }}
            savedStatus={saved}
          />
          <AccountSecurityPanel embedded />
        </>
      ) : (
        <div className="ss-grid">
          <section className="ss-panel">
            <h2>{t("settings.businessInfo")}</h2>
            {r.loading && <>
              <CrmLoading label={t("settings.loading")} />
              <div className="ss-skeleton" aria-hidden="true">
                {identityFields.map(([name]) => <span key={name} />)}
              </div>
            </>}
          </section>
          <button className="ss-command" type="button" onClick={refreshSettings} disabled={r.loading}>
            {t("settings.refresh")}
          </button>
        </div>
      )}
    </section>
  );
}

function SettingsForm({ settings, write, loading, saved, reload, savedStatus, clearSaved }: {
  settings: Settings;
  write: boolean;
  loading: boolean;
  saved: () => void;
  reload: () => void;
  savedStatus: boolean;
  clearSaved: () => void;
}) {
  const { refresh } = useSession();
  const { t, translateError } = useTranslation();
  const { shop, stock_location, currency_locked } = settings.data;
  const [error, setError] = useState("");
  const [conflictAt, setConflictAt] = useState<Settings | null>(null);
  const stale = conflictAt === settings;

  const f = useForm<Values>({
    defaultValues: {
      name: shop.name,
      phone: shop.phone ?? "",
      address_line1: shop.address_line1 ?? "",
      address_line2: shop.address_line2 ?? "",
      city: shop.city ?? "",
      postal_code: shop.postal_code ?? "",
      country: shop.country ?? "",
      timezone: shop.timezone ?? "UTC",
      currency: shop.currency ?? "",
      stock_location,
      notification_preferences: {
        stock: shop.notification_preferences?.stock ?? true,
        orders: shop.notification_preferences?.orders ?? true,
        imports: shop.notification_preferences?.imports ?? true,
        agenda: shop.notification_preferences?.agenda ?? true,
      },
    },
  });
  const busy = f.formState.isSubmitting;
  const errors = f.formState.errors;

  return (
    <form
      className="ss-grid"
      aria-busy={busy || loading}
      onChange={clearSaved}
      onSubmit={f.handleSubmit(async (d) => {
        if (!write || loading || stale) return;
        setError("");
        setConflictAt(null);
        clearSaved();
        try {
          await api.request("/shop/settings", {
            method: "PATCH",
            body: JSON.stringify({ ...d, settings_version: shop.settings_version }),
          });
          await refresh();
          saved();
        } catch (e) {
          setError(e instanceof Error ? translateError(e.message) : t("settings.saveFailed"));
          if (e instanceof ApiError) {
            if (e.status === 409) setConflictAt(settings);
            for (const [k, v] of Object.entries(e.errors)) {
              if (v[0]) f.setError(k as keyof Values, { message: translateError(v[0]) });
            }
          }
        }
      })}
    >
      <section className="ss-panel" aria-labelledby="shop-settings-identity">
        <h2 id="shop-settings-identity">{t(write ? "settings.businessInfo" : "settings.readOnly")}</h2>
        {identityFields.map(([name, labelKey, max, required]) => {
          const label = t(labelKey);
          const issue = errors[name]?.message;
          return (
            <div className="ss-row" key={name}>
              <label htmlFor={"settings-" + name}>{label}</label>
              <div className="ss-value">
                <input
                  id={"settings-" + name}
                  maxLength={max}
                  readOnly={!write || busy}
                  aria-invalid={Boolean(issue)}
                  aria-describedby={issue ? "settings-" + name + "-error" : undefined}
                  list={name === "timezone" ? "shop-timezones" : undefined}
                  {...f.register(name, { required: required ? t("settings.requiredField", { label }) : false })}
                />
                {issue && <p id={"settings-" + name + "-error"} role="alert" className="ss-error">{issue}</p>}
              </div>
            </div>
          );
        })}
        <datalist id="shop-timezones">
          {((Intl as typeof Intl & { supportedValuesOf?: (key: string) => string[] })
            .supportedValuesOf?.("timeZone") ?? ["UTC", "Europe/Rome", "Europe/Berlin", "Europe/London"])
            .map((z) => <option key={z} value={z} />)}
        </datalist>
      </section>
      <div className="ss-rail">
        <section className="ss-panel" aria-labelledby="shop-settings-operations">
          <h2 id="shop-settings-operations">{t("settings.currencyAndStock")}</h2>
          <div className="ss-rail-field">
            <label htmlFor="shop-currency">{t("settings.businessCurrency")}</label>
            <select
              id="shop-currency"
              disabled={!write || currency_locked || busy}
              aria-invalid={Boolean(errors.currency)}
              aria-describedby={errors.currency ? "shop-currency-error shop-currency-help" : "shop-currency-help"}
              {...f.register("currency", { required: t("settings.requiredCurrency") })}
            >
              <option value="">{t("settings.chooseCurrency")}</option>
              {settings.currencies.map((c) => (
                <option key={c.code} value={c.code}>{t("settings.currencyOption", { code: c.code, name: c.name, decimals: c.decimals })}</option>
              ))}
            </select>
            {errors.currency && <p id="shop-currency-error" role="alert" className="ss-error">{errors.currency.message}</p>}
            <p id="shop-currency-help" className={currency_locked ? "ss-lock" : "ss-help"}>
              {t(currency_locked ? "settings.currencyLocked" : "settings.currencyWarning")}
            </p>
          </div>
          <div className="ss-rail-field">
            <label htmlFor="stock-location">{t("settings.stockLocationName")}</label>
            <input
              id="stock-location"
              readOnly={!write || busy}
              aria-invalid={Boolean(errors.stock_location)}
              aria-describedby={errors.stock_location ? "stock-location-error" : undefined}
              maxLength={100}
              {...f.register("stock_location", { required: t("settings.requiredStockLocation"), maxLength: 100 })}
            />
            {errors.stock_location && <p id="stock-location-error" role="alert" className="ss-error">{errors.stock_location.message}</p>}
          </div>
          <fieldset className="ss-rail-field ss-notices" aria-label={t("settings.operationalNotifications")} aria-describedby="shop-settings-notifications-help">
            <p className="ss-notices-title">{t("settings.operationalNotifications")}</p>
            <p id="shop-settings-notifications-help" className="ss-help">{t("settings.notificationsHelp")}</p>
            {notifications.map(([key, labelKey]) => (
              <Controller
                key={key}
                control={f.control}
                name={`notification_preferences.${key}`}
                render={({ field }) => (
                  <div className="ss-check">
                    <Checkbox id={"notice-" + key} disabled={!write || busy} checked={field.value} onCheckedChange={(v) => {
                      clearSaved();
                      field.onChange(v === true);
                    }} />
                    <label htmlFor={"notice-" + key}>{t(labelKey)}</label>
                  </div>
                )}
              />
            ))}
          </fieldset>
        </section>
        {error && (!conflictAt || stale) && <p role="alert" className="ss-error ss-status">{error}</p>}
        {savedStatus && <p role="status" className="ss-saved ss-status">{t("settings.saved")}</p>}
        {write && <button type="submit" disabled={busy || loading || stale} className="ss-command ss-primary">{t("settings.save")}</button>}
        <button type="button" onClick={reload} disabled={busy || loading} className="ss-command">{t("settings.refresh")}</button>
      </div>
    </form>
  );
}
