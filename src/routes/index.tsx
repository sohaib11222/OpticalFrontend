import OperationsWorkspace from "@/pages/operations/OperationsWorkspace";
import Invitation from "@/pages/operations/Invitation";
import VistaCallback from "@/pages/integrations/VistaAuth";
import VistaPage from "@/pages/integrations/VistaPage";
import InternalWarehousePage from "@/pages/integrations/InternalWarehousePage";
import EcommerceDashboard from "@/pages/dashboard/eCommerce/EcommerceDashboard";
import SalesReport from "@/pages/reports/SalesReport";
import AnalyticsReport from "@/pages/reports/AnalyticsReport";
import OrderList from "@/pages/eCommerce/OrderList";
import OrderDetails from "@/pages/eCommerce/OrderDetails";
import OrderForm from "@/pages/eCommerce/OrderForm";
import OrderSheet from "@/pages/eCommerce/OrderSheet";
import ProductList from "@/pages/eCommerce/ProductList";
import ProductGrid from "@/pages/eCommerce/ProductGrid";
import VistaPublishPage from "@/pages/integrations/VistaPublishPage";
import ProductDetails from "@/pages/eCommerce/ProductDetails";
import AddProduct from "@/pages/eCommerce/AddProduct";
import CategoryList from "@/pages/eCommerce/CategoryList";
import Inventory from "@/pages/eCommerce/Inventory";
import ProcurementHub from "@/pages/eCommerce/ProcurementHub";
import WarehouseEntry from "@/pages/eCommerce/WarehouseEntry";
import WarehouseMovements from "@/pages/eCommerce/WarehouseMovements";
import WarehouseLensSearch from "@/pages/eCommerce/WarehouseLensSearch";
import { WarehouseImportExport, WarehouseLabelPrinter } from "@/pages/eCommerce/WarehouseTools";
import LaboratoryPage from "@/pages/eCommerce/LaboratoryPage";
import ShopSettings from "@/pages/account/ShopSettings";
import FinancialAdministration from "@/pages/administration/FinancialAdministration";
import { AdministrationDocuments, AdministrationSupplierSchedule, WarehouseSupplierDeliveries } from "@/pages/administration/AdministrationWindows";
import CustomerImports, {
  CustomerImportDetails,
} from "@/pages/imports/CustomerImports";
import NavbarDocuments from "@/pages/documents/NavbarDocuments";
import StockEntries from "@/pages/eCommerce/StockEntries";
import CalendarPage from "@/pages/apps/CalendarPage";
import OpticalSheet from "@/pages/optical/OpticalSheet";
import CustomerList from "@/pages/eCommerce/CustomerList";
import CustomerWorkspace from "@/pages/eCommerce/CustomerWorkspace";
import CustomerDetails from "@/pages/eCommerce/CustomerDetails";
import ActiveShopRoute from "@/auth/ActiveShopRoute";
import RegisterPage from "@/auth/RegisterPage";
import { createBrowserRouter, Navigate } from "react-router-dom";
import AppLayout from "@/layouts/AppLayout";
import ProtectedRoute from "@/auth/ProtectedRoute";
import AuthPage from "@/auth/AuthPage";
import VerifyPage from "@/auth/VerifyPage";
import FoundationHome from "@/pages/FoundationHome";
import AccountSecurity from "@/pages/account/AccountSecurity";
import NotFound from "@/pages/NotFound";
import SupportTickets from "@/pages/support/SupportTickets";
import RouteErrorFallback from "@/components/RouteErrorFallback";
export const router = createBrowserRouter(
  [
    { path: "/auth/vista/callback", element: <VistaCallback /> },
    { path: "/auth/invitation", element: <Invitation /> },
    { path: "/auth/login", element: <AuthPage mode="login" /> },
    { path: "/auth/register", element: <RegisterPage /> },
    { path: "/auth/forgot-password", element: <AuthPage mode="forgot" /> },
    { path: "/auth/reset-password", element: <AuthPage mode="reset" /> },
    { path: "/auth/verify-email", element: <VerifyPage /> },
    {
      path: "/auth/basic/login",
      element: <Navigate to="/auth/login" replace />,
    },
    {
      element: <ProtectedRoute />,
      errorElement: <RouteErrorFallback />,
      children: [
        {
          element: <AppLayout />,
          children: [
            { index: true, element: <FoundationHome /> },
            { path: "/account/security", element: <AccountSecurity /> },
            {
              element: <ActiveShopRoute />,
              children: [
                { path: "/operations", element: <OperationsWorkspace module="daily" /> },
{ path: "/employees", element: <OperationsWorkspace module="employees" /> },
{ path: "/activity", element: <OperationsWorkspace module="activity" /> },
{ path: "/reminders", element: <OperationsWorkspace module="reminders" /> },
{ path: "/followups", element: <OperationsWorkspace module="followups" /> },
{ path: "/communications", element: <OperationsWorkspace module="communications" /> },
{ path: "/payments", element: <OperationsWorkspace module="payments" /> },
                { path: "/support", element: <SupportTickets /> },
                { path: "/dashboard", element: <EcommerceDashboard /> },
                { path: "/reports/sales", element: <SalesReport /> },
                { path: "/reports/analytics", element: <AnalyticsReport /> },
                { path: "/administration", element: <FinancialAdministration /> },
                { path: "/administration/documents", element: <AdministrationDocuments /> },
                { path: "/administration/supplier-schedule", element: <AdministrationSupplierSchedule /> },
                { path: "/orders", element: <OrderList /> },
                { path: "/orders/new", element: <OrderForm /> },
                { path: "/orders/:id", element: <OrderDetails /> },
                { path: "/orders/:id/edit", element: <OrderForm /> },
                { path: "/orders/:id/print", element: <OrderSheet /> },
                { path: "/products", element: <ProductList /> },
                { path: "/products/grid", element: <ProductGrid /> },
                { path: "/products/new", element: <AddProduct /> },
                { path: "/products/:id", element: <ProductDetails /> },
                { path: "/products/:id/vista", element: <VistaPublishPage /> },
                { path: "/products/:id/edit", element: <AddProduct /> },
                { path: "/product-categories", element: <CategoryList /> },
                { path: "/integrations/vista", element: <VistaPage /> },
                { path: "/integrations/vista/internal-warehouse", element: <InternalWarehousePage /> },
                { path: "/inventory", element: <Inventory /> },
                { path: "/inventory/operations", element: <ProcurementHub /> },
                { path: "/inventory/import-export", element: <WarehouseImportExport /> },
                { path: "/inventory/labels", element: <WarehouseLabelPrinter /> },
                { path: "/warehouse", element: <WarehouseEntry /> },
                { path: "/warehouse/entries", element: <StockEntries /> },
                { path: "/warehouse/deliveries", element: <WarehouseSupplierDeliveries /> },
                { path: "/warehouse/lenses", element: <WarehouseLensSearch /> },
                { path: "/warehouse/movements", element: <WarehouseMovements /> },
                { path: "/warehouse/outgoing", element: <WarehouseMovements outgoing /> },
                { path: "/laboratory", element: <LaboratoryPage /> },
                { path: "/shop/settings", element: <ShopSettings /> },
                { path: "/customer-workspace", element: <CustomerWorkspace /> },
                { path: "/customers", element: <CustomerList /> },
                { path: "/customer-imports", element: <CustomerImports /> },
                {
                  path: "/customer-imports/:id",
                  element: <CustomerImportDetails />,
                },
                { path: "/agenda", element: <CalendarPage /> },
                { path: "/documents", element: <NavbarDocuments /> },
                { path: "/customers/:id", element: <CustomerDetails /> },
                {
                  path: "/customers/:id/optical/:recordId/print",
                  element: <OpticalSheet />,
                },
              ],
            },
            { id: "shop-not-found", path: "*", element: <NotFound /> },
          ],
        },
      ],
    },
  ],
  { basename: import.meta.env.BASE_URL },
);
