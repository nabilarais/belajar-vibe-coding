# Backend API Pengguna

Backend API untuk registrasi, login, melihat profil user yang sedang login, dan logout. Aplikasi menggunakan Bun dan Elysia untuk HTTP API, Drizzle ORM untuk akses database MySQL, serta bcrypt untuk menyimpan password dengan aman.

## Teknologi

| Teknologi/library | Fungsi |
| --- | --- |
| Bun | Runtime JavaScript/TypeScript, package manager, dan test runner |
| TypeScript | Bahasa dan pemeriksaan tipe |
| Elysia | Framework HTTP API |
| `@elysia/openapi` | OpenAPI dan antarmuka Swagger UI |
| Drizzle ORM | Query dan pemetaan schema MySQL |
| Drizzle Kit | Pembuatan dan penerapan migrasi |
| mysql2 | Driver koneksi MySQL |
| bcryptjs | Hash dan verifikasi password |

Versi dependency yang digunakan tercantum di `package.json`.

## Arsitektur dan Struktur Folder

`src/app.ts` menyusun aplikasi, mengatur Swagger/OpenAPI, dan mendefinisikan endpoint health check. `src/index.ts` menjalankan server. Route HTTP berada di `src/routes/`, sedangkan aturan bisnis dan akses data berada di `src/services/`.

Ikuti pola nama file `<resource>-route.ts` untuk route dan `<resource>-service.ts` untuk service, misalnya `users-route.ts` dan `users-service.ts`.

```text
src/
  app.ts              # Komposisi aplikasi dan konfigurasi Swagger/OpenAPI
  config.ts
  index.ts
  db/
    index.ts
    schema.ts
  routes/
    users-route.ts
  services/
    users-service.ts
tests/
  app.test.ts         # Test API dan dokumentasi Swagger/OpenAPI
  users.integration.test.ts
  logout.integration.test.ts
drizzle/
  *.sql
  meta/
drizzle.config.ts
package.json
```

## Schema Database

Schema Drizzle didefinisikan di `src/db/schema.ts`; migrasi SQL berada di `drizzle/`.

### `users`

| Kolom | Tipe/aturan | Keterangan |
| --- | --- | --- |
| `id` | Integer, auto-increment, primary key | ID user |
| `name` | Varchar(255), not null | Nama user |
| `email` | Varchar(255), not null, unique | Email yang dinormalisasi ke huruf kecil |
| `password` | Varchar(255), not null | Hash bcrypt dengan cost 12; password asli tidak disimpan |
| `created_at` | Timestamp, default waktu saat ini | Waktu pembuatan user |

### `sessions`

| Kolom | Tipe/aturan | Keterangan |
| --- | --- | --- |
| `id` | Integer, auto-increment, primary key | ID session |
| `token` | Varchar(255), not null, unique | Digest SHA-256 dari UUID token, bukan token mentah |
| `user_id` | Integer, not null, foreign key ke `users.id` | User pemilik session; session dihapus saat user dihapus |
| `created_at` | Timestamp, default waktu saat ini | Waktu pembuatan session |

`sessions.user_id` memiliki index untuk pencarian session per user.
Schema saat ini tidak memiliki waktu kedaluwarsa session; session tetap aktif sampai logout atau user dihapus.

## Persyaratan

- Bun 1.x
- Server MySQL atau kompatibel yang dapat diakses

## Setup Project

1. Pastikan database sudah dibuat dan user database memiliki izin yang dibutuhkan untuk membuat/mengubah tabel saat migrasi.
2. Pasang dependency dan buat file konfigurasi lokal:

   ```bash
   bun install
   cp .env.example .env
   ```

3. Isi `.env` dengan konfigurasi database lokal:

   | Variabel | Wajib | Default/keterangan |
   | --- | --- | --- |
   | `PORT` | Tidak | Port server, default `3000` |
   | `DATABASE_HOST` | Ya untuk akses database | Host MySQL |
   | `DATABASE_PORT` | Tidak | Port MySQL, default `3306` |
   | `DATABASE_USER` | Ya untuk akses database | User MySQL |
   | `DATABASE_PASSWORD` | Ya untuk akses database | Password user MySQL |
   | `DATABASE_NAME` | Ya untuk akses database | Nama database |
   | `DATABASE_CONNECTION_LIMIT` | Tidak | Batas koneksi pool, default `10` |

   Jangan commit `.env` atau credential. File `.env` sudah diabaikan Git.

4. Terapkan migrasi yang tersedia:

   ```bash
   bun run db:migrate
   ```

Saat schema berubah, buat migrasi baru dengan `bun run db:generate`, lalu terapkan dengan `bun run db:migrate`.

## Menjalankan Aplikasi

Mode development dengan hot reload:

