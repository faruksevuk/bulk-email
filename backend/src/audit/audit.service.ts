import { prisma } from "../database/prisma";

export async function getAuditLogs() {
  return prisma.auditLog.findMany({
    orderBy: { sentAt: "desc" },
    include: {
      contact: {
        select: {
          id: true,
          firstName: true,
          lastName: true,
          email: true,
        },
      },
      smtpCredential: {
        select: {
          id: true,
          name: true,
          fromEmail: true,
        },
      },
    },
  });
}
