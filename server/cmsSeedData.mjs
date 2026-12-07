export const CMS_SEED_VERSION = 3;

function formatDateId(date) {
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(date);
}

function daysAgo(days) {
  return new Date(Date.UTC(2026, 11, 7, 9, 0, 0) - days * 24 * 60 * 60 * 1000);
}

export const DEFAULT_TAGS = [
  { id: 'tag-1', name: 'Engineering', slug: 'engineering', description: 'Arsitektur sistem, API, dan optimasi performa web modern.', color: '#6366f1' },
  { id: 'tag-2', name: 'Growth', slug: 'growth', description: 'Strategi pertumbuhan pembaca, konversi, dan retensi audiens.', color: '#10b981' },
  { id: 'tag-3', name: 'Design', slug: 'design', description: 'Sistem desain antarmuka, tipografi editorial, dan riset UX.', color: '#f59e0b' },
  { id: 'tag-4', name: 'Newsletter', slug: 'newsletter', description: 'Edisi kurasi mingguan untuk pelanggan email publikasi.', color: '#ef4444' },
  { id: 'tag-5', name: 'Product', slug: 'product', description: 'Pembaruan fitur, peta jalan, dan catatan rilis produk.', color: '#3b82f6' },
  { id: 'tag-6', name: 'AI & Automasi', slug: 'ai-automasi', description: 'Penerapan kecerdasan buatan untuk alur kerja redaksi.', color: '#8b5cf6' },
  { id: 'tag-7', name: 'Frontend', slug: 'frontend', description: 'Teknik CSS modern, aksesibilitas, dan reaktivitas UI.', color: '#06b6d4' },
  { id: 'tag-8', name: 'Backend', slug: 'backend', description: 'Desain database, keamanan server, dan skalabilitas layanan.', color: '#14b8a6' },
  { id: 'tag-9', name: 'DevOps', slug: 'devops', description: 'Pipeline CI/CD, observabilitas, dan keandalan infrastruktur.', color: '#64748b' },
  { id: 'tag-10', name: 'Keamanan Siber', slug: 'keamanan-siber', description: 'Autentikasi modern, enkripsi, dan perlindungan data.', color: '#dc2626' },
  { id: 'tag-11', name: 'UX Research', slug: 'ux-research', description: 'Pengujian kegunaan, wawancara pengguna, dan validasi alur.', color: '#ec4899' },
  { id: 'tag-12', name: 'Tipografi', slug: 'tipografi', description: 'Pemilihan huruf, ritme vertikal, dan kenyamanan membaca.', color: '#d97706' },
  { id: 'tag-13', name: 'SEO & Konten', slug: 'seo-konten', description: 'Struktur semantik, schema markup, dan visibilitas organik.', color: '#16a34a' },
  { id: 'tag-14', name: 'Bisnis Digital', slug: 'bisnis-digital', description: 'Model monetisasi media, langganan, dan kemitraan.', color: '#0284c7' },
  { id: 'tag-15', name: 'Startup', slug: 'startup', description: 'Pelajaran membangun produk dari nol hingga skala tim.', color: '#7c3aed' },
  { id: 'tag-16', name: 'Manajemen Produk', slug: 'manajemen-produk', description: 'Prioritas fitur, metrik keberhasilan, dan kolaborasi tim.', color: '#2563eb' },
  { id: 'tag-17', name: 'Data & Analitik', slug: 'data-analitik', description: 'Pengukuran retensi pembaca dan pengambilan keputusan berbasis data.', color: '#0891b2' },
  { id: 'tag-18', name: 'Cloud Native', slug: 'cloud-native', description: 'Edge computing, container, dan arsitektur tanpa server.', color: '#4f46e5' },
  { id: 'tag-19', name: 'Open Source', slug: 'open-source', description: 'Kontribusi komunitas, lisensi terbuka, dan ekosistem perangkat lunak.', color: '#059669' },
  { id: 'tag-20', name: 'Mobile Web', slug: 'mobile-web', description: 'Desain responsif, interaksi sentuh, dan performa perangkat seluler.', color: '#ea580c' },
  { id: 'tag-21', name: 'Karier Tech', slug: 'karier-tech', description: 'Pengembangan karier insinyur, desainer, dan pemimpin redaksi.', color: '#9333ea' },
  { id: 'tag-22', name: 'Produktivitas', slug: 'produktivitas', description: 'Sistem kerja asinkron, dokumentasi, dan fokus mendalam.', color: '#0d9488' },
  { id: 'tag-23', name: 'Wawancara', slug: 'wawancara', description: 'Bincang mendalam bersama pendiri, penulis, dan praktisi industri.', color: '#e11d48' },
  { id: 'tag-24', name: 'Studi Kasus', slug: 'studi-kasus', description: 'Bedah implementasi nyata beserta hasil terukurnya.', color: '#4338ca' },
  { id: 'tag-25', name: 'Tutorial', slug: 'tutorial', description: 'Panduan langkah demi langkah siap praktik untuk tim kreatif.', color: '#15803d' },
  { id: 'tag-26', name: 'Opini', slug: 'opini', description: 'Esai dan sudut pandang redaksi tentang tren teknologi.', color: '#b45309' },
  { id: 'tag-27', name: 'Rilis Produk', slug: 'rilis-produk', description: 'Pengumuman resmi pembaruan platform dan peningkatan stabilitas.', color: '#1d4ed8' },
  { id: 'tag-28', name: 'Ekonomi Kreator', slug: 'ekonomi-kreator', description: 'Strategi membangun publikasi independen yang berkelanjutan.', color: '#be185d' },
  { id: 'tag-29', name: 'Komunitas', slug: 'komunitas', description: 'Program anggota, acara daring, dan ruang diskusi pembaca.', color: '#0f766e' },
  { id: 'tag-30', name: 'Arsitektur Web', slug: 'arsitektur-web', description: 'Standar web, Core Web Vitals, dan keandalan jangka panjang.', color: '#334155' },
];

