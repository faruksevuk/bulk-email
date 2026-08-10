import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import {
  cleanupStagedPaths,
  finalizeGroupAttachments,
  getStoredAttachmentPath,
  removeGroupStorage,
  stageBuffer,
} from "./mail-group.storage";

test("dosyayı güvenli ad, checksum ve sıra bilgisiyle finalize eder", async () => {
  const groupId = randomUUID();
  const content = Buffer.from("attachment-content");
  const staged = await stageBuffer({
    filename: "../../teklif.pdf",
    contentType: "application/pdf",
    content,
  });

  try {
    const [stored] = await finalizeGroupAttachments(groupId, [staged]);
    assert.ok(stored);
    assert.equal(stored.filename, "teklif.pdf");
    assert.equal(stored.sequence, 1);
    assert.equal(stored.sizeBytes, content.length);
    assert.match(stored.checksumSha256, /^[0-9a-f]{64}$/);
    assert.deepEqual(
      await readFile(getStoredAttachmentPath(stored.storageKey)),
      content
    );
  } finally {
    await cleanupStagedPaths([staged.stagingPath]);
    await removeGroupStorage(groupId);
  }
});

test("storage root dışına çıkan key ve boş dosyayı reddeder", async () => {
  assert.throws(() => getStoredAttachmentPath("../outside"));
  await assert.rejects(
    stageBuffer({
      filename: "empty.txt",
      contentType: "text/plain",
      content: Buffer.alloc(0),
    })
  );
});
