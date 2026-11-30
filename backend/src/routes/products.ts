// src/routes/products.ts
import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma, logAudit } from '../lib/prisma';
import { authMiddleware, roleMiddleware, AuthRequest } from '../middleware/auth';

const router = Router();
router.use(authMiddleware);

const createProductSchema = z.object({
  name: z.string().min(1),
  category: z.string().min(1),
  sku: z.string().min(1),
  hsnCode: z.string().optional(),
  packSize: z.coerce.number().positive(),
  unitId: z.string().min(1),
  sellingPrice: z.coerce.number().positive(),
  gstPercent: z.coerce.number().min(0).max(28).default(5),
});

router.get('/units', async (_req: AuthRequest, res: Response) => {
  const units = await prisma.unit.findMany({ orderBy: { name: 'asc' } });
  res.json(units);
});

router.get('/', async (_req: AuthRequest, res: Response) => {
  const products = await prisma.product.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      variants: { include: { unit: true } },
    },
  });
  res.json(products);
});

router.post('/', roleMiddleware(['Owner', 'Administrator']), async (req: AuthRequest, res: Response) => {
  const parsed = createProductSchema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0]?.message });
  const { name, category, sku, hsnCode, packSize, unitId, sellingPrice, gstPercent } = parsed.data;

  const existing = await prisma.product.findUnique({ where: { sku } });
  if (existing) return res.status(409).json({ error: 'SKU already exists' });

  const product = await prisma.product.create({
    data: { name, category, sku, hsnCode: hsnCode || null },
  });
  const variant = await prisma.productVariant.create({
    data: { productId: product.id, packSize, unitId, sellingPrice, gstPercent },
    include: { unit: true },
  });
  await prisma.product.update({
    where: { id: product.id },
    data: { defaultVariantId: variant.id },
  });

  await logAudit(req.user?.id, 'PRODUCT_CREATED', 'Product', product.id, `Created ${name} (${sku})`);
  res.status(201).json({ ...product, variants: [variant] });
});

router.patch('/variants/:variantId/price', roleMiddleware(['Owner', 'Administrator']), async (req: AuthRequest, res: Response) => {
  const schema = z.object({ sellingPrice: z.coerce.number().positive() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'Valid sellingPrice required' });

  const updated = await prisma.productVariant.update({
    where: { id: req.params.variantId },
    data: { sellingPrice: parsed.data.sellingPrice },
    include: { product: true },
  });
  await logAudit(
    req.user?.id,
    'PRICE_UPDATED',
    'ProductVariant',
    updated.id,
    `Updated ${updated.product.name} price to ₹${parsed.data.sellingPrice}`
  );
  res.json(updated);
});

export default router;
