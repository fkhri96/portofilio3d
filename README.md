# Portofolio 3D Ael

![Halaman pembuka: kamar Ael pada malam hari dengan monitor yang mengetik kode](docs/kamar.jpg)

Portofolio web milik Alhady Fakhri Algayansyah (Ael), full-stack developer dan Roblox world builder dari Boyolali, Jawa Tengah.

Isinya satu perjalanan 3D yang digerakkan oleh guliran halaman. Pengunjung mulai dari kamar saya pada malam hari, menembus layar monitor, terbang di atas papan sirkuit di dalam komputer, lalu keluar lewat gapura Boyolali, tempat saya sekolah dan kuliah. Dari sana kamera terbang ke Sumatera Barat, tanah asal orang tua saya, dan berakhir kembali di kamar.

Di Boyolali, Simpang Siaga, dan Kelok 9, bangunannya tersusun sedikit demi sedikit saat halaman digulir. Lima tahap pembangunannya mengikuti cara saya mengerjakan proyek: desain UI, database, backend, frontend, lalu deploy.

## Rute perjalanan

| Perhentian | Waktu | Yang diceritakan |
|---|---|---|
| Kamar | Malam | Perkenalan |
| Kompleks Kabupaten Boyolali | 16.50 | Proyek Absensi Kampus |
| Simpang Siaga, Boyolali | 19.30 | Proyek Asisten Belajar AI |
| Peta 3D Jawa dan Sumatera | Malam sampai pagi | Boyolali, Bekasi, dan Padang dalam hidup saya |
| Kelok 9, Lima Puluh Kota | 10.30 | Proyek Ael Store |
| Air Terjun Baburai, Padang Pariaman | 16.30 | Proyek Treasure Hunting |
| Tepi kolam air terjun | 16.30 | Deretan HP di atas batu, satu untuk tiap proyek |
| Gua di balik air terjun | | Skill dan tech stack, ditulis di papan batu |
| Jam Gadang, Bukittinggi | 18.15 | Riwayat sekolah dan sertifikat |
| Kembali ke kamar | | Galeri foto dan kontak |

| | |
|---|---|
| ![Patung sapi di Kompleks Kabupaten Boyolali yang sedang tersusun](docs/boyolali.jpg) | ![Monumen kuda Simpang Siaga pada malam hari](docs/simpang.jpg) |
| ![Peta 3D malam hari dengan rute dari Boyolali ke Sumatera](docs/peta.jpg) | ![Jembatan layang Kelok 9 di tengah hutan](docs/kelok9.jpg) |
| ![Air Terjun Baburai dilihat dari atas](docs/airterjun.jpg) | ![Gua kapur dengan daftar skill di papan batu](docs/gua.jpg) |

![Deretan HP di atas batu di tepi kolam air terjun, yang terdepan menampilkan Absensi Kampus](docs/hp-proyek.jpg)

![Jam Gadang saat senja, sebagian masih berupa garis rancangan](docs/jamgadang.jpg)

## Detail kecil

