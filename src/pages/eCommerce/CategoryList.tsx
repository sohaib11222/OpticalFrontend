import { CrmLoading, CrmLoadingRows } from "@/components/ui/crm-loading";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { useNavigate, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { api, useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import { useApiResource } from "@/hooks/use-api-resource";
import "./product-categories-desktop.css";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Table,
  TableHeader,
  TableHead,
  TableBody,
  TableRow,
  TableCell,
} from "@/components/ui/table";
import {
  MountedDialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Choice, Paging } from "./catalog-shared";
import { WarehouseLinks } from "./WarehouseLinks";
import type { Category } from "../../../../contracts/commerce";
import type { Page } from "../../../../contracts/customers";
import { ApiError } from "../../../../contracts/session";
export default function CategoryList() {
  const { t, translateError } = useTranslation();
  const { user } = useSession();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("all");
  const [editing, setEditing] = useState<Category | null | undefined>();
  const q = new URLSearchParams({ search, page: String(page) });
  if (status !== "all") q.set("status", status);
  const r = useApiResource<Page<Category>>("/product-categories?" + q);
  useEffect(() => {
    if (params.get("notice") !== "category-required") return;
    toast.info(t("products.categoryRequiredBeforeProduct"));
    navigate("/product-categories", { replace: true });
  }, [navigate, params, t]);
  return (
    <div className="crm-categories">
      <aside aria-label={t("nav.products")}>
        <h2 className="crm-categories-band">{t("nav.products")}</h2>
        <WarehouseLinks workspace="products" className="crm-categories-rail" />
      </aside>
      <section aria-labelledby="categories-title">
        <h1 id="categories-title" className="crm-categories-band">{t("products.productCategories")}</h1>
        <div className="crm-categories-body">
          <div className="crm-categories-filter">
            <div className="flex-1">
              <Label htmlFor="category-search">
                {t("products.searchCategories")}
              </Label>
              <Input
                id="category-search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
              />
            </div>
            <Choice
              label={t("products.categoryStatus")}
              value={status}
              options={[
                ["all", t("common.all")],
                ["active", t("status.active")],
                ["archived", t("status.archived")],
              ]}
              onChange={(v) => {
                setStatus(v);
                setPage(1);
              }}
            />
            <Button size="sm" variant="outline" onClick={r.reload}>
              {t("common.refresh")}
            </Button>
          </div>
          {r.error && <p role="alert">{translateError(r.error)}</p>}
          {r.loading && (
            <CrmLoading label={t("products.loadingCategories")} announcementOnly={!r.data?.data.length} />
          )}
          <Table aria-busy={r.loading}>
            <TableHeader>
              <TableRow>
                <TableHead>{t("common.name")}</TableHead>
                <TableHead>{t("common.description")}</TableHead>
                <TableHead>{t("common.status")}</TableHead>
                <TableHead>{t("common.actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {r.loading && !(r.data?.data.length) && <CrmLoadingRows columns={4} rows={6} />}

              {r.data?.data.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>{c.name}</TableCell>
                  <TableCell className="max-w-md whitespace-pre-wrap break-words">
                    {c.description}
                  </TableCell>
                  <TableCell><span className="crm-categories-status" data-status={c.status}>{t("status." + c.status)}</span></TableCell>
                  <TableCell>
                    {user?.permissions.includes("products.write") && user.permissions.includes("products.edit") && (
                      <Button size="sm" variant="outline" onClick={() => setEditing(c)}>
                        {t("common.edit")}
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
          <Paging
            data={r.data}
            page={page}
            loading={r.loading}
            onChange={setPage}
          />
        </div>
      </section>
      <aside className="crm-categories-actions" aria-label={t("common.actions")}>
        <h2 className="crm-categories-band">{t("common.actions")}</h2>
        <div className="crm-categories-rail">
          {user?.permissions.includes("products.write") && user.permissions.includes("products.create") && (
            <Button onClick={() => setEditing(null)}>{t("products.newCategory")}</Button>
          )}
        </div>
      </aside>
      {editing !== undefined && (
        <CategoryForm
          category={editing}
          close={() => setEditing(undefined)}
          saved={() => {
            setEditing(undefined);
            r.reload();
          }}
        />
      )}
    </div>
  );
}
function CategoryForm({
  category,
  close,
  saved,
}: {
  category: Category | null;
  close: () => void;
  saved: () => void;
}) {
  const { t, translateError } = useTranslation();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<{
    name: string;
    description: string;
    status: "active" | "archived";
  }>({
    defaultValues: {
      name: category?.name ?? "",
      description: category?.description ?? "",
      status: category?.status ?? "active",
    },
  });
  return (
    <MountedDialog onDismiss={close} dismissDisabled={isSubmitting}>
      <DialogContent className="crm-category-dialog">
        <DialogHeader>
          <DialogTitle>
            {category
              ? t("products.editCategory")
              : t("products.newCategory")}
          </DialogTitle>
          <DialogDescription>
            {t("products.categoryDialogDescription")}
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={handleSubmit(async (d) => {
            try {
              await api.request(
                "/product-categories" + (category ? "/" + category.id : ""),
                {
                  method: category ? "PATCH" : "POST",
                  body: JSON.stringify({
                    ...d,
                    ...(category ? { version: category.version } : {}),
                  }),
                },
              );
              toast.success(
                category
                  ? t("products.categoryUpdated")
                  : t("products.categoryCreated"),
              );
              saved();
            } catch (e) {
              toast.error(
                e instanceof Error
                  ? translateError(e.message)
                  : t("products.unableToSaveCategory"),
              );
              if (e instanceof ApiError)
                for (const [k, v] of Object.entries(e.errors))
                  setError(k as "name", {
                    message: translateError(v[0]),
                  });
            }
          }, () => toast.error(t("products.nameRequired")))}
        >
          <Label htmlFor="category-name">
            {t("products.categoryName")}
          </Label>
          <Input
            id="category-name"
            maxLength={100}
            {...register("name", {
              required: t("products.nameRequired"),
            })}
          />
          {errors.name && <p role="alert">{errors.name.message}</p>}
          <Label htmlFor="category-description">
            {t("common.description")}
          </Label>
          <Textarea
            id="category-description"
            maxLength={2000}
            {...register("description")}
          />
          {errors.description && <p role="alert">{errors.description.message}</p>}
          <Label htmlFor="category-state">{t("common.status")}</Label>
          <select
            id="category-state"
            className="h-9 w-full rounded-md border bg-background px-3"
            {...register("status")}
          >
            <option value="active">{t("status.active")}</option>
            <option value="archived">{t("status.archived")}</option>
          </select>
          {errors.status && <p role="alert">{errors.status.message}</p>}
          <Button disabled={isSubmitting} type="submit">
            {t("products.saveCategory")}
          </Button>
        </form>
      </DialogContent>
    </MountedDialog>
  );
}
