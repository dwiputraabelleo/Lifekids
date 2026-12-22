# Katalog Alat Peraga LifeKids

Website katalog sederhana agar guru bisa mencari **kode** dan **judul** alat peraga (Gambar Flanel, Gambar Peraga, Gambar Print) tanpa scroll Excel.

- Pencarian langsung saat mengetik: kode (`H 006`, `h6`, `Pel 6`) atau judul (`menara babel`).
- Tab kategori: Semua, Gambar Flanel, Gambar Peraga, Gambar Print.
- Foto alat peraga (kalau sudah ada) dan tombol **Salin kode**.
- Ringan, tanpa login untuk guru, tanpa server dan tanpa API. Cukup hosting file statis.
- **Mode Edit** untuk admin: tambah, ubah, hapus item, dan upload foto langsung dari website.

## Struktur

```
index.html            halaman utama
config.js             judul situs dan PIN admin  <- ganti PIN di sini
data/data.js          seluruh data katalog
images/               foto alat peraga
assets/               CSS, JavaScript, ikon, dan font (Baloo 2 & Atkinson Hyperlegible, lisensi SIL OFL)
tools/xlsx_ke_data.py buat ulang data/data.js dari file Excel
```

## Publikasi (GitHub Pages)

1. Ganti `pinAdmin` di `config.js`.
2. Push folder ini ke repo GitHub:
   ```bash
   git init
   git add .
   git commit -m "Katalog alat peraga"
   git branch -M main
   git remote add origin https://github.com/<akun>/<repo>.git
   git push -u origin main
   ```
3. Di GitHub buka **Settings → Pages**, pilih *Deploy from a branch*, branch `main`, folder `/ (root)`, lalu **Save**.
4. Setelah 1–2 menit, website ada di `https://<akun>.github.io/<repo>/`. Link ini yang dibagikan ke guru.

Bisa juga di-hosting di Netlify, Cloudflare Pages, GitLab Pages, atau web server biasa (IIS/Nginx/Apache): cukup salin semua file. `index.html` juga bisa dibuka langsung di komputer tanpa server.

## Cara edit data (Mode Edit)

1. Buka website, klik **Mode Edit** di bagian bawah halaman (atau buka alamat `.../#admin`), lalu masukkan PIN.
2. Tambah, edit, atau hapus item. Foto bisa di-upload dari HP atau laptop dan otomatis dikecilkan.
3. Perubahan langsung tersimpan **di browser itu saja** sebagai draft. Guru lain belum melihatnya.
4. Klik **Unduh untuk publikasi**. File ZIP berisi `data/data.js` dan foto baru akan terunduh.
5. Ekstrak ZIP ke folder repo (timpa file yang ada), lalu commit dan push:
   ```bash
   git add data images
   git commit -m "Update katalog"
   git push
   ```
   Tanpa git di komputer: buka repo di GitHub → folder `data` → **Add file → Upload files**, upload `data.js`. Lakukan hal yang sama di folder `images` untuk foto baru.
6. Setelah website diperbarui, draft di browser admin otomatis dibersihkan saat Mode Edit dibuka lagi.

**Kenapa harus upload ke git?** Website ini sengaja dibuat tanpa server/API. Satu-satunya tempat menyimpan data untuk semua orang adalah file di repo, jadi publikasi dilakukan lewat commit.

**Tentang PIN:** PIN hanya pengaman ringan dan tetap terlihat di kode sumber. Keamanan sebenarnya ada di repo git: walaupun ada orang lain yang masuk Mode Edit, perubahannya hanya tersimpan di browser orang itu dan tidak mengubah katalog yang dilihat guru. Hanya orang yang punya akses push ke repo yang bisa mempublikasikan perubahan.

## Menambah foto secara manual

Simpan foto di folder `images/` (sebaiknya JPG, lebar maksimal sekitar 1000 px), lalu isi kolom `gambar` item tersebut di `data/data.js`, contoh:

```js
{"id": "peraga-h-006", "kategori": "peraga", "kode": "H 006", "judul": "Manusia Membangun Menara di Sinear - Menara Babel", "gambar": "images/peraga-h-006.jpg"}
```

Foto lama yang sudah tidak dipakai boleh dihapus dari folder `images/`.

## Buat ulang data dari Excel

Kalau daftar diperbarui di Excel, jalankan:

```bash
pip install openpyxl
python tools/xlsx_ke_data.py "Alat_Peraga_LK.xlsx"
```

Setiap sheet menjadi satu kategori, dan data dibaca mulai dari baris header `KODE | JUDUL`. Foto yang sudah terpasang tetap dipertahankan (dicocokkan lewat kategori dan kode). Simpan file Excel dari Excel atau LibreOffice dulu supaya hasil rumus kode ikut tersimpan.
