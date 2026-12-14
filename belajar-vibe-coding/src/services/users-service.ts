import { createHash, randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { compare, hash } from "bcryptjs";
import { getDatabase } from "../db";
import { sessions, users } from "../db/schema";

export interface RegisterUserInput {
  name: string;
  email: string;
  password: string;
}

export interface LoginUserInput {
  email: string;
  password: string;
}

export interface CurrentUserProfile {
  id: number;
  name: string;
  email: string;
  created_at: Date;
}

export class EmailAlreadyRegisteredError extends Error {
  // Memberi route penanda khusus untuk email yang sudah digunakan.
  constructor() {
    super("Email sudah terdaftar");
    this.name = "EmailAlreadyRegisteredError";
  }
}

export class InvalidCredentialsError extends Error {
  // Menyamakan error untuk email yang tidak ditemukan dan password yang salah.
  constructor() {
    super("Email atau password salah");
    this.name = "InvalidCredentialsError";
  }
}

// Menormalkan email agar proses registrasi dan login menggunakan format yang sama.
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

// Menghasilkan digest SHA-256 untuk penyimpanan dan pencarian token session.
function hashSessionToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// Membuat hash bcrypt untuk menyimpan password tanpa menyimpan teks aslinya.
export async function hashPassword(password: string): Promise<string> {
  return hash(password, 12);
}

// Memeriksa apakah error database berasal dari pelanggaran unique key.
function isDuplicateEntryError(error: unknown): boolean {
  if (typeof error !== "object" || error === null) {
    return false;
  }

  if ("code" in error && error.code === "ER_DUP_ENTRY") {
    return true;
  }

  return "cause" in error && isDuplicateEntryError(error.cause);
}

// Mendaftarkan user baru setelah menormalisasi email dan meng-hash password.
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

// Memverifikasi kredensial, membuat token login, dan menyimpan session-nya.
export async function loginUser(input: LoginUserInput): Promise<string> {
  const email = normalizeEmail(input.email);
  const db = getDatabase();
  const [user] = await db
    .select({ id: users.id, password: users.password })
    .from(users)
    .where(eq(users.email, email))
    .limit(1);

  if (!user || !(await compare(input.password, user.password))) {
    throw new InvalidCredentialsError();
  }

  const token = randomUUID();
  const tokenHash = hashSessionToken(token);

  await db.insert(sessions).values({ token: tokenHash, userId: user.id });

  return token;
}

// Mengambil profil publik user berdasarkan token login mentah.
export async function findCurrentUserByToken(
  token: string,
): Promise<CurrentUserProfile | null> {
  const tokenHash = hashSessionToken(token);
  const [user] = await getDatabase()
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      created_at: users.createdAt,
    })
    .from(sessions)
    .innerJoin(users, eq(sessions.userId, users.id))
    .where(eq(sessions.token, tokenHash))
    .limit(1);

  return user ?? null;
}

// Menghapus session yang cocok dengan token login dan melaporkan hasilnya.
export async function logoutUser(token: string): Promise<boolean> {
  const tokenHash = hashSessionToken(token);
  const [result] = await getDatabase()
    .delete(sessions)
    .where(eq(sessions.token, tokenHash));

  return result.affectedRows === 1;
}
