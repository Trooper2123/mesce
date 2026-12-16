import type { PoolClient } from "pg";
import { decrypt, encrypt } from "./crypto";
import type { Meeting } from "./meetings";

export async function readMeetings(client: PoolClient): Promise<Meeting[]> {
  const result = await client.query(
    "SELECT payload FROM mesce_meetings ORDER BY id",
  );
  return result.rows.map((row) => decrypt(row.payload) as Meeting);
}
export async function saveMeeting(client: PoolClient, meeting: Meeting) {
  await client.query(
    "INSERT INTO mesce_meetings(id,payload) VALUES($1,$2) ON CONFLICT(id) DO UPDATE SET payload=EXCLUDED.payload,updated_at=now()",
    [meeting.id, encrypt(meeting)],
  );
}