const MEDIA_SEEDS = [
  ['arsitektur-publikasi.jpg', 'photo-1499750310107-5fef28a66643', 'JPEG', '184 KB'],
  ['menulis-terbuka.jpg', 'photo-1455390582262-044cdead277a', 'JPEG', '162 KB'],
  ['proyek-akhir-pekan.jpg', 'photo-1555066931-4365d14bab8c', 'JPEG', '210 KB'],
  ['perkakas-kecil.jpg', 'photo-1530124566582-a618bc2615dc', 'JPEG', '196 KB'],
  ['desain-berbatasan.jpg', 'photo-1513542789411-b6a5d4f31634', 'JPEG', '148 KB'],
  ['catatan-kesederhanaan.jpg', 'photo-1494438639946-1ebd1d20bf85', 'WEBP', '132 KB'],
  ['membangun-jangka-panjang.jpg', 'photo-1542831371-29b0f74f9713', 'JPEG', '224 KB'],
  ['ruang-kerja-editorial.jpg', 'photo-1498050108023-c5249f4df085', 'JPEG', '205 KB'],
  ['kolaborasi-tim-produk.jpg', 'photo-1522071820081-009f0129c71c', 'JPEG', '246 KB'],
  ['analitik-pertumbuhan.jpg', 'photo-1551288049-bebda4e38f71', 'PNG', '178 KB'],
  ['tipografi-cetak.jpg', 'photo-1457369804613-52c61a468e7d', 'JPEG', '191 KB'],
  ['keamanan-server.jpg', 'photo-1558494949-ef010cbdcc31', 'WEBP', '167 KB'],
  ['riset-pengguna.jpg', 'photo-1531403009284-440f080d1e12', 'JPEG', '215 KB'],
  ['sistem-desain-ui.jpg', 'photo-1561070791-2526d30994b5', 'PNG', '154 KB'],
  ['otomasi-ai-kerja.jpg', 'photo-1677442136019-21780ecad995', 'WEBP', '188 KB'],
  ['koding-larut-malam.jpg', 'photo-1461749280684-dccba630e2f6', 'JPEG', '231 KB'],
  ['rapat-strategi.jpg', 'photo-1517245386807-bb43f82c33c4', 'JPEG', '264 KB'],
  ['mobile-responsif.jpg', 'photo-1512941937669-90a1b58e7e9c', 'JPEG', '149 KB'],
  ['arsip-buku-digital.jpg', 'photo-1507842217343-583bb7270b66', 'JPEG', '219 KB'],
  ['studio-podcast.jpg', 'photo-1478737270239-2f02b77fc618', 'JPEG', '203 KB'],
  ['papan-wireframe.jpg', 'photo-1581291518857-4e27b48ff24e', 'PNG', '172 KB'],
  ['cloud-infrastruktur.jpg', 'photo-1451187580459-43490279c0fa', 'WEBP', '240 KB'],
  ['kopi-dan-draf.jpg', 'photo-1501504905252-473c47e087f8', 'JPEG', '158 KB'],
  ['komunitas-kreator.jpg', 'photo-1515187029135-18ee286d815b', 'JPEG', '275 KB'],
  ['dashboard-metrik.jpg', 'photo-1460925895917-afdab827c52f', 'PNG', '193 KB'],
  ['kantor-minimalis.jpg', 'photo-1497366216548-37526070297c', 'JPEG', '211 KB'],
  ['presentasi-produk.jpg', 'photo-1542744173-8e7e53415bb0', 'JPEG', '229 KB'],
  ['pengembangan-api.jpg', 'photo-1504639725590-34d0984388bd', 'JPEG', '186 KB'],
  ['sketsa-antarmuka.jpg', 'photo-1507238691740-187a5b1d37b8', 'WEBP', '165 KB'],
  ['konferensi-teknologi.jpg', 'photo-1505373877841-8d25f7d46678', 'JPEG', '252 KB'],
];

export const DEFAULT_MEDIA_ASSETS = MEDIA_SEEDS.map(([name, photoId, type, sizeLabel], idx) => ({
  id: `media-${idx + 1}`,
  name,
  url: `https://images.unsplash.com/${photoId}?auto=format&fit=crop&w=800&q=80`,
  type,
  sizeLabel,
  addedAt: 1765000000000 - idx * 3600 * 1000 * 18,
}));

