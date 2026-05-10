const express = require('express');
const bcrypt = require('bcrypt');
const { isAuthenticated } = require('../middleware/auth');
const router = express.Router();

router.get('/profile', isAuthenticated, (req, res) => {
    const userId = req.session.user.user_id;
    
    const sql = 'SELECT user_id, first_name, last_name, email, phone, user_type FROM users WHERE user_id = ?';
    db.query(sql, [userId], (err, results) => {
        if (err) {
            return res.status(500).send('Database error');
        }
        res.render('profile', { user: results[0] });
    });
});

router.post('/profile/update', isAuthenticated, async (req, res) => {
    const { first_name, last_name, email, phone, password } = req.body;
    const userId = req.session.user.user_id;
    
    let sql = 'UPDATE users SET first_name = ?, last_name = ?, email = ?, phone = ?';
    let params = [first_name, last_name, email, phone];
    
    if (password && password.trim() !== '') {
        const hashedPassword = await bcrypt.hash(password, 10);
        sql += ', password = ?';
        params.push(hashedPassword);
    }
    
    sql += ' WHERE user_id = ?';
    params.push(userId);
    
    db.query(sql, params, (err) => {
        if (err) {
            return res.status(500).send('Database error');
        }
        
        req.session.user.first_name = first_name;
        req.session.user.last_name = last_name;
        req.session.user.email = email;
        req.session.user.phone = phone;
        
        res.redirect('/profile');
    });
});

module.exports = router;