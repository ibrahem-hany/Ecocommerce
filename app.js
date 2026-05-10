require('dotenv').config();
const express = require('express');
const session = require('express-session');
const path = require('path');
const mysql = require('mysql2');
const bcrypt = require('bcrypt');

const app = express();

const db = mysql.createConnection({
    host: process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME
});

db.connect((err) => {
    if (err) {
        console.error('Database connection failed:', err);
        process.exit(1);
    }
    console.log('Connected to MySQL database');
});

global.db = db;

app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'public')));

app.use(session({
    secret: process.env.SESSION_SECRET || 'secretkey',
    resave: false,
    saveUninitialized: false,
    cookie: { secure: false, maxAge: 3600000 }
}));

app.use((req, res, next) => {
    res.locals.user = req.session.user || null;
    next();
});

app.get('/', (req, res) => {
    const sql = `SELECT p.*, u.first_name, u.last_name 
                 FROM products p 
                 JOIN users u ON p.seller_id = u.user_id 
                 WHERE p.stock > 0 
                 ORDER BY p.created_at DESC`;
    
    db.query(sql, (err, products) => {
        if (err) {
            console.error(err);
            return res.status(500).send('Database error');
        }
        res.render('index', { products: products || [], searchParams: null });
    });
});

app.get('/login', (req, res) => {
    if (req.session.user) return res.redirect('/');
    res.render('login', { error: null });
});

app.get('/signup', (req, res) => {
    if (req.session.user) return res.redirect('/');
    res.render('signup', { error: null });
});

app.post('/login', (req, res) => {
    const { email, password } = req.body;
    
    const sql = 'SELECT * FROM users WHERE email = ?';
    db.query(sql, [email], async (err, results) => {
        if (err) return res.status(500).send('Database error');
        
        if (results.length === 0) {
            return res.render('login', { error: 'Invalid email or password' });
        }
        
        const user = results[0];
        let validPassword;
        if (user.password === password) {
            validPassword = true;
        } else {
            validPassword = await bcrypt.compare(password, user.password);
        }
        
        if (!validPassword) {
            return res.render('login', { error: 'Invalid email or password' });
        }
        
        req.session.user = {
            user_id: user.user_id,
            first_name: user.first_name,
            last_name: user.last_name,
            email: user.email,
            phone: user.phone,
            user_type: user.user_type
        };
        
        res.redirect('/');
    });
});

app.post('/signup', async (req, res) => {
    const { first_name, last_name, email, phone, password, user_type } = req.body;
    
    const checkSql = 'SELECT * FROM users WHERE email = ?';
    db.query(checkSql, [email], async (err, results) => {
        if (err) return res.status(500).send('Database error');
        
        if (results.length > 0) {
            return res.render('signup', { error: 'Email already exists' });
        }
        
        const hashedPassword = await bcrypt.hash(password, 10);
        
        const insertSql = `INSERT INTO users (first_name, last_name, email, phone, password, user_type) 
                           VALUES (?, ?, ?, ?, ?, ?)`;
        
        db.query(insertSql, [first_name, last_name, email, phone, hashedPassword, user_type], (err, result) => {
            if (err) return res.status(500).send('Database error');
            res.redirect('/login');
        });
    });
});

app.get('/logout', (req, res) => {
    req.session.destroy();
    res.redirect('/');
});

app.get('/product-detail/:id', (req, res) => {
    const productId = req.params.id;
    
    const sql = `SELECT p.*, u.first_name, u.last_name, u.user_id as seller_id 
                 FROM products p 
                 JOIN users u ON p.seller_id = u.user_id 
                 WHERE p.product_id = ?`;
    
    db.query(sql, [productId], (err, results) => {
        if (err) return res.status(500).send('Database error');
        
        if (results.length === 0) return res.status(404).send('Product not found');
        
        res.render('product-detail', { product: results[0] });
    });
});

app.get('/add-product', (req, res) => {
    if (!req.session.user || req.session.user.user_type !== 'seller') return res.redirect('/');
    res.render('add-product');
});