const POST_SEEDS = [
  ['Membangun Arsitektur Publikasi Modern yang Cepat dan Skalabel', 'Engineering', 'Published', 'Admin', 4820, 'Strategi optimasi pembacaan konten, caching edge, dan distribusi artikel ke ribuan pembaca.'],
  ['Playbook Pertumbuhan Audiens & Konten Editorial untuk Kreator', 'Growth', 'Published', 'Nadia Kusuma', 3190, 'Cara merancang kalender konten, optimasi baca, dan menjaga retensi pembaca setia.'],
  ['Edisi Khusus: Tren Desain Editorial & Tipografi 2027', 'Design', 'Scheduled', 'Raka Pratama', 0, 'Rangkuman pola tata letak majalah digital dan sistem komponen UI untuk kenyamanan membaca.'],
  ['Catatan Rilis Infrastruktur & Peningkatan Performa API', 'Product', 'Draft', 'Admin', 0, 'Ringkasan peningkatan latensi, enkripsi sesi, serta alur onboarding pengguna baru.'],
  ['Panduan Segmentasi Audiens dan Automasi Konten Mingguan', 'Product', 'Published', 'Siti Rahmawati', 2640, 'Mengelompokkan pembaca berdasarkan tingkat keterlibatan dan topik favorit.'],
  ['Mengoptimalkan Core Web Vitals pada Portal Berita Berbasis Edge', 'Arsitektur Web', 'Published', 'Budi Santoso', 4150, 'Langkah praktis menurunkan LCP di bawah 1,2 detik dan menghilangkan pergeseran tata letak.'],
  ['Cara Menyusun Sistem Desain Token Warna untuk Mode Gelap', 'Design', 'Published', 'Clara Wijaya', 2980, 'Prinsip kontras, hierarki permukaan, dan konsistensi warna semantik lintas komponen.'],
  ['Penerapan Schema BlogPosting & llms.txt untuk Visibilitas AI Search', 'SEO & Konten', 'Published', 'Dimas Mahendra', 3760, 'Memastikan artikel terindeks optimal oleh mesin pencari tradisional maupun crawler AI.'],
  ['Strategi Retensi Pembaca Newsletter di Kuartal Pertama', 'Newsletter', 'Published', 'Nadia Kusuma', 2310, 'Analisis open rate, segmentasi minat, dan eksperimen judul email mingguan.'],
  ['Membangun Sistem Autentikasi 2FA TOTP Tanpa Ketergantungan Pihak Ketiga', 'Keamanan Siber', 'Published', 'Fajar Nugroho', 3540, 'Implementasi RFC 6238, perlindungan brute-force, dan manajemen sesi aman di server.'],
  ['Eksperimen A/B pada Halaman Utama: Apa yang Meningkatkan Konversi?', 'Growth', 'Draft', 'Ayu Lestari', 0, 'Catatan hasil uji coba tata letak hero, daftar isi, dan CTA langganan.'],
  ['Mengelola Media Gambar Skala Besar dengan Kompresi WebP Otomatis', 'Frontend', 'Published', 'Raka Pratama', 1940, 'Mengurangi beban bandwidth hingga 65% tanpa mengorbankan ketajaman visual artikel.'],
  ['Pola Arsitektur REST API Bersih dengan Validasi Input Ketat', 'Backend', 'Published', 'Budi Santoso', 2870, 'Standarisasi respons error, perlindungan CSRF, dan sanitasi payload di endpoint CMS.'],
  ['Riset Kegunaan: Memangkas Waktu Terbit Artikel Redaksi Hingga 40%', 'UX Research', 'Published', 'Clara Wijaya', 2120, 'Temuan sesi wawancara bersama 12 editor untuk menyederhanakan alur penulisan.'],
  ['Panduan Praktis Menulis Microcopy yang Jelas di Dashboard Admin', 'Design', 'Scheduled', 'Siti Rahmawati', 0, 'Cara menyusun label tombol, pesan konfirmasi, dan notifikasi error yang manusiawi.'],
  ['Automasi Ringkasan Artikel Menggunakan Alur Kerja AI Redaksi', 'AI & Automasi', 'Published', 'Dimas Mahendra', 4390, 'Mempercepat pembuatan TL;DR dan meta description sambil menjaga suara editorial.'],
  ['Membangun Pipeline CI/CD Ringan untuk Tim Engineering Kecil', 'DevOps', 'Published', 'Fajar Nugroho', 1780, 'Otomasi pemeriksaan tipe, build produksi, dan rollback instan tanpa konfigurasi rumit.'],
  ['Tipografi Layar: Menentukan Rasio Baris Ideal untuk Artikel Panjang', 'Tipografi', 'Published', 'Clara Wijaya', 2450, 'Mengatur ukuran huruf, panjang karakter per baris, dan spasi paragraf yang nyaman.'],
  ['Studi Kasus: Migrasi 10.000 Artikel ke CMS Ringan Tanpa Downtime', 'Studi Kasus', 'Published', 'Budi Santoso', 5120, 'Strategi pemetaan slug lama, redirect 301, dan verifikasi integritas media.'],
  ['Mendesain Interaksi Drag-and-Drop yang Aksesibel dengan Pointer Events', 'Frontend', 'Draft', 'Raka Pratama', 0, 'Menghindari konflik scroll sentuh sambil tetap menyediakan alternatif navigasi keyboard.'],
  ['Mengukur Kesehatan Publikasi Melalui Metrik Pembaca Aktif Mingguan', 'Data & Analitik', 'Published', 'Ayu Lestari', 1890, 'Beda metrik vanity views dan indikator keterlibatan nyata pembaca berulang.'],
  ['Checklist Keamanan Wajib Sebelum Merilis Dashboard ke Produksi', 'Keamanan Siber', 'Scheduled', 'Fajar Nugroho', 0, 'Audit header keamanan, HttpOnly cookie, sanitasi HTML, dan rotasi kredensial.'],
  ['Wawancara: Bagaimana Media Independen Menjaga Kualitas di Era Cepat', 'Wawancara', 'Published', 'Nadia Kusuma', 3280, 'Obrolan bersama pimpinan redaksi tentang kurasi mendalam dan kepercayaan pembaca.'],
  ['Mengapa Kesederhanaan Fitur Sering Mengalahkan Kompleksitas CMS', 'Opini', 'Published', 'Admin', 2760, 'Refleksi membangun alat kerja yang fokus pada kecepatan menulis dan kejelasan navigasi.'],
  ['Panduan Pengelolaan Hak Akses RBAC untuk Tim Redaksi Multi-Peran', 'Manajemen Produk', 'Published', 'Siti Rahmawati', 2040, 'Memisahkan wewenang Pemilik, Admin, Editor, dan Penulis secara proporsional.'],
  ['Optimalisasi Pengalaman Membaca di Perangkat Seluler Jaringan Lambat', 'Mobile Web', 'Draft', 'Raka Pratama', 0, 'Teknik lazy-loading gambar, pengurangan ukuran bundel, dan caching lokal.'],
  ['Membangun Komunitas Pembaca Loyal dari Ruang Diskusi Kecil', 'Komunitas', 'Scheduled', 'Ayu Lestari', 0, 'Langkah merawat interaksi dua arah antara penulis dan pelanggan setia.'],
  ['Catatan Rilis v2.4: Manajemen Kategori, Tempat Sampah & Sidebar Fleksibel', 'Rilis Produk', 'Published', 'Admin', 3410, 'Ikhtisar pembaruan antarmuka terbaru untuk mempercepat manajemen konten harian.'],
  ['Tutorial: Menyusun Struktur Heading H1–H3 yang Disukai Mesin Pencari', 'Tutorial', 'Draft', 'Dimas Mahendra', 0, 'Kesalahan umum hirarki judul artikel dan cara memperbaikinya dalam lima menit.'],
  ['Menyusun Peta Jalan Produk Editorial 6 Bulan ke Depan', 'Startup', 'Scheduled', 'Admin', 0, 'Prioritas pengembangan fitur analitik, kolaborasi real-time, dan integrasi distribusi.'],
];

