// src/routes/auth.ts
import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { prisma, logAudit } from '../lib/prisma';
import { authMiddleware, roleMiddleware, AuthRequest } from '../middleware/auth';

const router = Router();
const JWT_SECRET = () => process.env.JWT_SECRET || 'your_jwt_secret_here';

const registerSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1),
  password: z.string().min(6),
  role: z.string().optional(),
});

router.post('/register', async (req: Request, res: Response) => {
  const result = registerSchema.safeParse(req.body);
  if (!result.success) return res.status(400).json({ error: result.error.errors[0]?.message || 'Validation failed' });
  const { email, name, password, role } = result.data;
  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) return res.status(409).json({ error: 'User already exists' });
  const passwordHash = await bcrypt.hash(password, 10);
  const roleRecord = await prisma.role.findFirst({ where: { name: role ?? 'Salesman' } });
  if (!roleRecord) return res.status(400).json({ error: 'Invalid role' });
  const user = await prisma.user.create({
    data: { email, name, passwordHash, roleId: roleRecord.id },
    include: { role: true },
  });
  await logAudit(user.id, 'USER_REGISTERED', 'User', user.id, `Registered ${user.email} as ${user.role.name}`);
  const token = jwt.sign({ userId: user.id, role: user.role.name }, JWT_SECRET(), { expiresIn: '8h' });
  const { passwordHash: _, ...safeUser } = user;
  res.status(201).json({ user: safeUser, token });
});

const loginSchema = z.object({ email: z.string().email(), password: z.string().min(6) });
router.post('/login', async (req: Request, res: Response) => {
  const result = loginSchema.safeParse(req.body);
  if (!result.success) return res.status(400).json({ error: result.error.errors[0]?.message || 'Validation failed' });
  const { email, password } = result.data;
  const user = await prisma.user.findUnique({ where: { email }, include: { role: true } });
  if (!user) return res.status(401).json({ error: 'Invalid credentials' });
  const match = await bcrypt.compare(password, user.passwordHash);
  if (!match) return res.status(401).json({ error: 'Invalid credentials' });
  await logAudit(user.id, 'USER_LOGIN', 'User', user.id, `${user.email} signed in (${user.role.name})`);
  const token = jwt.sign({ userId: user.id, role: user.role.name }, JWT_SECRET(), { expiresIn: '8h' });
  const { passwordHash: _, ...safeUser } = user;
  res.json({ user: safeUser, token });
});

router.get('/me', authMiddleware, async (req: AuthRequest, res: Response) => {
  if (!req.user) return res.status(401).json({ error: 'Unauthenticated' });
  const user = await prisma.user.findUnique({ where: { id: req.user.id }, include: { role: true } });
  if (!user) return res.status(404).json({ error: 'User not found' });
  const { passwordHash: _, ...safeUser } = user;
  res.json(safeUser);
});

router.get('/roles', async (_req: Request, res: Response) => {
  const roles = await prisma.role.findMany({ orderBy: { name: 'asc' } });
  res.json(roles);
});

router.get('/users', authMiddleware, roleMiddleware(['Owner']), async (_req: AuthRequest, res: Response) => {
  const users = await prisma.user.findMany({
    orderBy: { createdAt: 'asc' },
    include: { role: true, _count: { select: { salesOrders: true, salesmanCustomers: true } } },
  });
  res.json(users.map(({ passwordHash: _, ...u }) => u));
});

router.patch('/users/:id/role', authMiddleware, roleMiddleware(['Owner']), async (req: AuthRequest, res: Response) => {
  const schema = z.object({ roleId: z.string().min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) return res.status(400).json({ error: 'roleId required' });

  const updated = await prisma.user.update({
    where: { id: req.params.id },
    data: { roleId: parsed.data.roleId },
    include: { role: true },
  });
  await logAudit(req.user?.id, 'USER_ROLE_CHANGED', 'User', updated.id, `Changed ${updated.email} role to ${updated.role.name}`);
  const { passwordHash: _, ...safeUser } = updated;
  res.json(safeUser);
});

router.get('/notifications', authMiddleware, async (req: AuthRequest, res: Response) => {
  const notes = await prisma.notification.findMany({
    where: { userId: req.user!.id },
    orderBy: { createdAt: 'desc' },
    take: 30,
  });
  res.json(notes);
});

router.patch('/notifications/:id/read', authMiddleware, async (req: AuthRequest, res: Response) => {
  const note = await prisma.notification.update({
    where: { id: req.params.id },
    data: { isRead: true },
  });
  res.json(note);
});

export default router;
