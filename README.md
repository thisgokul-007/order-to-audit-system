# Order2Audit — Role-Based Manufacturing, GST Billing & Audit ERP

Enterprise role-based ERP system built with Node.js, Express, TypeScript, Prisma (SQLite), and a responsive multi-role web workspace.

## Roles & Workspaces
- **Owner:** Executive Dashboard, Business Analytics, Sales Performance, Production & Inventory, Finance & Profitability, Audit & Reports, User & Settings
- **Administrator:** Operations Dashboard, Sales & Orders, Invoices & Payments, Customers & Suppliers, Products & Inventory, Production Monitoring, Purchases & Reports
- **Salesman:** My Dashboard, New Order, My Orders, My Customers, Product Catalogue, Sales Performance, My Profile
- **Production Supervisor:** Production Dashboard, Production Planning, BOM & Recipes, Production Runs, Material Inventory, Wastage & Variance, Production History
- **Accountant / Auditor:** Financial Dashboard, Sales & GST Reports, Purchase Records, Payments & Receivables, Inventory Valuation, Production Costing, Audit & Exports

## Quick Start
```bash
cd backend
npm install
npx prisma db push
npx ts-node prisma/seed.ts
npx ts-node --files src/server.ts
```
Open `http://localhost:4000` in your browser.

## Documentation
- [Technical Design Note (PDF)](docs/Order2Audit_Technical_Design_Note.pdf)

## Demo Video
- [Order2Audit Demo Video (Google Drive)](https://drive.google.com/drive/folders/1i_5AZNQk0SHkNygK9i0oKCyjD_AgH1Hz)
- [Demo Video Guide](demo-video/README.md)

## Live Website
- [Order2Audit Live App (Vercel)](https://order-to-audit-system-mu.vercel.app)
- [Live Website & Demo Credentials](live-website/README.md)