export const DEFAULT_POSTS = POST_SEEDS.map(([title, tag, status, author, views, excerpt], idx) => {
  const d = daysAgo(idx * 2 + 1);
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
  const media = DEFAULT_MEDIA_ASSETS[idx % DEFAULT_MEDIA_ASSETS.length];
  return {
    id: `post-${idx + 1}`,
    title,
    slug,
    excerpt,
    content: `<p>${excerpt}</p><p>Artikel ini membahas praktik terbaik yang langsung dapat diterapkan tim redaksi untuk meningkatkan kualitas publikasi dan konsistensi operasional sehari-hari.</p>`,
    featuredImage: media.url,
    featuredImageAlt: title,
    tag,
    status,
    author,
    views,
    updatedAt: formatDateId(d),
    updatedAtIso: d.toISOString(),
    ...(status === 'Scheduled'
      ? { scheduledAt: `${formatDateId(new Date(Date.UTC(2026, 11, 10 + (idx % 12), 9, 0, 0)))} · 09:00` }
      : {}),
    seo: {
      metaTitle: title,
      metaDescription: excerpt,
      tldr: excerpt,
    },
  };
});

const SERVICE_SEEDS = [
  ['Landing Page Bisnis Konversi Tinggi', 'Website', 3500000, 7, 2, 'Desain responsif, copywriting hero, formulir WhatsApp, SEO dasar, deploy Cloudflare', 'Cocok untuk kampanye iklan, peluncuran produk, atau profil jasa UMKM yang siap terima leads.', true],
  ['Website Company Profile Profesional', 'Website', 7500000, 14, 3, '5–8 halaman responsif, CMS blog, optimasi kecepatan, integrasi domain & email bisnis', 'Membangun kredibilitas perusahaan di mata klien korporat dan calon mitra strategis.', true],
  ['Toko Online / E-Commerce Custom', 'Website', 14500000, 21, 3, 'Katalog produk, keranjang belanja, integrasi Midtrans/QRIS, dashboard pesanan, ongkir otomatis', 'Solusi toko daring tanpa biaya komisi marketplace dengan kendali penuh atas data pelanggan.', true],
  ['Web Aplikasi & Dashboard Internal', 'Website', 22000000, 30, 3, 'Autentikasi peran, CRUD database D1, laporan analitik, ekspor CSV/PDF, dokumentasi API', 'Sistem operasional custom untuk mengelola inventaris, CRM, atau transaksi bisnis secara real-time.', true],
  ['Redesign Website & Optimasi Speed', 'Website', 5500000, 10, 2, 'Audit Core Web Vitals, perombakan UI modern, kompresi aset Cloudinary, perbaikan SEO teknis', 'Menyegarkan tampilan website lama agar lebih modern, mobile-friendly, dan tembus skor 95+ Lighthouse.', true],
  ['Website Portofolio Kreatif / Studio', 'Website', 4500000, 10, 2, 'Galeri studi kasus interaktif, animasi halus, mode gelap/terang, formulir konsultasi', 'Dirancang khusus untuk arsitek, fotografer, agensi, atau konsultan independen.', true],
  ['Microsite Event & Registrasi Peserta', 'Website', 4000000, 7, 2, 'Jadwal acara, profil pembicara, formulir tiket, konfirmasi email otomatis, countdown', 'Halaman promosi cepat untuk seminar, konferensi, pameran, atau peluncuran produk musiman.', true],
  ['Portal Berita & Publikasi Editorial', 'Website', 12000000, 18, 3, 'CMS artikel lengkap, manajemen kategori, JSON-LD SEO, sitemap otomatis, caching edge', 'Arsitektur media digital berkecepatan tinggi yang siap menangani ribuan artikel dan pembaca.', true],
  ['Desain UI/UX Aplikasi Mobile (iOS/Android)', 'Desain UI/UX', 9500000, 14, 3, 'Wireframe alur pengguna, 20–30 layar high-fidelity Figma, prototipe klik, panduan komponen', 'Desain antarmuka aplikasi seluler yang intuitif dan siap langsung diserahkan ke tim developer.', true],
  ['Desain UI/UX Website SaaS & Dashboard', 'Desain UI/UX', 8500000, 12, 3, 'Sistem desain token warna, komponen tabel & form, mode terang/gelap, prototipe Figma', 'Merancang pengalaman kerja dashboard B2B yang rapi, padat informasi namun tetap mudah dipahami.', true],
  ['Design System & Pustaka Komponen Figma', 'Desain UI/UX', 11000000, 15, 2, 'Token warna/tipografi, 40+ komponen auto-layout varian, dokumentasi penggunaan tim', 'Fondasi visual terstandar agar tim desain dan engineering bekerja lebih cepat dan konsisten.', true],
  ['Audit UX & Usability Testing Produk', 'Desain UI/UX', 4500000, 7, 1, 'Laporan temuan friksi, rekomendasi perbaikan wireframe, prioritas peningkatan konversi', 'Mengidentifikasi titik drop-off pengguna pada alur pendaftaran, checkout, atau onboarding.', true],
  ['Prototipe Interaktif Pitch Deck Investor', 'Desain UI/UX', 5000000, 8, 2, 'Alur demo produk interaktif Figma, 10–15 layar utama, panduan presentasi investor', 'Membantu founder memvalidasi ide dan memukau investor sebelum biaya coding penuh dimulai.', true],
  ['Paket Desain Landing Page (Figma Only)', 'Desain UI/UX', 2500000, 5, 2, 'Desain desktop & mobile di Figma, aset ikon terstruktur, siap slicing ke kode', 'Khusus tim yang sudah memiliki developer internal dan membutuhkan desain visual konversi tinggi.', true],
  ['Identitas Merek & Logo Lengkap', 'Branding', 6500000, 12, 3, '3 konsep logo utama, palet warna, tipografi, kartu nama, kop surat, Brand Guidelines PDF', 'Membangun karakter visual bisnis yang berkesan, konsisten, dan siap dipakai di media cetak maupun digital.', true],
  ['Desain Logo Profesional UMKM', 'Branding', 2200000, 5, 2, '2 alternatif konsep logo, file vektor AI/SVG/PNG transparan, panduan warna dasar', 'Pilihan hemat untuk brand baru yang ingin tampil profesional sejak hari pertama.', true],
  ['Paket Desain Feed & Konten Media Sosial', 'Branding', 2800000, 7, 2, '18 desain feed/carousel, 6 template story, panduan grid visual, file siap edit', 'Menjaga konsistensi estetika akun Instagram/LinkedIn bisnis Anda selama satu bulan penuh.', true],
  ['Desain Company Profile PDF & Pitch Deck', 'Branding', 3800000, 7, 2, '16–24 slide presentasi bisnis, infografis custom, format PDF cetak & editable', 'Materi presentasi meyakinkan untuk pengajuan tender B2B, kemitraan, atau penggalangan dana.', true],
  ['Desain Kemasan Produk (Packaging)', 'Branding', 3500000, 9, 2, 'Desain dieline siap cetak, mockup 3D realistis, file CMYK resolusi tinggi', 'Meningkatkan daya tarik produk F&B, kosmetik, atau ritel di rak toko maupun foto katalog.', true],
  ['Brand Refresh & Modernisasi Visual', 'Branding', 5000000, 10, 2, 'Penyegaran logo lama, pembaruan palet warna digital, template presentasi & sosial media', 'Memperbarui tampilan brand mapan agar tetap relevan bagi audiens generasi baru.', true],
  ['Maintenance Website Bulanan (Basic)', 'Maintenance', 1200000, 30, 2, 'Backup rutin, pembaruan konten minor, pantau uptime 24/7, laporan bulanan', 'Menjaga website bisnis selalu aktif, aman, dan diperbarui tanpa perlu merekrut staf IT penuh waktu.', true],
  ['Maintenance & Growth Retainer (Pro)', 'Maintenance', 3200000, 30, 4, 'Semua fitur Basic, 8 jam pengembangan fitur/UI bulanan, optimasi SEO & performa berkala', 'Kemitraan teknis berkelanjutan untuk bisnis yang aktif bereksperimen dan menambah fitur.', true],
  ['Migrasi Server ke Cloudflare & Cloudinary', 'Maintenance', 2500000, 4, 1, 'Pemindahan DNS, setup Workers/Pages, migrasi media ke Cloudinary CDN, zero-downtime cutover', 'Memangkas biaya hosting bulanan sekaligus mempercepat waktu muat website secara global.', true],
  ['Audit Keamanan & Perbaikan Website', 'Maintenance', 2800000, 5, 1, 'Pemindaian celah XSS/CSRF, pemasangan header keamanan, rotasi kredensial, hardening SSL', 'Melindungi website dan dashboard admin dari serangan bot maupun kebocoran sesi.', true],
  ['Setup SEO Teknis, Schema & Search Console', 'Maintenance', 1800000, 5, 1, 'Konfigurasi sitemap.xml, robots.txt, JSON-LD, llms.txt, audit meta tag & indexing', 'Pondasi optimasi agar halaman bisnis dan artikel blog lebih mudah tampil di Google & AI Search.', true],
  ['Integrasi Payment Gateway (Midtrans/Xendit)', 'Website', 4800000, 7, 2, 'Checkout QRIS/VA/E-Wallet, webhook verifikasi otomatis, catatan status transaksi, pengujian sandbox', 'Mengotomatiskan penerimaan pembayaran klien dan rekonsiliasi status lunas di sistem Anda.', true],
  ['Website Booking & Reservasi Klinik/Studio', 'Website', 9800000, 16, 3, 'Kalender jadwal tersedia, pemilihan layanan, notifikasi WhatsApp, manajemen antrean admin', 'Memudahkan pelanggan memesan jadwal layanan sendiri 24 jam tanpa antri balas chat manual.', true],
  ['Desain Sistem Ikon & Ilustrasi Custom', 'Branding', 3000000, 8, 2, '20 ikon custom konsisten + 4 ilustrasi hero vektor SVG, lisensi komersial penuh', 'Memberi ciri khas visual orisinal pada website dan aplikasi agar tidak terlihat seperti template.', true],
  ['Konsultasi Arsitektur Produk & Vibecode Sprint', 'Website', 3500000, 5, 2, 'Sesi bedah arsitektur, MVP fungsional siap deploy, review kode & struktur database', 'Pendampingan cepat mengubah ide bisnis menjadi prototipe web nyata dalam hitungan hari.', false],
  ['Pembuatan Template Email Newsletter HTML', 'Desain UI/UX', 1600000, 4, 2, '3 template email responsif (welcome, promo, digest), uji tampilan Gmail/Apple Mail', 'Memastikan kampanye email bisnis tampil rapi dan profesional di semua aplikasi email.', false],
];

