// src/routes/customers.ts
import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma, logAudit } from '../lib/prisma';
import { authMiddleware, roleMiddleware, AuthRequest } from '../middleware/auth';

const router = Router();
router.use(authMiddleware);

const customerSchema = z.object({
  name: z.string().min(1),
  type: z.enum(['RETAILER', 'DISTRIBUTOR']).default('RETAILER'),
  contactInfo: z.string().min(1),
  billingAddress: z.string().min(1),
  shippingAddress: z.string().min(1),
  state: z.string().min(1),
  gstin: z.string().optional().nullable(),
});

router.get(
  '/',
  roleMiddleware(['Owner', 'Administrator', 'Salesman', 'Accountant']),
  async (req: AuthRequest, res: Response) => {
    const where = req.user?.role === 'Salesman' ? { assignedSalesmanId: req.user.id } : {};
    const customers = await prisma.customer.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        assignedSalesman: { select: { id: true, name: true } },
        orders: { include: { items: true } },
      },
    });
    res.json(customers);
  }
);

router.post(
  '/',
  roleMiddleware(['Owner', 'Administrator', 'Salesman']),
  async (req: AuthRequest, res: Response) => {
    const parsed = customerSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0]?.message });
    const customer = await prisma.customer.create({
      data: {
        ...parsed.data,
        gstin: parsed.data.gstin || null,
        assignedSalesmanId: req.user?.id ?? null,
      },
    });
    await logAudit(req.user?.id, 'CUSTOMER_CREATED', 'Customer', customer.id, `Added ${customer.name} (${customer.type})`);
    res.status(201).json(customer);
  }
);

router.delete(
  '/:id',
  roleMiddleware(['Owner', 'Administrator']),
  async (req: AuthRequest, res: Response) => {
    const existing = await prisma.customer.findUnique({ where: { id: req.params.id } });
    if (!existing) return res.status(404).json({ error: 'Customer not found' });
    await prisma.customer.delete({ where: { id: req.params.id } });
    await logAudit(req.user?.id, 'CUSTOMER_DELETED', 'Customer', req.params.id, `Deleted ${existing.name}`);
    res.json({ deleted: true });
  }
);

export default router;
