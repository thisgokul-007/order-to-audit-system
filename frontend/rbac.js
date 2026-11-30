// rbac.js — Flat 7-item direct role-based navigation (no submenus, no nesting)

const ROLE_MENUS = {
  Owner: [
    { id: 'owner-overview', label: 'Executive Dashboard', icon: 'crown' },
    { id: 'owner-analytics', label: 'Business Analytics', icon: 'trending-up' },
    { id: 'owner-sales', label: 'Sales Performance', icon: 'target' },
    { id: 'owner-prod-inv', label: 'Production & Inventory', icon: 'factory' },
    { id: 'owner-finance', label: 'Finance & Profitability', icon: 'landmark' },
    { id: 'owner-audit-reports', label: 'Audit & Reports', icon: 'shield-check' },
    { id: 'owner-user-settings', label: 'User & Settings', icon: 'settings' },
  ],
  Administrator: [
    { id: 'admin-dashboard', label: 'Operations Dashboard', icon: 'layout-dashboard' },
    { id: 'admin-sales-orders', label: 'Sales & Orders', icon: 'shopping-cart' },
    { id: 'admin-invoices-payments', label: 'Invoices & Payments', icon: 'receipt' },
    { id: 'admin-customers', label: 'Customers & Suppliers', icon: 'users' },
    { id: 'admin-products-inv', label: 'Products & Inventory', icon: 'package' },
    { id: 'admin-production', label: 'Production Monitoring', icon: 'cog' },
    { id: 'admin-purchases-reports', label: 'Purchases & Reports', icon: 'clipboard-check' },
  ],
  Salesman: [
    { id: 'sales-dashboard', label: 'My Dashboard', icon: 'home' },
    { id: 'sales-new-order', label: 'New Order', icon: 'plus-circle' },
    { id: 'sales-orders', label: 'My Orders', icon: 'shopping-bag' },
    { id: 'sales-customers', label: 'My Customers', icon: 'users' },
    { id: 'sales-catalogue', label: 'Product Catalogue', icon: 'book-open' },
    { id: 'sales-performance', label: 'Sales Performance', icon: 'award' },
    { id: 'sales-profile', label: 'My Profile', icon: 'user' },
  ],
  Production: [
    { id: 'prod-dashboard', label: 'Production Dashboard', icon: 'gauge' },
    { id: 'prod-planning', label: 'Production Planning', icon: 'calendar-clock' },
    { id: 'prod-bom', label: 'BOM & Recipes', icon: 'clipboard-list' },
    { id: 'prod-runs-exec', label: 'Production Runs', icon: 'hammer' },
    { id: 'prod-materials-inv', label: 'Material Inventory', icon: 'warehouse' },
    { id: 'prod-variance', label: 'Wastage & Variance', icon: 'activity' },
    { id: 'prod-history', label: 'Production History', icon: 'history' },
  ],
  Accountant: [
    { id: 'acct-overview', label: 'Financial Dashboard', icon: 'pie-chart' },
    { id: 'acct-sales-gst', label: 'Sales & GST Reports', icon: 'file-text' },
    { id: 'acct-purchases', label: 'Purchase Records', icon: 'shopping-bag' },
    { id: 'acct-payments-rec', label: 'Payments & Receivables', icon: 'wallet' },
    { id: 'acct-inv-val', label: 'Inventory Valuation', icon: 'layers' },
    { id: 'acct-prod-costing', label: 'Production Costing', icon: 'calculator' },
    { id: 'acct-audit-exports', label: 'Audit & Exports', icon: 'file-spreadsheet' },
  ],
};

const ROLE_META = {
  Owner: { workspace: 'Executive Control Center', welcome: 'Company-wide financial, manufacturing & audit intelligence' },
  Administrator: { workspace: 'Factory Operations Center', welcome: 'Order approvals, GST billing, dispatch & inventory control' },
  Salesman: { workspace: 'Mobile Sales Workspace', welcome: 'Fast customer lookup, order capture & personal targets' },
  Production: { workspace: 'Manufacturing Workspace', welcome: 'Batch planning, BOM recipes, material issues & yield' },
  Accountant: { workspace: 'Finance & Compliance', welcome: 'GST registers, receivables ageing, costing & audit exports' },
};

function getRoleMenu(role) {
  return ROLE_MENUS[role] || ROLE_MENUS.Salesman;
}

function getDefaultPage(role) {
  return getRoleMenu(role)[0].id;
}

function canAccessPage(role, pageId) {
  return getRoleMenu(role).some((item) => item.id === pageId);
}
