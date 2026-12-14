import { eq } from "drizzle-orm";
import { hash } from "bcryptjs";
import { getDatabase } from "../db";
import { users } from "../db/schema";

export interface RegisterUserInput {
  name: string;
  email: string;
  password: string;
}

export class EmailAlreadyRegisteredError extends Error {
  constructor() {
    super("Email sudah terdaftar");
    this.name = "EmailAlreadyRegisteredError";
  }
}

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export async function hashPassword(password: string): Promise<string> {
  return hash(password, 12);
}

function isDuplicateEntryError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  if ("code" in error && error.code === "ER_DUP_ENTRY") {
    return true;
  }

  return "cause" in error && isDuplicateEntryError(error.cause);
}

export async function registerUser(input: RegisterUserInput): Promise<void> {
  const name = input.name.trim();
  const email = normalizeEmail(input.email);

  if (!name || !email) {
    throw new Error("Name and email are required");
  }

  const db = getDatabase();
  const existingUser = await db
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (existingUser.length > 0) {
    throw new EmailAlreadyRegisteredError();
  }

  const passwordHash = await hashPassword(input.password);

  try {
    await db.insert(users).values({ name, email, password: passwordHash });
  } catch (error) {
    if (isDuplicateEntryError(error)) {
      throw new EmailAlreadyRegisteredError();
    }

    throw error;
  }
}
