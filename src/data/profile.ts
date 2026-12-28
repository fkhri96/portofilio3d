export type ProjectCategory = 'web' | 'si' | 'ai' | 'game'

export interface ProjectShot {
  src: string
  caption: string
}

export interface LayerItem {
  id: 'ui' | 'database' | 'backend' | 'frontend' | 'deploy'
  name: string
  text: string
  detail: string
}

export interface Project {
  id: string
  number: string
  title: string
  kind: string
  category: ProjectCategory
  summary: string
  problem: string
  solution: string
  result: string
  tech: string[]
  /** Left out when no picture of the project exists; its title is set on the cover instead */
  image?: string
  shots?: ProjectShot[]
  /** Address of the live demo; empty until there is one, and then the project is not a link */
  demo: string
  repo?: string
  badge: string
  /** The place on the journey that tells this project's story */
  place?: ProjectPlace
  layers?: LayerItem[]
}

export type ProjectPlace = 'worldWeb' | 'worldAi' | 'kelok9' | 'worldRoblox'

export interface SkillGate {
  id: string
  number: string
  title: string
  subtitle: string
  accent: string
  items: string[]
  routeLog: { method: 'GET' | 'POST'; path: string; via: string; code: number; ms: number }
}

export interface EducationItem {
  title: string
  detail: string
  current?: boolean
}

export interface CertificateItem {
  id: string
  number: string
  title: string
  category: string
  issuer: string
  description: string
  image?: string
  verifyUrl?: string
  comingSoon?: boolean
}

