import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import { calendarUid, personalCalendarIcs } from "@/lib/personal-calendar";
import type { Event, Schedule } from "@/lib/domain";

const ministerA = randomUUID();
const ministerB = randomUUID();
const eventA = randomUUID();
const eventB = randomUUID();
const unfold = (calendar: string) => calendar.replace(/\r\n[ \t]/g, "");

function event(id: string, date: string, kind: Event["kind"] = "MASS"): Event {
  return {
    id,
    title: kind === "VISIT" ? "Visita: Rua dos Dados Privados, 123" : "Missa",
    date,
    time: "10:00",
    duration: 60,
    kind,
    location: "Endereço privado do assistido",
    required: 1,
    assistedId: kind === "VISIT" ? randomUUID() : "",
    notes: "Observação privada sintética",
    eventClass: kind === "VISIT" ? "EXTRAORDINARY" : "FIXED",
    cancelled: false,
  };
}

function schedule(
  id: string,
  status: Schedule["status"],
  events: Event[],
  assignments: Schedule["assignments"],
  revision = 1,
): { schedule: Schedule; updatedAt: string } {
  return {
    updatedAt: "2030-10-01T12:00:00.000Z",
    schedule: {
      id,
      month: "2030-11",
      status,
      revision,
      events,
      assignments,
      ministers: [],
      warnings: [],
    },
  };
}

test("feed contém apenas designações publicadas do titular e minimiza visitas", () => {
  const assigned = event(eventA, "2030-11-03", "VISIT");
  const colleagueOnly = event(eventB, "2030-11-10");
  const schedules = [
    schedule(
      "published",
      "PUBLISHED",
      [assigned, colleagueOnly],
      [
        { eventId: eventA, ministerId: ministerA },
        { eventId: eventB, ministerId: ministerB },
      ],
    ),
    schedule(
      "draft",
      "DRAFT",
      [event(randomUUID(), "2030-11-17")],
      [{ eventId: eventB, ministerId: ministerA }],
    ),
  ];

  const feed = unfold(
    personalCalendarIcs(
      schedules,
      ministerA,
      "https://mesce.example",
      new Date("2030-10-01T00:00:00.000Z"),
    ),
  );

  assert.match(feed, new RegExp(`UID:${calendarUid(eventA, ministerA)}`));
  assert.doesNotMatch(feed, new RegExp(calendarUid(eventB, ministerA)));
  assert.doesNotMatch(feed, /UID:[^\r]+draft/);
  assert.match(feed, /SUMMARY:Visita a assistido/);
  assert.doesNotMatch(
    feed,
    /Rua dos Dados Privados|Endereço privado|Observação privada/,
  );
  assert.doesNotMatch(feed, /LOCATION:/);
});

test("linhas iCalendar dobradas respeitam o limite em bytes UTF-8", () => {
  const longLocation = `Capela ${"São José e Nossa Senhora ".repeat(8)}`;
  const assigned = { ...event(eventA, "2030-11-04"), location: longLocation };
  const feed = personalCalendarIcs(
    [
      schedule(
        "published",
        "PUBLISHED",
        [assigned],
        [{ eventId: eventA, ministerId: ministerA }],
      ),
    ],
    ministerA,
    "https://mesce.example",
    new Date("2030-10-01T00:00:00.000Z"),
  );
  for (const line of feed.split("\r\n"))
    assert.ok(
      Buffer.byteLength(line, "utf8") <= 75,
      `linha excedeu 75 bytes: ${line}`,
    );
});
