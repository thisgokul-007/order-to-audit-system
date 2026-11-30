// src/lib/prisma.ts
import { PrismaClient } from '@prisma/client';

export const prisma = new PrismaClient();

export async function logAudit(
  userId: string | undefined,
  action: string,
  entity?: string,
  entityId?: string,
  details?: string
) {
  try {
    await prisma.auditLog.create({
      data: {
        userId: userId ?? null,
        action,
        entity: entity ?? null,
        entityId: entityId ?? null,
        details: details ?? null,
      },
    });
  } catch (err) {
    console.error('Audit log error:', err);
  }
}
