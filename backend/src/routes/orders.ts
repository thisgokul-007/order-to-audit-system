// src/routes/orders.ts
import { Router, Response } from 'express';
import { z } from 'zod';
import { prisma, logAudit } from '../lib/prisma';
import { authMiddleware, roleMiddleware, AuthRequest } from '../middleware/auth';

const router = Router();
router.use(authMiddleware);

const createOrderSchema = z.object({
  customerId: z.string().min(1),
  items: z
    .array(
      z.object({
        productVariantId: z.string().min(1),
        quantity: z.coerce.number().positive(),
      })
    )
    .min(1),
});

router.get(
  '/',
  roleMiddleware(['Owner', 'Administrator', 'Salesman', 'Accountant']),
  async (req: AuthRequest, res: Response) => {
    const where = req.user?.role === 'Salesman' ? { salesmanId: req.user.id } : {};
    const orders = await prisma.salesOrder.findMany({
      where,
      orderBy: { createdAt: 'desc' },
      include: {
        customer: true,
        salesman: { select: { id: true, name: true } },
        invoice: true,
        items: {
          include: {
            productVariant: { include: { product: true, unit: true } },
          },
        },
      },
    });
    res.json(orders);
  }
);

router.post(
  '/',
  roleMiddleware(['Owner', 'Administrator', 'Salesman']),
  async (req: AuthRequest, res: Response) => {
    const parsed = createOrderSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: parsed.error.errors[0]?.message });
    const { customerId, items } = parsed.data;

    const customer = await prisma.customer.findUnique({ where: { id: customerId } });
    if (!customer) return res.status(404).json({ error: 'Customer not found' });

    const variantIds = items.map((i) => i.productVariantId);
    const variants = await prisma.productVariant.findMany({ where: { id: { in: variantIds } } });
    const variantMap = new Map(variants.map((v) => [v.id, v]));

    const orderItemsData = items.map((item) => {
      const v = variantMap.get(item.productVariantId);
      if (!v) throw new Error(`Invalid product variant ${item.productVariantId}`);
      const unitPrice = Number(v.sellingPrice);
      const totalPrice = unitPrice * item.quantity;
      return {
        productVariantId: item.productVariantId,
        quantity: item.quantity,
        unitPrice,
        totalPrice,
      };
    });

    const order = await prisma.salesOrder.create({
      data: {
        customerId,
        salesmanId: req.user?.id ?? null,
        status: 'SUBMITTED',
        items: { create: orderItemsData },
      },
      include: {
        customer: true,
        items: { include: { productVariant: { include: { product: true, unit: true } } } },
      },
    });

    await logAudit(req.user?.id, 'ORDER_CREATED', 'SalesOrder', order.id, `Order created for ${customer.name}`);
    res.status(201).json(order);
  }
);

router.patch(
  '/:id/items/:itemId',
  roleMiddleware(['Owner', 'Administrator']),
  async (req: AuthRequest, res: Response) => {
    const schema = z.object({
      quantity: z.coerce.number().positive(),
      unitPrice: z.coerce.number().positive(),
    });
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Valid quantity and unitPrice required' });

    const order = await prisma.salesOrder.findUnique({ where: { id: req.params.id } });
    if (!order || order.status === 'INVOICED' || order.status === 'DISPATCHED') {
      return res.status(400).json({ error: 'Cannot modify order after invoicing' });
    }

    const totalPrice = parsed.data.quantity * parsed.data.unitPrice;
    const item = await prisma.salesOrderItem.update({
      where: { id: req.params.itemId },
      data: { quantity: parsed.data.quantity, unitPrice: parsed.data.unitPrice, totalPrice },
    });

    await logAudit(
      req.user?.id,
      'ORDER_ITEM_MODIFIED',
      'SalesOrder',
      order.id,
      `Modified item qty=${parsed.data.quantity}, price=₹${parsed.data.unitPrice} before approval`
    );
    res.json(item);
  }
);

router.patch(
  '/:id/status',
  roleMiddleware(['Owner', 'Administrator']),
  async (req: AuthRequest, res: Response) => {
    const statusSchema = z.object({ status: z.enum(['SUBMITTED', 'APPROVED', 'INVOICED', 'DISPATCHED', 'CANCELLED', 'REJECTED']) });
    const parsed = statusSchema.safeParse(req.body);
    if (!parsed.success) return res.status(400).json({ error: 'Invalid status' });

    const order = await prisma.salesOrder.update({
      where: { id: req.params.id },
      data: { status: parsed.data.status },
    });
    await logAudit(req.user?.id, 'ORDER_STATUS_UPDATED', 'SalesOrder', order.id, `Status changed to ${order.status}`);
    res.json(order);
  }
);

router.post(
  '/:id/invoice',
  roleMiddleware(['Owner', 'Administrator']),
  async (req: AuthRequest, res: Response) => {
    const order = await prisma.salesOrder.findUnique({
      where: { id: req.params.id },
      include: {
        customer: true,
        invoice: true,
        items: { include: { productVariant: true } },
      },
    });
    if (!order) return res.status(404).json({ error: 'Order not found' });
    if (order.invoice) return res.status(409).json({ error: 'Invoice already generated for this order' });

    const isInterState = order.customer.state.toLowerCase() !== 'karnataka';
    let totalTaxable = 0;
    let totalCgst = 0;
    let totalSgst = 0;
    let totalIgst = 0;

    const invoiceItems = order.items.map((item) => {
      const taxable = Number(item.totalPrice);
      const gstRate = Number(item.productVariant.gstPercent) / 100;
      const tax = taxable * gstRate;
      const cgst = isInterState ? 0 : tax / 2;
      const sgst = isInterState ? 0 : tax / 2;
      const igst = isInterState ? tax : 0;
      totalTaxable += taxable;
      totalCgst += cgst;
      totalSgst += sgst;
      totalIgst += igst;
      return {
        productVariantId: item.productVariantId,
        quantity: item.quantity,
        unitPrice: item.unitPrice,
        taxableAmount: taxable,
        cgstAmount: cgst,
        sgstAmount: sgst,
        igstAmount: igst,
        totalAmount: taxable + tax,
      };
    });

    const count = await prisma.invoice.count();
    const invoiceNumber = `INV-2026-${String(count + 1).padStart(4, '0')}`;
    const totalAmount = totalTaxable + totalCgst + totalSgst + totalIgst;

    const invoice = await prisma.invoice.create({
      data: {
        salesOrderId: order.id,
        invoiceNumber,
        totalTaxableAmount: totalTaxable,
        cgstAmount: totalCgst,
        sgstAmount: totalSgst,
        igstAmount: totalIgst,
        totalAmount,
        items: { create: invoiceItems },
      },
      include: { items: true },
    });

    await prisma.salesOrder.update({
      where: { id: order.id },
      data: { status: 'INVOICED', invoiceId: invoice.id },
    });

    await logAudit(
      req.user?.id,
      'INVOICE_GENERATED',
      'Invoice',
      invoice.id,
      `Generated ${invoiceNumber} for ₹${totalAmount.toFixed(2)}`
    );

    res.status(201).json(invoice);
  }
);

export default router;
