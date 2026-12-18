CREATE DATABASE IF NOT EXISTS rms_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE rms_db;

CREATE TABLE IF NOT EXISTS users (
    user_id INT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(120) NOT NULL,
    email VARCHAR(150) NOT NULL UNIQUE,
    mobile_no VARCHAR(20) NOT NULL,
    password_hash VARCHAR(255) NOT NULL,
    role ENUM('admin', 'cashier', 'waiter', 'chef') NOT NULL,
    is_active TINYINT(1) NOT NULL DEFAULT 1,
    failed_attempts INT NOT NULL DEFAULT 0,
    locked_until DATETIME NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS tables (
    table_id INT AUTO_INCREMENT PRIMARY KEY,
    table_no VARCHAR(20) NOT NULL UNIQUE,
    capacity INT NOT NULL,
    status ENUM('Available', 'Reserved', 'Occupied') NOT NULL DEFAULT 'Available'
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS menu_items (
    item_id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(120) NOT NULL,
    description TEXT NULL,
    category ENUM('appetizer', 'main course', 'dessert', 'drinks') NOT NULL,
    price DECIMAL(10,2) NOT NULL,
    image_path VARCHAR(255) NULL,
    is_available TINYINT(1) NOT NULL DEFAULT 1,
    is_deleted TINYINT(1) NOT NULL DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS orders (
    order_id INT AUTO_INCREMENT PRIMARY KEY,
    order_no VARCHAR(25) NOT NULL UNIQUE,
    order_type ENUM('dine-in', 'take-out', 'delivery') NOT NULL,
    status ENUM('Pending', 'Preparing', 'Served', 'Paid', 'Cancelled') NOT NULL DEFAULT 'Pending',
    table_id INT NULL,
    customer_name VARCHAR(120) NULL,
    customer_mobile VARCHAR(20) NULL,
    delivery_address TEXT NULL,
    cancellation_reason VARCHAR(255) NULL,
    created_by INT NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_orders_table FOREIGN KEY (table_id) REFERENCES tables(table_id) ON DELETE SET NULL,
    CONSTRAINT fk_orders_user FOREIGN KEY (created_by) REFERENCES users(user_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS order_items (
    order_item_id INT AUTO_INCREMENT PRIMARY KEY,
    order_id INT NOT NULL,
    item_id INT NOT NULL,
    quantity INT NOT NULL,
    unit_price DECIMAL(10,2) NOT NULL,
    CONSTRAINT fk_order_items_order FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE,
    CONSTRAINT fk_order_items_item FOREIGN KEY (item_id) REFERENCES menu_items(item_id)
) ENGINE=InnoDB;

INSERT IGNORE INTO users (user_id, full_name, email, mobile_no, password_hash, role, is_active) VALUES
(1, 'Red Louies Aguilar', 'admin@rms.local', '09171000001', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'admin', 1),
(2, 'Clarence Tilaon', 'waiter@rms.local', '09171000002', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'waiter', 1),
(3, 'Joshua Evangelio', 'cashier@rms.local', '09171000003', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'cashier', 1),
(4, 'Zeejay Isabela', 'chef@rms.local', '09171000004', '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'chef', 1);

INSERT IGNORE INTO tables (table_id, table_no, capacity, status) VALUES
(1, 'T-01', 2, 'Available'),
(2, 'T-02', 4, 'Available'),
(3, 'T-03', 4, 'Reserved'),
(4, 'T-04', 6, 'Available'),
(5, 'T-05', 8, 'Available');

INSERT IGNORE INTO menu_items (item_id, name, description, category, price, is_available) VALUES
(1, 'Tapsilog Special', 'Marinated beef tapa, garlic fried rice, and sunny-side egg', 'main course', 145.00, 1),
(2, 'Tocilog Classic', 'Sweet cured pork tocino, garlic rice, and fried egg', 'main course', 130.00, 1),
(3, 'Longsilog Feast', 'Garlic pork longganisa, sinangag, and egg', 'main course', 135.00, 1),
(4, 'Bangsilog Crispy', 'Boneless marinated milkfish, garlic rice, and egg', 'main course', 155.00, 1),
(5, 'Lumpiang Shanghai', 'Crispy pork spring rolls with sweet chili dip', 'appetizer', 95.00, 1),
(6, 'Sizzling Tofu', 'Crispy diced tofu in savory creamy pepper sauce', 'appetizer', 110.00, 1),
(7, 'Leche Flan', 'Rich caramel custard dessert', 'dessert', 75.00, 1),
(8, 'Iced Calamansi Juice', 'Freshly squeezed calamansi with honey', 'drinks', 55.00, 1);