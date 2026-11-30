// src/routes/index.ts
import { Router } from 'express';
import authRouter from './auth';
import customersRouter from './customers';
import suppliersRouter from './suppliers';
import productsRouter from './products';
import ordersRouter from './orders';
import invoicesRouter from './invoices';
import productionRouter from './production';
import inventoryRouter from './inventory';
import auditRouter from './audit';

const router = Router();

router.use('/auth', authRouter);
router.use('/customers', customersRouter);
router.use('/suppliers', suppliersRouter);
router.use('/products', productsRouter);
router.use('/orders', ordersRouter);
router.use('/invoices', invoicesRouter);
router.use('/production', productionRouter);
router.use('/inventory', inventoryRouter);
router.use('/audit', auditRouter);

router.get('/', (_req, res) => {
  res.json({ message: 'Order-to-Audit API is running' });
});

export default router;