export const DEFAULT_SERVICES = SERVICE_SEEDS.map(
  ([name, category, price, estimatedDays, revisionLimit, deliverables, description, active], idx) => {
    const d = daysAgo(idx * 2 + 1);
    return {
      id: `svc-${idx + 1}`,
      name,
      category,
      price,
      estimatedDays,
      revisionLimit,
      deliverables,
      description,
      active,
      updatedAt: formatDateId(d),
      updatedAtIso: d.toISOString(),
    };
  },
);

const ORDER_SEEDS = [
  // [clientName, clientCompany, poNumber, email, wa, serviceIdx, projectStatus, paymentStatus, paymentTerms, paymentMethod, revUsed, deadlineDaysOffset, previewUrl, brief]
  ['Rendra Prakarsa', 'PT Nusantara Logistik Digital', 'PO/NLD/2026/084', 'rendra@nusantaralogistik.co.id', '6281234500101', 1, 'InProgress', 'DP', 'DP 50%', 'Transfer Bank', 1, 8, 'https://staging.rolab.id/nld-web', 'Company profile bilingual (ID/EN) dengan halaman tracking armada dan kalkulator estimasi ongkir.'],
  ['Salsa Maharani', 'Kopi Senja Roastery', '', 'salsa@kopisenja.id', '6281398700202', 0, 'Revision', 'DP', 'DP 50%', 'QRIS', 1, 3, 'https://staging.rolab.id/kopi-senja', 'Landing page promo paket langganan biji kopi bulanan untuk iklan Meta Ads.'],
  ['Bambang Sutrisno', 'CV Karya Mandiri Konstruksi', 'PO/KMK/2026/019', 'bambang@karyamandiri.co.id', '6281122300303', 1, 'Completed', 'Paid', 'Tempo NET 14', 'Transfer Bank', 2, -5, 'https://karyamandiri.co.id', 'Website profil kontraktor + galeri proyek gedung bertingkat dan form permintaan penawaran tender.'],
  ['Dinda Puspita', 'Lumina Skincare Indonesia', '', 'dinda@luminaskincare.id', '6285678900404', 2, 'InProgress', 'DP', 'DP 50%', 'Transfer Bank', 0, 12, 'https://staging.rolab.id/lumina-shop', 'Toko online 25 SKU skincare lengkap dengan checkout Midtrans QRIS dan voucher reseller.'],
  ['Haryo Wibowo', 'PT Sinar Medika Utama', 'PO/SMU/2026/112', 'haryo@sinarmedika.co.id', '6281288900505', 26, 'Pending', 'Unpaid', 'Tempo NET 30', 'Transfer Bank', 0, 18, '', 'Sistem booking jadwal dokter untuk 3 cabang klinik di Jakarta dan Tangerang.'],
  ['Aurel Setiawan', 'Studio Arsitek RuangTeduh', '', 'aurel@ruangteduh.studio', '6281766500606', 5, 'Completed', 'Paid', 'DP 50%', 'Transfer Bank', 2, -9, 'https://ruangteduh.studio', 'Website portofolio minimalis bergaya editorial dengan filter kategori residensial dan komersial.'],
  ['Fikri Alamsyah', 'PT FinPay Solusi Nusantara', 'PO/FPS/2026/053', 'fikri@finpay.co.id', '6281199800707', 9, 'Revision', 'DP', 'DP 50%', 'Transfer Bank', 2, 4, 'https://figma.com/file/finpay-dashboard', 'Redesign UI/UX dashboard merchant transaksi harian dengan mode gelap dan grafik arus kas.'],
  ['Nadia Larasati', 'Dapur Sehat Catering', '', 'nadia@dapursehat.id', '6285211200808', 14, 'Completed', 'Paid', 'Lunas di Awal', 'QRIS', 1, -12, 'https://drive.rolab.id/dapursehat-brand', 'Paket identitas merek baru, logo, warna pastel segar, dan panduan kemasan box katering.'],
  ['Teguh Prasetyo', 'PT Agritech Pangan Lestari', 'PO/APL/2026/037', 'teguh@agritechpangan.id', '6281233400909', 3, 'InProgress', 'DP', 'Tempo NET 30', 'Transfer Bank', 1, 16, 'https://staging.rolab.id/agritech-erp', 'Dashboard internal pencatatan panen mitra petani dan penerbitan surat jalan gudang.'],
  ['Vania Kusumadewi', 'Atelier Batik Kencana', '', 'vania@batikkencana.com', '6281877601010', 4, 'Pending', 'Unpaid', 'DP 50%', 'E-Wallet', 0, 10, '', 'Redesign website toko batik lawas agar cepat di mobile dan foto katalog tampil tajam.'],
  ['Ridwan Hakim', 'Bintang Properti Syariah', '', 'ridwan@bintangproperti.id', '6281344501111', 0, 'Completed', 'Paid', 'Lunas di Awal', 'Transfer Bank', 1, -3, 'https://bintangproperti.id/cluster-baru', 'Landing page peluncuran perumahan 48 unit lengkap simulasi cicilan dan tombol survey lokasi.'],
  ['Melisa Hartono', 'PT Cakra Energi Bersih', 'PO/CEB/2026/091', 'melisa@cakraenergi.co.id', '6281155601212', 17, 'Revision', 'DP', 'Tempo NET 14', 'Transfer Bank', 1, 2, 'https://drive.rolab.id/cakra-deck', 'Pitch deck & company profile 24 halaman untuk presentasi proyek panel surya industri.'],
  ['Yusuf Ramadhan', 'KelasKoding Bootcamp', '', 'yusuf@kelaskoding.id', '6285788901313', 6, 'InProgress', 'Paid', 'Lunas di Awal', 'QRIS', 0, 6, 'https://staging.rolab.id/kelaskoding-summit', 'Microsite pendaftaran Tech Career Summit 2026 dengan integrasi formulir peserta.'],
  ['Kartika Sari', 'Klinik Gigi SenyumCerah', '', 'kartika@senyumcerah.id', '6281299001414', 20, 'Completed', 'Paid', 'Lunas di Awal', 'Transfer Bank', 0, -1, 'https://senyumcerah.id', 'Maintenance bulanan Desember: update jadwal dokter, tambah 3 promo scaling, dan backup penuh.'],
  ['Dennis Tanuwijaya', 'PT Vektor Teknologi Global', 'PO/VTG/2026/208', 'dennis@vektortech.id', '6281166701515', 10, 'InProgress', 'DP', 'Tempo NET 30', 'Transfer Bank', 1, 11, 'https://figma.com/file/vektor-ds', 'Pembuatan Design System Figma 50 komponen untuk menyatukan 3 produk web perusahaan.'],
  ['Putra Mahendra', 'Bengkel Motor Custom Garage88', '', 'putra@garage88.id', '6285322101616', 15, 'Completed', 'Paid', 'Lunas di Awal', 'E-Wallet', 2, -15, 'https://drive.rolab.id/garage88-logo', 'Desain logo maskot vintage minimalis untuk merchandise kaos, stiker, dan papan nama bengkel.'],
  ['Shinta Permatasari', 'Yayasan Pendidikan Cendekia', 'PO/YPC/2026/014', 'shinta@cendekia.or.id', '6281244501717', 7, 'Pending', 'DP', 'DP 50%', 'Transfer Bank', 0, 20, '', 'Portal berita sekolah & jurnal guru lengkap manajemen kategori dan arsip pengumuman PPDB.'],
  ['Reza Pahlevi', 'PT Optima Distribusi Mandiri', 'PO/ODM/2026/076', 'reza@optimadistribusi.co.id', '6281188701818', 22, 'Completed', 'Paid', 'Tempo NET 14', 'Transfer Bank', 0, -7, 'https://optimadistribusi.co.id', 'Migrasi hosting lama ke Cloudflare Workers + optimasi 400 gambar katalog ke Cloudinary.'],
  ['Citra Anggraini', 'Bloom Florist Jakarta', '', 'citra@bloomflorist.id', '6281922301919', 16, 'InProgress', 'Paid', 'Lunas di Awal', 'QRIS', 1, 5, 'https://drive.rolab.id/bloom-ig', '18 desain konten Instagram edisi akhir tahun dan template story katalog buket harian.'],
  ['Ardiansyah Putra', 'Kantor Hukum Ardi & Rekan', '', 'ardi@ardirekan.law', '6281277802020', 1, 'Cancelled', 'Unpaid', 'DP 50%', 'Transfer Bank', 0, 14, '', 'Website profil firma hukum — proyek ditunda oleh klien hingga kuartal kedua tahun depan.'],
  ['Lestari Wulandari', 'PT Graha Wisata Nusantara', 'PO/GWN/2026/062', 'lestari@grahawisata.co.id', '6281133402121', 8, 'InProgress', 'DP', 'DP 50%', 'Transfer Bank', 1, 13, 'https://figma.com/file/grahawisata-app', 'Desain UI/UX aplikasi pemesanan paket wisata domestik dan manajemen itinerary pelanggan.'],
  ['Guntur Saputra', 'Sate Taichan Bang Guntur', '', 'guntur@taichanguntur.id', '6285611202222', 18, 'Completed', 'Paid', 'Lunas di Awal', 'QRIS', 1, -18, 'https://drive.rolab.id/taichan-pack', 'Desain kemasan kotak take-away tahan minyak + stiker segel untuk 5 gerai franchise.'],
  ['Clara Nathania', 'PT Kosmetika Alami Jaya', 'PO/KAJ/2026/141', 'clara@kosmetikaalami.co.id', '6281255602323', 19, 'Revision', 'DP', 'Tempo NET 14', 'Transfer Bank', 1, 3, 'https://drive.rolab.id/kaj-refresh', 'Penyegaran identitas merek 10 tahun perusahaan dan pembaruan guideline katalog distributor.'],
  ['Bayu Segara', 'Segara Marine Charter', '', 'bayu@segaracharter.com', '6281377802424', 25, 'InProgress', 'DP', 'DP 50%', 'Transfer Bank', 0, 7, 'https://staging.rolab.id/segara-pay', 'Integrasi pembayaran DP booking kapal wisata menggunakan Midtrans Virtual Account & kartu kredit.'],
  ['Maya Indriani', 'Ruang Psikologi Harmoni', '', 'maya@psikologiharmoni.id', '6285899002525', 24, 'Completed', 'Paid', 'Lunas di Awal', 'QRIS', 0, -6, 'https://psikologiharmoni.id', 'Setup SEO teknis, Google Search Console, sitemap XML, dan struktur artikel layanan konseling.'],
  ['Eko Wahyudi', 'PT Sentosa Manufaktur Baja', 'PO/SMB/2026/305', 'eko@sentosabaja.co.id', '6281144502626', 23, 'Completed', 'Paid', 'Tempo NET 30', 'Transfer Bank', 1, -10, 'https://sentosabaja.co.id', 'Audit keamanan portal distributor, penambalan celah autentikasi, dan pemasangan header CSP.'],
  ['Niken Ayuningtyas', 'Karya Keramik Jogja', '', 'niken@karyakeramik.id', '6281566702727', 13, 'Pending', 'Unpaid', 'DP 50%', 'E-Wallet', 0, 9, '', 'Desain landing page Figma untuk pameran ekspor keramik artisan ke pasar Eropa.'],
  ['Stefanus Gunawan', 'PT Awan Data Indonesia', 'PO/ADI/2026/099', 'stefanus@awandata.co.id', '6281266702828', 21, 'InProgress', 'Paid', 'Tempo NET 14', 'Transfer Bank', 1, 15, 'https://awandata.co.id', 'Retainer bulanan Pro: pembaruan kalkulator harga cloud dan optimasi halaman dokumentasi.'],
  ['Rizky Fauzan', 'FitLab Gym & Wellness', '', 'rizky@fitlab.id', '6285744502929', 11, 'Completed', 'Paid', 'DP 50%', 'Transfer Bank', 1, -4, 'https://drive.rolab.id/fitlab-audit', 'Audit UX alur pendaftaran member baru di web mobile yang sebelumnya memiliki bounce rate tinggi.'],
  ['Hana Salsabila', 'EduPlay Startup', '', 'hana@eduplay.id', '6281899003030', 12, 'Cancelled', 'Unpaid', 'DP 50%', 'Transfer Bank', 0, 12, '', 'Prototipe pitch deck investor — klien memutuskan fokus riset kurikulum terlebih dahulu.'],
];

