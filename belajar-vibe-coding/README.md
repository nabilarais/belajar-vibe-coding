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

## User yang Sedang Login

Endpoint `POST /api/users/current` memerlukan UUID mentah dari respons login pada header `Authorization`. Server menghitung SHA-256 token tersebut untuk mencari session dan mengembalikan hanya profil publik user:

```bash
curl -X POST http://localhost:3000/api/users/current \
  -H "Authorization: Bearer <uuid-token>"
```

Token tanpa session yang cocok mengembalikan HTTP `401` dengan body `{ "error": "Unauthorized" }`. Password, hash token, dan detail session tidak disertakan dalam respons.

## Logout User

Endpoint `POST /api/users/logout` mencabut session untuk token UUID mentah dari respons login:

```bash
curl -X POST http://localhost:3000/api/users/logout \
  -H "Authorization: Bearer <uuid-token>"
```

Logout berhasil mengembalikan HTTP `200` dengan body `{ "data": "OK" }` dan menghapus hanya session dengan token tersebut. Header yang hilang/tidak valid, token yang tidak dikenal, atau token yang sudah dicabut mengembalikan HTTP `401` dengan body `{ "error": "Unauthorized" }`. Session lain milik user yang sama tetap aktif.

## Dokumentasi API (Swagger)

Setelah aplikasi berjalan, buka Swagger UI di [http://localhost:3000/swagger](http://localhost:3000/swagger). Spesifikasi OpenAPI JSON tersedia di [http://localhost:3000/swagger/json](http://localhost:3000/swagger/json).

Pilih **Authorize** dan masukkan UUID token mentah dari respons login untuk mencoba endpoint `/api/users/current` dan `/api/users/logout`. UI akan mengirimnya sebagai Bearer token. Halaman dokumentasi dapat dibuka tanpa login, tetapi endpoint yang dilindungi tetap memerlukan token valid.

Dokumentasi dibuat dari schema dan metadata route Elysia. Saat kontrak API berubah, perbarui schema, status response, deskripsi, dan contoh pada route terkait.

## Pemeriksaan

```bash
bun run test
bun run typecheck
bun run build
```

Tes integrasi yang memakai MySQL dilewati secara default. Jalankan secara eksplisit dengan konfigurasi `DATABASE_*` yang mengarah ke database khusus testing:

```bash
RUN_DATABASE_INTEGRATION_TESTS=true bun test tests
```

Tes integrasi membuat akun sementara dengan email unik, membersihkan data yang cocok sebelum skenario, lalu menghapus user dan session setelah selesai.

## Struktur Utama

```text
src/
  app.ts              # Komposisi aplikasi dan konfigurasi Swagger/OpenAPI
  config.ts           # Konfigurasi runtime dan validasi environment
  index.ts            # Entry point server
  db/
    index.ts          # Koneksi Drizzle/MySQL
    schema.ts         # Schema Drizzle users dan sessions
  routes/
    users-route.ts    # Endpoint registrasi, login, current user, dan logout
  services/
    users-service.ts  # Logika registrasi, login, session, logout, dan hashing
tests/
  app.test.ts         # Test API dan dokumentasi Swagger/OpenAPI
  users.integration.test.ts # Integrasi registrasi dan login dengan MySQL
  logout.integration.test.ts # Integrasi current user dan logout dengan MySQL
drizzle.config.ts     # Konfigurasi Drizzle Kit
```

Logout, expiry/rotasi session, middleware autentikasi, verifikasi email, dan pengelolaan profil belum termasuk.
