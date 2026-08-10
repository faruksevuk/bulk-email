import assert from "node:assert/strict";
import test from "node:test";
import { classifySmtpError, classifySmtpInfo } from "./smtp-outcome";

test("ana alıcı kabul edildiyse CC reddine rağmen sent döndürür", () => {
  assert.deepEqual(
    classifySmtpInfo(
      { accepted: ["main@example.com"], rejected: ["cc@example.com"] },
      "main@example.com"
    ),
    { status: "sent" }
  );
});

test("yalnızca CC kabul edildiyse duplicate riski nedeniyle uncertain döndürür", () => {
  assert.equal(
    classifySmtpInfo({ accepted: ["cc@example.com"] }, "main@example.com").status,
    "uncertain"
  );
});

test("DATA sırasında cevapsız kopmayı uncertain kabul eder", () => {
  const error = Object.assign(new Error("socket closed"), {
    code: "ETIMEDOUT",
    command: "DATA",
  });
  assert.equal(
    classifySmtpError(error, "main@example.com", 1, 3).status,
    "uncertain"
  );
});

test("bağlantı hatasını limit dolana kadar retry eder", () => {
  const error = Object.assign(new Error("connect timeout"), {
    code: "ETIMEDOUT",
    command: "CONN",
  });
  assert.equal(classifySmtpError(error, "main@example.com", 1, 3).status, "pending");
  assert.equal(classifySmtpError(error, "main@example.com", 3, 3).status, "failed");
});

test("kalıcı recipient reddini tekrar göndermez", () => {
  const error = Object.assign(new Error("mailbox unavailable"), {
    code: "EENVELOPE",
    command: "RCPT TO",
    responseCode: 550,
  });
  assert.equal(classifySmtpError(error, "main@example.com", 1, 3).status, "failed");
});
