// src/routes/inventory.ts
import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma, logAudit } from '../lib/prisma';
import { authMiddleware, roleMiddleware, AuthRequest } from '../middleware/auth';

const router = Router();
router.use(authMiddleware);

router.get('/summary', roleMiddleware(['Owner', 'Administrator', 'Production', 'Accountant']), async (_req: AuthRequest, res: Response) => {
  const [movements, purchaseItems, variants, units] = await Promise.all([
    prisma.inventoryMovement.findMany({ orderBy: { createdAt: 'desc' } }),
    prisma.purchaseItem.findMany(),
    prisma.productVariant.findMany({ include: { product: true, unit: true } }),
    prisma.unit.findMany(),
  ]);

  const unitMap = new Map(units.map((u) => [u.id, u.name]));
  const variantMap = new Map(variants.map((v) => [v.id, v]));

  // Aggregate balances by materialId + materialType
  const stockMap = new Map<string, { materialId: string; materialType: string; name: string; unit: string; balance: number; unitCost: number; valuation: number }>();

  // Average purchase rate per material
  const rateMap = new Map<string, number>();
  for (const pi of purchaseItems) {
    rateMap.set(pi.materialId, Number(pi.rate));
  }

  for (const m of movements) {
    const key = `${m.materialType}:${m.materialId}`;
    const v = variantMap.get(m.materialId);
    const name = v ? `${v.product.name} (${v.packSize}${v.unit?.name || ''})` : m.materialId;
    const unitName = unitMap.get(m.unitId) || 'unit';
    const unitCost = v ? Number(v.sellingPrice) * 0.65 : (rateMap.get(m.materialId) || 120);

    const existing = stockMap.get(key) || {
      materialId: m.materialId,
      materialType: m.materialType,
      name,
      unit: unitName,
      balance: 0,
      unitCost,
      valuation: 0,
    };
    existing.balance += Number(m.quantity);
    existing.valuation = Math.max(0, existing.balance) * unitCost;
    stockMap.set(key, existing);
  }

  const items = Array.from(stockMap.values());
  const rawValuation = items.filter((i) => i.materialType === 'RAW').reduce((s, i) => s + i.valuation, 0);
  const pkgValuation = items.filter((i) => i.materialType === 'PACKAGING').reduce((s, i) => s + i.valuation, 0);
  const finishedValuation = items.filter((i) => i.materialType === 'FINISHED').reduce((s, i) => s + i.valuation, 0);
  const lowStock = items.filter((i) => i.balance < 50);

  res.json({
    items,
    rawValuation,
    pkgValuation,
    finishedValuation,
    totalValuation: rawValuation + pkgValuation + finishedValuation,
    lowStock,
  });
});

router.get('/movements', roleMiddleware(['Owner', 'Administrator', 'Production', 'Accountant']), async (_req: AuthRequest, res: Response) => {
  const movements = await prisma.inventoryMovement.findMany({
    orderBy: { createdAt: 'desc' },
    take: 150,
  });
  res.json(movements);
});

router.get('/purchases', roleMiddleware(['Owner', 'Administrator', 'Accountant']), async (_req: AuthRequest, res: Response) => {
  const purchases = await prisma.purchase.findMany({
    orderBy: { purchaseDate: 'desc' },
    include: {
      supplier: true,
      items: { include: { unit: true } },
    },
  });
  res.json(purchases);
});

router.post('/purchases', roleMiddleware(['Owner', 'Administrator']), async (req: AuthRequest, res: Response) => {
  const schema = z.object({
    supplierId: z.string().min(1),
    invoiceNumber: z.string().min(1),
    materialId: z.string().min(1),
    materialType: z.enum(['RAW', 'PACKAGING']).default('RAW'),
    quantity: z.coerce.number().positive(),
    unitId: z.string().min(1),
    rate: z.coerce.number().positive(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0]?.message });

  const { supplierId, invoiceNumber, materialId, materialType, quantity, unitId, rate } = parsed.data;
  const totalAmount = quantity * rate;

  const purchase = await prisma.purchase.create({
    data: {
      supplierId,
      invoiceNumber,
      totalAmount,
      items: {
        create: [{ materialType, materialId, quantity, unitId, rate, total: totalAmount }],
      },
    },
    include: { supplier: true, items: true },
  });

  await prisma.inventoryMovement.create({
    data: {
      materialId,
      materialType,
      quantity,
      unitId,
      movementType: 'PURCHASE',
      referenceId: purchase.id,
    },
  });

  await logAudit(
    req.user?.id,
    'PURCHASE_RECORDED',
    'Purchase',
    purchase.id,
    `Recorded purchase ${invoiceNumber} (${materialId} × ${quantity}) for ₹${totalAmount.toFixed(2)}`
  );
  res.status(201).json(purchase);
});

router.get('/expenses', roleMiddleware(['Owner', 'Administrator', 'Accountant']), async (_req: AuthRequest, res: Response) => {
  const expenses = await prisma.expense.findMany({ orderBy: { expenseDate: 'desc' } });
  res.json(expenses);
});

router.post('/expenses', roleMiddleware(['Owner', 'Administrator']), async (req: AuthRequest, res: Response) => {
  const schema = z.object({
    description: z.string().min(1),
    amount: z.coerce.number().positive(),
    productionRunId: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0]?.message });

  const expense = await prisma.expense.create({
    data: {
      description: parsed.data.description,
      amount: parsed.data.amount,
      productionRunId: parsed.data.productionRunId || null,
    },
  });
  await logAudit(req.user?.id, 'EXPENSE_RECORDED', 'Expense', expense.id, `${parsed.data.description}: ₹${parsed.data.amount}`);
  res.status(201).json(expense);
});

export default router;
