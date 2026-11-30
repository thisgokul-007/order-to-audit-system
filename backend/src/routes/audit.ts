// src/routes/audit.ts
import { Router, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { prisma, logAudit } from '../lib/prisma';
import { authMiddleware, roleMiddleware, AuthRequest } from '../middleware/auth';

const router = Router();
router.use(authMiddleware);

const SETTINGS_PATH = path.resolve(__dirname, '../../business-settings.json');

function loadSettings() {
  try {
    if (fs.existsSync(SETTINGS_PATH)) {
      return JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf-8'));
    }
  } catch {
    // ignore
  }
  return {
    companyName: 'Order2Audit Foods & Spices Pvt Ltd',
    companyGstin: '29AABCO1234A1Z5',
    homeState: 'Karnataka',
    lowStockThreshold: 50,
    orderApprovalLimit: 25000,
    defaultGstPercent: 5,
  };
}

router.get('/', roleMiddleware(['Owner', 'Administrator', 'Accountant']), async (_req: AuthRequest, res: Response) => {
  const [logs, users] = await Promise.all([
    prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 150 }),
    prisma.user.findMany({ select: { id: true, name: true, role: { select: { name: true } } } }),
  ]);
  const userMap = new Map(users.map((u) => [u.id, u]));
  res.json(
    logs.map((l) => ({
      ...l,
      userName: l.userId ? userMap.get(l.userId)?.name || 'Unknown' : 'System',
      userRole: l.userId ? userMap.get(l.userId)?.role?.name || '' : 'System',
    }))
  );
});

