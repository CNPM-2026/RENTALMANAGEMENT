import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

const databaseUrl = process.env.DATABASE_URL;
const datasourceUrl = databaseUrl
  ? new URL(databaseUrl)
  : null;

const configuredConnectionLimit = datasourceUrl?.searchParams.get('connection_limit');
if (datasourceUrl && (!configuredConnectionLimit || Number(configuredConnectionLimit) > 5)) {
  datasourceUrl.searchParams.set('connection_limit', '5');
}

const prisma = globalForPrisma.prisma ?? new PrismaClient(
  datasourceUrl ? { datasources: { db: { url: datasourceUrl.toString() } } } : undefined,
);

globalForPrisma.prisma = prisma;

export default prisma;