export const PROFILE = {
  identity: {
    name: 'Alhady Fakhri Algayansyah',
    nickname: 'Ael',
    handle: '@fkhri96',
    role: 'Full-Stack Developer & Roblox World Builder',
    roles: ['Full-Stack Developer', 'Back-End Laravel Dev', 'Frontend React Dev', 'Roblox World Builder'],
    location: 'Boyolali, Jawa Tengah',
    campus: 'S1 Teknik Informatika · Universitas Boyolali',
    year: 'Angkatan 2026',
    headline: 'Membangun aplikasi web utuh dari database hingga antarmuka, serta dunia game di Roblox Studio.',
    aboutParagraphs: [
      'Halo! Saya lahir di Bekasi, Jawa Barat, dengan darah dan orang tua asli Sumatera Barat (Padang) — yang saya abadikan lewat Menara Jam Gadang 3D di pelataran ini.',
      'Sejak kecil hingga kuliah saya menempuh pendidikan di Boyolali, Jawa Tengah, dan kini kuliah S1 Teknik Informatika di Universitas Boyolali (angkatan 2026) sambil membangun aplikasi web utuh (Laravel, MySQL, React, Next.js, Midtrans, Gemini AI) serta dunia game di Roblox Studio.',
    ],
    portrait: '/assets/foto-portrait.jpg',
    avatar: '/assets/foto-profil.jpg',
    cvUrl: '/cv.pdf',
  },

  contacts: {
    email: 'fakhri3d891@gmail.com',
    whatsapp: '6289529026711',
    whatsappLabel: '+62 895-2902-6711',
    telegram: 'Ririiah',
    github: 'https://github.com/fkhri96',
    instagram: 'https://instagram.com/ryalwaysv2',
    tiktok: 'https://www.tiktok.com/@ririiahhh',
    telegramUrl: 'https://t.me/Ririiah',
  },

  spotify: {
    playlistId: '3RTYzxeTg9Nn7V6vf6TW0M',
    uri: 'spotify:playlist:3RTYzxeTg9Nn7V6vf6TW0M',
    url: 'https://open.spotify.com/playlist/3RTYzxeTg9Nn7V6vf6TW0M',
    title: 'Playlist Ngoding Ael',
  },

  stats: [
    { value: '8', label: 'Proyek Pilihan', note: 'Web, SI, AI & Game' },
    { value: '20+', label: 'Teknologi', note: 'Backend, Frontend, Luau' },
    { value: '2026', label: 'Universitas Boyolali', note: 'S1 Teknik Informatika' },
  ],

  projects: [
    {
      id: 'absensi-kampus',
      number: '01',
      title: 'Absensi Kampus',
      kind: 'Sistem Informasi · Presensi QR',
      category: 'si',
      summary:
        'Sistem presensi perkuliahan dengan dashboard untuk Admin, Dosen, dan Mahasiswa. Dosen membuka sesi kelas, mahasiswa memindai QR Code dari HP dan mengunggah foto, lalu rekap kehadiran tersusun otomatis.',
      problem:
        'Presensi manual di kelas rawan titip absen dan menyita waktu saat merekap kehadiran akhir semester.',
      solution:
        'Aplikasi Laravel dan MySQL dengan hak akses tiga peran, pemindaian QR Code, dan validasi unggah foto saat presensi.',
      result:
        'Sudah online. Rekap kehadiran tersusun sendiri dan bisa dicek kapan saja oleh dosen maupun admin.',
      tech: ['Laravel', 'MySQL', 'Bootstrap 5', 'SweetAlert2'],
      image: '/assets/projects/absensi-kampus.jpg',
      demo: 'https://absensikampusuby.gt.tc/?i=1',
      repo: 'https://github.com/fkhri96/absensi',
      badge: 'Live',
      place: 'worldWeb',
      layers: [
        { id: 'ui', name: 'Alur presensi', text: 'Dosen membuka sesi kelas, QR Code tampil, mahasiswa memindainya dari HP.', detail: 'Tiga peran, satu alur yang sama.' },
        { id: 'database', name: 'Data di MySQL', text: 'Akun, sesi kelas, dan kehadiran tersimpan di satu database.', detail: 'Rekap dibaca langsung dari data yang sama.' },
        { id: 'backend', name: 'Laravel multi-role', text: 'Hak akses Admin, Dosen, dan Mahasiswa, plus validasi unggah foto saat presensi.', detail: 'Setiap peran hanya melihat bagiannya.' },
        { id: 'frontend', name: 'Dashboard Bootstrap 5', text: 'Setiap peran punya dashboard sendiri, dengan notifikasi SweetAlert2.', detail: 'Dibuka dari laptop maupun HP.' },
        { id: 'deploy', name: 'Sudah online', text: 'Bisa langsung dicoba lewat tombol Live Demo.', detail: 'Rekap kehadiran tersusun otomatis.' },
      ],
    },
    {
      id: 'asisten-belajar-ai',
      number: '02',
      title: 'Asisten Belajar AI',
      kind: 'Web App · AI',
      category: 'ai',
      summary:
        'Ael meringkas teks, PDF, DOCX, artikel, video YouTube, dan rekaman suara dengan Gemini AI, lalu bisa ditanyai tentang isinya lengkap dengan nomor halaman sumber.',
      problem:
        'Materi kuliah berupa PDF panjang, rekaman, atau video YouTube sering memakan waktu lama untuk dicari poin intinya.',
      solution:
        'Membangun asisten belajar berbasis Next.js, Supabase, dan Gemini API dengan 4 mode ringkasan (Poin Penting, TL;DR, Action Items, Penjelasan Sederhana) serta Tanya Bebas.',
      result:
        'Mampu meringkas dokumen hingga puluhan ribu karakter lengkap dengan sitasi halaman, riwayat, folder, ekspor PDF, dan mode gelap/terang.',
      tech: ['Next.js', 'React', 'TypeScript', 'Supabase', 'Gemini API', 'Tailwind CSS'],
      image: '/assets/projects/asisten-belajar-ai.jpg',
      shots: [
        { src: '/assets/projects/asisten-belajar-ai/landing-gelap.jpg', caption: 'Halaman depan · contoh catatan rapat diringkas jadi Poin Penting' },
        { src: '/assets/projects/asisten-belajar-ai/landing-terang.jpg', caption: 'Halaman depan · tema terang' },
        { src: '/assets/projects/asisten-belajar-ai/sorotan.jpg', caption: 'Demo sorotan · bagian penting ditandai' },
        { src: '/assets/projects/asisten-belajar-ai/masuk.jpg', caption: 'Login · email, Google, OTP, atau mode tamu' },
        { src: '/assets/projects/asisten-belajar-ai/mode-ringkasan.jpg', caption: 'Pilihan mode ringkasan & Tanya Bebas' },
        { src: '/assets/projects/asisten-belajar-ai/hasil-ringkasan.jpg', caption: 'Hasil ringkasan PDF 40 ribu karakter dengan nomor halaman' },
      ],
      demo: 'https://asistenael.vercel.app/',
      repo: 'https://github.com/fkhri96',
      badge: 'Live',
      place: 'worldAi',
      layers: [
        { id: 'ui', name: 'Workspace Next.js', text: 'Upload PDF, DOCX, link YouTube, atau audio sekali klik.', detail: 'TypeScript + Tailwind CSS, dark & light.' },
        { id: 'database', name: 'Supabase Auth & DB', text: 'Login Google, email, OTP, mode tamu, folder & koleksi.', detail: 'Riwayat belajar tersimpan rapi per akun.' },
        { id: 'backend', name: 'Pipeline Gemini AI', text: 'Ekstraksi teks panjang dan pemetaan nomor halaman sumber.', detail: 'Konteks tetap akurat saat ditanya.' },
        { id: 'frontend', name: '4 Mode + Tanya Bebas', text: 'Poin Penting, TL;DR, Action Items, Penjelasan Sederhana.', detail: 'Ditambah fitur ekspor ringkasan ke PDF.' },
        { id: 'deploy', name: 'Online di Vercel', text: 'Langsung dapat dicoba publik di asistenael.vercel.app.', detail: 'Cepat diakses di desktop maupun HP.' },
      ],
    },
    {
      id: 'ael-store',
      number: '03',
      title: 'Ael Store',
      kind: 'Web App · Top-Up Otomatis',
      category: 'web',
      summary:
        'AelSTR, toko top-up game otomatis dengan arsitektur terpisah: backend Laravel menyediakan REST API, frontend React memanggilnya, lengkap dengan OTP email dan pembayaran Midtrans.',
      problem:
        'Transaksi top-up manual lambat, rawan salah catat, dan menyulitkan verifikasi pembayaran saat pesanan ramai.',
      solution:
        'Memisahkan frontend React dan backend Laravel REST API dengan autentikasi OTP email serta webhook Midtrans untuk memproses status pesanan otomatis.',
      result:
        'Alur beli hingga pembayaran terverifikasi otomatis dengan struktur API yang bersih dan mudah dikembangkan.',
      tech: ['Laravel', 'REST API', 'React', 'Midtrans', 'MySQL'],
      image: '/assets/projects/aelstr.jpg',
      demo: '',
      repo: 'https://github.com/fkhri96',
      badge: 'Web App',
      place: 'kelok9',
      layers: [
        { id: 'ui', name: 'Antarmuka React', text: 'Katalog game, pilih nominal, dan keranjang cepat.', detail: 'SPA responsif yang memanggil JSON API.' },
        { id: 'database', name: 'Skema MySQL', text: 'Relasi user, produk, transaksi, dan log webhook.', detail: 'Migration & Eloquent ORM terstruktur.' },
        { id: 'backend', name: 'Laravel REST API', text: 'Endpoint order, validasi request, dan keamanan OTP email.', detail: 'Arsitektur terpisah dari frontend.' },
        { id: 'frontend', name: 'Integrasi Midtrans', text: 'Pembayaran otomatis QRIS/VA dengan callback status.', detail: 'Tanpa pengecekan bukti transfer manual.' },
        { id: 'deploy', name: 'Siap Produksi', text: 'Pipeline order real-time dari checkout sampai sukses.', detail: 'Status pesanan tersinkron otomatis.' },
      ],
    },
    {
      id: 'treasure-hunting',
      number: '04',
      title: 'Treasure Hunting',
      kind: 'Game · Roblox · Kolaborasi',
      category: 'game',
      summary:
        'Game Roblox hasil kolaborasi: berburu harta karun di Area Gali berlapis, lengkap dengan gunung air terjun, Gudang Supri, Bengkel Garo, Captain Finn, dan Excavation Reset. Saya ikut membangun map-nya.',
      problem:
        'Pemain membutuhkan pulau starter yang mudah dinavigasi dengan landmark jelas agar alur menggali, menitip barang, dan upgrade terasa intuitif.',
      solution:
        'Ikut membangun map Starter Island berisi gunung air terjun, sungai berjembatan, plaza tengah, Gudang Supri, Bengkel Garo, pelabuhan, serta zona gali berlapis.',
      result:
        'Dunia multiplayer yang padu antara visual landmark, sistem siang-malam, dan mekanik Excavation Reset.',
      tech: ['Roblox Studio', 'Lua (Luau)', 'Map Design', 'NPC & Quest', 'Multiplayer'],
      image: '/assets/projects/treasure-hunting.jpg',
      shots: [
        { src: '/assets/projects/treasure-hunting.jpg', caption: 'Ilustrasi map · Starter Island dari atas' },
        { src: '/assets/projects/treasure-hunting/air-terjun.jpg', caption: 'In-game · air terjun, jembatan & HUD Excavation Reset' },
        { src: '/assets/projects/treasure-hunting/plaza-gudang.jpg', caption: 'In-game · plaza tengah: Gudang Supri & Captain Finn' },
        { src: '/assets/projects/treasure-hunting/bengkel-garo.jpg', caption: 'In-game · Bengkel Garo saat fase Site Sealed' },
        { src: '/assets/projects/treasure-hunting/dialog-supri.jpg', caption: 'In-game · dialog Supri: titip, ambil & upgrade Gudang' },
      ],
      demo: '',
      badge: 'Kolaborasi',
      place: 'worldRoblox',
    },
    {
      id: 'kampung-pancing',
      number: '05',
      title: 'Kampung Pancing & Tani',
      kind: 'Game · Roblox Studio',
      category: 'game',
      summary:
        'Game simulator santai bertema Nusantara di Roblox: memancing, bertani, jual hasil, upgrade alat, siang-malam, cuaca, quest, dan leaderboard dengan Luau & Rojo.',
      problem:
        'Membangun dunia game yang terasa hidup butuh keselarasan antara tata letak map 3D, siklus waktu, ekonomi, dan persistensi data pemain.',
      solution:
        'Merancang map danau pancing & kebun Nusantara di Roblox Studio lalu mengelola seluruh skrip Luau (ekonomi, quest, cuaca, leaderboard) secara modular memakai Rojo.',
      result:
        'Loop permainan santai yang lengkap dan arsitektur skrip yang rapi untuk dikembangkan bersama.',
      tech: ['Lua (Luau)', 'Roblox Studio', 'Rojo', 'Map Design'],
      demo: '',
      repo: 'https://github.com/fkhri96/kampun-pancing-dan-tani-roblox',
      badge: 'Game',
    },
    {
      id: 'lapor-desa',
      number: '06',
      title: 'Lapor Desa',
      kind: 'Sistem Informasi · Desa Cepogo',
      category: 'si',
      summary:
        'Website layanan Desa Cepogo: pengumuman, layanan online, dan pengaduan warga, dengan halaman login khusus perangkat desa untuk mengelola informasi.',
      problem:
        'Informasi desa dan aduan warga sering tersebar di banyak grup pesan sehingga sulit dilacak status tindak lanjutnya.',
      solution:
        'Menyediakan portal terpadu berbasis Laravel & MySQL untuk pengumuman resmi, pengajuan layanan, dan kotak pengaduan.',
      result:
        'Warga lebih mudah mengakses info desa dan perangkat desa punya panel manajemen terpusat.',
      tech: ['Laravel', 'MySQL', 'Bootstrap'],
      image: '/assets/projects/lapor_desa.jpg',
      demo: '',
      repo: 'https://github.com/fkhri96',
      badge: 'Source',
    },
    {
      id: 'catatan-guru',
      number: '07',
      title: 'Catatan Guru',
      kind: 'Web App · Pendidikan',
      category: 'web',
      summary:
        'Aplikasi web bagi guru untuk mencatat dan mengelola jurnal kegiatan mengajar dengan akun login sehingga data tiap pengajar tersimpan rapi di database.',
      problem:
        'Jurnal mengajar di buku fisik mudah terselip dan sulit dicari kembali saat penyusunan laporan.',
      solution:
        'Membangun web pencatatan sederhana dengan autentikasi akun dan penyimpanan terstruktur di MySQL.',
      result:
        'Catatan kegiatan mengajar tersusun rapi per tanggal dan mudah ditinjau ulang kapan saja.',
      tech: ['Laravel', 'MySQL', 'Bootstrap'],
      image: '/assets/projects/catatanguru.jpg',
      demo: '',
      repo: 'https://github.com/fkhri96',
      badge: 'Source',
    },
    {
      id: 'hand-effects',
      number: '08',
      title: 'Hand Effects',
      kind: 'Eksperimen · Computer Vision',
      category: 'ai',
      summary:
        'Efek visual interaktif berbasis kamera yang melacak 21 titik landmark jari tangan secara real-time menggunakan Python, OpenCV, dan MediaPipe.',
      problem:
        'Mengeksplorasi interaksi berbasis gestur tangan secara real-time tanpa perangkat sensor khusus.',
      solution:
        'Menggabungkan deteksi landmark MediaPipe dengan rendering efek visual real-time melalui OpenCV.',
      result:
        'Pelacakan gestur mulus di 30 FPS dengan visualisasi responsif mengikuti gerakan jari.',
      tech: ['Python', 'OpenCV', 'MediaPipe'],
      demo: '',
      repo: 'https://github.com/fkhri96',
      badge: 'Eksperimen',
    },
  ] as Project[],

  skillGates: [
    {
      id: 'backend',
      number: '01',
      title: 'Back-End & API',
      subtitle: 'Fondasi server, routing, auth & otomasi',
      accent: '#f97316',
      items: ['PHP', 'Laravel 10/12', 'REST API', 'CodeIgniter', 'Node.js', 'Auth & OTP'],
      routeLog: { method: 'GET', path: '/api/presensi', via: 'Laravel → Sanctum', code: 200, ms: 34 },
    },
    {
      id: 'database',
      number: '02',
      title: 'Database & Data',
      subtitle: 'Relasi tabel rapi untuk aplikasi yang bertumbuh',
      accent: '#38bdf8',
      items: ['MySQL', 'Eloquent ORM', 'Supabase', 'Migration & Seeder', 'DataStore Luau'],
      routeLog: { method: 'GET', path: '/api/catatan', via: 'Eloquent → MySQL', code: 200, ms: 26 },
    },
    {
      id: 'integrations',
      number: '03',
      title: 'Integrasi & AI',
      subtitle: 'Menghubungkan sistem ke pembayaran, AI, dan bot',
      accent: '#a78bfa',
      items: ['Midtrans Payment', 'Gemini API', 'OpenAI API', 'WhatsApp Bot (Baileys)', 'OpenCV & MediaPipe'],
      routeLog: { method: 'POST', path: '/api/topup', via: 'Laravel → Midtrans', code: 201, ms: 82 },
    },
    {
      id: 'frontend',
      number: '04',
      title: 'Frontend & UI',
      subtitle: 'Antarmuka responsif dan interaktif di browser',
      accent: '#22d3ee',
      items: ['React', 'Next.js', 'TypeScript', 'JavaScript', 'Tailwind CSS', 'Bootstrap 5', 'HTML5 & CSS/SCSS'],
      routeLog: { method: 'POST', path: '/api/summary', via: 'Next.js → Gemini', code: 200, ms: 410 },
    },
    {
      id: 'game',
      number: '05',
      title: 'Game & Tools',
      subtitle: 'Merancang map 3D, skrip game, dan workflow deploy',
      accent: '#4ade80',
      items: ['Roblox Studio', 'Lua (Luau)', 'Rojo', 'Git & GitHub', 'Vercel & Netlify', 'Figma', 'Python & C++'],
      routeLog: { method: 'POST', path: '/api/auth/otp', via: 'Queue → WA Bot', code: 202, ms: 19 },
    },
  ] as SkillGate[],

  education: [
    { title: 'Universitas Boyolali', detail: 'S1 Teknik Informatika · 2026 – sekarang (Semester 1)', current: true },
    { title: 'SMK Muhammadiyah Boyolali', detail: 'Pendidikan menengah kejuruan' },
    { title: 'SMP Negeri 3 Mojosongo', detail: 'Sekolah menengah pertama' },
    { title: 'SD Negeri 3 Mudal', detail: 'Sekolah dasar' },
  ] as EducationItem[],

  boyolaliNotes: [
    { name: 'Bekasi, Jawa Barat', desc: 'Kota kelahiran yang menjadi titik awal perjalanan hidup saya.' },
    { name: 'Padang, Sumatera Barat (Jam Gadang)', desc: 'Akar keluarga & orang tua asli Minang — simbol semangat merantau dan berkarya.' },
    { name: 'Boyolali, Jawa Tengah', desc: 'Tempat tumbuh, bersekolah (SD–SMK), hingga kuliah S1 Teknik Informatika di Universitas Boyolali.' },
  ],

  certificates: [
    {
      id: 'php-laravel',
      number: '01',
      title: 'PHP & Laravel',
      category: 'Back-End',
      issuer: 'Segera ditambahkan',
      description: 'Slot untuk sertifikat kursus atau pelatihan PHP dan Laravel: routing, Eloquent, autentikasi, dan REST API.',
      comingSoon: true,
    },
    {
      id: 'db-sql',
      number: '02',
      title: 'Database & SQL',
      category: 'Database',
      issuer: 'Segera ditambahkan',
      description: 'Slot untuk sertifikat perancangan database relasional, MySQL, dan optimasi query SQL.',
      comingSoon: true,
    },
    {
      id: 'api-payment',
      number: '03',
      title: 'REST API & Payment',
      category: 'API & Integrasi',
      issuer: 'Segera ditambahkan',
      description: 'Slot untuk sertifikat pembuatan REST API dan integrasi payment gateway seperti Midtrans.',
      comingSoon: true,
    },
    {
      id: 'git-github',
      number: '04',
      title: 'Git & GitHub',
      category: 'Tools',
      issuer: 'Segera ditambahkan',
      description: 'Slot untuk sertifikat version control dan kolaborasi kode memakai Git dan GitHub.',
      comingSoon: true,
    },
    {
      id: 'ai-dev',
      number: '05',
      title: 'AI untuk Developer',
      category: 'AI',
      issuer: 'Segera ditambahkan',
      description: 'Slot untuk sertifikat pemanfaatan AI API (Gemini / OpenAI) di dalam aplikasi web.',
      comingSoon: true,
    },
    {
      id: 'seminar-uby',
      number: '06',
      title: 'Seminar & Pelatihan',
      category: 'Kampus',
      issuer: 'Segera ditambahkan',
      description: 'Slot untuk sertifikat seminar, workshop, dan kegiatan teknologi di Universitas Boyolali.',
      comingSoon: true,
    },
  ] as CertificateItem[],
} as const

export function projectAt(place: ProjectPlace): Project {
  const found = PROFILE.projects.find((p) => p.place === place)
  if (!found) throw new Error(`Missing project for ${place}`)
  return found
}

/** Places that tell a project, in the order the journey passes them */
export const PROJECT_PLACES: readonly ProjectPlace[] = ['worldWeb', 'worldAi', 'kelok9', 'worldRoblox']

export function whatsappUrl(text: string): string {
  return `https://wa.me/${PROFILE.contacts.whatsapp}?text=${encodeURIComponent(text)}`
}