```bash
bun run dev
```

Mode biasa:

```bash
bun run start
```

Server berjalan di `http://localhost:3000` secara default. Ubah port dengan `PORT`.

## API yang Tersedia

Semua endpoint user menggunakan prefix `/api`. Body request harus berupa JSON, kecuali endpoint yang hanya menggunakan header.

### Health check

| Method dan endpoint | Keterangan |
| --- | --- |
| `GET /health` | Memastikan server merespons; mengembalikan `200` dan `{ "status": "ok" }`. |
| `GET /health/database` | Memeriksa koneksi database; mengembalikan `200` saat tersedia atau `503` saat gagal. |

### Registrasi — `POST /api/users`

Request:

```json
{
  "name": "Abil",
  "email": "aabil@localhost",
  "password": "rahasia"
}
```

Sukses: HTTP `201`, `{ "data": "OK" }`. Email duplikat menghasilkan HTTP `409`, `{ "error": "Email sudah terdaftar" }`. Input tidak valid menghasilkan HTTP `400`; password lebih dari 72 byte menghasilkan HTTP `400` dengan `{ "error": "Password terlalu panjang" }`. Kegagalan internal menghasilkan HTTP `500` dengan pesan generik. Password disimpan sebagai hash bcrypt.

### Login — `POST /api/users/login`

Request:

```json
{
  "email": "aabil@localhost",
  "password": "rahasia"
}
```

Sukses: HTTP `200`, `{ "data": "<uuid-token>" }`. Simpan token mentah ini di sisi client untuk request terautentikasi. Server hanya menyimpan digest SHA-256 token di `sessions`. Kredensial salah atau email tidak ditemukan menghasilkan HTTP `401`, `{ "error": "Email atau password salah" }`. Input tidak valid menghasilkan HTTP `400`; password lebih dari 72 byte juga menghasilkan HTTP `400` dengan `{ "error": "Password terlalu panjang" }`.

### User saat ini — `POST /api/users/current`

Gunakan token mentah yang diterima saat login:

```bash
curl -X POST http://localhost:3000/api/users/current \
  -H "Authorization: Bearer <uuid-token>"
```

Sukses: HTTP `200` dengan profil publik:

```json
{
  "data": {
    "id": 1,
    "name": "Abil",
    "email": "aabil@localhost",
    "created_at": "2026-12-14T09:00:00.000Z"
  }
}
```

Header/token yang tidak valid atau session yang tidak ditemukan menghasilkan HTTP `401`, `{ "error": "Unauthorized" }`. Kegagalan internal menghasilkan HTTP `500` dengan `{ "error": "Terjadi kesalahan internal" }`. Password dan data session tidak dikirim dalam respons.

### Logout — `POST /api/users/logout`

```bash
curl -X POST http://localhost:3000/api/users/logout \
  -H "Authorization: Bearer <uuid-token>"
```

Sukses: HTTP `200`, `{ "data": "OK" }`. Hanya session yang sesuai dengan token tersebut yang dihapus. Token yang tidak valid, tidak ditemukan, atau sudah logout menghasilkan HTTP `401`, `{ "error": "Unauthorized" }`. Kegagalan internal menghasilkan HTTP `500` dengan `{ "error": "Terjadi kesalahan internal" }`. Logout satu token tidak mencabut session lain milik user yang sama.

## Dokumentasi API (Swagger)

Setelah aplikasi berjalan, buka Swagger UI di [http://localhost:3000/swagger](http://localhost:3000/swagger). Spesifikasi OpenAPI JSON tersedia di [http://localhost:3000/swagger/json](http://localhost:3000/swagger/json).

Pilih **Authorize** dan masukkan UUID token mentah dari respons login untuk mencoba endpoint `/api/users/current` dan `/api/users/logout`. UI akan mengirimnya sebagai Bearer token. Halaman dokumentasi dapat dibuka tanpa login, tetapi endpoint yang dilindungi tetap memerlukan token valid.

Dokumentasi dibuat dari schema dan metadata route Elysia. Saat kontrak API berubah, perbarui schema, status response, deskripsi, dan contoh pada route terkait.

## Test dan Pemeriksaan

Jalankan test route/unit tanpa memerlukan database:

```bash
bun run test
```

Tes integrasi MySQL dilewati secara default. Untuk menjalankannya, arahkan `DATABASE_*` ke database khusus testing dan jalankan:

```bash
RUN_DATABASE_INTEGRATION_TESTS=true bun test tests
```

Skenario integrasi membuat akun dengan email unik, membersihkan data yang cocok sebelum test, lalu menghapus user dan session setelahnya. Jangan arahkan tes integrasi ke database production.

Pemeriksaan tipe dan build:

```bash
bun run typecheck
bun run build
```