export const DEFAULT_ORDERS = ORDER_SEEDS.map(
  (
    [
      clientName,
      clientCompany,
      poNumber,
      clientEmail,
      clientWhatsapp,
      serviceIdx,
      projectStatus,
      paymentStatus,
      paymentTerms,
      paymentMethod,
      revisionUsed,
      deadlineDaysOffset,
      previewUrl,
      brief,
    ],
    idx,
  ) => {
    const svc = DEFAULT_SERVICES[serviceIdx % DEFAULT_SERVICES.length];
    const createdDate = daysAgo(idx * 2 + 1);
    const deadlineDate = new Date(Date.UTC(2026, 11, 7, 9, 0, 0) + deadlineDaysOffset * 24 * 60 * 60 * 1000);
    const totalAmount = svc.price;
    const paidAmount =
      paymentStatus === 'Paid'
        ? totalAmount
        : paymentStatus === 'DP'
          ? Math.round(totalAmount * 0.5)
          : 0;
    const seq = String(30 - idx).padStart(3, '0');
    return {
      id: `ord-${idx + 1}`,
      invoiceNumber: `INV-2026-${seq}`,
      poNumber,
      clientName,
      clientCompany,
      clientEmail,
      clientWhatsapp,
      serviceId: svc.id,
      serviceName: svc.name,
      brief,
      totalAmount,
      paidAmount,
      paymentStatus,
      paymentTerms,
      paymentMethod,
      projectStatus,
      revisionUsed,
      revisionLimit: svc.revisionLimit,
      previewUrl,
      deadline: deadlineDate.toISOString().slice(0, 10),
      createdAt: formatDateId(createdDate),
      updatedAt: formatDateId(createdDate),
      updatedAtIso: createdDate.toISOString(),
    };
  },
);

