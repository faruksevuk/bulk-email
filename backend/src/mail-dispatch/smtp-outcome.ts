type SmtpInfo = {
  accepted?: unknown[];
  rejected?: unknown[];
};

type SmtpError = Error & {
  accepted?: unknown[];
  code?: string;
  command?: string;
  responseCode?: number;
};

export type SmtpOutcome =
  | { status: "sent" }
  | { status: "pending" | "failed" | "uncertain"; error: string };

function addressOf(value: unknown) {
  if (typeof value === "string") return value.trim().toLowerCase();
  if (value && typeof value === "object" && "address" in value) {
    const address = (value as { address?: unknown }).address;
    return typeof address === "string" ? address.trim().toLowerCase() : "";
  }
  return "";
}

function includesAddress(values: unknown[] | undefined, email: string) {
  return Boolean(values?.some((value) => addressOf(value) === email));
}

function errorText(error: unknown) {
  return (error instanceof Error ? error.message : String(error)).slice(0, 4_000);
}

function retryOrFail(error: string, attemptCount: number, maxAttempts: number) {
  return attemptCount < maxAttempts
    ? ({ status: "pending", error } as const)
    : ({ status: "failed", error } as const);
}

export function classifySmtpInfo(
  info: SmtpInfo,
  recipientEmail: string
): SmtpOutcome {
  const email = recipientEmail.toLowerCase();
  if (includesAddress(info.accepted, email)) return { status: "sent" };
  if (info.accepted?.length) {
    return {
      status: "uncertain",
      error: "Ana alıcı reddedildi ancak başka alıcılar kabul edildi",
    };
  }
  if (includesAddress(info.rejected, email)) {
    return { status: "failed", error: "Ana alıcı SMTP tarafından reddedildi" };
  }
  return {
    status: "uncertain",
    error: "SMTP sonucu ana alıcının kabul durumunu içermiyor",
  };
}

export function classifySmtpError(
  error: unknown,
  recipientEmail: string,
  attemptCount: number,
  maxAttempts: number
): SmtpOutcome {
  const smtpError = error as SmtpError;
  const reason = errorText(error);
  const email = recipientEmail.toLowerCase();
  if (includesAddress(smtpError.accepted, email)) return { status: "sent" };
  if (smtpError.accepted?.length) return { status: "uncertain", error: reason };

  const command = smtpError.command?.toUpperCase() ?? "";
  const code = smtpError.code?.toUpperCase() ?? "";
  const responseCode = smtpError.responseCode;
  if (command.includes("DATA") && !responseCode) {
    return { status: "uncertain", error: reason };
  }
  if (
    responseCode &&
    responseCode >= 500 &&
    (command.includes("RCPT") || command.includes("DATA") || code === "EENVELOPE")
  ) {
    return { status: "failed", error: reason };
  }
  if (["ENOENT", "EACCES", "EPRESEND"].includes(code)) {
    return retryOrFail(reason, attemptCount, maxAttempts);
  }
  if (command || ["ECONNECTION", "ETIMEDOUT", "EAUTH", "EDNS", "EENVELOPE"].includes(code)) {
    return retryOrFail(reason, attemptCount, maxAttempts);
  }
  return { status: "uncertain", error: reason };
}
