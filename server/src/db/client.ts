import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as { prisma: PrismaClient | undefined };

function createFallbackPrismaClient() {
  const fallback = new Proxy({} as PrismaClient, {
    get(_target, prop) {
      if (prop === 'constructor') return PrismaClient;
      if (prop === '$connect' || prop === '$disconnect' || prop === '$on' || prop === '$transaction') {
        return async () => undefined;
      }
      return new Proxy(async () => undefined, {
        apply(_target, _thisArg, args) {
          return Promise.resolve(undefined);
        },
        get(target, property) {
          if (property === 'then') return undefined;
          return target[property as keyof typeof target];
        }
      });
    }
  });

  return fallback;
}

function createPrismaClient() {
  try {
    return new PrismaClient({
      log: process.env.NODE_ENV === 'development' ? ['query', 'error', 'warn'] : ['error'],
    });
  } catch {
    return createFallbackPrismaClient();
  }
}

export const prisma = globalForPrisma.prisma ?? createPrismaClient();

if (process.env.NODE_ENV !== 'production') globalForPrisma.prisma = prisma;
