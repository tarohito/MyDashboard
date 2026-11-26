import { For, Match, Show, Switch, createSignal, type Component } from 'solid-js';
import { GlobeSearchIllustration } from './Icons';
import type { DomainSubId, NavSectionId } from './Sidebar';

interface DomainContentProps {
  activeNav: NavSectionId;
  activeDomainSub: DomainSubId;
  domainSearchActive: boolean;
  onEnterDomainSearch: () => void;
  onExitDomainSearch: () => void;
  onSelectDomainSub: (sub: DomainSubId) => void;
  onSelectNav: (nav: NavSectionId) => void;
}

interface DomainCandidate {
  tld: string;
  price: string;
  note: string;
}

const DOMAIN_TLDS: DomainCandidate[] = [
  { tld: '.com', price: 'Rp 159.900/thn', note: 'Ekstensi bisnis paling populer' },
  { tld: '.id', price: 'Rp 219.900/thn', note: 'Identitas resmi Indonesia' },
  { tld: '.my.id', price: 'Rp 19.900/thn', note: 'Hemat untuk portofolio & proyek' },
  { tld: '.dev', price: 'Rp 239.000/thn', note: 'Ideal untuk aplikasi & developer' },
];

const NAV_TITLES: Record<NavSectionId, string> = {
  beranda: 'Beranda',
  agent: 'Agent',
  website: 'Website',
  domain: 'Domain',
  email: 'Email',
  'layanan-lainnya': 'Layanan lainnya',
  'aplikasi-hostinger': 'Aplikasi Hostinger',
  marketing: 'Marketing',
  'alat-pengembang': 'Alat pengembang',
};

