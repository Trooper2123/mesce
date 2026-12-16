import assert from "node:assert/strict";
import test from "node:test";
import {
  canReadMeeting,
  meetingInput,
  publishMinutes,
  visibleMinutes,
  type Meeting,
} from "../src/lib/meetings";
const id = "123e4567-e89b-42d3-a456-426614174000";
const meeting: Meeting = {
  id,
  title: "Reunião mensal",
  date: "2026-01-01",
  time: "10:00",
  endTime: "11:00",
  location: "Salão",
  description: "",
  agenda: "",
  invited: [id],
  cancelled: false,
  responses: {},
  present: [id],
  versions: [],
  draft: {
    discussions: "Pauta discutida",
    decisions: "",
    actions: "",
    closing: "",
    visibility: "INVITED",
  },
};
test("valida datas e horários", () => {
  assert.equal(meetingInput.safeParse(meeting).success, true);
  assert.equal(
    meetingInput.safeParse({ ...meeting, date: "2026-02-30" }).success,
    false,
  );
  assert.equal(
    meetingInput.safeParse({ ...meeting, endTime: "09:00" }).success,
    false,
  );
});
test("restringe acesso e preserva versões publicadas", () => {
  const invited = { coordinator: false, ministerId: id };
  assert.equal(canReadMeeting(meeting, { coordinator: false }), false);
  assert.equal(visibleMinutes(meeting, invited), undefined);
  const published = publishMinutes(meeting, new Date("2026-01-02"));
  assert.equal(visibleMinutes(published, invited)?.version, 1);
  assert.equal(visibleMinutes(published, { coordinator: false }), undefined);
  const next = publishMinutes(
    { ...published, draft: { ...meeting.draft!, visibility: "COORDINATORS" } },
    new Date("2026-01-03"),
  );
  assert.equal(next.versions[0].visibility, "INVITED");
  assert.equal(visibleMinutes(next, invited), undefined);
  assert.throws(() => publishMinutes({ ...meeting, cancelled: true }));
});

test("preserva nomes históricos dos participantes", () => {
  const names = ["Nome original"];
  const published = publishMinutes(meeting, new Date("2026-01-02"), names);
  names[0] = "Nome alterado";
  assert.deepEqual(published.versions[0].participantNames, ["Nome original"]);
});
