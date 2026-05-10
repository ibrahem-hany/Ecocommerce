const express = require('express');
const { isAuthenticated, isSeller } = require('../middleware/auth');
const router = express.Router();

router.get('/product-detail/:id', (req, res) => {
    const productId = req.params.id;
    
    const sql = `SELECT p.*, u.first_name, u.last_name, u.user_id as seller_id 
                 FROM products p 
                 JOIN users u ON p.seller_id = u.user_id 
                 WHERE p.product_id = ?`;
    
    db.query(sql, [productId], (err, results) => {
        if (err) {
            return res.status(500).send('Database error');
        }
        
        if (results.length === 0) {
            return res.status(404).send('Product not found');
        }
        
        res.render('product-detail', { product: results[0] });
    });
});

router.get('/add-product', isAuthenticated, isSeller, (req, res) => {
    res.render('add-product');
});

router.post('/add-product', isAuthenticated, isSeller, (req, res) => {
    const { product_name, brand, image_url, price, stock, description } = req.body;
    const seller_id = req.session.user.user_id;
    
    const sql = `INSERT INTO products (seller_id, product_name, brand, image_url, price, stock, description) 
                 VALUES (?, ?, ?, ?, ?, ?, ?)`;
    
    db.query(sql, [seller_id, product_name, brand, image_url, price, stock, description], (err, result) => {
        if (err) {
            return res.status(500).send('Database error');
        }
        res.redirect('/');
    });
});

router.get('/my-products', isAuthenticated, isSeller, (req, res) => {
    const seller_id = req.session.user.user_id;
    
    const sql = 'CALL GetSellerProducts(?)';
    db.query(sql, [seller_id], (err, results) => {
        if (err) {
            return res.status(500).send('Database error');
        }
        res.render('my-products', { products: results[0] });
    });
});

router.post('/products/search', (req, res) => {
    const { search, min_price, max_price, brand } = req.body;
    let sql = `SELECT p.*, u.first_name, u.last_name 
               FROM products p 
               JOIN users u ON p.seller_id = u.user_id 
               WHERE p.stock > 0`;
    let params = [];
    
    if (search) {
        sql += ` AND (p.product_name LIKE ? OR p.description LIKE ?)`;
        params.push(`%${search}%`, `%${search}%`);
    }
    
    if (min_price) {
        sql += ` AND p.price >= ?`;
        params.push(min_price);
    }
    
    if (max_price) {
        sql += ` AND p.price <= ?`;
        params.push(max_price);
    }
    
    if (brand) {
        sql += ` AND p.brand LIKE ?`;
        params.push(`%${brand}%`);
    }
    
    sql += ` ORDER BY p.created_at DESC`;
    
    db.query(sql, params, (err, products) => {
        if (err) {
            return res.status(500).send('Database error');
        }
        res.render('index', { products, searchParams: req.body });
    });
});

module.exports = router;