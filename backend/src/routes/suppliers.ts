// src/routes/suppliers.ts
import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma, logAudit } from '../lib/prisma';
import { authMiddleware, roleMiddleware, AuthRequest } from '../middleware/auth';

const router = Router();
router.use(authMiddleware);

const supplierSchema = z.object({
  name: z.string().min(1),
  contactInfo: z.string().min(1),
});

router.get('/', roleMiddleware(['Owner', 'Administrator', 'Accountant']), async (_req: AuthRequest, res: Response) => {
  const suppliers = await prisma.supplier.findMany({
    orderBy: { createdAt: 'desc' },
    include: { purchases: true },
  });
  res.json(suppliers);
});

router.post('/', roleMiddleware(['Owner', 'Administrator']), async (req: AuthRequest, res: Response) => {
  const parsed = supplierSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0]?.message });
  const supplier = await prisma.supplier.create({ data: parsed.data });
  await logAudit(req.user?.id, 'SUPPLIER_CREATED', 'Supplier', supplier.id, `Added supplier ${supplier.name}`);
  res.status(201).json(supplier);
});

export default router;
