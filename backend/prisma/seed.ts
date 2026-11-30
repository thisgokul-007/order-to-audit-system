// prisma/seed.ts
import { PrismaClient, Role } from '@prisma/client';
import bcrypt from 'bcryptjs';
import dotenv from 'dotenv';

dotenv.config();

const prisma = new PrismaClient();

async function main() {
  // 1. Roles
  const roleNames = ['Owner', 'Administrator', 'Salesman', 'Production', 'Accountant', 'STAFF'];
  const roles: Record<string, Role> = {};
  for (const name of roleNames) {
    const role = await prisma.role.upsert({
      where: { name },
      update: {},
      create: { name },
    });
    roles[name] = role;
  }

  // 2. Users
  const usersData = [
    { name: 'Owner User', email: 'owner@example.com', password: 'OwnerPass123', role: roles['Owner'].id },
    { name: 'Admin User', email: 'admin@example.com', password: 'AdminPass123', role: roles['Administrator'].id },
    { name: 'Salesman User', email: 'sales@example.com', password: 'SalesPass123', role: roles['Salesman'].id },
    { name: 'Production User', email: 'prod@example.com', password: 'ProdPass123', role: roles['Production'].id },
    { name: 'Accountant User', email: 'acct@example.com', password: 'AcctPass123', role: roles['Accountant'].id },
  ];

  const usersByEmail: Record<string, string> = {};
  for (const u of usersData) {
    const hash = await bcrypt.hash(u.password, 10);
    const user = await prisma.user.upsert({
      where: { email: u.email },
      update: {},
      create: {
        name: u.name,
        email: u.email,
        passwordHash: hash,
        role: { connect: { id: u.role } },
      },
    });
    usersByEmail[u.email] = user.id;
  }

  // 3. Units
  const unitKg = await prisma.unit.upsert({
    where: { name: 'kg' },
    update: {},
    create: { name: 'kg', conversionToBase: 1 },
  });
  const unitGm = await prisma.unit.upsert({
    where: { name: 'g' },
    update: {},
    create: { name: 'g', conversionToBase: 0.001 },
  });
  const unitPcs = await prisma.unit.upsert({
    where: { name: 'pcs' },
    update: {},
    create: { name: 'pcs', conversionToBase: 1 },
  });

  // 4. Customers & Suppliers (only seed if empty)
  const customerCount = await prisma.customer.count();
  if (customerCount === 0) {
    const c1 = await prisma.customer.create({
      data: {
        name: 'Metro Fresh Mart',
        type: 'RETAILER',
        contactInfo: '+91 98765 43210',
        billingAddress: '42 MG Road, Bengaluru',
        shippingAddress: '42 MG Road, Bengaluru',
        state: 'Karnataka',
        gstin: '29AABCU9603R1ZM',
        assignedSalesmanId: usersByEmail['sales@example.com'],
      },
    });
    const c2 = await prisma.customer.create({
      data: {
        name: 'Deccan Wholesale Distributors',
        type: 'DISTRIBUTOR',
        contactInfo: '+91 91234 56789',
        billingAddress: 'Plot 18 Industrial Estate, Hyderabad',
        shippingAddress: 'Plot 18 Industrial Estate, Hyderabad',
        state: 'Telangana',
        gstin: '36AAACD1234F1Z5',
        assignedSalesmanId: usersByEmail['sales@example.com'],
      },
    });

    await prisma.supplier.create({
      data: {
        name: 'Kaveri Agro Farms',
        contactInfo: 'supply@kaveriagro.in | +91 99887 76655',
      },
    });
    await prisma.supplier.create({
      data: {
        name: 'PackWell Polymers Pvt Ltd',
        contactInfo: 'orders@packwell.co.in | +91 98111 22334',
      },
    });

    // 5. Products & Variants
    const p1 = await prisma.product.create({
      data: {
        name: 'Organic Turmeric Powder',
        category: 'Spices',
        sku: 'TUR-ORG-01',
        hsnCode: '091030',
      },
    });
    const v1 = await prisma.productVariant.create({
      data: {
        productId: p1.id,
        packSize: 500,
        unitId: unitGm.id,
        sellingPrice: 180,
        gstPercent: 5,
      },
    });
    await prisma.product.update({ where: { id: p1.id }, data: { defaultVariantId: v1.id } });

    const p2 = await prisma.product.create({
      data: {
        name: 'Cold-Pressed Groundnut Oil',
        category: 'Oils',
        sku: 'OIL-GN-05',
        hsnCode: '150890',
      },
    });
    const v2 = await prisma.productVariant.create({
      data: {
        productId: p2.id,
        packSize: 1,
        unitId: unitKg.id,
        sellingPrice: 320,
        gstPercent: 5,
      },
    });
    await prisma.product.update({ where: { id: p2.id }, data: { defaultVariantId: v2.id } });

    const p3 = await prisma.product.create({
      data: {
        name: 'Masala Chai Premix',
        category: 'Beverages',
        sku: 'TEA-MAS-02',
        hsnCode: '090230',
      },
    });
    const v3 = await prisma.productVariant.create({
      data: {
        productId: p3.id,
        packSize: 250,
        unitId: unitGm.id,
        sellingPrice: 240,
        gstPercent: 12,
      },
    });
    await prisma.product.update({ where: { id: p3.id }, data: { defaultVariantId: v3.id } });

    // 6. Sample Sales Order + Invoice
    const order1 = await prisma.salesOrder.create({
      data: {
        customerId: c1.id,
        salesmanId: usersByEmail['sales@example.com'],
        status: 'INVOICED',
        items: {
          create: [
            { productVariantId: v1.id, quantity: 20, unitPrice: 180, totalPrice: 3600 },
            { productVariantId: v2.id, quantity: 10, unitPrice: 320, totalPrice: 3200 },
          ],
        },
      },
    });

    const inv1 = await prisma.invoice.create({
      data: {
        salesOrderId: order1.id,
        invoiceNumber: 'INV-2026-0001',
        totalTaxableAmount: 6800,
        cgstAmount: 170,
        sgstAmount: 170,
        igstAmount: 0,
        totalAmount: 7140,
        items: {
          create: [
            {
              productVariantId: v1.id,
              quantity: 20,
              unitPrice: 180,
              taxableAmount: 3600,
              cgstAmount: 90,
              sgstAmount: 90,
              igstAmount: 0,
              totalAmount: 3780,
            },
            {
              productVariantId: v2.id,
              quantity: 10,
              unitPrice: 320,
              taxableAmount: 3200,
              cgstAmount: 80,
              sgstAmount: 80,
              igstAmount: 0,
              totalAmount: 3360,
            },
          ],
        },
      },
    });

    await prisma.salesOrder.update({
      where: { id: order1.id },
      data: { invoiceId: inv1.id },
    });

    await prisma.payment.create({
      data: {
        invoiceId: inv1.id,
        amount: 7140,
        method: 'UPI',
        reference: 'UTR-90881234',
      },
    });

    // Pending Order
    await prisma.salesOrder.create({
      data: {
        customerId: c2.id,
        salesmanId: usersByEmail['sales@example.com'],
        status: 'APPROVED',
        items: {
          create: [{ productVariantId: v3.id, quantity: 50, unitPrice: 240, totalPrice: 12000 }],
        },
      },
    });

    // 7. Production Run
    const run1 = await prisma.productionRun.create({
      data: {
        productVariantId: v1.id,
        batchSize: 100,
        plannedOutput: 200,
        actualOutput: {
          create: {
            goodPackets: 194,
            damagedPackets: 6,
            packagingDamaged: 4,
            cartonsUsed: 10,
          },
        },
      },
    });

    // 8. Audit Logs
    await prisma.auditLog.createMany({
      data: [
        {
          userId: usersByEmail['admin@example.com'],
          action: 'SYSTEM_SEEDED',
          entity: 'System',
          details: 'Initial master data, products, and sample orders seeded',
        },
        {
          userId: usersByEmail['sales@example.com'],
          action: 'ORDER_CREATED',
          entity: 'SalesOrder',
          entityId: order1.id,
          details: 'Created sales order for Metro Fresh Mart',
        },
        {
          userId: usersByEmail['acct@example.com'],
          action: 'INVOICE_GENERATED',
          entity: 'Invoice',
          entityId: inv1.id,
          details: 'Generated GST invoice INV-2026-0001 (₹7,140)',
        },
        {
          userId: usersByEmail['prod@example.com'],
          action: 'PRODUCTION_COMPLETED',
          entity: 'ProductionRun',
          entityId: run1.id,
          details: 'Recorded 194 good packets for Organic Turmeric Powder',
        },
      ],
    });
  }

  // 9. Enrich BOMs, Purchases, InventoryMovements, Expenses, Notifications if empty
  const variants = await prisma.productVariant.findMany({ include: { product: true } });
  const suppliers = await prisma.supplier.findMany();
  if ((await prisma.bOM.count()) === 0 && variants.length > 0) {
    for (const v of variants) {
      await prisma.bOM.create({
        data: {
          productVariantId: v.id,
          version: 1,
          batchSize: 100,
          expectedOutput: 200,
          items: {
            create: [
              { materialType: 'RAW', materialId: `Raw-${v.product.sku}`, quantity: 100, unitId: unitKg.id },
              { materialType: 'PACKAGING', materialId: `Pouch-${v.product.sku}`, quantity: 205, unitId: unitPcs.id },
            ],
          },
        },
      });
    }
  }

  if ((await prisma.purchase.count()) === 0 && suppliers.length > 0) {
    const p1 = await prisma.purchase.create({
      data: {
        supplierId: suppliers[0].id,
        invoiceNumber: 'SUP-2026-101',
        totalAmount: 18500,
        items: {
          create: [
            { materialType: 'RAW', materialId: 'Raw-TUR-ORG-01', quantity: 150, unitId: unitKg.id, rate: 123.33, total: 18500 },
          ],
        },
      },
    });
    const p2 = await prisma.purchase.create({
      data: {
        supplierId: suppliers[suppliers.length - 1].id,
        invoiceNumber: 'PKG-2026-204',
        totalAmount: 4200,
        items: {
          create: [
            { materialType: 'PACKAGING', materialId: 'Pouch-TUR-ORG-01', quantity: 1000, unitId: unitPcs.id, rate: 4.2, total: 4200 },
          ],
        },
      },
    });

    if ((await prisma.inventoryMovement.count()) === 0) {
      await prisma.inventoryMovement.createMany({
        data: [
          { materialId: 'Raw-TUR-ORG-01', materialType: 'RAW', quantity: 150, unitId: unitKg.id, movementType: 'PURCHASE', referenceId: p1.id },
          { materialId: 'Raw-TUR-ORG-01', materialType: 'RAW', quantity: -102, unitId: unitKg.id, movementType: 'PRODUCTION_ISSUE' },
          { materialId: 'Pouch-TUR-ORG-01', materialType: 'PACKAGING', quantity: 1000, unitId: unitPcs.id, movementType: 'PURCHASE', referenceId: p2.id },
          { materialId: 'Pouch-TUR-ORG-01', materialType: 'PACKAGING', quantity: -204, unitId: unitPcs.id, movementType: 'PRODUCTION_ISSUE' },
          ...(variants[0] ? [{ materialId: variants[0].id, materialType: 'FINISHED', quantity: 194, unitId: variants[0].unitId, movementType: 'PRODUCTION_OUTPUT' }] : []),
        ],
      });
    }
  }

  if ((await prisma.expense.count()) === 0) {
    await prisma.expense.createMany({
      data: [
        { description: 'Factory Labour Shift A', amount: 2400 },
        { description: 'Electricity & Grinding Overhead', amount: 1850 },
      ],
    });
  }

  if ((await prisma.notification.count()) === 0) {
    for (const email of Object.keys(usersByEmail)) {
      await prisma.notification.create({
        data: {
          userId: usersByEmail[email],
          title: 'Welcome to your Role Workspace',
          message: 'Your role-based permissions and live operational feed are active.',
        },
      });
    }
  }

  console.log('✅ Seed data inserted');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
