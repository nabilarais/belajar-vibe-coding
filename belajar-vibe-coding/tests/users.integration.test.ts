import { createHash, randomUUID } from "node:crypto";
import { expect, test } from "bun:test";
import { compare } from "bcryptjs";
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
  "registration and login persist normalized, hashed credentials",
  async () => {
    const email = `users-integration-${randomUUID()}@localhost`;
    const password = "integration-only-password";

    try {
      await removeTestUser(email);

      const databaseHealth = await app.handle(
        new Request("http://localhost/health/database"),
      );
      expect(databaseHealth.status).toBe(200);
      expect(await databaseHealth.json()).toEqual({
        status: "ok",
        database: "available",
      });

      const registration = await app.handle(
        new Request("http://localhost/api/users", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            name: "Users Integration",
            email: email.toUpperCase(),
            password,
          }),
        }),
      );
      expect(registration.status).toBe(201);
      expect(await registration.json()).toEqual({ data: "OK" });

      const db = getDatabase();
      const [user] = await db
        .select({
          id: users.id,
          name: users.name,
          email: users.email,
          password: users.password,
        })
        .from(users)
        .where(eq(users.email, email))
        .limit(1);
      if (!user) {
        throw new Error("Integration test user was not created");
      }

      expect(user.name).toBe("Users Integration");
      expect(user.email).toBe(email);
      expect(user.password).not.toBe(password);
      expect(await compare(password, user.password)).toBe(true);

      const duplicateRegistration = await app.handle(
        new Request("http://localhost/api/users", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            name: "Duplicate User",
            email,
            password,
          }),
        }),
      );
      expect(duplicateRegistration.status).toBe(409);
      expect(await duplicateRegistration.json()).toEqual({
        error: "Email sudah terdaftar",
      });

      const login = await app.handle(
        new Request("http://localhost/api/users/login", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email: email.toUpperCase(), password }),
        }),
      );
      expect(login.status).toBe(200);
      const { data: token } = await login.json();
      if (typeof token !== "string") {
        throw new Error("Login response did not contain a token");
      }

      expect(token).toMatch(
        /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
      );
      const [session] = await db
        .select({ token: sessions.token })
        .from(sessions)
        .where(eq(sessions.userId, user.id))
        .limit(1);
      expect(session?.token).toBe(
        createHash("sha256").update(token).digest("hex"),
      );
      expect(session?.token).not.toBe(token);

      const wrongPasswordLogin = await app.handle(
        new Request("http://localhost/api/users/login", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ email, password: "wrong-password" }),
        }),
      );
      const unknownUserLogin = await app.handle(
        new Request("http://localhost/api/users/login", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            email: `unknown-${randomUUID()}@localhost`,
            password,
          }),
        }),
      );

      expect(wrongPasswordLogin.status).toBe(401);
      expect(unknownUserLogin.status).toBe(401);
      expect(await wrongPasswordLogin.json()).toEqual({
        error: "Email atau password salah",
      });
      expect(await unknownUserLogin.json()).toEqual({
        error: "Email atau password salah",
      });
    } finally {
      try {
        await removeTestUser(email);
      } finally {
        await closeDatabase();
      }
    }
  },
);
