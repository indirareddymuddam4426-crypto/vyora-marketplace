const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { Pool } = require('pg');

const app = express();
app.use(cors());
app.use(express.json());

const db = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: { rejectUnauthorized: false }
});

const JWT_SECRET = process.env.JWT_SECRET || 'vyora_super_secret_key_2026';
const STRONG_PASSWORD_REGEX = /^(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&#^()_\-+=]).{8,}$/;

// LAYER 1: AUTHENTICATION (verifyToken)
function verifyToken(req, res, next) {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.split(' ')[1];
    if (!token) return res.status(401).json({ error: 'No login token provided' });

    try {
        req.user = jwt.verify(token, JWT_SECRET);
        next();
    } catch (err) {
        return res.status(401).json({ error: 'Invalid or expired token' });
    }
}

// LAYER 2: ROLE AUTHORIZATION (verifyFarmer)
function verifyFarmer(req, res, next) {
    if (req.user.role !== 'farmer') {
        return res.status(403).json({ error: 'Access denied: Farmers only' });
    }
    next();
}

app.get('/', (req, res) => res.json({ status: 'Vyora v2 Production Backend Live!' }));

// 1. REAL SIGNUP
app.post('/signup', async (req, res) => {
    try {
        const { user_id, name, role, village, password } = req.body;
        if (!user_id || !name || !role || !village || !password) {
            return res.status(400).json({ error: 'All fields are required' });
        }
        if (!STRONG_PASSWORD_REGEX.test(password)) {
            return res.status(400).json({
                error: 'Password must be 8+ chars with 1 uppercase, 1 number, and 1 special symbol (@, #, $, !, etc.)'
            });
        }

        const cleanId = user_id.trim().toUpperCase();
        const existing = await db.query('SELECT user_id FROM users WHERE user_id = $1', [cleanId]);
        if (existing.rows.length > 0) {
            return res.status(400).json({ error: 'User ID already exists. Choose another ID.' });
        }

        const hash = await bcrypt.hash(password, 10);
        await db.query(
            'INSERT INTO users (user_id, name, role, village, password_hash) VALUES ($1, $2, $3, $4, $5)',
            [cleanId, name.trim(), role, village.trim(), hash]
        );

        const token = jwt.sign({ user_id: cleanId, role }, JWT_SECRET, { expiresIn: '7d' });
        res.status(201).json({ token, user: { user_id: cleanId, name: name.trim(), role, village: village.trim() } });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// 2. REAL LOGIN
app.post('/login', async (req, res) => {
    try {
        const { user_id, password } = req.body;
        if (!user_id || !password) return res.status(400).json({ error: 'Enter User ID and Password' });

        const result = await db.query('SELECT * FROM users WHERE user_id = $1', [user_id.trim().toUpperCase()]);
        const user = result.rows[0];

        if (!user || !(await bcrypt.compare(password, user.password_hash))) {
            return res.status(401).json({ error: 'Invalid User ID or Password' });
        }

        const token = jwt.sign({ user_id: user.user_id, role: user.role }, JWT_SECRET, { expiresIn: '7d' });
        res.status(200).json({
            token,
            user: { user_id: user.user_id, name: user.name, role: user.role, village: user.village }
        });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// 3. GET PRODUCTS (Uses B+ Tree Index + LEFT JOIN for Farmer Name/Village)
app.get('/products', async (req, res) => {
    try {
        const { category } = req.query;
        if (category && category !== 'All') {
            const result = await db.query(
                `SELECT p.*, COALESCE(u.name, 'Village Farmer') AS farmer_name, COALESCE(u.village, 'Telangana') AS farmer_village
                 FROM products p LEFT JOIN users u ON p.farmer_id = u.user_id
                 WHERE p.category = $1 ORDER BY p.product_id ASC`,
                [category]
            );
            return res.status(200).json(result.rows);
        }
        const result = await db.query(
            `SELECT p.*, COALESCE(u.name, 'Village Farmer') AS farmer_name, COALESCE(u.village, 'Telangana') AS farmer_village
             FROM products p LEFT JOIN users u ON p.farmer_id = u.user_id
             ORDER BY p.product_id ASC`
        );
        res.status(200).json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// 4. ADD HARVEST
app.post('/products', verifyToken, verifyFarmer, async (req, res) => {
    try {
        const { name, category, price, stock_qty, image } = req.body;
        if (!name || Number(price) <= 0 || Number(stock_qty) < 0) {
            return res.status(400).json({ error: 'Invalid product details' });
        }
        const product_id = Date.now();
        await db.query(
            'INSERT INTO products (product_id, farmer_id, name, category, price, stock_qty, image) VALUES ($1, $2, $3, $4, $5, $6, $7)',
               [product_id, req.user.user_id, name, category, Number(price), Number(stock_qty), image]


        );
        res.status(201).json({ product_id, farmer_id: req.user.user_id, name, category, price: Number(price), stock_qty: Number(stock_qty), image });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// 5. UPDATE STOCK (Farmers Only + Ownership Guard)
app.patch('/products/:id', verifyToken, verifyFarmer, async (req, res) => {
    try {
        const productId = req.params.id;
        const { change } = req.body;
        const check = await db.query('SELECT farmer_id, stock_qty FROM products WHERE product_id = $1', [productId]);
        const prod = check.rows[0];

        if (!prod) return res.status(404).json({ error: 'Product not found' });
        if (prod.farmer_id !== req.user.user_id) return res.status(403).json({ error: 'You can only update your own harvest!' });
        if (prod.stock_qty + Number(change) < 0) return res.status(400).json({ error: 'Stock cannot go below 0' });

        const updated = await db.query(
            'UPDATE products SET stock_qty = stock_qty + $1 WHERE product_id = $2 RETURNING *',
            [Number(change), productId]
        );
        res.status(200).json(updated.rows[0]);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// 6. DELETE HARVEST (3-Layer Guard)
app.delete('/products/:id', verifyToken, verifyFarmer, async (req, res) => {
    try {
        const productId = req.params.id;
        const check = await db.query('SELECT farmer_id FROM products WHERE product_id = $1', [productId]);
        const prod = check.rows[0];

        if (!prod) return res.status(404).json({ error: 'Product not found' });
        if (prod.farmer_id !== req.user.user_id) {
            return res.status(403).json({ error: 'You can only delete your own harvest!' });
        }

        await db.query('DELETE FROM products WHERE product_id = $1', [productId]);
        res.status(200).json({ message: 'Deleted successfully' });
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// 7. GET ORDERS
app.get('/orders', verifyToken, async (req, res) => {
    try {
        const result = await db.query('SELECT * FROM orders ORDER BY order_id DESC');
        res.status(200).json(result.rows);
    } catch (err) {
        res.status(500).json({ error: err.message });
    }
});

// 8. ATOMIC CHECKOUT (DB Price Lookup + BEGIN / COMMIT / ROLLBACK)
app.post('/orders', verifyToken, async (req, res) => {
    const { items } = req.body;
    if (!items || !Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'Cart is empty' });
    }

    const client = await db.connect();
    try {
        await client.query('BEGIN');
        let totalBill = 0;
        const verifiedItems = [];

        for (let item of items) {
            if (!item.qty || item.qty <= 0) throw new Error('Invalid quantity');

            const stockRes = await client.query(
                'UPDATE products SET stock_qty = stock_qty - $1 WHERE product_id = $2 AND stock_qty >= $1 RETURNING product_id, farmer_id, name, price',
                [item.qty, item.product_id]
            );

            if (stockRes.rows.length === 0) {
                throw new Error(`Item "${item.name || item.product_id}" just went out of stock!`);
            }

            const dbProd = stockRes.rows[0];
            totalBill += dbProd.price * item.qty;
            verifiedItems.push({ ...dbProd, qty: item.qty });
        }

        const orderId = Date.now();
        await client.query(
            'INSERT INTO orders (order_id, customer_id, items, total) VALUES ($1, $2, $3, $4)',
            [orderId, req.user.user_id, JSON.stringify(verifiedItems), totalBill]
        );

        await client.query('COMMIT');
        res.status(201).json({ order_id: orderId, customer_id: req.user.user_id, items: verifiedItems, total: totalBill });
    } catch (err) {
        await client.query('ROLLBACK');
        res.status(409).json({ error: err.message });
    } finally {
        client.release();
    }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`Vyora v2 Server running on port ${PORT}`));
