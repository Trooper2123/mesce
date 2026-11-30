import { test } from "node:test";
import assert from "node:assert/strict";
import { OUTBOX_LEASE_MS, PUSH_TIMEOUT_MS } from "@/lib/agenda-delivery";
import { personalCalendarIcs } from "@/lib/personal-calendar";

test("Web Push timeout expires before its outbox lease", () => {
  assert.ok(PUSH_TIMEOUT_MS > 0);
  assert.ok(PUSH_TIMEOUT_MS < OUTBOX_LEASE_MS);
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
