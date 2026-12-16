"use server";

import { randomUUID } from "node:crypto";
import { enqueueMeetingPush } from "@/lib/agenda-delivery";
import { revalidatePath } from "next/cache";
import { actor, assertCurrentActor } from "@/lib/auth";
import { audit, transaction } from "@/lib/store";
import { readMeetings, saveMeeting } from "@/lib/meeting-store";
import {
  canReadMeeting,
  meetingInput,
  minutesInput,
  publishMinutes,
  type Meeting,
} from "@/lib/meetings";

const field = (form: FormData, key: string) => String(form.get(key) ?? "");
export async function createMeeting(form: FormData) {
  const user = await actor();
  const input = meetingInput.parse({
    title: field(form, "title"),
    date: field(form, "date"),
    time: field(form, "time"),
    endTime: field(form, "endTime"),
    location: field(form, "location"),
    description: field(form, "description"),
    agenda: field(form, "agenda"),
    invited: [...new Set(form.getAll("invited").map(String))],
  });
  await transaction(async (client, data) => {
    const current = await assertCurrentActor(client, user, true);
    if (
      input.invited.some(
        (id) =>
          !data.ministers.some(
            (m) =>
              m.id === id &&
              m.active &&
              !m.former &&
              m.registrationStatus !== "DRAFT",
          ),
      )
    )
      throw new Error("Selecione ministros ativos.");
    const meeting: Meeting = {
      ...input,
      id: randomUUID(),
      cancelled: false,
      responses: {},
      present: [],
      versions: [],
    };
    await saveMeeting(client, meeting);
    await enqueueMeetingPush(
      client,
      meeting,
      meeting.invited,
      "create",
      "Nova reunião agendada",
    );
    await audit(client, current.id, "meeting:create", meeting.id);
  });
  revalidatePath("/reunioes");
}
export async function changeMeeting(form: FormData) {
  const user = await actor();
  const id = field(form, "id");
  const operation = field(form, "operation");
  await transaction(async (client, data) => {
    const current = await assertCurrentActor(
      client,
      user,
      operation !== "rsvp",
    );
    const meeting = (await readMeetings(client)).find((m) => m.id === id);
    if (!meeting || !canReadMeeting(meeting, current) || meeting.cancelled)
      throw new Error("Reunião indisponível.");
    let next = meeting;
    if (operation === "rsvp") {
      const response = field(form, "response");
      if (
        !current.ministerId ||
        !meeting.invited.includes(current.ministerId) ||
        (response !== "YES" && response !== "NO") ||
        Date.parse(meeting.date + "T" + meeting.time + ":00-03:00") <=
          Date.now()
      )
        throw new Error("Confirmação indisponível.");
      next = {
        ...meeting,
        responses: { ...meeting.responses, [current.ministerId]: response },
      };
    } else if (operation === "edit") {
      if (
        meeting.versions.length ||
        Date.parse(meeting.date + "T" + meeting.time + ":00-03:00") <=
          Date.now()
      )
        throw new Error(
          "Somente reuniões futuras sem ata publicada podem ser alteradas.",
        );
      const input = meetingInput.parse({
        title: field(form, "title"),
        date: field(form, "date"),
        time: field(form, "time"),
        endTime: field(form, "endTime"),
        location: field(form, "location"),
        description: field(form, "description"),
        agenda: field(form, "agenda"),
        invited: [...new Set(form.getAll("invited").map(String))],
      });
      if (
        Date.parse(input.date + "T" + input.time + ":00-03:00") <= Date.now() ||
        input.invited.some(
          (id) =>
            !data.ministers.some(
              (m) =>
                m.id === id &&
                m.active &&
                !m.former &&
                m.registrationStatus !== "DRAFT",
            ),
        )
      )
        throw new Error("Informe data futura e ministros ativos.");
      const changed =
        input.date !== meeting.date ||
        input.time !== meeting.time ||
        input.endTime !== meeting.endTime ||
        input.location !== meeting.location;
      next = {
        ...meeting,
        ...input,
        responses: changed
          ? {}
          : Object.fromEntries(
              Object.entries(meeting.responses).filter(([id]) =>
                input.invited.includes(id),
              ),
            ),
      };
    } else if (operation === "cancel") {
      if (meeting.versions.length)
        throw new Error("Reunião com ata publicada.");
      next = { ...meeting, cancelled: true };
    } else if (operation === "presence") {
      const present = [...new Set(form.getAll("present").map(String))];
      if (
        present.some((id) => !meeting.invited.includes(id)) ||
        Date.parse(meeting.date + "T" + meeting.time + ":00-03:00") > Date.now()
      )
        throw new Error("Presença inválida.");
      next = { ...meeting, present };
    } else if (operation === "draft") {
      next = {
        ...meeting,
        draft: minutesInput.parse({
          discussions: field(form, "discussions"),
          decisions: field(form, "decisions"),
          actions: field(form, "actions"),
          closing: field(form, "closing"),
          visibility: field(form, "visibility"),
        }),
      };
    } else if (operation === "publish") {
      next = publishMinutes(
        meeting,
        new Date(),
        meeting.present.map(
          (id) =>
            data.ministers.find((m) => m.id === id)?.name ??
            "Ministro sem cadastro atual",
        ),
      );
    } else {
      throw new Error("Operação inválida.");
    }
    await saveMeeting(client, next);
    const active = (ids: string[]) =>
      ids.filter((id) =>
        data.ministers.some(
          (m) =>
            m.id === id &&
            m.active &&
            !m.former &&
            m.registrationStatus !== "DRAFT",
        ),
      );
    if (operation === "edit") {
      await enqueueMeetingPush(
        client,
        next,
        active(next.invited),
        randomUUID(),
        "Reunião atualizada",
      );
      await enqueueMeetingPush(
        client,
        next,
        active(meeting.invited.filter((id) => !next.invited.includes(id))),
        randomUUID(),
        "Convite de reunião alterado",
      );
    } else if (operation === "cancel") {
      await enqueueMeetingPush(
        client,
        next,
        active(next.invited),
        "cancel",
        "Reunião cancelada",
      );
    } else if (
      operation === "publish" &&
      next.versions.at(-1)?.visibility === "INVITED"
    ) {
      await enqueueMeetingPush(
        client,
        next,
        active(next.invited),
        "minutes:" + next.versions.length,
        "Ata de reunião publicada",
      );
    }
    await audit(client, current.id, "meeting:" + operation, meeting.id);
  });
  revalidatePath("/reunioes");
}
