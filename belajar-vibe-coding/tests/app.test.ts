import { expect, test } from "bun:test";
import { compare } from "bcryptjs";
import { Elysia } from "elysia";
import { app } from "../src/app";
import { createUsersRoute } from "../src/routes/users-route";
import {
  EmailAlreadyRegisteredError,
  hashPassword,
} from "../src/services/users-service";

test("GET /health returns a successful server status", async () => {
  const response = await app.handle(new Request("http://localhost/health"));

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ status: "ok" });
});

test("POST /api/users returns the success response", async () => {
  let receivedEmail = "";
  const route = new Elysia().use(
    createUsersRoute(async (input) => {
      receivedEmail = input.email;
    }),
  );

  const response = await route.handle(
    new Request("http://localhost/api/users", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Abil",
        email: "Aabil@localhost",
        password: "rahasia",
      }),
    }),
  );

  expect(response.status).toBe(201);
  expect(await response.json()).toEqual({ data: "OK" });
  expect(receivedEmail).toBe("aabil@localhost");
});

test("POST /api/users rejects duplicate email with the specified response", async () => {
  const route = new Elysia().use(
    createUsersRoute(async () => {
      throw new EmailAlreadyRegisteredError();
    }),
  );

  const response = await route.handle(
    new Request("http://localhost/api/users", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Abil",
        email: "aabil@localhost",
        password: "rahasia",
      }),
    }),
  );

  expect(response.status).toBe(409);
  expect(await response.json()).toEqual({ error: "Email sudah terdaftar" });
});

test("POST /api/users rejects malformed request bodies", async () => {
  const route = new Elysia().use(createUsersRoute(async () => {}));

  const response = await route.handle(
    new Request("http://localhost/api/users", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ name: "", email: "not-an-email", password: "" }),
    }),
  );

  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ error: "Request tidak valid" });
});

test("POST /api/users rejects malformed JSON", async () => {
  const route = new Elysia().use(createUsersRoute(async () => {}));

  const response = await route.handle(
    new Request("http://localhost/api/users", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{",
    }),
  );

  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ error: "Request tidak valid" });
});

test("POST /api/users rejects passwords longer than bcrypt's input limit", async () => {
  const route = new Elysia().use(createUsersRoute(async () => {}));

  const response = await route.handle(
    new Request("http://localhost/api/users", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Abil",
        email: "aabil@localhost",
        password: "a".repeat(73),
      }),
    }),
  );

  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ error: "Password terlalu panjang" });
});

test("POST /api/users returns a generic error for unexpected failures", async () => {
  const route = new Elysia().use(
    createUsersRoute(async () => {
      throw new Error("database details");
    }),
  );

  const response = await route.handle(
    new Request("http://localhost/api/users", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        name: "Abil",
        email: "aabil@localhost",
        password: "rahasia",
      }),
    }),
  );

  expect(response.status).toBe(500);
  expect(await response.json()).toEqual({
    error: "Terjadi kesalahan internal",
  });
});

test("password hashing stores a bcrypt hash, not the original password", async () => {
  const password = "rahasia";
  const passwordHash = await hashPassword(password);

  expect(passwordHash).not.toBe(password);
  expect(await compare(password, passwordHash)).toBe(true);
});
