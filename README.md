# Order2Audit — Role-Based Manufacturing, GST Billing & Audit ERP

**Order2Audit** is an enterprise-grade, role-based Order-to-Audit ERP platform designed for small-scale food and packaged-snacks manufacturing. It unifies sales order capture, GST invoicing (CGST/SGST and IGST), raw material purchasing, BOM-driven production runs, inventory ledger tracking, and compliance auditing inside a single web application.

## Live Website
- **Production App (Vercel):** https://order-to-audit-system-mu.vercel.app
- **Demo Accounts & Deployment Details:** [live-website/README.md](live-website/README.md)

## Demo Video
- **Full Walkthrough Video (Google Drive):** https://drive.google.com/drive/folders/1i_5AZNQk0SHkNygK9i0oKCyjD_AgH1Hz
- **Video Chapters & Overview:** [demo-video/README.md](demo-video/README.md)

## Documentation
- **Technical Design Note (PDF):** [docs/Order2Audit_Technical_Design_Note.pdf](docs/Order2Audit_Technical_Design_Note.pdf)

## System Architecture
- **Frontend:** Vanilla JavaScript SPA (`frontend/`) with role-specific 7-item direct navigation, Lucide icons, and `403 Access Denied` route guards.
- **Backend:** Node.js, Express 4, TypeScript (`backend/src/`), Zod validation, `bcryptjs` password hashing, and JWT authentication with per-route `roleMiddleware`.
- **Database:** Prisma ORM with SQLite (`backend/prisma/schema.prisma`, 25 models) and immutable `AuditLog` tracking across transactions.
- **Hosting:** Deployed as a serverless Express + static SPA bundle on Vercel (`api/index.ts`, `vercel.json`).

## Role-Based Workspaces
- **Owner (`Executive Control Center`):** Executive Dashboard, Business Analytics, Sales Performance, Production & Inventory, Finance & Profitability, Audit & Reports, User & Settings.
- **Administrator (`Factory Operations Center`):** Operations Dashboard, Sales & Orders, Invoices & Payments, Customers & Suppliers, Products & Inventory, Production Monitoring, Purchases & Reports.
- **Salesman (`Mobile Sales Workspace`):** My Dashboard, New Order, My Orders, My Customers, Product Catalogue, Sales Performance, My Profile.
- **Production Supervisor (`Manufacturing Workspace`):** Production Dashboard, Production Planning, BOM & Recipes, Production Runs, Material Inventory, Wastage & Variance, Production History.
- **Accountant / Auditor (`Finance & Compliance`):** Financial Dashboard, Sales & GST Reports, Purchase Records, Payments & Receivables, Inventory Valuation, Production Costing, Audit & Exports.
