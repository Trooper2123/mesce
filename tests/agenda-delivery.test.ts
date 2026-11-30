import { test } from "node:test";
import assert from "node:assert/strict";
import {
  deliveryErrorCode,
  OUTBOX_LEASE_MS,
  PUSH_TIMEOUT_MS,
} from "@/lib/agenda-delivery";
import { personalCalendarIcs } from "@/lib/personal-calendar";

test("Web Push timeout expires before its outbox lease", () => {
  assert.ok(PUSH_TIMEOUT_MS > 0);
  assert.ok(PUSH_TIMEOUT_MS < OUTBOX_LEASE_MS);
});

test("SMTP failures map to safe, specific audit codes", () => {
  assert.equal(
    deliveryErrorCode(
      Object.assign(new Error("secret recipient and response"), {
        code: "ETIMEDOUT",
        timeoutType: "GREETING_TIMEOUT",
      }),
      "EMAIL",
    ),
    "SMTP_TIMEOUT_GREETING",
  );
  assert.equal(
    deliveryErrorCode(
      Object.assign(new Error("535 invalid login: smtp-user"), {
        code: "EAUTH",
        response: "535 invalid login: smtp-user",
      }),
      "EMAIL",
    ),
    "SMTP_AUTH_FAILED",
  );
  assert.equal(
    deliveryErrorCode(
      Object.assign(new Error("550 rejected ministro@example.invalid"), {
        code: "EENVELOPE",
        command: "RCPT TO",
        responseCode: 550,
        permanent: true,
      }),
      "EMAIL",
    ),
    "SMTP_RECIPIENT_REJECTED",
  );
  assert.equal(
    deliveryErrorCode(
      Object.assign(new Error("TLS response contains host details"), {
        code: "ETLS",
      }),
      "EMAIL",
    ),
    "SMTP_TLS_FAILED",
  );
  assert.equal(
    deliveryErrorCode(
      Object.assign(new Error("421 temporary provider response"), {
        code: "EMESSAGE",
        responseCode: 421,
        permanent: false,
      }),
      "EMAIL",
    ),
    "SMTP_MESSAGE_REJECTED_TEMPORARY",
  );
  assert.equal(
    deliveryErrorCode(new Error("SMTP_NOT_CONFIGURED"), "EMAIL"),
    "SMTP_NOT_CONFIGURED",
  );
  assert.equal(
    deliveryErrorCode(new Error("opaque failure"), "EMAIL"),
    "SMTP_SEND_FAILED",
  );
  assert.equal(
    deliveryErrorCode(
      Object.assign(new Error("push"), { statusCode: 410 }),
      "PUSH",
    ),
    "410",
  );
});

test("calendar sequence increases when an occurrence moves to another month", () => {
  const ministerId = "00000000-0000-4000-8000-000000000001";
  const eventId = "00000000-0000-4000-8000-000000000002";
  const event = (date: string) => ({
    id: eventId,
    title: "Missa",
    date,
    time: "10:00",
    duration: 60,
    kind: "MASS" as const,
    location: "Igreja",
    required: 1,
    assistedId: "",
    notes: "",
    cancelled: false,
  });
  const schedule = (month: string, revision: number, date: string) => ({
    updatedAt: `2026-${month.slice(5)}-01T12:00:00.000Z`,
    schedule: {
      id: `${month}-schedule`,
      month,
      status: "PUBLISHED" as const,
      revision,
      assignments: [{ eventId, ministerId }],
      events: [event(date)],
      ministers: [],
      warnings: [],
    },
  });
  const output = personalCalendarIcs(
    [
      schedule("2026-11", 4, "2026-11-20"),
      schedule("2026-12", 1, "2026-12-04"),
    ],
    ministerId,
    "https://mesce.example",
    new Date("2026-11-01T00:00:00.000Z"),
  );
  assert.match(output, /SEQUENCE:5/);
  assert.match(output, /DTSTART:20261204T130000Z/);
});