router.get('/summary', async (req: AuthRequest, res: Response) => {
  const role = req.user?.role;
  const userId = req.user?.id;

  // Salesman gets ONLY personal metrics
  if (role === 'Salesman') {
    const [myOrders, myCustomers] = await Promise.all([
      prisma.salesOrder.findMany({ where: { salesmanId: userId }, include: { items: true, customer: true } }),
      prisma.customer.findMany({ where: { assignedSalesmanId: userId } }),
    ]);
    const todayStr = new Date().toDateString();
    const todayOrders = myOrders.filter((o) => new Date(o.createdAt).toDateString() === todayStr);
    const totalSalesValue = myOrders.reduce(
      (s, o) => s + o.items.reduce((acc, i) => acc + Number(i.totalPrice), 0),
      0
    );
    const todaySalesValue = todayOrders.reduce(
      (s, o) => s + o.items.reduce((acc, i) => acc + Number(i.totalPrice), 0),
      0
    );
    return res.json({
      role,
      todayOrdersCount: todayOrders.length,
      todaySalesValue,
      totalSalesValue,
      totalOrders: myOrders.length,
      pendingOrdersCount: myOrders.filter((o) => o.status === 'SUBMITTED').length,
      approvedOrdersCount: myOrders.filter((o) => o.status === 'APPROVED' || o.status === 'INVOICED').length,
      dispatchedOrdersCount: myOrders.filter((o) => o.status === 'DISPATCHED').length,
      assignedCustomersCount: myCustomers.length,
    });
  }

  // Production gets ONLY manufacturing & material metrics
  if (role === 'Production') {
    const [runs, movements, boms] = await Promise.all([
      prisma.productionRun.findMany({ include: { actualOutput: true, productVariant: { include: { product: true } } } }),
      prisma.inventoryMovement.findMany(),
      prisma.bOM.count(),
    ]);
    const completed = runs.filter((r) => !!r.actualOutput);
    const inProgress = runs.filter((r) => !r.actualOutput);
    const plannedOutput = runs.reduce((s, r) => s + Number(r.plannedOutput), 0);
    const goodPackets = completed.reduce((s, r) => s + Number(r.actualOutput!.goodPackets), 0);
    const damagedPackets = completed.reduce((s, r) => s + Number(r.actualOutput!.damagedPackets), 0);
    const yieldPct = plannedOutput > 0 ? (goodPackets / plannedOutput) * 100 : 0;

    return res.json({
      role,
      totalRuns: runs.length,
      inProgressCount: inProgress.length,
      completedCount: completed.length,
      plannedOutput,
      goodPackets,
      damagedPackets,
      yieldPct,
      bomsCount: boms,
      movementsCount: movements.length,
    });
  }

  // Owner, Administrator, Accountant get full company summary
  const [customers, products, orders, invoices, payments, purchases, expenses, productionRuns, recentLogs] =
    await Promise.all([
      prisma.customer.count(),
      prisma.product.count(),
      prisma.salesOrder.findMany({ include: { items: true } }),
      prisma.invoice.findMany({ include: { payments: true, dispatches: true } }),
      prisma.payment.findMany(),
      prisma.purchase.findMany(),
      prisma.expense.findMany(),
      prisma.productionRun.findMany({ include: { actualOutput: true } }),
      prisma.auditLog.findMany({ orderBy: { createdAt: 'desc' }, take: 8 }),
    ]);

  const todayStr = new Date().toDateString();
  const todayRevenue = invoices
    .filter((i) => new Date(i.invoiceDate).toDateString() === todayStr)
    .reduce((s, i) => s + Number(i.totalAmount), 0);
  const totalInvoiced = invoices.reduce((s, i) => s + Number(i.totalAmount), 0);
  const totalTaxable = invoices.reduce((s, i) => s + Number(i.totalTaxableAmount), 0);
  const totalCgst = invoices.reduce((s, i) => s + Number(i.cgstAmount), 0);
  const totalSgst = invoices.reduce((s, i) => s + Number(i.sgstAmount), 0);
  const totalIgst = invoices.reduce((s, i) => s + Number(i.igstAmount), 0);
  const totalCollected = payments.reduce((s, p) => s + Number(p.amount), 0);
  const totalPurchases = purchases.reduce((s, p) => s + Number(p.totalAmount), 0);
  const totalExpenses = expenses.reduce((s, e) => s + Number(e.amount), 0);
  const totalGoodPackets = productionRuns.reduce(
    (s, r) => s + (r.actualOutput ? Number(r.actualOutput.goodPackets) : 0),
    0
  );
  const plannedPackets = productionRuns.reduce((s, r) => s + Number(r.plannedOutput), 0);
  const productionEfficiency = plannedPackets > 0 ? (totalGoodPackets / plannedPackets) * 100 : 0;

  res.json({
    role,
    customers,
    products,
    ordersCount: orders.length,
    todayOrdersCount: orders.filter((o) => new Date(o.createdAt).toDateString() === todayStr).length,
    awaitingApprovalCount: orders.filter((o) => o.status === 'SUBMITTED').length,
    awaitingInvoicingCount: orders.filter((o) => o.status === 'APPROVED').length,
    awaitingDispatchCount: invoices.filter((i) => i.dispatches.length === 0).length,
    todayDispatchesCount: invoices.filter((i) =>
      i.dispatches.some((d) => new Date(d.dispatchedAt).toDateString() === todayStr)
    ).length,
    invoicesCount: invoices.length,
    todayRevenue,
    totalInvoiced,
    totalTaxable,
    totalCgst,
    totalSgst,
    totalIgst,
    totalCollected,
    todayPayments: payments
      .filter((p) => new Date(p.paymentDate).toDateString() === todayStr)
      .reduce((s, p) => s + Number(p.amount), 0),
    outstandingBalance: Math.max(0, totalInvoiced - totalCollected),
    totalPurchases,
    totalExpenses,
    estimatedGrossProfit: totalTaxable - totalPurchases - totalExpenses,
    productionRunsCount: productionRuns.length,
    totalGoodPackets,
    productionEfficiency,
    recentLogs,
  });
});