- Perangkat pengunjung menentukan pintu masuknya: monitor di komputer, laptop di tablet, dan ponsel di HP.
- Jarum Jam Gadang menunjukkan jam di perangkat pengunjung.
- Jam Gadang juga jalan keluar dari komputer: jarum menitnya berputar satu kali, muka jamnya berganti menjadi baterai di papan sirkuit, lalu kamera terbang mundur sampai keluar dari layar.
- Di tepi kolam ada deretan HP, satu untuk tiap proyek. HP-nya naik satu per satu dari alas batunya, bisa digeser ke kiri dan kanan, dan diklik untuk membuka detailnya. Layarnya menampilkan aplikasinya persis seperti di HP sungguhan.
- Playlist Spotify bisa diputar lewat tombol piringan hitam di menu atas.
- Tahan lalu geser untuk melihat ke segala arah di tiap tempat. Bangunan proyek, foto di dinding kamar, lampu meja, dan jam di Jam Gadang bisa diklik.
- Nama bagian di bangunan proyek (Desain UI, Database, Backend, Frontend, Deploy) membuka tur 3D. Kameranya terbang mendekat, bagian itu tersusun ulang sambil dijelaskan, dan bangunannya bisa diputar ke segala arah. Di Jam Gadang turnya naik tingkat demi tingkat mengikuti riwayat sekolah saya.
- Tombol Classic Mode membuka [portofolio biasa saya](https://portofolio-ael.vercel.app), untuk yang ingin langsung membaca tanpa menggulir perjalanan 3D.
- Saat halaman selesai dimuat, kamarnya masih gelap. Layar monitor, lampu rak, dan lampu meja menyala satu per satu.

## Proyek di dalamnya

| Proyek | Keterangan | Teknologi | Tautan |
|---|---|---|---|
| Absensi Kampus | Presensi kuliah dengan QR Code untuk admin, dosen, dan mahasiswa | Laravel, MySQL, Bootstrap 5 | [Demo](https://absensikampusuby.gt.tc/?i=1) · [Kode](https://github.com/fkhri96/absensi) |
| Asisten Belajar AI | Meringkas PDF, artikel, video YouTube, dan rekaman suara, lengkap dengan nomor halaman sumber | Next.js, Supabase, Gemini API | [Demo](https://asistenael.vercel.app/) · [Kode](https://github.com/fkhri96/asisten_ael) |
| Ael Store | Toko top-up game dengan OTP email dan pembayaran Midtrans | Laravel, React, MySQL | |
| Treasure Hunting | Game Roblox hasil kolaborasi, saya ikut membangun map-nya | Roblox Studio, Luau | |
| Kampung Pancing & Tani | Game simulator memancing dan bertani bertema Nusantara | Roblox Studio, Luau, Rojo | [Kode](https://github.com/fkhri96/kampun-pancing-dan-tani-roblox) |
| Lapor Desa | Pengumuman, layanan online, dan pengaduan warga Desa Cepogo | Laravel, MySQL, Bootstrap | |
| Catatan Guru | Jurnal kegiatan mengajar untuk guru | Laravel, MySQL, Bootstrap | |
| Eduscape Kampus | Aplikasi perkuliahan untuk admin, dosen, dan mahasiswa | Laravel, PHP, Blade | [Kode](https://github.com/fkhri96/eduscape-kampus) |
| Hand Effects | Efek visual yang mengikuti gerakan jari lewat kamera | Python, OpenCV, MediaPipe | [Kode](https://github.com/fkhri96/hand_effects) |

## Dibuat dengan

React 19, TypeScript, Three.js, Vite, dan Lenis untuk guliran halus. Bangunan dan pencahayaannya dibuat di Blender.

| Folder | Isi |
|---|---|
| `src/data` | Profil, proyek, skill, dan kontak |
| `src/film` | Urutan perjalanan dan tahap pembangunan |
| `src/scenes` | Adegan di setiap perhentian |
| `src/world` | Langit, pohon, awan, lampu, dan jam tiap tempat |
| `src/ui` | Teks, menu, dan daftar proyek |

## Menjalankan di komputer

```bash
npm install
npm run dev
```

Model 3D tidak disertakan di repo ini. Situs tetap terbuka dan teksnya bisa dibaca, tetapi latar 3D-nya kosong. Tampilan lengkapnya ada di gambar-gambar di atas.

## Sumber data

- Tekstur, langit, dan pohon: [Poly Haven](https://polyhaven.com) (CC0)
- Citra satelit: NASA Blue Marble, Earth at Night, dan VIIRS
- Ketinggian tanah: AWS Terrain Tiles

## Kontak

[Email](mailto:fakhri3d891@gmail.com) · [GitHub](https://github.com/fkhri96) · [Instagram](https://instagram.com/ryalwaysv2) · [TikTok](https://www.tiktok.com/@ririiahhh) · [Telegram](https://t.me/Ririiah)
