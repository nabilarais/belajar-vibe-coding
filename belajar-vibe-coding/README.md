# Backend API Starter

Fondasi backend API menggunakan Bun, ElysiaJS, Drizzle ORM, dan MySQL. Project ini menyediakan endpoint health check dan konfigurasi awal untuk pengembangan schema serta migrasi database.

## Prasyarat

- Bun 1.x
- Server MySQL yang dapat diakses untuk pemeriksaan database dan migrasi

## Menyiapkan Project

```bash
bun install
cp .env.example .env
```

Isi `.env` dengan detail koneksi MySQL lokal. Jangan commit file `.env` atau credential.

## Menjalankan Aplikasi

```bash
bun run dev
```

Server berjalan pada port `3000` secara default. Port dapat diubah melalui `PORT`.

- `GET /health` memeriksa bahwa server merespons.
- `GET /health/database` menjalankan query sederhana untuk memeriksa koneksi MySQL. Endpoint ini mengembalikan status `503` dan mencatat error di server jika koneksi tidak tersedia.

Untuk menjalankan aplikasi tanpa watch mode:

```bash
bun run start
```

## Database dan Migrasi

Konfigurasi Drizzle berada di `drizzle.config.ts`, sedangkan schema tabel berada di `src/db/schema.ts`. Setelah mengubah schema, buat dan terapkan migrasi:

```bash
bun run db:generate
bun run db:migrate
```

Migrasi tersimpan di folder `drizzle/`. Perintah migrasi memerlukan database MySQL yang tersedia dan environment variables yang valid.

## Registrasi User

Endpoint `POST /api/users` mendaftarkan user dan menyimpan password sebagai hash bcrypt. Pastikan migrasi sudah diterapkan dan server berjalan, lalu kirim:

```json
{
  "name": "Abil",
  "email": "aabil@localhost",
  "password": "rahasia"
}
```

Registrasi berhasil mengembalikan HTTP `201` dengan body `{ "data": "OK" }`. Email yang sudah terdaftar mengembalikan HTTP `409` dengan body `{ "error": "Email sudah terdaftar" }`. Password dan hash tidak disertakan dalam respons.

## Login User

Endpoint `POST /api/users/login` menerima email dan password. Jika kredensial valid, server membuat session dan mengembalikan token UUID:

```json
{
  "email": "aabil@localhost",
  "password": "rahasia"
}
```

Login berhasil mengembalikan HTTP `200` dengan body `{ "data": "<uuid-token>" }`. Token mentah hanya dikembalikan kepada client; tabel `sessions` menyimpan SHA-256 token, `user_id`, dan waktu pembuatan. Email yang tidak ditemukan maupun password yang salah menghasilkan HTTP `401` dengan body `{ "error": "Email atau password salah" }`.

Setelah menambahkan schema session, buat dan terapkan migrasi menggunakan `bun run db:generate` dan `bun run db:migrate`.

## Pemeriksaan

```bash
bun run test
bun run typecheck
bun run build
```

## Struktur Utama

```text
src/
  app.ts              # Definisi route ElysiaJS
  config.ts           # Konfigurasi runtime dan validasi environment
  index.ts            # Entry point server
  db/
    index.ts          # Koneksi Drizzle/MySQL
    schema.ts         # Schema Drizzle users dan sessions
  routes/
    users-route.ts    # Endpoint dan validasi registrasi
  services/
    users-service.ts  # Logika registrasi, login, dan hashing password
tests/
  app.test.ts         # Test health check dan registrasi
drizzle.config.ts     # Konfigurasi Drizzle Kit
```

Logout, expiry/rotasi session, middleware autentikasi, verifikasi email, dan pengelolaan profil belum termasuk.
