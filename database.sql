-- ==========================================================
-- DATABASE CLEANFLOW ERP - LAUNDRY BERSIH SEJAHTERA
-- ==========================================================

CREATE DATABASE IF NOT EXISTS db_Loundry
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE db_Loundry;

-- 1. Tabel Layanan & Tarif
CREATE TABLE IF NOT EXISTS layanan (
    nama_layanan VARCHAR(100) PRIMARY KEY,
    harga_per_unit DECIMAL(12, 2) NOT NULL
) ENGINE=InnoDB;

-- 2. Tabel Pelanggan (CRM)
CREATE TABLE IF NOT EXISTS pelanggan (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nama VARCHAR(100) NOT NULL,
    hp VARCHAR(25) DEFAULT '',
    poin INT DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- 3. Tabel Pesanan / Order Laundry
CREATE TABLE IF NOT EXISTS pesanan (
    id INT AUTO_INCREMENT PRIMARY KEY,
    pelanggan_id INT NOT NULL,
    nama_layanan VARCHAR(100) NOT NULL,
    qty DECIMAL(8, 2) NOT NULL,
    status ENUM('Diterima', 'Dicuci', 'Disetrika', 'Siap', 'Selesai') DEFAULT 'Diterima',
    tanggal DATE NOT NULL,
    sudah_bayar TINYINT(1) DEFAULT 0,
    FOREIGN KEY (pelanggan_id) REFERENCES pelanggan(id) ON DELETE CASCADE,
    FOREIGN KEY (nama_layanan) REFERENCES layanan(nama_layanan) ON UPDATE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=1001;

-- 4. Tabel Inventori Bahan
CREATE TABLE IF NOT EXISTS inventori (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nama_bahan VARCHAR(100) NOT NULL,
    stok DECIMAL(10, 2) NOT NULL DEFAULT 0,
    stok_min DECIMAL(10, 2) NOT NULL DEFAULT 0,
    harga_satuan DECIMAL(12, 2) NOT NULL DEFAULT 0
) ENGINE=InnoDB;

-- 5. Tabel Pembelian Bahan
CREATE TABLE IF NOT EXISTS pembelian (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tanggal DATE NOT NULL,
    inventori_id INT NOT NULL,
    qty DECIMAL(10, 2) NOT NULL,
    total_harga DECIMAL(15, 2) NOT NULL,
    supplier VARCHAR(100) DEFAULT '',
    FOREIGN KEY (inventori_id) REFERENCES inventori(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- 6. Tabel Jurnal Keuangan
CREATE TABLE IF NOT EXISTS jurnal_keuangan (
    id INT AUTO_INCREMENT PRIMARY KEY,
    tanggal DATE NOT NULL,
    keterangan VARCHAR(255) NOT NULL,
    tipe ENUM('Pemasukan', 'Pengeluaran') NOT NULL,
    jumlah DECIMAL(15, 2) NOT NULL
) ENGINE=InnoDB;

-- 7. Tabel SDM & Karyawan
CREATE TABLE IF NOT EXISTS karyawan (
    id INT AUTO_INCREMENT PRIMARY KEY,
    nama VARCHAR(100) NOT NULL,
    jabatan VARCHAR(100) NOT NULL,
    gaji_pokok DECIMAL(15, 2) NOT NULL,
    jumlah_hadir INT NOT NULL DEFAULT 0
) ENGINE=InnoDB;

-- ==========================================================
-- DATA AWAL (SEED DEMO)
-- ==========================================================

INSERT INTO layanan (nama_layanan, harga_per_unit) VALUES
('Cuci Kiloan', 7000),
('Cuci + Setrika', 9000),
('Setrika Saja', 5000),
('Bed Cover', 35000),
('Express (6 jam)', 14000);

INSERT INTO pelanggan (id, nama, hp, poin) VALUES
(1, 'Budi Santoso', '0812-1111-2222', 42),
(2, 'Siti Aminah', '0813-3333-4444', 15),
(3, 'Kost Mawar', '0857-5555-6666', 120);

INSERT INTO pesanan (id, pelanggan_id, nama_layanan, qty, status, tanggal, sudah_bayar) VALUES
(1001, 1, 'Cuci + Setrika', 5.00, 'Selesai', CURDATE(), 1),
(1002, 3, 'Cuci Kiloan', 12.00, 'Dicuci', CURDATE(), 0),
(1003, 2, 'Bed Cover', 2.00, 'Siap', CURDATE(), 1);

ALTER TABLE pesanan AUTO_INCREMENT = 1004;

INSERT INTO inventori (id, nama_bahan, stok, stok_min, harga_satuan) VALUES
(1, 'Deterjen (kg)', 18.00, 10.00, 22000),
(2, 'Pewangi (liter)', 6.00, 8.00, 30000),
(3, 'Plastik kemasan (pak)', 12.00, 5.00, 15000),
(4, 'Pelembut (liter)', 9.00, 6.00, 25000);

INSERT INTO pembelian (id, tanggal, inventori_id, qty, total_harga, supplier) VALUES
(1, CURDATE(), 1, 10.00, 220000, 'CV Kimia Jaya');

INSERT INTO jurnal_keuangan (id, tanggal, keterangan, tipe, jumlah) VALUES
(1, CURDATE(), 'Pendapatan order 1001', 'Pemasukan', 45000),
(2, CURDATE(), 'Pembelian deterjen', 'Pengeluaran', 220000),
(3, CURDATE(), 'Bayar listrik', 'Pengeluaran', 350000),
(4, CURDATE(), 'Pendapatan order 1003', 'Pemasukan', 70000);

INSERT INTO karyawan (id, nama, jabatan, gaji_pokok, jumlah_hadir) VALUES
(1, 'Rina', 'Kasir', 2800000, 24),
(2, 'Agus', 'Operator Cuci', 2600000, 26),
(3, 'Dewi', 'Penyetrika', 2500000, 22);
