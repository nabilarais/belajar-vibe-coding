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
  name: t.String({ minLength: 1, maxLength: 255 }),
  email: t.String({ minLength: 1, maxLength: 255 }),
  password: t.String({ minLength: 1 }),
});

const loginBody = t.Object({
  email: t.String({ minLength: 1, maxLength: 255 }),
  password: t.String({ minLength: 1 }),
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
): Promise<{ data: T } | { error: string }> {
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
      { body: loginBody },
    )
    .post("/users/current", ({ request, set }) =>
      handleAuthenticatedRequest(
        request,
        (status) => {
          set.status = status;
        },
        findCurrentUser,
        "Current user lookup failed:",
      ),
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
      { body: registrationBody },
    );
}

export const usersRoute = createUsersRoute();
