import { actor, assertCurrentActor } from "@/lib/auth";
import { audit, transaction } from "@/lib/store";
import { readMeetings } from "@/lib/meeting-store";
import { visibleMinutes } from "@/lib/meetings";
import { meetingMinutesPdf } from "@/lib/pdf";

export const dynamic = "force-dynamic";
export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await actor();
  const { id } = await params;
  const requested = new URL(request.url).searchParams.get("version");
  const headers = {
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
  };
  const result = await transaction(async (client, data) => {
    const current = await assertCurrentActor(client, user);
    const meeting = (await readMeetings(client)).find((m) => m.id === id);
    if (!meeting) return null;
    const latest = visibleMinutes(meeting, current);
    const version =
      requested && current.coordinator
        ? meeting.versions.find((v) => String(v.version) === requested)
        : latest;
    if (!version || (requested && String(version.version) !== requested))
      return null;
    await audit(client, current.id, "meeting:export", meeting.id, {
      version: version.version,
    });
    return {
      meeting,
      version,
      participants:
        version.participantNames ??
        version.present.map(
          (id) =>
            data.ministers.find((m) => m.id === id)?.name ??
            "Ministro sem cadastro atual",
        ),
    };
  });
  if (!result)
    return new Response("Ata indisponível.", { status: 404, headers });
  const bytes = await meetingMinutesPdf(
    result.meeting,
    result.version,
    result.participants,
  );
  return new Response(Buffer.from(bytes), {
    headers: {
      ...headers,
      "Content-Type": "application/pdf",
      "Content-Disposition":
        'attachment; filename="ata-' +
        result.meeting.date +
        "-v" +
        result.version.version +
        '.pdf"',
    },
  });
}
