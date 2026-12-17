import { openapi } from "@elysia/openapi";
import { Elysia, t } from "elysia";
import { pingDatabase } from "./db";
import { usersRoute } from "./routes/users-route";

export function createApp(ping: typeof pingDatabase = pingDatabase) {
  return new Elysia()
    .use(
      openapi({
        path: "/swagger",
        specPath: "/swagger/json",
        provider: "swagger-ui",
        documentation: {
          info: {
            title: "Belajar Vibe Coding API",
            version: "1.0.0",
            description:
              "API untuk registrasi, autentikasi, dan pengelolaan session user.",
          },
          tags: [
            { name: "Health", description: "Status aplikasi dan database." },
            { name: "Users", description: "Registrasi dan autentikasi user." },
          ],
          components: {
            securitySchemes: {
              BearerAuth: {
                type: "http",
                scheme: "bearer",
                bearerFormat: "UUID",
                description: "Token UUID yang diterima dari endpoint login.",
              },
            },
          },
        },
      }),
    )
    .use(usersRoute)
    .get(
      "/health",
      () => ({ status: "ok" as const }),
      {
        response: {
          200: t.Object({ status: t.Literal("ok") }),
        },
        detail: {
          tags: ["Health"],
          summary: "Check API health",
          description: "Memastikan server API merespons.",
        },
      },
    )
    .get("/health/database", async ({ set }) => {
      try {
        await ping();
        return { status: "ok", database: "available" };
      } catch (error) {
        console.error("MySQL health check failed:", error);
        set.status = 503;
        return { status: "error", database: "unavailable" };
      }
    }, {
      response: {
        200: t.Object({
          status: t.Literal("ok"),
          database: t.Literal("available"),
        }),
        503: t.Object({
          status: t.Literal("error"),
          database: t.Literal("unavailable"),
        }),
      },
      detail: {
        tags: ["Health"],
        summary: "Check database health",
        description: "Menjalankan query sederhana untuk memeriksa koneksi MySQL.",
      },
    });
}

export const app = createApp();
