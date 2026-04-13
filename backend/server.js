require('dotenv').config();
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const { Pool } = require('pg');
const cors = require('cors');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');

// Rate limiters
const apiLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 200, standardHeaders: true, legacyHeaders: false });
const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, standardHeaders: true, legacyHeaders: false });

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
    credentials: true,
  },
});

app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true,
}));
app.use(express.json({ limit: '2mb' }));
app.use(cookieParser());
app.use('/api', apiLimiter);

const pool = new Pool({
  connectionString: process.env.DATABASE_URL
});

const JWT_SECRET = process.env.JWT_SECRET || 'super_secret';

// --- AUTH METADATA ---
// Mock OAuth login endpoint for testing
app.get('/api/auth/google', (req, res) => {
    // In a real app we redirect to Google OAuth. 
    // Here we just mock the success callback redirection for the test.
    res.redirect(`/api/auth/callback?email=testuser@example.com`);
});

app.get('/api/auth/callback', async (req, res) => {
    const email = req.query.email || 'testuser@example.com';
    try {
        const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
        if (rows.length > 0) {
            const user = rows[0];
            const token = jwt.sign({ id: user.id }, JWT_SECRET, { expiresIn: '1d' });
            res.cookie('token', token, { httpOnly: true, path: '/' });
            return res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:3000'}/board/dashboard`);
        }
        res.status(404).json({ error: 'User not found' });
    } catch (error) {
        res.status(500).json({ error: error.message });
    }
});

app.post('/api/auth/mock-login', loginLimiter, async (req, res) => {
  const { email } = req.body;
  try {
    const { rows } = await pool.query('SELECT * FROM users WHERE email = $1', [email]);
    if (rows.length > 0) {
      const user = rows[0];
      const token = jwt.sign({ id: user.id }, JWT_SECRET, { expiresIn: '1d' });
      res.cookie('token', token, { httpOnly: true, path: '/' });
      return res.json({ success: true, user });
    }
    return res.status(404).json({ error: 'User not found' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/auth/session', async (req, res) => {
  const token = req.cookies.token;
  if (!token) return res.status(401).json({ error: 'Unauthorized' });

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    const { rows } = await pool.query('SELECT id, name, email, image FROM users WHERE id = $1', [decoded.id]);
    if (rows.length > 0) {
      return res.json({ user: rows[0] });
    }
    res.status(401).json({ error: 'Unauthorized' });
  } catch (error) {
    res.status(401).json({ error: 'Unauthorized' });
  }
});

// --- BOARD API ---
app.post('/api/boards', async (req, res) => {
  const token = req.cookies.token;
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  const { name } = req.body;
  try {
    const { rows } = await pool.query(
      `INSERT INTO boards (objects, name) VALUES ('[]'::jsonb, $1) RETURNING id, name`,
      [name || 'Untitled Board']
    );
    res.status(201).json({ boardId: rows[0].id, name: rows[0].name });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/boards', async (req, res) => {
  const token = req.cookies.token;
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  try {
    const { rows } = await pool.query(
      'SELECT id, name, updated_at, jsonb_array_length(objects) AS object_count FROM boards ORDER BY updated_at DESC LIMIT 50'
    );
    res.json({ boards: rows.map(r => ({ boardId: r.id, name: r.name || 'Untitled Board', updatedAt: r.updated_at, objectCount: parseInt(r.object_count || 0) })) });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.delete('/api/boards/:boardId', async (req, res) => {
  const token = req.cookies.token;
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  try {
    await pool.query('DELETE FROM boards WHERE id = $1', [req.params.boardId]);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});


app.post('/api/boards/:boardId', async (req, res) => {
  const token = req.cookies.token;
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  
  const { boardId } = req.params;
  const { objects, name } = req.body;

  // Input validation
  if (!Array.isArray(objects)) return res.status(400).json({ error: 'objects must be an array' });
  if (objects.length > 5000) return res.status(400).json({ error: 'Too many objects on canvas (max 5000)' });

  try {
    const result = await pool.query(
      'UPDATE boards SET objects = $1, name = COALESCE($2, name), updated_at = CURRENT_TIMESTAMP WHERE id = $3 RETURNING id',
      [JSON.stringify(objects), name || null, boardId]
    );
    if (result.rowCount === 0) return res.status(404).json({ error: 'Board not found' });
    res.json({ success: true, boardId });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get('/api/boards/:boardId', async (req, res) => {
  const token = req.cookies.token;
  if (!token) return res.status(401).json({ error: 'Unauthorized' });
  
  const { boardId } = req.params;
  try {
    const { rows } = await pool.query('SELECT id, name, objects, updated_at FROM boards WHERE id = $1', [boardId]);
    if (rows.length > 0) {
      const board = rows[0];
      return res.json({
        boardId: board.id,
        name: board.name || 'Untitled Board',
        objects: board.objects,
        updatedAt: board.updated_at
      });
    }
    res.status(404).json({ error: 'Board not found' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// --- HEALTH API ---
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// --- WEBSOCKETS ---
const roomUsersMap = {}; // { roomId: [{ id, name }] }

io.on('connection', (socket) => {
  console.log(`Socket connected: ${socket.id}`);
  let currentRoom = null;
  let currentUser = { id: socket.id, name: `User ${socket.id.substring(0,4)}` };

  socket.on('joinRoom', (data) => {
    const { boardId } = data;
    if (currentRoom) {
      socket.leave(currentRoom);
      roomUsersMap[currentRoom] = roomUsersMap[currentRoom].filter(u => u.id !== currentUser.id);
      io.to(currentRoom).emit('roomUsers', { users: roomUsersMap[currentRoom] });
    }
    
    currentRoom = boardId;
    socket.join(currentRoom);
    
    if (!roomUsersMap[currentRoom]) {
      roomUsersMap[currentRoom] = [];
    }
    roomUsersMap[currentRoom].push(currentUser);
    
    io.to(currentRoom).emit('roomUsers', { users: roomUsersMap[currentRoom] });
  });

  socket.on('cursorMove', (data) => {
    if (currentRoom) {
      socket.to(currentRoom).emit('cursorUpdate', {
        userId: currentUser.id,
        name: currentUser.name,
        x: data.x,
        y: data.y
      });
    }
  });

  socket.on('draw', (data) => {
    if (currentRoom) {
      socket.to(currentRoom).emit('drawUpdate', data);
    }
  });

  socket.on('addObject', (data) => {
    if (currentRoom) {
      socket.to(currentRoom).emit('objectAdded', data);
    }
  });

  socket.on('canvasSync', (data) => {
    if (currentRoom) {
      socket.to(currentRoom).emit('canvasSync', data);
    }
  });

  socket.on('disconnect', () => {
    if (currentRoom && roomUsersMap[currentRoom]) {
      roomUsersMap[currentRoom] = roomUsersMap[currentRoom].filter(u => u.id !== currentUser.id);
      io.to(currentRoom).emit('roomUsers', { users: roomUsersMap[currentRoom] });
    }
  });
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`Backend listening on port ${PORT}`);
});
