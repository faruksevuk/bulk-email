import { createHash } from "node:crypto";
import type { RecipientSelection } from "../mail/mail.types";
import type { CreateMailGroupInput } from "./mail-group.types";

export type AttachmentFingerprint = {
  filename: string;
  contentType: string;
  sizeBytes: number;
  checksumSha256: string;
};

export type NormalizedMailGroupInput = Omit<
  CreateMailGroupInput,
  "cc" | "recipientSelection"
> & {
  cc: string[];
  recipientSelection: RecipientSelection;
};

function uniqueSorted(values: string[] | undefined) {
  return [...new Set(values ?? [])].sort();
}

function normalizeSelection(
  selection: RecipientSelection
): RecipientSelection {
  const exclusions = {
    excludeSectors: uniqueSorted(selection.excludeSectors),
    excludeContactIds: uniqueSorted(selection.excludeContactIds),
  };

  if (selection.mode === "sectors") {
    return { mode: "sectors", sectors: uniqueSorted(selection.sectors), ...exclusions };
  }

  if (selection.mode === "contacts") {
    return {
      mode: "contacts",
      contactIds: uniqueSorted(selection.contactIds),
      ...exclusions,
    };
  }

  return { mode: "all", ...exclusions };
}

export function normalizeMailGroupInput(
  input: CreateMailGroupInput
): NormalizedMailGroupInput {
  return {
    name: input.name,
    smtpCredentialId: input.smtpCredentialId,
    recipientSelection: normalizeSelection(input.recipientSelection),
    cc: uniqueSorted(input.cc),
    subject: input.subject,
    htmlContent: input.htmlContent,
  };
}

export function createPayloadHash(
  input: NormalizedMailGroupInput,
  attachments: AttachmentFingerprint[] = []
) {
  const fingerprints = attachments.map(
    ({ filename, contentType, sizeBytes, checksumSha256 }) => ({
      filename,
      contentType,
      sizeBytes,
      checksumSha256,
    })
  );
  return createHash("sha256")
    .update(JSON.stringify({ input, attachments: fingerprints }))
    .digest("hex");
}
