// src/routes/invoices.ts
import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma, logAudit } from '../lib/prisma';
import { authMiddleware, roleMiddleware, AuthRequest } from '../middleware/auth';

const router = Router();
router.use(authMiddleware);

router.get('/', roleMiddleware(['Owner', 'Administrator', 'Accountant']), async (_req: AuthRequest, res: Response) => {
  const invoices = await prisma.invoice.findMany({
    orderBy: { createdAt: 'desc' },
    include: {
      salesOrder: { include: { customer: true } },
      payments: true,
      dispatches: true,
      creditNotes: true,
      items: { include: { productVariant: { include: { product: true, unit: true } } } },
    },
  });
  res.json(invoices);
});

router.post('/:id/payments', roleMiddleware(['Owner', 'Administrator']), async (req: AuthRequest, res: Response) => {
  const schema = z.object({
    amount: z.coerce.number().positive(),
    method: z.string().min(1),
    reference: z.string().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0]?.message });

  const invoice = await prisma.invoice.findUnique({ where: { id: req.params.id } });
  if (!invoice) return res.status(404).json({ error: 'Invoice not found' });

  const payment = await prisma.payment.create({
    data: {
      invoiceId: invoice.id,
      amount: parsed.data.amount,
      method: parsed.data.method,
      reference: parsed.data.reference || null,
    },
  });
  await logAudit(
    req.user?.id,
    'PAYMENT_RECORDED',
    'Invoice',
    invoice.id,
    `Recorded ₹${parsed.data.amount} via ${parsed.data.method} on ${invoice.invoiceNumber}`
  );
  res.status(201).json(payment);
});

router.post('/:id/dispatch', roleMiddleware(['Owner', 'Administrator']), async (req: AuthRequest, res: Response) => {
  const schema = z.object({ quantity: z.coerce.number().positive() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0]?.message });

  const invoice = await prisma.invoice.findUnique({ where: { id: req.params.id } });
  if (!invoice) return res.status(404).json({ error: 'Invoice not found' });

  const dispatch = await prisma.dispatch.create({
    data: { invoiceId: invoice.id, quantity: parsed.data.quantity },
  });
  await prisma.salesOrder.update({
    where: { id: invoice.salesOrderId },
    data: { status: 'DISPATCHED' },
  });
  await logAudit(
    req.user?.id,
    'DISPATCH_RECORDED',
    'Invoice',
    invoice.id,
    `Dispatched ${parsed.data.quantity} units for ${invoice.invoiceNumber}`
  );
  res.status(201).json(dispatch);
});

router.get('/credit-notes', roleMiddleware(['Owner', 'Administrator', 'Accountant']), async (_req: AuthRequest, res: Response) => {
  const notes = await prisma.creditNote.findMany({
    orderBy: { createdAt: 'desc' },
    include: { invoice: { include: { salesOrder: { include: { customer: true } } } } },
  });
  res.json(notes);
});

router.post('/:id/credit-notes', roleMiddleware(['Owner', 'Administrator', 'Accountant']), async (req: AuthRequest, res: Response) => {
  const schema = z.object({
    amount: z.coerce.number().positive(),
    reason: z.string().min(1),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0]?.message });

  const invoice = await prisma.invoice.findUnique({ where: { id: req.params.id } });
  if (!invoice) return res.status(404).json({ error: 'Invoice not found' });

  const count = await prisma.creditNote.count();
  const creditNoteNumber = `CN-2026-${String(count + 1).padStart(4, '0')}`;
  const note = await prisma.creditNote.create({
    data: {
      invoiceId: invoice.id,
      creditNoteNumber,
      amount: parsed.data.amount,
      reason: parsed.data.reason,
    },
  });
  await logAudit(
    req.user?.id,
    'CREDIT_NOTE_ISSUED',
    'CreditNote',
    note.id,
    `Issued ${creditNoteNumber} for ₹${parsed.data.amount} (${parsed.data.reason})`
  );
  res.status(201).json(note);
});

export default router;
