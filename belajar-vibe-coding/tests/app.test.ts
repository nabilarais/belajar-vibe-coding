import { expect, test } from "bun:test";
import { compare } from "bcryptjs";
import { Elysia } from "elysia";
import { app, createApp } from "../src/app";
import { createUsersRoute } from "../src/routes/users-route";
import {
  EmailAlreadyRegisteredError,
  hashPassword,
  InvalidCredentialsError,
  normalizeEmail,
} from "../src/services/users-service";

test("GET /health returns a successful server status", async () => {
  const response = await app.handle(new Request("http://localhost/health"));

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ status: "ok" });
});

test("GET /health/database reports an available database", async () => {
  const testApp = createApp(async () => {});

  const response = await testApp.handle(
    new Request("http://localhost/health/database"),
  );

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    status: "ok",
    database: "available",
  });
});

test("GET /health/database reports database failures", async () => {
  const testApp = createApp(async () => {
    throw new Error("database details");
  });

  const response = await testApp.handle(
    new Request("http://localhost/health/database"),
  );

  expect(response.status).toBe(503);
  expect(await response.json()).toEqual({
    status: "error",
    database: "unavailable",
  });
});

test("POST /api/users returns the success response", async () => {
  let receivedEmail = "";
  const route = new Elysia().use(
    createUsersRoute({
      register: async (input) => {
        receivedEmail = input.email;
      },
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
    createUsersRoute({
      register: async () => {
        throw new EmailAlreadyRegisteredError();
      },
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
  const route = new Elysia().use(createUsersRoute());
  const invalidBodies = [
    {},
    { name: "", email: "aabil@localhost", password: "rahasia" },
    { name: "A".repeat(256), email: "aabil@localhost", password: "rahasia" },
    { name: "Abil", email: "a".repeat(256), password: "rahasia" },
    { name: "Abil", email: "not-an-email", password: "rahasia" },
    { name: "Abil", email: "aabil@localhost", password: "" },
  ];

  for (const body of invalidBodies) {
    const response = await route.handle(
      new Request("http://localhost/api/users", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Request tidak valid" });
  }
});

test("POST /api/users rejects malformed JSON", async () => {
  const route = new Elysia().use(createUsersRoute());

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
  const route = new Elysia().use(createUsersRoute());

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
    createUsersRoute({
      register: async () => {
        throw new Error("database details");
      },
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

test("POST /api/users/login returns a UUID token and normalized email", async () => {
  let receivedEmail = "";
  const token = "6a8495f5-26a5-4db4-b09e-1fe723df2871";
  const route = new Elysia().use(
    createUsersRoute({
      login: async (input) => {
        receivedEmail = input.email;
        return token;
      },
    }),
  );

  const response = await route.handle(
    new Request("http://localhost/api/users/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: "Aabil@localhost",
        password: "rahasia",
      }),
    }),
  );

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ data: token });
  expect(receivedEmail).toBe("aabil@localhost");
});

test("unknown email and wrong password use the same unauthorized response", async () => {
  const route = new Elysia().use(
    createUsersRoute({
      login: async () => {
        throw new InvalidCredentialsError();
      },
    }),
  );

  const response = await route.handle(
    new Request("http://localhost/api/users/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: "aabil@localhost",
        password: "wrong-password",
      }),
    }),
  );

  expect(response.status).toBe(401);
  expect(await response.json()).toEqual({
    error: "Email atau password salah",
  });
});

test("POST /api/users/login rejects invalid input", async () => {
  const route = new Elysia().use(createUsersRoute());

  const response = await route.handle(
    new Request("http://localhost/api/users/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: "not-an-email", password: "" }),
    }),
  );

  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ error: "Request tidak valid" });
});

test("POST /api/users/login rejects missing fields and oversized passwords", async () => {
  const route = new Elysia().use(createUsersRoute());
  const invalidBodies = [
    { body: {}, error: "Request tidak valid" },
    {
      body: { email: "aabil@localhost", password: "" },
      error: "Request tidak valid",
    },
    {
      body: { email: "aabil@localhost", password: "a".repeat(73) },
      error: "Password terlalu panjang",
    },
  ];

  for (const { body, error } of invalidBodies) {
    const response = await route.handle(
      new Request("http://localhost/api/users/login", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error });
  }
});

test("POST /api/users/login rejects malformed JSON", async () => {
  const route = new Elysia().use(createUsersRoute());

  const response = await route.handle(
    new Request("http://localhost/api/users/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{",
    }),
  );

  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ error: "Request tidak valid" });
});

test("POST /api/users/login rejects invalid email addresses", async () => {
  const route = new Elysia().use(createUsersRoute());

  const response = await route.handle(
    new Request("http://localhost/api/users/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        email: "not-an-email",
        password: "rahasia",
      }),
    }),
  );

  expect(response.status).toBe(400);
  expect(await response.json()).toEqual({ error: "Request tidak valid" });
});

