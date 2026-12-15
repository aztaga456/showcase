# Publish mini showcase ke internet (gratis)

File aplikasi: `index.html` (single file, zero dependency, jalan offline).
Data admin disimpan di `localStorage` browser dengan key `mslb:v1:data` — tidak ada
server, tidak ada `fetch`, tidak ada resource eksternal.

## Langkah publish

1. Buka `index.html` di Chrome/Safari (boleh dari `file://`).
2. Tap **Admin** → masukkan PIN (PIN awal `1234`) → **segera ganti** di tab
   **Pengaturan › Keamanan**.
3. Isi produk di tab **Produk** (foto dikecilkan otomatis: 900px × q0.8 → 900px q0.6 →
   720px q0.6 → 560px q0.5 → 450px q0.5, berhenti saat ≤ 200 KB).
4. Tab **Data** → **Ekspor HTML Publik**. Browser mengunduh `index.html` baru —
   file inilah yang dipublikasikan, bukan file kerja ini.
5. Buka <https://app.netlify.com/drop>, tarik file hasil ekspor ke halaman itu.
   Selesai — dapat URL publik yang bisa dipasang di bio TikTok.
   (Alternatif: GitHub Pages / Cloudflare Pages, unggah file yang sama.)

## Yang perlu diketahui tentang file hasil ekspor

- **PIN tidak pernah ikut diekspor.** Seed di dalam file publik hanya berisi data
  tampilan: `settings` tanpa `pin`, dan produk yang `visible` saja. Hash PIN
  `{salt,hash}` bisa di-brute-force offline, jadi tidak boleh berada di HTML publik.
- Layer/modal dan toast yang sedang terbuka tidak ikut tersalin ke file ekspor.
- **Data lokal selalu menang.** Kalau kamu membuka file hasil ekspor di perangkat
  yang sudah punya data admin, yang dipakai tetap data di `localStorage`; file
  ekspor hanya cadangan. Bila isinya berbeda, muncul toast kecil
  "Data lokal dipakai (file ini berisi snapshot publik)" — tidak ada dialog
  yang menghalangi.
- Simpan file JSON backup (tab **Data › Ekspor JSON**) terpisah dari file HTML.
  JSON backup adalah satu-satunya salinan lengkap (termasuk produk yang
  disembunyikan dan PIN).

## Impor ulang

- **Gabung**: produk baru masuk di bawah produk lokal, `order` dari file impor
  diabaikan. Produk dengan ID sama diperbarui di tempat.
- **Ganti**: semua produk & pengaturan diganti isi file, tetapi PIN admin yang
  sedang aktif tidak pernah diubah oleh impor.
- Produk yang datanya tidak lengkap (nama kosong, harga tidak valid, link bukan
  `https://`) tidak diimpor dan daftarnya ditampilkan di dialog impor. Saat boot,
  produk rusak dilaporkan lewat toast "N produk tidak bisa dibaca."

## PIN & rate limit

- Salah PIN 5× → terkunci 30 detik. Setiap percobaan gagal diberi jeda progresif
  300 ms × jumlah percobaan.
- Penghitung percobaan tetap jalan di memori walaupun `localStorage.setItem` gagal
  (private mode / kuota penuh), jadi rate limit tidak bisa diakali dengan
  memblokir storage.
