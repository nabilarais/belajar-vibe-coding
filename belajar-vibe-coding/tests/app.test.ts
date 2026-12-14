import { expect, test } from "bun:test";
import { compare } from "bcryptjs";
import { Elysia } from "elysia";
import { app } from "../src/app";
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

test("POST /api/users/login returns a UUID token and normalized email", async () => {
  let receivedEmail = "";
  const token = "6a8495f5-26a5-4db4-b09e-1fe723df2871";
  const route = new Elysia().use(
    createUsersRoute(
      async () => {},
      async (input) => {
        receivedEmail = input.email;
        return token;
      },
    ),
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
    createUsersRoute(async () => {}, async () => {
      throw new InvalidCredentialsError();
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
  const route = new Elysia().use(createUsersRoute(async () => {}));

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

test("POST /api/users/login rejects invalid email addresses", async () => {
  const route = new Elysia().use(createUsersRoute(async () => {}));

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
    createUsersRoute(async () => {}, async () => {
      throw new Error("database details");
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

test("POST /api/users/current returns only the public current user profile", async () => {
  let receivedToken = "";
  const createdAt = new Date("2026-12-14T09:00:00.000Z");
  const route = new Elysia().use(
    createUsersRoute(
      async () => {},
      async () => "unused-login-token",
      async (token) => {
        receivedToken = token;
        return {
          id: 1,
          name: "Abil",
          email: "aabil@localhost",
          created_at: createdAt,
        };
      },
    ),
  );

  const response = await route.handle(
    new Request("http://localhost/api/users/current", {
      method: "POST",
      headers: { authorization: "Bearer raw-uuid-token" },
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
    createUsersRoute(
      async () => {},
      async () => "unused-login-token",
      async () => null,
    ),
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
    createUsersRoute(
      async () => {},
      async () => "unused-login-token",
      async () => null,
    ),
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
    createUsersRoute(
      async () => {},
      async () => "unused-login-token",
      async () => {
        throw new Error("database details");
      },
    ),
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
    createUsersRoute(
      async () => {},
      async () => "unused-login-token",
      async () => null,
      async (token) => {
        receivedToken = token;
        return true;
      },
    ),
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
    createUsersRoute(
      async () => {},
      async () => "unused-login-token",
      async () => null,
      async () => {
        logoutCalls += 1;
        return true;
      },
    ),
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
    createUsersRoute(
      async () => {},
      async () => "unused-login-token",
      async () => null,
      async () => false,
    ),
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
    createUsersRoute(
      async () => {},
      async () => "unused-login-token",
      async () => null,
      async () => {
        throw new Error("database details");
      },
    ),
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
