import { prisma } from "../database/prisma";
import {
  cleanupStaleStorage,
  listStoredMailGroupIds,
  removeGroupStorage,
} from "./mail-group.storage";

const CLEANUP_CHUNK_SIZE = 500;

export async function cleanupTerminalMailGroupStorage(groupIds?: string[]) {
  const storedIds = groupIds ?? (await listStoredMailGroupIds());
  for (let offset = 0; offset < storedIds.length; offset += CLEANUP_CHUNK_SIZE) {
    const ids = storedIds.slice(offset, offset + CLEANUP_CHUNK_SIZE);
    const terminalGroups = await prisma.mailGroup.findMany({
      where: {
        id: { in: ids },
        status: { in: ["completed", "cancelled", "failed"] },
        uncertainCount: 0,
      },
      select: { id: true },
    });
    await Promise.all(
      terminalGroups.map((group) => removeGroupStorage(group.id))
    );
  }
}

export async function cleanupMailGroupStorage() {
  const groups = await prisma.mailGroup.findMany({ select: { id: true } });
  await cleanupStaleStorage(new Set(groups.map((group) => group.id)));
  await cleanupTerminalMailGroupStorage();
}