export const SEED_TEAM_USERS = [
  ['Nadia Kusuma', 'nadia.kusuma@rolab.id', 'Admin', true],
  ['Budi Santoso', 'budi.santoso@rolab.id', 'Admin', true],
  ['Clara Wijaya', 'clara.wijaya@rolab.id', 'Editor', true],
  ['Raka Pratama', 'raka.pratama@rolab.id', 'Editor', false],
  ['Siti Rahmawati', 'siti.rahmawati@rolab.id', 'Editor', true],
  ['Dimas Mahendra', 'dimas.mahendra@rolab.id', 'Editor', false],
  ['Fajar Nugroho', 'fajar.nugroho@rolab.id', 'Admin', true],
  ['Ayu Lestari', 'ayu.lestari@rolab.id', 'Author', false],
  ['Hendra Gunawan', 'hendra.gunawan@rolab.id', 'Author', false],
  ['Dewi Anggraini', 'dewi.anggraini@rolab.id', 'Author', true],
  ['Reza Firmansyah', 'reza.firmansyah@rolab.id', 'Editor', false],
  ['Putri Maharani', 'putri.maharani@rolab.id', 'Author', false],
  ['Bagas Saputra', 'bagas.saputra@rolab.id', 'Author', false],
  ['Intan Permata', 'intan.permata@rolab.id', 'Editor', true],
  ['Yoga Aditya', 'yoga.aditya@rolab.id', 'Author', false],
  ['Rina Oktaviani', 'rina.oktaviani@rolab.id', 'Author', false],
  ['Galih Prakoso', 'galih.prakoso@rolab.id', 'Author', true],
  ['Larasati Putri', 'larasati.putri@rolab.id', 'Editor', false],
  ['Ilham Ramadhan', 'ilham.ramadhan@rolab.id', 'Author', false],
  ['Tari Wulandari', 'tari.wulandari@rolab.id', 'Author', false],
  ['Andi Wijaya', 'andi.wijaya@rolab.id', 'Admin', true],
  ['Mega Puspita', 'mega.puspita@rolab.id', 'Author', false],
  ['Kevin Setiawan', 'kevin.setiawan@rolab.id', 'Editor', false],
  ['Anisa Nuraini', 'anisa.nuraini@rolab.id', 'Author', true],
  ['Bayu Krisna', 'bayu.krisna@rolab.id', 'Author', false],
  ['Vina Kartika', 'vina.kartika@rolab.id', 'Author', false],
  ['Arif Hidayat', 'arif.hidayat@rolab.id', 'Editor', true],
  ['Shinta Dewi', 'shinta.dewi@rolab.id', 'Author', false],
  ['Danang Kurniawan', 'danang.kurniawan@rolab.id', 'Author', false],
];
