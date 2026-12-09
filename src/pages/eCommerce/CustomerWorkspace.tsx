import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Plus, Search, UserRoundCheck, Users } from "lucide-react";
import { useSession } from "@/auth/session";
import { useTranslation } from "@/i18n";
import { useApiResource } from "@/hooks/use-api-resource";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { Customer, ResourcePage } from "../../../../contracts/customers";
import CustomerDetails from "./CustomerDetails";
import CustomerForm from "./CustomerForm";
import OperationsWorkspace from "@/pages/operations/OperationsWorkspace";

/**
 * Prototype-style workspace: find a customer first, then work on the same
 * page.  It deliberately uses the established list endpoint and filters.
 */
export default function CustomerWorkspace() {
  const { user } = useSession();
  const { t } = useTranslation();
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("active");
  const [city, setCity] = useState("");
  const [sort, setSort] = useState("last_name");
  const [page, setPage] = useState(1);
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedCustomerParam = Number(searchParams.get("customer"));
  const [selectedId, setSelectedId] = useState<number | undefined>(
    Number.isInteger(selectedCustomerParam) && selectedCustomerParam > 0 ? selectedCustomerParam : undefined,
  );
  const [creating, setCreating] = useState(false);
  const query = new URLSearchParams({ search, status, city, sort, page: String(page), per_page: "20" });
  const customers = useApiResource<ResourcePage<Customer>>("/customers?" + query);
  const canCreate = user?.permissions.includes("customers.write") && user.permissions.includes("customers.create");

  const select = (customer: Customer) => {
    setSelectedId(customer.id);
    setSearchParams({ customer: String(customer.id) });
  };
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{t("nav.customers")}</h1>
          <p className="text-muted-foreground">{t("customers.workspaceSubtitle")}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <OperationsWorkspace module="output-customers" compact />
          <Button variant="outline" asChild><Link to="/customers">{t("nav.customerList")}</Link></Button>
          {user?.permissions.includes("imports.read") && <Button variant="outline" asChild><Link to="/customer-imports">{t("nav.customerImports")}</Link></Button>}
          {canCreate && <Button onClick={() => setCreating(true)}><Plus className="size-4" />{t("customers.new")}</Button>}
        </div>
      </div>

      <Card>
        <CardHeader className="border-b pb-4">
          <CardTitle className="flex items-center gap-2"><Users className="size-5" />{t("customers.workspaceSearchTitle")}{customers.data && <Badge variant="secondary">{customers.data.meta.total}</Badge>}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4 pt-5">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-52 flex-1">
              <Label htmlFor="workspace-customer-search">{t("customers.searchLabel")}</Label>
              <div className="relative">
                <Search className="absolute left-3 top-3 size-4 text-muted-foreground" />
                <Input id="workspace-customer-search" className="pl-9" placeholder={t("customers.searchPlaceholder")} value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} />
              </div>
            </div>
            <div>
              <Label htmlFor="workspace-customer-city">{t("customers.city")}</Label>
              <Input id="workspace-customer-city" value={city} onChange={(event) => { setCity(event.target.value); setPage(1); }} />
            </div>
            <div>
              <Label>{t("common.status")}</Label>
              <Select value={status} onValueChange={(value) => { setStatus(value); setPage(1); }}>
                <SelectTrigger aria-label={t("customers.ariaStatus")} className="w-36"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="active">{t("status.active")}</SelectItem><SelectItem value="archived">{t("status.archived")}</SelectItem><SelectItem value="all">{t("common.all")}</SelectItem></SelectContent>
              </Select>
            </div>
            <div>
              <Label>{t("customers.sortBy")}</Label>
              <Select value={sort} onValueChange={(value) => { setSort(value); setPage(1); }}>
                <SelectTrigger aria-label={t("customers.ariaSort")} className="w-36"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem value="last_name">{t("customers.sort.lastName")}</SelectItem><SelectItem value="first_name">{t("customers.sort.firstName")}</SelectItem><SelectItem value="created_at">{t("customers.sort.createdAt")}</SelectItem></SelectContent>
              </Select>
            </div>
            <Button variant="outline" onClick={customers.reload} disabled={customers.loading}>{t("common.refresh")}</Button>
          </div>

          {customers.error && <p role="alert" className="text-destructive">{customers.error}</p>}
          {customers.loading && <p role="status">{t("customers.loading")}</p>}
          <div className="overflow-x-auto rounded-md border">
            <Table>
              <TableHeader><TableRow><TableHead>{t("customers.colCustomer")}</TableHead><TableHead>{t("customers.colContact")}</TableHead><TableHead>{t("customers.colDateOfBirth")}</TableHead><TableHead>{t("customers.colCityCap")}</TableHead><TableHead>{t("common.status")}</TableHead><TableHead>{t("common.actions")}</TableHead></TableRow></TableHeader>
              <TableBody>
                {customers.data?.data.map((customer) => <TableRow key={customer.id} data-state={selectedId === customer.id ? "selected" : undefined}>
                  <TableCell className="font-medium">{customer.first_name} {customer.last_name}</TableCell>
                  <TableCell><p>{customer.email || t("common.dash")}</p><p className="text-muted-foreground">{customer.phone || t("common.dash")}</p></TableCell>
                  <TableCell>{customer.date_of_birth || t("common.dash")}</TableCell>
                  <TableCell>{[customer.city, customer.postal_code].filter(Boolean).join(" · ") || t("common.dash")}</TableCell>
                  <TableCell><Badge variant={customer.status === "active" ? "secondary" : "outline"}>{t("status." + customer.status)}</Badge></TableCell>
                  <TableCell><Button size="sm" variant={selectedId === customer.id ? "secondary" : "outline"} onClick={() => select(customer)}><UserRoundCheck className="size-4" />{t("customers.select")}</Button></TableCell>
                </TableRow>)}
              </TableBody>
            </Table>
          </div>
          {!customers.loading && !customers.error && !customers.data?.data.length && <div className="rounded-md border p-6 text-center text-muted-foreground">{t("customers.noneMatching")}</div>}
          <div className="flex items-center justify-between gap-3">
            <Button variant="outline" disabled={page <= 1 || customers.loading} onClick={() => setPage((current) => current - 1)}>{t("common.previous")}</Button>
            <span>{t("common.pageOf", { page, total: customers.data?.meta.last_page || 1 })}</span>
            <Button variant="outline" disabled={customers.loading || page >= (customers.data?.meta.last_page || 1)} onClick={() => setPage((current) => current + 1)}>{t("common.next")}</Button>
          </div>
        </CardContent>
      </Card>

      {selectedId ? <CustomerDetails key={selectedId} customerId={selectedId} embedded /> : (
        <Card className="border-dashed"><CardContent className="flex min-h-32 items-center justify-center gap-3 pt-6 text-muted-foreground"><UserRoundCheck className="size-5" />{t("customers.workspaceSelectHint")}</CardContent></Card>
      )}
      {creating && <CustomerForm onClose={() => setCreating(false)} onSaved={(customer) => { setCreating(false); select(customer); }} />}
    </div>
  );
}
