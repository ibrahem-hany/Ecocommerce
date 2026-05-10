function isAuthenticated(req, res, next) {
    if (req.session.user) {
        return next();
    }
    res.redirect('/login');
}

function isSeller(req, res, next) {
    if (req.session.user && req.session.user.user_type === 'seller') {
        return next();
    }
    res.redirect('/');
}

function isCustomer(req, res, next) {
    if (req.session.user && req.session.user.user_type === 'customer') {
        return next();
    }
    res.redirect('/');
}

module.exports = { isAuthenticated, isSeller, isCustomer };