export const DomainContent: Component<DomainContentProps> = (props) => {
  const [searchTerm, setSearchTerm] = createSignal('bisniskita');
  const [selectedDomain, setSelectedDomain] = createSignal<string | null>(null);
  const [transferDomain, setTransferDomain] = createSignal('');
  const [transferSuccess, setTransferSuccess] = createSignal<string | null>(null);

  const normalizedSlug = () => {
    const cleaned = searchTerm()
      .trim()
      .toLowerCase()
      .replace(/^https?:\/\//, '')
      .replace(/\.[a-z.]+$/, '')
      .replace(/[^a-z0-9-]/g, '');
    return cleaned || 'bisniskita';
  };

  const handleTransferSubmit = (e: Event) => {
    e.preventDefault();
    const val = transferDomain().trim();
    if (!val) return;
    setTransferSuccess(`Permintaan transfer untuk ${val} siap diproses.`);
    setTransferDomain('');
  };

  return (
    <div class="main-scroll">
      <div class="page-header">
        <h1 class="page-title">{NAV_TITLES[props.activeNav]}</h1>
        <Show when={props.activeNav === 'domain' && props.activeDomainSub !== 'pencarian'}>
          <span class="page-subtitle-chip">
            {props.activeDomainSub === 'transfer'
              ? 'Transfer'
              : props.activeDomainSub === 'dns'
                ? 'DNS'
                : 'Profil kontak'}
          </span>
        </Show>
      </div>

      <Show when={props.activeNav === 'domain'}>
        <div class="tablet-domain-tabs" role="tablist" aria-label="Submenu Domain">
          <button
            type="button"
            class={`tablet-tab-btn ${props.activeDomainSub === 'pencarian' ? 'is-active' : ''}`}
            onClick={() => props.onSelectDomainSub('pencarian')}
          >
            Pencarian domain
          </button>
          <button
            type="button"
            class={`tablet-tab-btn ${props.activeDomainSub === 'transfer' ? 'is-active' : ''}`}
            onClick={() => props.onSelectDomainSub('transfer')}
          >
            Transfer
          </button>
          <button
            type="button"
            class={`tablet-tab-btn ${props.activeDomainSub === 'dns' ? 'is-active' : ''}`}
            onClick={() => props.onSelectDomainSub('dns')}
          >
            DNS
          </button>
          <button
            type="button"
            class={`tablet-tab-btn ${props.activeDomainSub === 'profil-kontak' ? 'is-active' : ''}`}
            onClick={() => props.onSelectDomainSub('profil-kontak')}
          >
            Profil kontak
          </button>
        </div>
      </Show>

      <Switch>
        {/* Default Domain -> Pencarian domain */}
        <Match
          when={
            props.activeNav === 'domain' &&
            props.activeDomainSub === 'pencarian' &&
            !props.domainSearchActive
          }
        >
          <section class="content-card" aria-label="Status domain">
            <div class="empty-state-center">
              <div class="empty-illustration">
                <GlobeSearchIllustration size={104} />
              </div>
              <h2 class="empty-heading">
                Hubungkan domain untuk publikasikan website
              </h2>
              <p class="empty-description">
                Daftar domain baru atau transfer domain Anda.
              </p>
              <button
                type="button"
                class="btn-primary"
                onClick={props.onEnterDomainSearch}
              >
                Beli domain baru
              </button>
              <button
                type="button"
                class="btn-link-purple"
                onClick={() => props.onSelectDomainSub('transfer')}
              >
                Transfer domain
              </button>
            </div>
          </section>
        </Match>

        {/* Interactive Domain Search Mode */}
        <Match
          when={
            props.activeNav === 'domain' &&
            props.activeDomainSub === 'pencarian' &&
            props.domainSearchActive
          }
        >
          <section class="content-card" aria-label="Pencarian domain baru">
            <div class="subview-header">
              <div>
                <h2 class="empty-heading" style={{ 'margin-bottom': '2px' }}>
                  Cari nama domain baru
                </h2>
                <p class="empty-description" style={{ 'margin-bottom': '0' }}>
                  Periksa ketersediaan nama domain untuk website Anda.
                </p>
              </div>
              <button
                type="button"
                class="subview-back-btn"
                onClick={props.onExitDomainSearch}
              >
                ← Kembali
              </button>
            </div>

            <div class="domain-search-row">
              <input
                type="text"
                class="domain-input"
                placeholder="Masukkan nama domain, misal: tokokita"
                value={searchTerm()}
                onInput={(e) => setSearchTerm(e.currentTarget.value)}
              />
            </div>

            <div class="domain-results-list">
              <For each={DOMAIN_TLDS}>
                {(item) => {
                  const fullName = () => `${normalizedSlug()}${item.tld}`;
                  const isPicked = () => selectedDomain() === fullName();
                  return (
                    <div class="domain-result-row">
                      <div>
                        <div class="domain-result-name">{fullName()}</div>
                        <div class="domain-result-meta">{item.note}</div>
                      </div>
                      <div class="domain-result-right">
                        <span class="domain-price">{item.price}</span>
                        <button
                          type="button"
                          class={`btn-outline-purple ${isPicked() ? 'is-selected' : ''}`}
                          onClick={() =>
                            setSelectedDomain((prev) =>
                              prev === fullName() ? null : fullName(),
                            )
                          }
                        >
                          {isPicked() ? 'Dipilih ✓' : 'Pilih'}
                        </button>
                      </div>
                    </div>
                  );
                }}
              </For>
            </div>
          </section>
        </Match>

        {/* Transfer Domain */}
        <Match when={props.activeNav === 'domain' && props.activeDomainSub === 'transfer'}>
          <section class="content-card" aria-label="Transfer domain">
            <div class="subview-header">
              <div>
                <h2 class="empty-heading" style={{ 'margin-bottom': '2px' }}>
                  Transfer domain ke akun Anda
                </h2>
                <p class="empty-description" style={{ 'margin-bottom': '0' }}>
                  Masukkan nama domain yang sudah terdaftar untuk memulai proses transfer.
                </p>
              </div>
              <button
                type="button"
                class="subview-back-btn"
                onClick={() => props.onSelectDomainSub('pencarian')}
              >
                Pencarian domain
              </button>
            </div>

            <form class="domain-search-row" onSubmit={handleTransferSubmit}>
              <input
                type="text"
                class="domain-input"
                placeholder="contohdomain.com"
                value={transferDomain()}
                onInput={(e) => setTransferDomain(e.currentTarget.value)}
              />
              <button type="submit" class="btn-primary">
                Transfer sekarang
              </button>
            </form>

            <Show when={transferSuccess()}>
              {(msg) => (
                <div class="domain-result-row">
                  <span class="domain-result-name">{msg()}</span>
                  <span class="tag-pill">Siap diverifikasi</span>
                </div>
              )}
            </Show>
          </section>
        </Match>

        {/* DNS */}
        <Match when={props.activeNav === 'domain' && props.activeDomainSub === 'dns'}>
          <section class="content-card" aria-label="Pengaturan DNS">
            <div class="subview-header">
              <div>
                <h2 class="empty-heading" style={{ 'margin-bottom': '2px' }}>
                  Manajemen DNS
                </h2>
                <p class="empty-description" style={{ 'margin-bottom': '0' }}>
                  Hubungkan atau beli domain terlebih dahulu untuk mengedit DNS record.
                </p>
              </div>
              <button
                type="button"
                class="btn-primary"
                onClick={() => {
                  props.onSelectDomainSub('pencarian');
                  props.onEnterDomainSearch();
                }}
              >
                Beli domain baru
              </button>
            </div>

            <table class="info-table">
              <thead>
                <tr>
                  <th>Tipe</th>
                  <th>Nama</th>
                  <th>Mengrah ke</th>
                  <th>TTL</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><span class="tag-pill">A</span></td>
                  <td>@</td>
                  <td>185.199.108.153</td>
                  <td>14400</td>
                </tr>
                <tr>
                  <td><span class="tag-pill">CNAME</span></td>
                  <td>www</td>
                  <td>@</td>
                  <td>14400</td>
                </tr>
              </tbody>
            </table>
          </section>
        </Match>

        {/* Profil Kontak */}
        <Match
          when={props.activeNav === 'domain' && props.activeDomainSub === 'profil-kontak'}
        >
          <section class="content-card" aria-label="Profil kontak domain">
            <div class="subview-header">
              <div>
                <h2 class="empty-heading" style={{ 'margin-bottom': '2px' }}>
                  Profil kontak WHOIS
                </h2>
                <p class="empty-description" style={{ 'margin-bottom': '0' }}>
                  Data kontak default yang digunakan saat mendaftarkan domain baru.
                </p>
              </div>
              <button
                type="button"
                class="subview-back-btn"
                onClick={() => props.onSelectDomainSub('pencarian')}
              >
                ← Kembali
              </button>
            </div>

            <table class="info-table">
              <thead>
                <tr>
                  <th>Nama Kontak</th>
                  <th>Email</th>
                  <th>Negara</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Profil Utama</td>
                  <td>admin@contoh-domain.id</td>
                  <td>Indonesia</td>
                  <td><span class="tag-pill">Terverifikasi</span></td>
                </tr>
              </tbody>
            </table>
          </section>
        </Match>

        {/* Other Top-level Sidebar Pages */}
        <Match when={props.activeNav !== 'domain'}>
          <section class="content-card" aria-label={NAV_TITLES[props.activeNav]}>
            <div class="empty-state-center">
              <div class="empty-illustration">
                <GlobeSearchIllustration size={96} />
              </div>
              <h2 class="empty-heading">
                Kelola layanan {NAV_TITLES[props.activeNav]} Anda
              </h2>
              <p class="empty-description">
                Hubungkan domain atau mulai proyek baru dari menu Domain untuk mempublikasikan layanan Anda.
              </p>
              <button
                type="button"
                class="btn-primary"
                onClick={() => {
                  props.onSelectNav('domain');
                  props.onSelectDomainSub('pencarian');
                }}
              >
                Buka halaman Domain
              </button>
            </div>
          </section>
        </Match>
      </Switch>
    </div>
  );
};
