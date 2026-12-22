// Pengaturan website. Ubah sesuai kebutuhan, lalu commit ke git.
window.KATALOG_CONFIG = {
  judulSitus: "Katalog Alat Peraga LifeKids",
  subjudul: "Cari kode dan judul alat peraga untuk kelas",

  // PIN untuk masuk Mode Edit. GANTI sebelum dipublikasikan.
  // Catatan: PIN ini hanya pengaman ringan (tetap terlihat di kode sumber).
  // Perubahan dari Mode Edit hanya tersimpan di browser admin sampai file
  // data/data.js yang baru di-upload ke repo git, jadi pengunjung lain
  // tidak bisa mengubah katalog yang dilihat guru.
  pinAdmin: "123456",

  // Ukuran maksimum gambar yang di-upload lewat Mode Edit (dikompres otomatis).
  gambarMaksPx: 1000,
  kualitasJpeg: 0.8
};
