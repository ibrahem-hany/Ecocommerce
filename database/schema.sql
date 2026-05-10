CREATE DATABASE IF NOT EXISTS ecomarket;
USE ecomarket;

CREATE TABLE users (
    user_id INT PRIMARY KEY AUTO_INCREMENT,
    first_name VARCHAR(50) NOT NULL,
    last_name VARCHAR(50) NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    phone VARCHAR(20) NOT NULL,
    password VARCHAR(255) NOT NULL,
    user_type ENUM('customer', 'seller') NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CHECK (email LIKE '%_@__%.__%')
);

CREATE TABLE products (
    product_id INT PRIMARY KEY AUTO_INCREMENT,
    seller_id INT NOT NULL,
    product_name VARCHAR(100) NOT NULL,
    brand VARCHAR(50) NOT NULL,
    image_url TEXT,
    price DECIMAL(10,2) NOT NULL CHECK (price > 0),
    stock INT NOT NULL CHECK (stock >= 0),
    description TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (seller_id) REFERENCES users(user_id) ON DELETE CASCADE
);

CREATE TABLE cart (
    cart_id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    product_id INT NOT NULL,
    quantity INT NOT NULL CHECK (quantity > 0),
    added_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE CASCADE,
    UNIQUE KEY unique_cart_item (user_id, product_id)
);

CREATE TABLE orders (
    order_id INT PRIMARY KEY AUTO_INCREMENT,
    user_id INT NOT NULL,
    order_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    total_amount DECIMAL(10,2) NOT NULL CHECK (total_amount >= 0),
    status ENUM('pending', 'shipped', 'delivered', 'cancelled') DEFAULT 'pending',
    FOREIGN KEY (user_id) REFERENCES users(user_id) ON DELETE CASCADE
);

CREATE TABLE order_items (
    order_item_id INT PRIMARY KEY AUTO_INCREMENT,
    order_id INT NOT NULL,
    product_id INT NOT NULL,
    quantity INT NOT NULL CHECK (quantity > 0),
    price_at_time DECIMAL(10,2) NOT NULL CHECK (price_at_time > 0),
    FOREIGN KEY (order_id) REFERENCES orders(order_id) ON DELETE CASCADE,
    FOREIGN KEY (product_id) REFERENCES products(product_id) ON DELETE CASCADE
);

DELIMITER //

CREATE TRIGGER update_stock_after_order
AFTER INSERT ON order_items
FOR EACH ROW
BEGIN
    UPDATE products 
    SET stock = stock - NEW.quantity 
    WHERE product_id = NEW.product_id;
END//

CREATE TRIGGER prevent_negative_stock
BEFORE UPDATE ON products
FOR EACH ROW
BEGIN
    IF NEW.stock < 0 THEN
        SIGNAL SQLSTATE '45000' SET MESSAGE_TEXT = 'Stock cannot be negative';
    END IF;
END//

DELIMITER ;

DELIMITER //

CREATE PROCEDURE GetUserOrders(IN p_user_id INT)
BEGIN
    SELECT o.order_id, o.order_date, o.total_amount, o.status,
           COUNT(oi.order_item_id) as item_count
    FROM orders o
    LEFT JOIN order_items oi ON o.order_id = oi.order_id
    WHERE o.user_id = p_user_id
    GROUP BY o.order_id
    ORDER BY o.order_date DESC;
END//

CREATE PROCEDURE GetSellerProducts(IN p_seller_id INT)
BEGIN
    SELECT product_id, product_name, price, stock, created_at
    FROM products
    WHERE seller_id = p_seller_id;
END//

DELIMITER ;

DELIMITER //

CREATE FUNCTION CalculateOrderTotal(p_order_id INT)
RETURNS DECIMAL(10,2)
DETERMINISTIC
BEGIN
    DECLARE total DECIMAL(10,2);
    SELECT SUM(quantity * price_at_time) INTO total
    FROM order_items
    WHERE order_id = p_order_id;
    RETURN IFNULL(total, 0);
END//

DELIMITER ;

INSERT INTO users (first_name, last_name, email, phone, password, user_type) VALUES
('Admin', 'User', 'admin@example.com', '05000000000', '$2b$10$N9qo8uLOickgx2ZMRZoMy.Mr9qo8uLOickgx2ZMRZoMy', 'seller'),
('John', 'Doe', 'john@example.com', '05551112233', '$2b$10$N9qo8uLOickgx2ZMRZoMy.Mr9qo8uLOickgx2ZMRZoMy', 'customer');

INSERT INTO products (seller_id, product_name, brand, image_url, price, stock, description) VALUES
(1, 'Wireless Headphones', 'Sony', 'https://placehold.co/300x200', 1250.00, 50, 'High-quality sound with noise cancellation'),
(1, 'Smart Watch', 'Apple', 'https://placehold.co/300x200', 2400.00, 30, 'Track your fitness and notifications'),
(1, 'Coffee Maker', 'Philips', 'https://placehold.co/300x200', 850.00, 100, 'Brew perfect espresso every morning'),
(1, 'Mechanical Keyboard', 'Logitech', 'https://placehold.co/300x200', 1100.00, 45, 'RGB backlit mechanical keyboard');