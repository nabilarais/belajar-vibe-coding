import { Elysia, t } from "elysia";
import {
  EmailAlreadyRegisteredError,
  findCurrentUserByToken,
  InvalidCredentialsError,
  loginUser,
  logoutUser,
  normalizeEmail,
  registerUser,
  type CurrentUserProfile,
  type LoginUserInput,
  type RegisterUserInput,
} from "../services/users-service";

type RegisterUser = (input: RegisterUserInput) => Promise<void>;
type LoginUser = (input: LoginUserInput) => Promise<string>;
type FindCurrentUser = (token: string) => Promise<CurrentUserProfile | null>;
type LogoutUser = (token: string) => Promise<boolean>;

interface UsersRouteOptions {
  register?: RegisterUser;
  login?: LoginUser;
  findCurrentUser?: FindCurrentUser;
  logout?: LogoutUser;
}

const registrationBody = t.Object({
  name: t.String({
    minLength: 1,
    maxLength: 255,
    description: "Nama user.",
    examples: ["Abil"],
  }),
  email: t.String({
    minLength: 1,
    maxLength: 255,
    description: "Alamat email user.",
    examples: ["abil@example.com"],
  }),
  password: t.String({
    minLength: 1,
    description: "Password (maksimal 72 byte).",
    examples: ["contoh-password"],
  }),
}, {
  description: "Data yang diperlukan untuk membuat akun user.",
  examples: [
    {
      name: "Abil",
      email: "abil@example.com",
      password: "contoh-password",
    },
  ],
});

const loginBody = t.Object({
  email: t.String({
    minLength: 1,
    maxLength: 255,
    description: "Alamat email yang digunakan saat registrasi.",
    examples: ["abil@example.com"],
  }),
  password: t.String({
    minLength: 1,
    description: "Password akun (maksimal 72 byte).",
    examples: ["contoh-password"],
  }),
}, {
  description: "Kredensial untuk membuat session user.",
  examples: [{ email: "abil@example.com", password: "contoh-password" }],
});

const inputErrorResponse = t.Object({
  error: t.Union([
    t.Literal("Request tidak valid"),
    t.Literal("Password terlalu panjang"),
  ]),
});

const duplicateEmailResponse = t.Object({
  error: t.Literal("Email sudah terdaftar"),
});

const invalidCredentialsResponse = t.Object({
  error: t.Literal("Email atau password salah"),
});

const unauthorizedResponse = t.Object({
  error: t.Literal("Unauthorized"),
});

const internalErrorResponse = t.Object({
  error: t.Literal("Terjadi kesalahan internal"),
});

const okResponse = t.Object(
  { data: t.Literal("OK") },
  { examples: [{ data: "OK" }] },
);

const loginResponse = t.Object(
  {
    data: t.String({
      format: "uuid",
      description: "Token UUID untuk request yang memerlukan autentikasi.",
      examples: ["6a8495f5-26a5-4db4-b09e-1fe723df2871"],
    }),
  },
  {
    examples: [
      { data: "6a8495f5-26a5-4db4-b09e-1fe723df2871" },
    ],
  },
);

const currentUserResponse = t.Object({
  data: t.Object({
    id: t.Number({ description: "ID user." }),
    name: t.String({ description: "Nama user." }),
    email: t.String({ description: "Email user." }),
    created_at: t.String({
      format: "date-time",
      description: "Waktu pembuatan user dalam format ISO 8601.",
      examples: ["2026-12-14T09:00:00.000Z"],
    }),
  }),
});

function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+$/.test(email.trim());
}

function passwordExceedsBcryptLimit(password: string): boolean {
  return Buffer.byteLength(password, "utf8") > 72;
}

function getBearerToken(authorization: string | null): string | null {
  const match = authorization?.match(/^Bearer\s+(\S+)$/i);
  return match?.[1] ?? null;
}

async function handleAuthenticatedRequest<T>(
  request: Request,
  setStatus: (status: number) => void,
  action: (token: string) => Promise<T | null>,
  errorContext: string,
): Promise<
  | { data: T }
  | { error: "Unauthorized" | "Terjadi kesalahan internal" }
