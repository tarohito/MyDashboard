export const CMS_SEED_VERSION = 2;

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

const PAGE_SEEDS = [
  ['Tentang Publikasi', '/tentang', 'Published'],
  ['Kebijakan Privasi', '/kebijakan-privasi', 'Published'],
  ['Syarat & Ketentuan', '/syarat-ketentuan', 'Published'],
  ['Hubungi Redaksi', '/kontak', 'Published'],
  ['Susunan Redaksi', '/redaksi', 'Published'],
  ['Pedoman Media Siber', '/pedoman-media', 'Published'],
  ['Karier & Magang', '/karier', 'Published'],
  ['Pasang Iklan & Sponsorship', '/iklan', 'Published'],
  ['Kolaborasi & Kemitraan', '/kolaborasi', 'Published'],
  ['Pertanyaan Umum (FAQ)', '/faq', 'Published'],
  ['Panduan Kontributor Penulis', '/panduan-penulis', 'Published'],
  ['Arsip Artikel Lengkap', '/arsip', 'Published'],
  ['Langganan Buletin Mingguan', '/buletin', 'Published'],
  ['Komunitas Pembaca', '/komunitas', 'Published'],
  ['Daftar Mitra Teknologi', '/mitra', 'Published'],
  ['Halaman Sponsor Resmi', '/sponsor', 'Draft'],
  ['Keamanan & Pelaporan Bug', '/keamanan', 'Published'],
  ['Lisensi Konten & Penggunaan', '/lisensi', 'Published'],
  ['Pemberitahuan Hak Cipta', '/hak-cipta', 'Published'],
  ['Peta Situs Publikasi', '/peta-situs', 'Published'],
  ['Catatan Perubahan (Changelog)', '/changelog', 'Published'],
  ['Peta Jalan Publik', '/roadmap', 'Draft'],
  ['Status Layanan & Uptime', '/status-layanan', 'Published'],
  ['Dokumentasi API Publik', '/dokumentasi-api', 'Draft'],
  ['Press Kit & Aset Merek', '/press-kit', 'Published'],
  ['Agenda Acara & Webinar', '/acara', 'Published'],
  ['Katalog Podcast Redaksi', '/podcast', 'Draft'],
  ['Pustaka E-Book Gratis', '/ebook', 'Published'],
  ['Kumpulan Studi Kasus', '/studi-kasus', 'Draft'],
  ['Pusat Bantuan & Dukungan', '/dukungan', 'Published'],
];

export const DEFAULT_PAGES = PAGE_SEEDS.map(([title, slug, status], idx) => {
  const d = daysAgo(idx * 2 + 2);
  return {
    id: `page-${idx + 1}`,
    title,
    slug,
    status,
    updatedAt: formatDateId(d),
    updatedAtIso: d.toISOString(),
  };
});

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
