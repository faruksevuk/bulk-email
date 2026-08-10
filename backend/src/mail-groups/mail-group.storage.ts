import { createHash, randomUUID } from "node:crypto";
import { createReadStream } from "node:fs";
import {
  lstat,
  mkdir,
  readdir,
  rename,
  rm,
  stat,
  writeFile,
} from "node:fs/promises";
import path from "node:path";
import { ApiError } from "../common/ApiError";
import { env } from "../common/env";

export const MAX_MAIL_GROUP_FILES = 10;
export const MAX_MAIL_GROUP_FILE_SIZE = 10 * 1024 * 1024;
const STALE_STORAGE_AGE_MS = 24 * 60 * 60 * 1_000;
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export type StagedMailAttachment = {
  stagingPath: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
  checksumSha256: string;
  cid?: string;
};

export type StoredMailAttachment = Omit<
  StagedMailAttachment,
  "stagingPath"
> & {
  sequence: number;
  storageKey: string;
};

const storageRoot = path.resolve(env.mailStorageRoot);
const stagingRoot = resolveStoragePath("staging");
const groupsRoot = resolveStoragePath("mail-groups");

function resolveStoragePath(...segments: string[]) {
  const target = path.resolve(storageRoot, ...segments);
  const relative = path.relative(storageRoot, target);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("Geçersiz mail storage yolu");
  }
  return target;
}

function assertInside(parent: string, target: string) {
  const relative = path.relative(parent, path.resolve(target));
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new Error("Mail storage sınırı dışındaki dosya reddedildi");
  }
}

function safeFilename(value: string) {
  const basename = path.posix.basename(value.replaceAll("\\", "/"));
  const clean = basename.replace(/[\u0000-\u001f\u007f]/g, "").trim();
  return clean.slice(0, 255) || "attachment";
}

function safeContentType(value: string) {
  return value.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 255) ||
    "application/octet-stream";
}

async function checksumFile(filePath: string) {
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(filePath)) hash.update(chunk);
  return hash.digest("hex");
}

export async function getMailGroupStagingRoot() {
  await Promise.all([
    mkdir(stagingRoot, { recursive: true }),
    mkdir(groupsRoot, { recursive: true }),
  ]);
  return stagingRoot;
}

export async function inspectUploadedFiles(
  files: Express.Multer.File[]
): Promise<StagedMailAttachment[]> {
  return Promise.all(
    files.map(async (file) => {
      assertInside(stagingRoot, file.path);
      const details = await stat(file.path);
      if (!details.isFile() || details.size < 1) {
        throw new ApiError(400, "Boş veya geçersiz attachment dosyası");
      }
      if (details.size > MAX_MAIL_GROUP_FILE_SIZE) {
        throw new ApiError(400, "Attachment dosyası en fazla 10 MB olabilir");
      }

      return {
        stagingPath: file.path,
        filename: safeFilename(file.originalname),
        contentType: safeContentType(file.mimetype),
        sizeBytes: details.size,
        checksumSha256: await checksumFile(file.path),
      };
    })
  );
}

export async function stageBuffer(options: {
  filename: string;
  contentType: string;
  content: Buffer;
  cid?: string;
}): Promise<StagedMailAttachment> {
  if (options.content.length < 1 || options.content.length > MAX_MAIL_GROUP_FILE_SIZE) {
    throw new ApiError(400, "Attachment dosyası 1 byte ile 10 MB arasında olmalı");
  }

  await getMailGroupStagingRoot();
  const stagingPath = path.join(stagingRoot, randomUUID());
  assertInside(stagingRoot, stagingPath);
  await writeFile(stagingPath, options.content, { flag: "wx" });

  return {
    stagingPath,
    filename: safeFilename(options.filename),
    contentType: safeContentType(options.contentType),
    sizeBytes: options.content.length,
    checksumSha256: createHash("sha256").update(options.content).digest("hex"),
    cid: options.cid,
  };
}

export async function finalizeGroupAttachments(
  groupId: string,
  attachments: StagedMailAttachment[]
): Promise<StoredMailAttachment[]> {
  if (!attachments.length) return [];
  if (!UUID_PATTERN.test(groupId)) throw new Error("Geçersiz mail group ID");

  const groupDirectory = resolveStoragePath("mail-groups", groupId);
  await mkdir(groupDirectory, { recursive: false });

  const stored: StoredMailAttachment[] = [];
  for (const [index, attachment] of attachments.entries()) {
    assertInside(stagingRoot, attachment.stagingPath);
    const storedName = path.basename(attachment.stagingPath);
    const target = path.join(groupDirectory, storedName);
    assertInside(groupDirectory, target);
    await rename(attachment.stagingPath, target);
    stored.push({
      sequence: index + 1,
      storageKey: path.posix.join("mail-groups", groupId, storedName),
      filename: attachment.filename,
      contentType: attachment.contentType,
      sizeBytes: attachment.sizeBytes,
      checksumSha256: attachment.checksumSha256,
      cid: attachment.cid,
    });
  }
  return stored;
}

export function getStoredAttachmentPath(storageKey: string) {
  const target = resolveStoragePath(...storageKey.split("/"));
  assertInside(groupsRoot, target);
  return target;
}

export async function cleanupStagedPaths(paths: string[]) {
  await Promise.all(
    paths.map(async (filePath) => {
      assertInside(stagingRoot, filePath);
      await rm(filePath, { force: true });
    })
  );
}

export async function removeGroupStorage(groupId: string) {
  if (!UUID_PATTERN.test(groupId)) throw new Error("Geçersiz mail group ID");
  const groupDirectory = resolveStoragePath("mail-groups", groupId);
  assertInside(groupsRoot, groupDirectory);
  await rm(groupDirectory, { recursive: true, force: true });
}

export async function listStoredMailGroupIds() {
  await getMailGroupStagingRoot();
  const entries = await readdir(groupsRoot, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isDirectory() && UUID_PATTERN.test(entry.name))
    .map((entry) => entry.name);
}

async function isOlderThan(target: string, cutoff: number) {
  return (await lstat(target)).mtimeMs < cutoff;
}

export async function cleanupStaleStorage(existingGroupIds: Set<string>) {
  await getMailGroupStagingRoot();
  const cutoff = Date.now() - STALE_STORAGE_AGE_MS;

  for (const entry of await readdir(stagingRoot, { withFileTypes: true })) {
    const target = path.join(stagingRoot, entry.name);
    assertInside(stagingRoot, target);
    if (await isOlderThan(target, cutoff)) {
      await rm(target, { recursive: entry.isDirectory(), force: true });
    }
  }

  for (const entry of await readdir(groupsRoot, { withFileTypes: true })) {
    if (!entry.isDirectory() || !UUID_PATTERN.test(entry.name)) continue;
    if (existingGroupIds.has(entry.name)) continue;
    const target = path.join(groupsRoot, entry.name);
    assertInside(groupsRoot, target);
    if (await isOlderThan(target, cutoff)) {
      await rm(target, { recursive: true, force: true });
    }
  }
}