> {
  const token = getBearerToken(request.headers.get("authorization"));
  if (!token) {
    setStatus(401);
    return { error: "Unauthorized" };
  }

  try {
    const data = await action(token);
    if (data === null) {
      setStatus(401);
      return { error: "Unauthorized" };
    }

    setStatus(200);
    return { data };
  } catch (error) {
    console.error(
      errorContext,
      error instanceof Error ? error.name : "Unknown error",
    );
    setStatus(500);
    return { error: "Terjadi kesalahan internal" };
  }
}

export function createUsersRoute({
  register = registerUser,
  login = loginUser,
  findCurrentUser = findCurrentUserByToken,
  logout = logoutUser,
}: UsersRouteOptions = {}) {
  return new Elysia({ prefix: "/api" })
    .onError(({ code, set }) => {
      if (code === "VALIDATION" || code === "PARSE") {
        set.status = 400;
        return { error: "Request tidak valid" };
      }
    })
    .post(
      "/users/login",
      async ({ body, set }) => {
        const input = {
          email: normalizeEmail(body.email),
          password: body.password,
        };

        if (!isValidEmail(input.email)) {
          set.status = 400;
          return { error: "Request tidak valid" };
        }

        if (passwordExceedsBcryptLimit(input.password)) {
          set.status = 400;
          return { error: "Password terlalu panjang" };
        }

        try {
          const token = await login(input);
          set.status = 200;
          return { data: token };
        } catch (error) {
          if (error instanceof InvalidCredentialsError) {
            set.status = 401;
            return { error: "Email atau password salah" };
          }

          console.error(
            "User login failed:",
            error instanceof Error ? error.name : "Unknown error",
          );
          set.status = 500;
          return { error: "Terjadi kesalahan internal" };
        }
      },
      {
        body: loginBody,
        response: {
          200: loginResponse,
          400: inputErrorResponse,
          401: invalidCredentialsResponse,
          500: internalErrorResponse,
        },
        detail: {
          tags: ["Users"],
          summary: "Login user",
          description:
            "Memverifikasi kredensial dan mengembalikan token UUID untuk autentikasi.",
        },
      },
    )
    .post("/users/current", ({ request, set }) =>
      handleAuthenticatedRequest(
        request,
        (status) => {
          set.status = status;
        },
        async (token) => {
          const user = await findCurrentUser(token);
          return user
            ? { ...user, created_at: user.created_at.toISOString() }
            : null;
        },
        "Current user lookup failed:",
      ),
      {
        response: {
          200: currentUserResponse,
          401: unauthorizedResponse,
          500: internalErrorResponse,
        },
        detail: {
          tags: ["Users"],
          summary: "Get current user",
          description: "Mengembalikan profil publik user dari Bearer token.",
          security: [{ BearerAuth: [] }],
        },
      },
    )
    .post("/users/logout", ({ request, set }) =>
      handleAuthenticatedRequest(
        request,
        (status) => {
          set.status = status;
        },
        async (token) => ((await logout(token)) ? "OK" : null),
        "User logout failed:",
      ),
      {
        response: {
          200: okResponse,
          401: unauthorizedResponse,
          500: internalErrorResponse,
        },
        detail: {
          tags: ["Users"],
          summary: "Logout user",
          description: "Menghapus session yang terkait dengan Bearer token.",
          security: [{ BearerAuth: [] }],
        },
      },
    )
    .post(
      "/users",
      async ({ body, set }) => {
        const input = {
          name: body.name.trim(),
          email: normalizeEmail(body.email),
          password: body.password,
        };

        if (!input.name || !isValidEmail(input.email)) {
          set.status = 400;
          return { error: "Request tidak valid" };
        }

        if (passwordExceedsBcryptLimit(body.password)) {
          set.status = 400;
          return { error: "Password terlalu panjang" };
        }

        try {
          await register(input);
          set.status = 201;
          return { data: "OK" };
        } catch (error) {
          if (error instanceof EmailAlreadyRegisteredError) {
            set.status = 409;
            return { error: "Email sudah terdaftar" };
          }

          console.error(
            "User registration failed:",
            error instanceof Error ? error.name : "Unknown error",
          );
          set.status = 500;
          return { error: "Terjadi kesalahan internal" };
        }
      },
      {
        body: registrationBody,
        response: {
          201: okResponse,
          400: inputErrorResponse,
          409: duplicateEmailResponse,
          500: internalErrorResponse,
        },
        detail: {
          tags: ["Users"],
          summary: "Register user",
          description: "Membuat akun user baru.",
        },
      },
    );
}

export const usersRoute = createUsersRoute();
