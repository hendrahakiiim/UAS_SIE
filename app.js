const API_URL = 'api.php';
const rp = n => 'Rp' + Math.round(n).toLocaleString('id-ID');
const today = () => new Date().toISOString().slice(0, 10);
const STAT = ['Diterima', 'Dicuci', 'Disetrika', 'Siap', 'Selesai'];

let D = {
  serv: {},
  cust: [],
  orders: [],
  stock: [],
  purch: [],
  jurnal: [],
  emp: []
};

async function loadAll() {
  try {
    const res = await fetch(`${API_URL}?action=get_all`);
    const data = await res.json();
    if (data && data.cust) {
      D = data;
      go(cur);
    }
  } catch (err) {
    console.error('Gagal memuat database:', err);
    document.getElementById('app').innerHTML = `<div class="card"><h3 class="neg">Koneksi Database Gagal</h3><p>Pastikan server PHP/MySQL berjalan dan file <b>database.sql</b> sudah di-import.</p></div>`;
  }
}

async function apiPost(action, payload = {}) {
  const res = await fetch(`${API_URL}?action=${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  return await res.json();
}

async function resetData() {
  if (!confirm('Reset seluruh data ke data demo awal?')) return;
  await apiPost('reset_demo');
  await loadAll();
}

const C = id => (D.cust.find(c => c.id == id) || {}).nama || '-';
const harga = o => (D.serv[o.layanan] || 0) * o.kg;

const MENU = [
  ['dash', 'Dashboard'],
  ['jual', 'Penjualan'],
  ['crm', 'Pelanggan (CRM)'],
  ['inv', 'Inventori'],
  ['beli', 'Pembelian'],
  ['keu', 'Keuangan'],
  ['sdm', 'SDM & Gaji']
];
let cur = 'dash';

function nav() {
  document.getElementById('nav').innerHTML = MENU.map(m =>
    `<button class="${m[0] == cur ? 'on' : ''}" onclick="go('${m[0]}')">${m[1]}</button>`
  ).join('');
}

function go(p) {
  cur = p;
  nav();
  document.getElementById('app').innerHTML = V[p]();
}

const pemasukan = () => D.jurnal.filter(j => j.tipe == 'Pemasukan').reduce((a, b) => a + Number(b.jml), 0);
const pengeluaran = () => D.jurnal.filter(j => j.tipe == 'Pengeluaran').reduce((a, b) => a + Number(b.jml), 0);
const gaji = e => Number(e.gaji) * Math.min(Number(e.hadir), 26) / 26;

const V = {
  dash() {
    const low = D.stock.filter(s => Number(s.qty) < Number(s.min));
    const act = D.orders.filter(o => o.status != 'Selesai').length;
    const cnt = STAT.map(s => D.orders.filter(o => o.status == s).length);
    const mx = Math.max(1, ...cnt);
    return `<h2>Dashboard</h2><div class="grid g4">
      <div class="card kpi"><small>Pemasukan</small><b class="pos">${rp(pemasukan())}</b></div>
      <div class="card kpi"><small>Pengeluaran</small><b class="neg">${rp(pengeluaran())}</b></div>
      <div class="card kpi"><small>Laba bersih</small><b>${rp(pemasukan() - pengeluaran())}</b></div>
      <div class="card kpi"><small>Order aktif</small><b>${act}</b></div></div><br>
      <div class="grid g2"><div class="card"><h3>Order per tahap proses</h3><div class="bar">${STAT.map((s, i) => `<div><span style="height:${cnt[i] / mx * 110 + 4}px"></span>${s}<br><b>${cnt[i]}</b></div>`).join('')}</div></div>
      <div class="card"><h3>Peringatan stok menipis</h3>${low.length ? low.map(s => `<p class="low">${s.nama}: sisa ${s.qty} (min ${s.min})</p>`).join('') : '<p>Semua stok aman.</p>'}<p class="note">Beli di menu Pembelian untuk menambah stok otomatis.</p></div></div>`;
  },
  jual() {
    return `<h2>Penjualan / Order Laundry</h2><div class="card"><h3>Order baru</h3><div class="row">
      <select id="oc">${D.cust.map(c => `<option value="${c.id}">${c.nama}</option>`).join('')}</select>
      <select id="ol">${Object.keys(D.serv).map(s => `<option>${s}</option>`).join('')}</select>
      <input id="ok" type="number" step="0.5" min="0.5" value="1" style="width:90px"> kg/pcs
      <button class="btn" onclick="addOrder()">Buat order</button></div>
      <p class="note">Harga dihitung otomatis dari tarif layanan. Poin loyalitas: 1 poin per Rp10.000.</p></div><br>
      <div class="card"><table><tr><th>No</th><th>Pelanggan</th><th>Layanan</th><th>Qty</th><th>Total</th><th>Status</th><th>Bayar</th><th></th></tr>
      ${D.orders.slice().reverse().map(o => `<tr><td>#${o.id}</td><td>${C(o.cust)}</td><td>${o.layanan}</td><td>${o.kg}</td><td>${rp(harga(o))}</td><td><span class="tag t-${o.status}">${o.status}</span></td>
      <td>${o.bayar == 1 ? 'Lunas' : `<button class="btn s o" onclick="pay(${o.id})">Bayar</button>`}</td>
      <td>${o.status != 'Selesai' ? `<button class="btn s" onclick="nextSt(${o.id})">Lanjut tahap</button>` : ''}</td></tr>`).join('')}</table></div>`;
  },
  crm() {
    return `<h2>Pelanggan (CRM)</h2><div class="card"><div class="row"><input id="cn" placeholder="Nama pelanggan"><input id="ch" placeholder="No. HP"><button class="btn" onclick="addCust()">Tambah</button></div></div><br>
      <div class="card"><table><tr><th>Nama</th><th>HP</th><th>Total order</th><th>Total belanja</th><th>Poin</th><th>Level</th></tr>
      ${D.cust.map(c => {
        const os = D.orders.filter(o => o.cust == c.id);
        const tot = os.reduce((a, o) => a + harga(o), 0);
        const lv = c.poin >= 100 ? 'Gold' : c.poin >= 40 ? 'Silver' : 'Reguler';
        return `<tr><td>${c.nama}</td><td>${c.hp}</td><td>${os.length}</td><td>${rp(tot)}</td><td>${c.poin}</td><td><span class="tag" style="background:var(--pri2);color:var(--pri)">${lv}</span></td></tr>`;
      }).join('')}</table>
      <p class="note">Level: Silver ≥ 40 poin, Gold ≥ 100 poin (diskon/promo khusus).</p></div>`;
  },
  inv() {
    return `<h2>Inventori Bahan</h2><div class="card"><table><tr><th>Bahan</th><th>Stok</th><th>Min</th><th>Harga satuan</th><th>Nilai</th><th>Status</th></tr>
      ${D.stock.map(s => `<tr><td>${s.nama}</td><td class="${Number(s.qty) < Number(s.min) ? 'low' : ''}">${s.qty}</td><td>${s.min}</td><td>${rp(s.harga)}</td><td>${rp(s.qty * s.harga)}</td><td>${Number(s.qty) < Number(s.min) ? '<span class="low">Perlu restock</span>' : 'Aman'}</td></tr>`).join('')}</table>
      <p class="note">Stok berkurang otomatis 0,05 unit deterjen/pewangi per kg saat order dibuat.</p></div>`;
  },
  beli() {
    return `<h2>Pembelian</h2><div class="card"><h3>Pembelian bahan baru</h3><div class="row">
      <select id="pi">${D.stock.map(s => `<option value="${s.id}">${s.nama}</option>`).join('')}</select>
      <input id="pq" type="number" min="1" value="5" style="width:80px"><input id="ps" placeholder="Supplier" value="CV Kimia Jaya">
      <button class="btn" onclick="addPurch()">Catat pembelian</button></div><p class="note">Otomatis menambah stok dan mencatat pengeluaran di jurnal.</p></div><br>
      <div class="card"><table><tr><th>Tanggal</th><th>Bahan</th><th>Qty</th><th>Supplier</th><th class="right">Total</th></tr>
      ${D.purch.slice().reverse().map(p => `<tr><td>${p.tgl}</td><td>${(D.stock.find(s => s.id == p.item) || {}).nama}</td><td>${p.qty}</td><td>${p.sup}</td><td class="right">${rp(p.total)}</td></tr>`).join('')}</table></div>`;
  },
  keu() {
    const m = pemasukan(), k = pengeluaran();
    return `<h2>Keuangan & Akuntansi</h2><div class="grid g4">
      <div class="card kpi"><small>Total pemasukan</small><b class="pos">${rp(m)}</b></div><div class="card kpi"><small>Total pengeluaran</small><b class="neg">${rp(k)}</b></div>
      <div class="card kpi"><small>Laba / (rugi)</small><b class="${m - k >= 0 ? 'pos' : 'neg'}">${rp(m - k)}</b></div></div><br>
      <div class="card"><h3>Catat transaksi manual</h3><div class="row"><input id="jk" placeholder="Keterangan"><select id="jt"><option>Pengeluaran</option><option>Pemasukan</option></select><input id="jj" type="number" placeholder="Jumlah" style="width:130px"><button class="btn" onclick="addJ()">Simpan</button></div></div><br>
      <div class="card"><h3>Jurnal kas</h3><table><tr><th>Tgl</th><th>Keterangan</th><th>Tipe</th><th class="right">Jumlah</th></tr>
      ${D.jurnal.slice().reverse().map(j => `<tr><td>${j.tgl}</td><td>${j.ket}</td><td>${j.tipe}</td><td class="right ${j.tipe == 'Pemasukan' ? 'pos' : 'neg'}">${rp(j.jml)}</td></tr>`).join('')}</table></div>`;
  },
  sdm() {
    const tot = D.emp.reduce((a, e) => a + gaji(e), 0);
    return `<h2>SDM & Penggajian</h2><div class="card"><table><tr><th>Nama</th><th>Jabatan</th><th>Gaji pokok</th><th>Hadir (26 hr)</th><th>Gaji dibayar</th><th></th></tr>
      ${D.emp.map(e => `<tr><td>${e.nama}</td><td>${e.jabatan}</td><td>${rp(e.gaji)}</td><td>${e.hadir} <button class="btn s o" onclick="hadir(${e.id})">+1 hadir</button></td><td>${rp(gaji(e))}</td><td></td></tr>`).join('')}</table>
      <p class="note">Gaji dibayar = gaji pokok × kehadiran / 26 hari.</p><div class="row"><b>Total gaji bulan ini: ${rp(tot)}</b><button class="btn" onclick="payroll(${tot})">Bayar gaji (catat ke jurnal)</button></div></div>`;
  }
};

async function addOrder() {
  const cust = +document.getElementById('oc').value;
  const layanan = document.getElementById('ol').value;
  const kg = +document.getElementById('ok').value;
  if (!kg || kg <= 0) return;
  await apiPost('add_order', { cust, layanan, kg });
  await loadAll();
}

async function nextSt(id) {
  await apiPost('next_status', { id });
  await loadAll();
}

async function pay(id) {
  await apiPost('pay_order', { id });
  await loadAll();
}

async function addCust() {
  const nama = document.getElementById('cn').value.trim();
  const hp = document.getElementById('ch').value.trim();
  if (!nama) return;
  await apiPost('add_cust', { nama, hp });
  await loadAll();
}

async function addPurch() {
  const item = +document.getElementById('pi').value;
  const qty = +document.getElementById('pq').value;
  const sup = document.getElementById('ps').value.trim();
  if (!qty || qty <= 0) return;
  await apiPost('add_purch', { item, qty, sup });
  await loadAll();
}

async function addJ() {
  const ket = document.getElementById('jk').value.trim();
  const tipe = document.getElementById('jt').value;
  const jml = +document.getElementById('jj').value;
  if (!ket || !jml) return;
  await apiPost('add_jurnal', { ket, tipe, jml });
  await loadAll();
}

async function hadir(id) {
  await apiPost('add_hadir', { id });
  await loadAll();
}

async function payroll(total) {
  await apiPost('pay_payroll', { total });
  cur = 'keu';
  await loadAll();
}

nav();
loadAll();