test("POST /api/users/login returns a generic error for unexpected failures", async () => {
  const route = new Elysia().use(
    createUsersRoute({
      login: async () => {
        throw new Error("database details");
      },
    }),
  );

  const response = await route.handle(
    new Request("http://localhost/api/users/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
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

test("email normalization is consistent for login lookups", () => {
  expect(normalizeEmail("  Aabil@localhost  ")).toBe("aabil@localhost");
});

test("POST /api/users/current accepts lowercase bearer and returns only the public profile", async () => {
  let receivedToken = "";
  const createdAt = new Date("2026-12-14T09:00:00.000Z");
  const route = new Elysia().use(
    createUsersRoute({
      findCurrentUser: async (token) => {
        receivedToken = token;
        return {
          id: 1,
          name: "Abil",
          email: "aabil@localhost",
          created_at: createdAt,
        };
      },
    }),
  );

  const response = await route.handle(
    new Request("http://localhost/api/users/current", {
      method: "POST",
      headers: { authorization: "bearer raw-uuid-token" },
    }),
  );

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    data: {
      id: 1,
      name: "Abil",
      email: "aabil@localhost",
      created_at: "2026-12-14T09:00:00.000Z",
    },
  });
  expect(receivedToken).toBe("raw-uuid-token");
});

test("POST /api/users/current rejects missing and malformed bearer tokens", async () => {
  const route = new Elysia().use(
    createUsersRoute({ findCurrentUser: async () => null }),
  );
  const authorizationValues = [
    null,
    "",
    "Basic raw-uuid-token",
    "Bearer ",
    "Bearer token extra",
  ];

  for (const authorization of authorizationValues) {
    const headers = new Headers();
    if (authorization !== null) {
      headers.set("authorization", authorization);
    }

    const response = await route.handle(
      new Request("http://localhost/api/users/current", {
        method: "POST",
        headers,
      }),
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Unauthorized" });
  }
});

test("POST /api/users/current returns 401 when a token has no session", async () => {
  const route = new Elysia().use(
    createUsersRoute({ findCurrentUser: async () => null }),
  );

  const response = await route.handle(
    new Request("http://localhost/api/users/current", {
      method: "POST",
      headers: { authorization: "Bearer unknown-token" },
    }),
  );

  expect(response.status).toBe(401);
  expect(await response.json()).toEqual({ error: "Unauthorized" });
});

test("POST /api/users/current returns 500 for unexpected service errors", async () => {
  const route = new Elysia().use(
    createUsersRoute({
      findCurrentUser: async () => {
        throw new Error("database details");
      },
    }),
  );

  const response = await route.handle(
    new Request("http://localhost/api/users/current", {
      method: "POST",
      headers: { authorization: "Bearer raw-uuid-token" },
    }),
  );

  expect(response.status).toBe(500);
  expect(await response.json()).toEqual({
    error: "Terjadi kesalahan internal",
  });
});

test("POST /api/users/logout deletes the session for the bearer token", async () => {
  let receivedToken = "";
  const route = new Elysia().use(
    createUsersRoute({
      logout: async (token) => {
        receivedToken = token;
        return true;
      },
    }),
  );

  const response = await route.handle(
    new Request("http://localhost/api/users/logout", {
      method: "POST",
      headers: { authorization: "Bearer raw-uuid-token" },
    }),
  );

  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({ data: "OK" });
  expect(receivedToken).toBe("raw-uuid-token");
});

test("POST /api/users/logout rejects missing and malformed bearer tokens", async () => {
  let logoutCalls = 0;
  const route = new Elysia().use(
    createUsersRoute({
      logout: async () => {
        logoutCalls += 1;
        return true;
      },
    }),
  );
  const authorizationValues = [
    null,
    "",
    "Basic raw-uuid-token",
    "Bearer ",
    "Bearer token extra",
  ];

  for (const authorization of authorizationValues) {
    const headers = new Headers();
    if (authorization !== null) {
      headers.set("authorization", authorization);
    }

    const response = await route.handle(
      new Request("http://localhost/api/users/logout", {
        method: "POST",
        headers,
      }),
    );

    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "Unauthorized" });
  }

  expect(logoutCalls).toBe(0);
});

test("POST /api/users/logout returns 401 when the token has no session", async () => {
  const route = new Elysia().use(
    createUsersRoute({ logout: async () => false }),
  );

  const response = await route.handle(
    new Request("http://localhost/api/users/logout", {
      method: "POST",
      headers: { authorization: "Bearer unknown-token" },
    }),
  );

  expect(response.status).toBe(401);
  expect(await response.json()).toEqual({ error: "Unauthorized" });
});

test("POST /api/users/logout returns 500 for unexpected service errors", async () => {
  const route = new Elysia().use(
    createUsersRoute({
      logout: async () => {
        throw new Error("database details");
      },
    }),
  );

  const response = await route.handle(
    new Request("http://localhost/api/users/logout", {
      method: "POST",
      headers: { authorization: "Bearer raw-uuid-token" },
    }),
  );

  expect(response.status).toBe(500);
  expect(await response.json()).toEqual({
    error: "Terjadi kesalahan internal",
  });
});
