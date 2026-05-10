const express = require('express');
const bcrypt = require('bcrypt');
const router = express.Router();

router.get('/login', (req, res) => {
    if (req.session.user) {
        return res.redirect('/');
    }
    res.render('login');
});

router.get('/signup', (req, res) => {
    if (req.session.user) {
        return res.redirect('/');
    }
    res.render('signup');
});

router.post('/login', (req, res) => {
    const { email, password } = req.body;
    
    const sql = 'SELECT * FROM users WHERE email = ?';
    db.query(sql, [email], async (err, results) => {
        if (err) {
            return res.status(500).send('Database error');
        }
        
        if (results.length === 0) {
            return res.render('login', { error: 'Invalid email or password' });
        }
        
        const user = results[0];
        const validPassword = await bcrypt.compare(password, user.password);
        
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

router.post('/signup', async (req, res) => {
    const { first_name, last_name, email, phone, password, user_type } = req.body;
    
    const checkSql = 'SELECT * FROM users WHERE email = ?';
    db.query(checkSql, [email], async (err, results) => {
        if (err) {
            return res.status(500).send('Database error');
        }
        
        if (results.length > 0) {
            return res.render('signup', { error: 'Email already exists' });
        }
        
        const hashedPassword = await bcrypt.hash(password, 10);
        
        const insertSql = `INSERT INTO users (first_name, last_name, email, phone, password, user_type) 
                           VALUES (?, ?, ?, ?, ?, ?)`;
        
        db.query(insertSql, [first_name, last_name, email, phone, hashedPassword, user_type], (err, result) => {
            if (err) {
                return res.status(500).send('Database error');
            }
            res.redirect('/login');
        });
    });
});

router.get('/logout', (req, res) => {
    req.session.destroy();
    res.redirect('/');
});

module.exports = router;