app.post('/add-product', (req, res) => {
    if (!req.session.user || req.session.user.user_type !== 'seller') return res.redirect('/');
    const { product_name, brand, image_url, price, stock, description } = req.body;
    const seller_id = req.session.user.user_id;
    
    const sql = `INSERT INTO products (seller_id, product_name, brand, image_url, price, stock, description) 
                 VALUES (?, ?, ?, ?, ?, ?, ?)`;
    
    db.query(sql, [seller_id, product_name, brand, image_url, price, stock, description], (err, result) => {
        if (err) return res.status(500).send('Database error');
        res.redirect('/');
    });
});

app.get('/cart', (req, res) => {
    if (!req.session.user) return res.redirect('/login');
    const userId = req.session.user.user_id;
    
    const sql = `SELECT c.cart_id, c.quantity, p.product_id, p.product_name, p.price, p.image_url, p.stock
                 FROM cart c
                 JOIN products p ON c.product_id = p.product_id
                 WHERE c.user_id = ?`;
    
    db.query(sql, [userId], (err, cartItems) => {
        if (err) return res.status(500).send('Database error');
        
        let subtotal = 0;
        cartItems.forEach(item => {
            subtotal += item.price * item.quantity;
        });
        
        res.render('cart', { cartItems, subtotal, shipping: 0, total: subtotal });
    });
});

app.post('/cart/add', (req, res) => {
    if (!req.session.user) return res.status(401).json({ error: 'Login required' });
    const { product_id, quantity } = req.body;
    const userId = req.session.user.user_id;
    
    const checkStock = 'SELECT stock FROM products WHERE product_id = ?';
    db.query(checkStock, [product_id], (err, results) => {
        if (err) return res.status(500).json({ error: 'Database error' });
        
        if (results[0].stock < quantity) {
            return res.status(400).json({ error: 'Insufficient stock' });
        }
        
        const checkCart = 'SELECT * FROM cart WHERE user_id = ? AND product_id = ?';
        db.query(checkCart, [userId, product_id], (err, cartResults) => {
            if (err) return res.status(500).json({ error: 'Database error' });
            
            if (cartResults.length > 0) {
                const newQuantity = cartResults[0].quantity + parseInt(quantity);
                const updateSql = 'UPDATE cart SET quantity = ? WHERE user_id = ? AND product_id = ?';
                db.query(updateSql, [newQuantity, userId, product_id], (err) => {
                    if (err) return res.status(500).json({ error: 'Database error' });
                    res.json({ success: true });
                });
            } else {
                const insertSql = 'INSERT INTO cart (user_id, product_id, quantity) VALUES (?, ?, ?)';
                db.query(insertSql, [userId, product_id, quantity], (err) => {
                    if (err) return res.status(500).json({ error: 'Database error' });
                    res.json({ success: true });
                });
            }
        });
    });
});

app.post('/cart/update', (req, res) => {
    const { cart_id, quantity } = req.body;
    const userId = req.session.user.user_id;
    
    if (quantity <= 0) {
        const deleteSql = 'DELETE FROM cart WHERE cart_id = ? AND user_id = ?';
        db.query(deleteSql, [cart_id, userId], (err) => {
            res.json({ success: true });
        });
    } else {
        const updateSql = 'UPDATE cart SET quantity = ? WHERE cart_id = ? AND user_id = ?';
        db.query(updateSql, [quantity, cart_id, userId], (err) => {
            res.json({ success: true });
        });
    }
});

app.post('/cart/remove', (req, res) => {
    const { cart_id } = req.body;
    const userId = req.session.user.user_id;
    
    const sql = 'DELETE FROM cart WHERE cart_id = ? AND user_id = ?';
    db.query(sql, [cart_id, userId], (err) => {
        res.json({ success: true });
    });
});

app.post('/cart/checkout', (req, res) => {
    const userId = req.session.user.user_id;
    
    const getCartSql = `SELECT c.product_id, c.quantity, p.price
                        FROM cart c
                        JOIN products p ON c.product_id = p.product_id
                        WHERE c.user_id = ?`;
    
    db.query(getCartSql, [userId], (err, cartItems) => {
        if (err) return res.status(500).send('Database error');
        
        if (cartItems.length === 0) return res.redirect('/cart');
        
        let totalAmount = 0;
        cartItems.forEach(item => {
            totalAmount += item.price * item.quantity;
        });
        
        const orderSql = 'INSERT INTO orders (user_id, total_amount, status) VALUES (?, ?, "pending")';
        db.query(orderSql, [userId, totalAmount], (err, orderResult) => {
            if (err) return res.status(500).send('Database error');
            
            const orderId = orderResult.insertId;
            let completed = 0;
            
            cartItems.forEach(item => {
                const itemSql = 'INSERT INTO order_items (order_id, product_id, quantity, price_at_time) VALUES (?, ?, ?, ?)';
                db.query(itemSql, [orderId, item.product_id, item.quantity, item.price], (err) => {
                    if (err) return res.status(500).send('Database error');
                    completed++;
                    
                    if (completed === cartItems.length) {
                        const clearCartSql = 'DELETE FROM cart WHERE user_id = ?';
                        db.query(clearCartSql, [userId], (err) => {
                            res.redirect('/orders');
                        });
                    }
                });
            });
        });
    });
});

