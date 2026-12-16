import { z } from "zod";

const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const parsed = new Date(value);
    return (
      Number.isFinite(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === value
    );
  }, "Data inválida");
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const meetingInput = z
  .object({
    title: z.string().trim().min(3).max(200),
    date,
    time,
    endTime: time,
    location: z.string().trim().min(1).max(200),
    description: z.string().trim().max(2000),
    agenda: z.string().trim().max(4000),
    invited: z.array(z.string().uuid()).max(500),
  })
  .refine(
    (value) => value.time < value.endTime,
    "Horário final deve ser posterior ao inicial",
  );
export const minutesInput = z.object({
  discussions: z.string().trim().max(12000),
  decisions: z.string().trim().max(12000),
  actions: z.string().trim().max(12000),
  closing: z.string().trim().max(4000),
  visibility: z.enum(["COORDINATORS", "INVITED"]),
});
export type Minutes = z.infer<typeof minutesInput>;
export type Meeting = z.infer<typeof meetingInput> & {
  id: string;
  cancelled: boolean;
  responses: Record<string, "YES" | "NO">;
  present: string[];
  draft?: Minutes;
  versions: (Minutes & {
    version: number;
    publishedAt: string;
    present: string[];
    participantNames?: string[];
  })[];
};
export function canReadMeeting(
  meeting: Meeting,
  actor: { coordinator: boolean; ministerId?: string },
) {
  return (
    actor.coordinator ||
    (!!actor.ministerId && meeting.invited.includes(actor.ministerId))
  );
}
export function visibleMinutes(
  meeting: Meeting,
  actor: { coordinator: boolean; ministerId?: string },
) {
  if (!canReadMeeting(meeting, actor)) return undefined;
  const latest = meeting.versions.at(-1);
  return actor.coordinator || latest?.visibility === "INVITED"
    ? latest
    : undefined;
}
export function publishMinutes(
  meeting: Meeting,
  now = new Date(),
  participantNames?: string[],
): Meeting {
  if (
    meeting.cancelled ||
    !meeting.draft ||
    Date.parse(meeting.date + "T" + meeting.endTime + ":00-03:00") >
      now.getTime()
  )
    throw new Error("A ata exige reunião encerrada e rascunho.");
  const draft = minutesInput.parse(meeting.draft);
  if (!draft.discussions && !draft.decisions && !draft.actions)
    throw new Error("Registre o conteúdo da ata.");
  return {
    ...meeting,
    draft: undefined,
    versions: [
      ...meeting.versions,
      {
        ...draft,
        version: meeting.versions.length + 1,
        publishedAt: now.toISOString(),
        present: [...meeting.present],
        participantNames: participantNames ? [...participantNames] : undefined,
      },
    ],
  };
}

export function upcomingMeetings(
  meetings: Meeting[],
  actor: { coordinator: boolean; ministerId?: string },
  now = Date.now(),
) {
  return meetings
    .filter(
      (m) =>
        canReadMeeting(m, actor) &&
        !m.cancelled &&
        Date.parse(m.date + "T" + m.time + ":00-03:00") > now,
    )
    .sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
}
export function meetingAttendance(
  meetings: Meeting[],
  month: string,
  ministerId?: string,
  now = Date.now(),
) {
  return meetings.filter(
    (m) =>
      !m.cancelled &&
      m.date.startsWith(month) &&
      Date.parse(m.date + "T" + m.endTime + ":00-03:00") <= now &&
      (ministerId === undefined
        ? m.present.length > 0
        : m.present.includes(ministerId)),
  ).length;
}
