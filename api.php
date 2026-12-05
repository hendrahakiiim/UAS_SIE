<?php
header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST');
header('Access-Control-Allow-Headers: Content-Type');

$host = 'localhost';
$dbname = 'db_Loundry';
$username = 'root';
$password = '';

try {
    $pdo = new PDO("mysql:host=$host;dbname=$dbname;charset=utf8mb4", $username, $password);
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
} catch (PDOException $e) {
    http_response_code(500);
    echo json_encode(['error' => 'Koneksi database gagal: ' . $e->getMessage()]);
    exit;
}

$action = $_GET['action'] ?? '';
$input = json_decode(file_get_contents('php://input'), true) ?? [];
$today = date('Y-m-d');

switch ($action) {
    case 'get_all':
        $servRows = $pdo->query("SELECT nama_layanan, harga_per_unit FROM layanan")->fetchAll(PDO::FETCH_ASSOC);
        $serv = [];
        foreach ($servRows as $r) {
            $serv[$r['nama_layanan']] = (float)$r['harga_per_unit'];
        }

        $cust = $pdo->query("SELECT id, nama, hp, poin FROM pelanggan ORDER BY id ASC")->fetchAll(PDO::FETCH_ASSOC);
        $orders = $pdo->query("SELECT id, pelanggan_id AS cust, nama_layanan AS layanan, qty AS kg, status, tanggal AS tgl, sudah_bayar AS bayar FROM pesanan ORDER BY id ASC")->fetchAll(PDO::FETCH_ASSOC);
        $stock = $pdo->query("SELECT id, nama_bahan AS nama, stok AS qty, stok_min AS min, harga_satuan AS harga FROM inventori ORDER BY id ASC")->fetchAll(PDO::FETCH_ASSOC);
        $purch = $pdo->query("SELECT id, tanggal AS tgl, inventori_id AS item, qty, total_harga AS total, supplier AS sup FROM pembelian ORDER BY id ASC")->fetchAll(PDO::FETCH_ASSOC);
        $jurnal = $pdo->query("SELECT id, tanggal AS tgl, keterangan AS ket, tipe, jumlah AS jml FROM jurnal_keuangan ORDER BY id ASC")->fetchAll(PDO::FETCH_ASSOC);
        $emp = $pdo->query("SELECT id, nama, jabatan, gaji_pokok AS gaji, jumlah_hadir AS hadir FROM karyawan ORDER BY id ASC")->fetchAll(PDO::FETCH_ASSOC);

        echo json_encode([
            'serv' => $serv,
            'cust' => $cust,
            'orders' => $orders,
            'stock' => $stock,
            'purch' => $purch,
            'jurnal' => $jurnal,
            'emp' => $emp
        ]);
        break;

    case 'add_order':
        $pdo->beginTransaction();
        $stmt = $pdo->prepare("INSERT INTO pesanan (pelanggan_id, nama_layanan, qty, status, tanggal, sudah_bayar) VALUES (?, ?, ?, 'Diterima', ?, 0)");
        $stmt->execute([$input['cust'], $input['layanan'], $input['kg'], $today]);

        // Kurangi stok deterjen (id=1) & pewangi (id=2) otomatis 0.05 per kg
        $kurang = 0.05 * (float)$input['kg'];
        $upd = $pdo->prepare("UPDATE inventori SET stok = GREATEST(0, ROUND(stok - ?, 2)) WHERE id IN (1, 2)");
        $upd->execute([$kurang]);
        $pdo->commit();
        echo json_encode(['status' => 'ok']);
        break;

    case 'next_status':
        $statList = ['Diterima', 'Dicuci', 'Disetrika', 'Siap', 'Selesai'];
        $stmt = $pdo->prepare("SELECT status FROM pesanan WHERE id = ?");
        $stmt->execute([$input['id']]);
        $curStatus = $stmt->fetchColumn();
        $idx = array_search($curStatus, $statList);
        if ($idx !== false && $idx < count($statList) - 1) {
            $next = $statList[$idx + 1];
            $upd = $pdo->prepare("UPDATE pesanan SET status = ? WHERE id = ?");
            $upd->execute([$next, $input['id']]);
        }
        echo json_encode(['status' => 'ok']);
        break;

    case 'pay_order':
        $pdo->beginTransaction();
        $stmt = $pdo->prepare("SELECT p.pelanggan_id, p.qty, l.harga_per_unit FROM pesanan p JOIN layanan l ON p.nama_layanan = l.nama_layanan WHERE p.id = ?");
        $stmt->execute([$input['id']]);
        $order = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($order) {
            $total = $order['qty'] * $order['harga_per_unit'];
            $poin = floor($total / 10000);

            $pdo->prepare("UPDATE pesanan SET sudah_bayar = 1 WHERE id = ?")->execute([$input['id']]);
            $pdo->prepare("INSERT INTO jurnal_keuangan (tanggal, keterangan, tipe, jumlah) VALUES (?, ?, 'Pemasukan', ?)")
                ->execute([$today, 'Pendapatan order ' . $input['id'], $total]);
            $pdo->prepare("UPDATE pelanggan SET poin = poin + ? WHERE id = ?")
                ->execute([$poin, $order['pelanggan_id']]);
        }
        $pdo->commit();
        echo json_encode(['status' => 'ok']);
        break;

    case 'add_cust':
        $stmt = $pdo->prepare("INSERT INTO pelanggan (nama, hp, poin) VALUES (?, ?, 0)");
        $stmt->execute([$input['nama'], $input['hp']]);
        echo json_encode(['status' => 'ok']);
        break;

    case 'add_purch':
        $pdo->beginTransaction();
        $stmt = $pdo->prepare("SELECT nama_bahan, harga_satuan FROM inventori WHERE id = ?");
        $stmt->execute([$input['item']]);
        $item = $stmt->fetch(PDO::FETCH_ASSOC);

        if ($item) {
            $total = $input['qty'] * $item['harga_satuan'];
            $pdo->prepare("UPDATE inventori SET stok = stok + ? WHERE id = ?")->execute([$input['qty'], $input['item']]);
            $pdo->prepare("INSERT INTO pembelian (tanggal, inventori_id, qty, total_harga, supplier) VALUES (?, ?, ?, ?, ?)")
                ->execute([$today, $input['item'], $input['qty'], $total, $input['sup']]);
            $pdo->prepare("INSERT INTO jurnal_keuangan (tanggal, keterangan, tipe, jumlah) VALUES (?, ?, 'Pengeluaran', ?)")
                ->execute([$today, 'Pembelian ' . $item['nama_bahan'], $total]);
        }
        $pdo->commit();
        echo json_encode(['status' => 'ok']);
        break;

    case 'add_jurnal':
        $stmt = $pdo->prepare("INSERT INTO jurnal_keuangan (tanggal, keterangan, tipe, jumlah) VALUES (?, ?, ?, ?)");
        $stmt->execute([$today, $input['ket'], $input['tipe'], $input['jml']]);
        echo json_encode(['status' => 'ok']);
        break;

    case 'add_hadir':
        $stmt = $pdo->prepare("UPDATE karyawan SET jumlah_hadir = LEAST(26, jumlah_hadir + 1) WHERE id = ?");
        $stmt->execute([$input['id']]);
        echo json_encode(['status' => 'ok']);
        break;

    case 'pay_payroll':
        $stmt = $pdo->prepare("INSERT INTO jurnal_keuangan (tanggal, keterangan, tipe, jumlah) VALUES (?, 'Pembayaran gaji karyawan', 'Pengeluaran', ?)");
        $stmt->execute([$today, $input['total']]);
        echo json_encode(['status' => 'ok']);
        break;

    case 'reset_demo':
        $pdo->exec("SET FOREIGN_KEY_CHECKS = 0");
        $pdo->exec("TRUNCATE TABLE jurnal_keuangan");
        $pdo->exec("TRUNCATE TABLE pembelian");
        $pdo->exec("TRUNCATE TABLE pesanan");
        $pdo->exec("TRUNCATE TABLE inventori");
        $pdo->exec("TRUNCATE TABLE pelanggan");
        $pdo->exec("TRUNCATE TABLE karyawan");
        $pdo->exec("SET FOREIGN_KEY_CHECKS = 1");

        $pdo->exec("INSERT INTO pelanggan (id, nama, hp, poin) VALUES
            (1, 'Budi Santoso', '0812-1111-2222', 42),
            (2, 'Siti Aminah', '0813-3333-4444', 15),
            (3, 'Kost Mawar', '0857-5555-6666', 120)");

        $pdo->exec("INSERT INTO pesanan (id, pelanggan_id, nama_layanan, qty, status, tanggal, sudah_bayar) VALUES
            (1001, 1, 'Cuci + Setrika', 5.00, 'Selesai', CURDATE(), 1),
            (1002, 3, 'Cuci Kiloan', 12.00, 'Dicuci', CURDATE(), 0),
            (1003, 2, 'Bed Cover', 2.00, 'Siap', CURDATE(), 1)");
        $pdo->exec("ALTER TABLE pesanan AUTO_INCREMENT = 1004");

        $pdo->exec("INSERT INTO inventori (id, nama_bahan, stok, stok_min, harga_satuan) VALUES
            (1, 'Deterjen (kg)', 18.00, 10.00, 22000),
            (2, 'Pewangi (liter)', 6.00, 8.00, 30000),
            (3, 'Plastik kemasan (pak)', 12.00, 5.00, 15000),
            (4, 'Pelembut (liter)', 9.00, 6.00, 25000)");

        $pdo->exec("INSERT INTO pembelian (id, tanggal, inventori_id, qty, total_harga, supplier) VALUES
            (1, CURDATE(), 1, 10.00, 220000, 'CV Kimia Jaya')");

        $pdo->exec("INSERT INTO jurnal_keuangan (id, tanggal, keterangan, tipe, jumlah) VALUES
            (1, CURDATE(), 'Pendapatan order 1001', 'Pemasukan', 45000),
            (2, CURDATE(), 'Pembelian deterjen', 'Pengeluaran', 220000),
            (3, CURDATE(), 'Bayar listrik', 'Pengeluaran', 350000),
            (4, CURDATE(), 'Pendapatan order 1003', 'Pemasukan', 70000)");

        $pdo->exec("INSERT INTO karyawan (id, nama, jabatan, gaji_pokok, jumlah_hadir) VALUES
            (1, 'Rina', 'Kasir', 2800000, 24),
            (2, 'Agus', 'Operator Cuci', 2600000, 26),
            (3, 'Dewi', 'Penyetrika', 2500000, 22)");

        echo json_encode(['status' => 'ok']);
        break;

    default:
        echo json_encode(['error' => 'Aksi tidak dikenal']);
}
?>