app.get('/orders', (req, res) => {
    if (!req.session.user) return res.redirect('/login');
    const userId = req.session.user.user_id;
    
    const sql = `SELECT order_id, order_date, total_amount, status 
                 FROM orders 
                 WHERE user_id = ? 
                 ORDER BY order_date DESC`;
    
    db.query(sql, [userId], (err, orders) => {
        if (err) return res.status(500).send('Database error');
        res.render('orders', { orders });
    });
});

app.get('/profile', (req, res) => {
    if (!req.session.user) return res.redirect('/login');
    const userId = req.session.user.user_id;
    
    const sql = 'SELECT user_id, first_name, last_name, email, phone, user_type FROM users WHERE user_id = ?';
    db.query(sql, [userId], (err, results) => {
        if (err) return res.status(500).send('Database error');
        res.render('profile', { user: results[0] });
    });
});

app.post('/profile/update', async (req, res) => {
    const { first_name, last_name, email, phone, password } = req.body;
    const userId = req.session.user.user_id;
    
    if (password && password.trim() !== '') {
        const hashedPassword = await bcrypt.hash(password, 10);
        const sql = 'UPDATE users SET first_name = ?, last_name = ?, email = ?, phone = ?, password = ? WHERE user_id = ?';
        db.query(sql, [first_name, last_name, email, phone, hashedPassword, userId], (err) => {
            if (err) return res.status(500).send('Database error');
            
            req.session.user.first_name = first_name;
            req.session.user.last_name = last_name;
            req.session.user.email = email;
            req.session.user.phone = phone;
            res.redirect('/profile');
        });
    } else {
        const sql = 'UPDATE users SET first_name = ?, last_name = ?, email = ?, phone = ? WHERE user_id = ?';
        db.query(sql, [first_name, last_name, email, phone, userId], (err) => {
            if (err) return res.status(500).send('Database error');
            
            req.session.user.first_name = first_name;
            req.session.user.last_name = last_name;
            req.session.user.email = email;
            req.session.user.phone = phone;
            res.redirect('/profile');
        });
    }
});

app.get('/my-products', (req, res) => {
    if (!req.session.user || req.session.user.user_type !== 'seller') return res.redirect('/');
    const seller_id = req.session.user.user_id;
    
    const sql = 'SELECT * FROM products WHERE seller_id = ? ORDER BY created_at DESC';
    db.query(sql, [seller_id], (err, products) => {
        if (err) return res.status(500).send('Database error');
        res.render('my-products', { products });
    });
});

app.post('/products/search', (req, res) => {
    let sql = `SELECT p.*, u.first_name, u.last_name 
               FROM products p 
               JOIN users u ON p.seller_id = u.user_id 
               WHERE p.stock > 0`;
    let params = [];
    
    if (req.body.search) {
        sql += ` AND (p.product_name LIKE ? OR p.description LIKE ?)`;
        params.push(`%${req.body.search}%`, `%${req.body.search}%`);
    }
    
    if (req.body.min_price && req.body.min_price !== '') {
        sql += ` AND p.price >= ?`;
        params.push(req.body.min_price);
    }
    
    if (req.body.max_price && req.body.max_price !== '') {
        sql += ` AND p.price <= ?`;
        params.push(req.body.max_price);
    }
    
    if (req.body.brand && req.body.brand !== '') {
        sql += ` AND p.brand LIKE ?`;
        params.push(`%${req.body.brand}%`);
    }
    
    sql += ` ORDER BY p.created_at DESC`;
    
    db.query(sql, params, (err, products) => {
        if (err) return res.status(500).send('Database error');
        res.render('index', { products, searchParams: req.body });
    });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});