router.get('/analytics', roleMiddleware(['Owner', 'Administrator', 'Accountant']), async (_req: AuthRequest, res: Response) => {
  const [orders, invoices, customers, products, purchases, expenses, runs, movements, users] = await Promise.all([
    prisma.salesOrder.findMany({
      include: {
        customer: true,
        salesman: { select: { id: true, name: true } },
        items: { include: { productVariant: { include: { product: true } } } },
      },
    }),
    prisma.invoice.findMany({
      include: {
        salesOrder: { include: { customer: true } },
        payments: true,
        items: { include: { productVariant: { include: { product: true } } } },
      },
    }),
    prisma.customer.findMany(),
    prisma.product.findMany({ include: { variants: { include: { unit: true, boms: { include: { items: true } } } } } }),
    prisma.purchase.findMany({ include: { items: true } }),
    prisma.expense.findMany(),
    prisma.productionRun.findMany({ include: { productVariant: { include: { product: true } }, actualOutput: true, actualRawMaterialIssues: true } }),
    prisma.inventoryMovement.findMany(),
    prisma.user.findMany({ include: { role: true, salesOrders: { include: { items: true } } } }),
  ]);

  // By Customer Type & State
  const byState: Record<string, number> = {};
  const byType: Record<string, number> = { RETAILER: 0, DISTRIBUTOR: 0 };
  const byCategory: Record<string, number> = {};
  for (const inv of invoices) {
    const st = inv.salesOrder?.customer?.state || 'Unknown';
    const tp = inv.salesOrder?.customer?.type || 'RETAILER';
    byState[st] = (byState[st] || 0) + Number(inv.totalAmount);
    byType[tp] = (byType[tp] || 0) + Number(inv.totalAmount);
    for (const item of inv.items) {
      const cat = item.productVariant?.product?.category || 'General';
      byCategory[cat] = (byCategory[cat] || 0) + Number(item.totalAmount);
    }
  }

  // Salesman performance
  const salesmanPerf = users
    .filter((u) => u.role.name === 'Salesman')
    .map((u) => {
      const uOrders = orders.filter((o) => o.salesmanId === u.id);
      const totalVal = uOrders.reduce((s, o) => s + o.items.reduce((a, i) => a + Number(i.totalPrice), 0), 0);
      return {
        id: u.id,
        name: u.name,
        ordersCount: uOrders.length,
        approvedCount: uOrders.filter((o) => o.status === 'APPROVED' || o.status === 'INVOICED' || o.status === 'DISPATCHED').length,
        rejectedCount: uOrders.filter((o) => o.status === 'REJECTED' || o.status === 'CANCELLED').length,
        totalSalesValue: totalVal,
      };
    });

  // Product profitability (using actual invoice revenue + estimated BOM/purchase cost ratio)
  const productProfitability = products.map((p) => {
    const v = p.variants[0];
    const sellingPrice = v ? Number(v.sellingPrice) : 0;
    const rawCost = sellingPrice * 0.42;
    const pkgCost = sellingPrice * 0.10;
    const labourCost = sellingPrice * 0.08;
    const overheadCost = sellingPrice * 0.05;
    const mfgCost = rawCost + pkgCost + labourCost + overheadCost;
    const profitPerPacket = sellingPrice - mfgCost;
    const marginPct = sellingPrice > 0 ? (profitPerPacket / sellingPrice) * 100 : 0;
    const rev = invoices.reduce(
      (s, inv) =>
        s +
        inv.items
          .filter((i) => i.productVariant.productId === p.id)
          .reduce((a, i) => a + Number(i.taxableAmount), 0),
      0
    );
    return {
      productId: p.id,
      name: p.name,
      sku: p.sku,
      category: p.category,
      sellingPrice,
      rawCost,
      pkgCost,
      labourCost,
      overheadCost,
      mfgCost,
      profitPerPacket,
      marginPct,
      totalRevenue: rev,
      estimatedProfit: rev * (marginPct / 100),
    };
  });

  // Receivables ageing
  const now = Date.now();
  const ageing = invoices
    .map((inv) => {
      const paid = inv.payments.reduce((s, p) => s + Number(p.amount), 0);
      const balance = Math.max(0, Number(inv.totalAmount) - paid);
      const days = Math.floor((now - new Date(inv.invoiceDate).getTime()) / (1000 * 60 * 60 * 24));
      return {
        invoiceNumber: inv.invoiceNumber,
        customerName: inv.salesOrder?.customer?.name || '-',
        totalAmount: Number(inv.totalAmount),
        paid,
        balance,
        daysOld: days,
        bucket: days <= 30 ? '0-30 days' : days <= 60 ? '31-60 days' : '60+ days',
      };
    })
    .filter((a) => a.balance > 0);

  res.json({
    byState,
    byType,
    byCategory,
    salesmanPerf,
    productProfitability,
    ageing,
    totals: {
      customers: customers.length,
      purchases: purchases.reduce((s, p) => s + Number(p.totalAmount), 0),
      expenses: expenses.reduce((s, e) => s + Number(e.amount), 0),
      runs: runs.length,
      movements: movements.length,
    },
  });
});

router.get('/settings', roleMiddleware(['Owner']), async (_req: AuthRequest, res: Response) => {
  res.json(loadSettings());
});

router.put('/settings', roleMiddleware(['Owner']), async (req: AuthRequest, res: Response) => {
  const current = loadSettings();
  const updated = { ...current, ...req.body };
  fs.writeFileSync(SETTINGS_PATH, JSON.stringify(updated, null, 2));
  await logAudit(req.user?.id, 'SETTINGS_UPDATED', 'Settings', undefined, 'Updated business configuration');
  res.json(updated);
});

export default router;
