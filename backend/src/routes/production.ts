// src/routes/production.ts
import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma, logAudit } from '../lib/prisma';
import { authMiddleware, roleMiddleware, AuthRequest } from '../middleware/auth';

const router = Router();
router.use(authMiddleware);

router.get('/', roleMiddleware(['Owner', 'Administrator', 'Production', 'Accountant']), async (_req: AuthRequest, res: Response) => {
  const runs = await prisma.productionRun.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      productVariant: { include: { product: true, unit: true, boms: { include: { items: { include: { unit: true } } } } } },
      actualRawMaterialIssues: { include: { unit: true } },
      actualOutput: true,
    },
  });
  res.json(runs);
});

router.get('/boms', roleMiddleware(['Owner', 'Administrator', 'Production', 'Accountant']), async (_req: AuthRequest, res: Response) => {
  const boms = await prisma.bOM.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      productVariant: { include: { product: true, unit: true } },
      items: { include: { unit: true } },
    },
  });
  res.json(boms);
});

router.post('/', roleMiddleware(['Owner', 'Administrator', 'Production']), async (req: AuthRequest, res: Response) => {
  const schema = z.object({
    productVariantId: z.string().min(1),
    batchSize: z.coerce.number().positive(),
    plannedOutput: z.coerce.number().positive(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0]?.message });

  const run = await prisma.productionRun.create({
    data: parsed.data,
    include: { productVariant: { include: { product: true, unit: true } }, actualOutput: true },
  });
  await logAudit(
    req.user?.id,
    'PRODUCTION_STARTED',
    'ProductionRun',
    run.id,
    `Started batch of ${parsed.data.batchSize} for ${run.productVariant.product.name}`
  );
  res.status(201).json(run);
});

router.post('/:id/issue', roleMiddleware(['Owner', 'Administrator', 'Production']), async (req: AuthRequest, res: Response) => {
  const schema = z.object({
    materialId: z.string().min(1),
    materialType: z.enum(['RAW', 'PACKAGING']).default('RAW'),
    quantity: z.coerce.number().positive(),
    unitId: z.string().min(1),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0]?.message });

  const run = await prisma.productionRun.findUnique({ where: { id: req.params.id } });
  if (!run) return res.status(404).json({ error: 'Production run not found' });

  const issue = await prisma.rawMaterialIssue.create({
    data: {
      productionRunId: run.id,
      materialId: parsed.data.materialId,
      materialType: parsed.data.materialType,
      quantity: parsed.data.quantity,
      unitId: parsed.data.unitId,
    },
  });

  // Update central inventory ledger
  await prisma.inventoryMovement.create({
    data: {
      materialId: parsed.data.materialId,
      materialType: parsed.data.materialType,
      quantity: -Math.abs(parsed.data.quantity),
      unitId: parsed.data.unitId,
      movementType: 'PRODUCTION_ISSUE',
      referenceId: run.id,
    },
  });

  await logAudit(
    req.user?.id,
    'MATERIAL_ISSUED',
    'ProductionRun',
    run.id,
    `Issued ${parsed.data.quantity} of ${parsed.data.materialId} (${parsed.data.materialType})`
  );
  res.status(201).json(issue);
});

router.post('/:id/output', roleMiddleware(['Owner', 'Administrator', 'Production']), async (req: AuthRequest, res: Response) => {
  const schema = z.object({
    goodPackets: z.coerce.number().min(0),
    damagedPackets: z.coerce.number().min(0),
    packagingDamaged: z.coerce.number().min(0),
    cartonsUsed: z.coerce.number().min(0),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0]?.message });

  const run = await prisma.productionRun.findUnique({
    where: { id: req.params.id },
    include: { productVariant: true },
  });
  if (!run) return res.status(404).json({ error: 'Production run not found' });

  const output = await prisma.productionOutput.upsert({
    where: { productionRunId: run.id },
    update: parsed.data,
    create: { productionRunId: run.id, ...parsed.data },
  });

  // Record finished goods movement into central ledger
  await prisma.inventoryMovement.create({
    data: {
      materialId: run.productVariantId,
      materialType: 'FINISHED',
      quantity: parsed.data.goodPackets,
      unitId: run.productVariant.unitId,
      movementType: 'PRODUCTION_OUTPUT',
      referenceId: run.id,
    },
  });

  await logAudit(
    req.user?.id,
    'PRODUCTION_OUTPUT_RECORDED',
    'ProductionRun',
    run.id,
    `Recorded ${parsed.data.goodPackets} good / ${parsed.data.damagedPackets} damaged packets`
  );
  res.status(201).json(output);
});

router.post('/material-request', roleMiddleware(['Production', 'Administrator', 'Owner']), async (req: AuthRequest, res: Response) => {
  const schema = z.object({
    materialName: z.string().min(1),
    quantity: z.coerce.number().positive(),
    notes: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0]?.message });

  const admins = await prisma.user.findMany({
    where: { role: { name: { in: ['Administrator', 'Owner'] } } },
  });

  for (const admin of admins) {
    await prisma.notification.create({
      data: {
        userId: admin.id,
        title: `Material Request: ${parsed.data.materialName}`,
        message: `Production requested ${parsed.data.quantity} units. ${parsed.data.notes || ''}`.trim(),
      },
    });
  }

  await logAudit(
    req.user?.id,
    'MATERIAL_REQUESTED',
    'Notification',
    undefined,
    `Requested ${parsed.data.quantity} of ${parsed.data.materialName}`
  );
  res.status(201).json({ sent: true, recipients: admins.length });
});

export default router;
