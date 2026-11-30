import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cancelFutureEmailInvites,
  deliveryErrorCode,
  emailOutboxAuthorized,
  OUTBOX_LEASE_MS,
  PUSH_TIMEOUT_MS,
  saveEmailPreference,
} from "@/lib/agenda-delivery";
import { personalCalendarIcs } from "@/lib/personal-calendar";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import type { PoolClient } from "pg";
import { decrypt, encrypt } from "@/lib/crypto";

process.env.MESCE_DATA_KEY_HEX = "b".repeat(64);

test("e-mail exige titular e destino confirmado; opt-out bloqueia REQUEST e autoriza CANCEL explícito", async () => {
  const db = new PGlite();
  try {
    for (const file of [
      "001_initial.sql",
      "002_access.sql",
      "005_delivery_outbox.sql",
    ])
      await db.exec(await readFile(`migrations/${file}`, "utf8"));
    const client = {
      query: (sql: string, params?: unknown[]) => db.query(sql, params),
    } as unknown as PoolClient;
    const owner = randomUUID();
    const other = randomUUID();
    const unconfirmed = randomUUID();
    const sub = "auth0|owner";
    const otherSub = "auth0|other";
    const eventId = randomUUID();
    const scheduleId = randomUUID();
    const recipientHash = "a".repeat(64);
    const recipientCiphertext = encrypt("owner@example.test");
    const minister = {
      id: owner,
      name: "Ministro",
      email: "",
      birthDate: "",
      phone: "",
      ministryStart: "",
      address: "",
      neighborhood: "",
      city: "",
      state: "",
      postalCode: "",
      active: true,
      monthlyLimit: null,
      spouseId: "",
      couplePreference: "NONE" as const,
      location: "",
      locationPreference: "ACCEPT" as const,
      notes: "",
    };
    await client.query(
      "INSERT INTO mesce_records(id,kind,payload) VALUES($1,'minister',$2)",
      [owner, encrypt(minister)],
    );
    await client.query(
      `INSERT INTO mesce_access(id,auth0_sub,minister_id,status,email_hmac,email_ciphertext)
       VALUES($1,$2,$3,'ACTIVE',$4,$5),($6,$7,$8,'ACTIVE',$9,$10),($11,$12,$13,'ACTIVE',NULL,NULL)`,
      [
        randomUUID(),
        sub,
        owner,
        recipientHash,
        recipientCiphertext,
        randomUUID(),
        otherSub,
        other,
        "d".repeat(64),
        encrypt("other@example.test"),
        randomUUID(),
        "auth0|unconfirmed",
        unconfirmed,
      ],
    );
    await assert.rejects(
      saveEmailPreference(client, {
        ministerId: other,
        auth0Sub: sub,
        enabled: true,
      }),
      /Titular/,
    );
    await assert.rejects(
      saveEmailPreference(client, {
        ministerId: unconfirmed,
        auth0Sub: "auth0|unconfirmed",
        enabled: true,
      }),
      /Titular/,
    );
    await saveEmailPreference(client, {
      ministerId: owner,
      auth0Sub: sub,
      enabled: true,
    });

    const event = {
      id: eventId,
      title: "Celebração",
      date: "2099-01-04",
      time: "19:00",
      duration: 60,
      kind: "MASS" as const,
      location: "Matriz",
      required: 1,
      assistedId: "",
      notes: "",
    };
    const snapshot = {
      recipient: "owner@example.test",
      recipientHash,
      event,
      sequence: 1,
      mailStatus: "ACCEPTED_SMTP",
    };
    await client.query(
      `INSERT INTO mesce_calendar_delivery_state(minister_id,event_id,month,sequence,fingerprint,state,mail_status,payload)
       VALUES($1,$2,'2099-01',1,$3,'ACTIVE','ACCEPTED_SMTP',$4)`,
      [owner, eventId, recipientHash, encrypt(snapshot)],
    );
    const schedule = {
      id: scheduleId,
      month: "2099-01",
      status: "PUBLISHED" as const,
      revision: 1,
      assignments: [{ eventId, ministerId: owner }],
      events: [event],
      ministers: [],
      warnings: [],
    };
    await cancelFutureEmailInvites(
      client,
      {
        ministers: [minister],
        assisted: [],
        events: [event],
        absences: [],
        schedules: [schedule],
      },
      owner,
      "https://mesce.test",
    );
    const queued = await db.query<{ method: string; payload: string }>(
      "SELECT method,payload FROM mesce_outbox",
    );
    assert.equal(queued.rows.length, 1);
    assert.equal(queued.rows[0].method, "CANCEL");
    const cancelPayload = decrypt(queued.rows[0].payload) as Record<
      string,
      unknown
    >;
    assert.equal(cancelPayload.allowOptOutCancellation, true);

    await saveEmailPreference(client, {
      ministerId: owner,
      auth0Sub: sub,
      enabled: false,
    });
    const request = {
      minister_id: owner,
      sequence: 2,
      method: "REQUEST" as const,
    };
    assert.equal(
      await emailOutboxAuthorized(client, request, { eventId, recipientHash }),
      false,
    );
    assert.equal(
      await emailOutboxAuthorized(
        client,
        { minister_id: owner, sequence: 2, method: "CANCEL" },
        cancelPayload,
      ),
      true,
    );
    assert.equal(
      await emailOutboxAuthorized(
        client,
        { minister_id: owner, sequence: 2, method: "CANCEL" },
        { ...cancelPayload, allowOptOutCancellation: false },
      ),
      false,
    );
  } finally {
    await db.close();
  }
});

test("preferência alterada após enfileiramento impede envio do convite", async () => {
  const db = new PGlite();
  try {
    for (const file of [
      "001_initial.sql",
      "002_access.sql",
      "005_delivery_outbox.sql",
    ])
      await db.exec(await readFile(`migrations/${file}`, "utf8"));
    const client = {
      query: (sql: string, params?: unknown[]) => db.query(sql, params),
    } as unknown as PoolClient;
    const ministerId = randomUUID();
    const eventId = randomUUID();
    const auth0Sub = "auth0|owner";
    const emailHash = "c".repeat(64);
    const payload = encrypt({ active: true, former: false });
    await client.query(
      "INSERT INTO mesce_records(id,kind,payload) VALUES($1,'minister',$2)",
      [ministerId, payload],
    );
    await client.query(
      `INSERT INTO mesce_access(id,auth0_sub,minister_id,status,email_hmac,email_ciphertext)
       VALUES($1,$2,$3,'ACTIVE',$4,$5)`,
      [
        randomUUID(),
        auth0Sub,
        ministerId,
        emailHash,
        encrypt("owner@example.test"),
      ],
    );
    await saveEmailPreference(client, { ministerId, auth0Sub, enabled: true });
    await client.query(
      `INSERT INTO mesce_calendar_delivery_state(minister_id,event_id,month,sequence,fingerprint,state,mail_status,payload)
       VALUES($1,$2,'2099-01',1,$3,'ACTIVE','PENDING',$4)`,
      [ministerId, eventId, emailHash, encrypt({})],
    );
    const row = {
      minister_id: ministerId,
      sequence: 1,
      method: "REQUEST" as const,
    };
    const queuedPayload = { eventId, recipientHash: emailHash };
    assert.equal(await emailOutboxAuthorized(client, row, queuedPayload), true);
    await saveEmailPreference(client, { ministerId, auth0Sub, enabled: false });
    assert.equal(
      await emailOutboxAuthorized(client, row, queuedPayload),
      false,
    );
  } finally {
    await db.close();
  }
});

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
