import { randomUUID } from "node:crypto";
import { expect, test } from "bun:test";
import { eq } from "drizzle-orm";
import { app } from "../src/app";
import { closeDatabase, getDatabase } from "../src/db";
import { sessions, users } from "../src/db/schema";

const databaseTest =
  process.env.RUN_DATABASE_INTEGRATION_TESTS === "true" ? test : test.skip;

async function removeTestUser(email: string): Promise<void> {
  const db = getDatabase();
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);
  if (!user) {
    return;
  }

  await db.delete(sessions).where(eq(sessions.userId, user.id));
  await db.delete(users).where(eq(users.id, user.id));
}

databaseTest(
  "login, logout, and preserve other sessions for the same user",
  async () => {
    const email = `logout-integration-${randomUUID()}@localhost`;

    try {
      await removeTestUser(email);

      const registration = await app.handle(
        new Request("http://localhost/api/users", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            name: "Logout Integration",
            email,
            password: "integration-only-password",
          }),
        }),
      );
      expect(registration.status).toBe(201);

      const login = async () => {
        const response = await app.handle(
          new Request("http://localhost/api/users/login", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({
              email,
              password: "integration-only-password",
            }),
          }),
        );
        expect(response.status).toBe(200);
        const { data } = await response.json();
        if (typeof data !== "string") {
          throw new Error("Login response did not contain a token");
        }
        return data;
      };

      const [logoutToken, activeToken] = await Promise.all([login(), login()]);
      const logoutResponse = await app.handle(
        new Request("http://localhost/api/users/logout", {
          method: "POST",
          headers: { authorization: `Bearer ${logoutToken}` },
        }),
      );
      expect(logoutResponse.status).toBe(200);
      expect(await logoutResponse.json()).toEqual({ data: "OK" });

      const loggedOutUserResponse = await app.handle(
        new Request("http://localhost/api/users/current", {
          method: "POST",
          headers: { authorization: `Bearer ${logoutToken}` },
        }),
      );
      expect(loggedOutUserResponse.status).toBe(401);

      const activeUserResponse = await app.handle(
        new Request("http://localhost/api/users/current", {
          method: "POST",
          headers: { authorization: `Bearer ${activeToken}` },
        }),
      );
      expect(activeUserResponse.status).toBe(200);

      const db = getDatabase();
      const [user] = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, email))
        .limit(1);
      if (!user) {
        throw new Error("Integration test user was not created");
      }

      const remainingSessions = await db
        .select({ userId: sessions.userId })
        .from(sessions)
        .where(eq(sessions.userId, user.id));
      expect(remainingSessions).toEqual([{ userId: user.id }]);
    } finally {
      try {
        await removeTestUser(email);
      } finally {
        await closeDatabase();
      }
    }
  },
);
