let express = require('express');
let app = express();

const { Pool } = require('pg');
require('dotenv').config();
const cors = require('cors');
const { supabase } = require('./supabaseClient');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized: false },
});

app.use(cors());
app.use(express.json());

function sendSuccess(res, data, meta = {}, status = 200) {
  res.status(status).json({ success: true, data, meta });
}

async function verifySupabaseSession(req, res, next) {
  const auth = req.headers.authorization;
  if (!auth) return res.status(401).end();
  const token = auth.split(' ')[1];
  const { data, error } = await supabase.auth.getUser(token);
  if (error || !data.user) return res.status(401).end();
  req.user = {
    userId: data.user.id,
    email: data.user.email,
    role: data.user.app_metadata?.role || 'user',
  };
  next();
}

function requireRole(role) {
  return (req, res, next) => {
    if (req.user.role !== role) {
      return res.status(403).end();
    }
    next();
  };
}

//v1.post('/auth/signup', async (req, res) => {
async function signupV1(req, res) {
  const { email, password } = req.body;
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) {
    if (error.message.includes('already registered')) {
      return res.status(409).json({ error: 'Email already in use' });
    }
    return res.status(400).json({ error: error.message });
  }
  res.status(201).json({ user: data.user });
}

async function signupV2(req, res) {
  const { email, password } = req.body;
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) {
    if (error.message.includes('already registered')) {
      return res.status(409).json({ error: 'Email already in use' });
    }
    return res.status(400).json({ error: error.message });
  }
  sendSuccess(res, { user: data.user });
}

//v1.post('/auth/login', async (req, res) => {
async function loginV1(req, res) {
  const { email, password } = req.body;
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return res.status(401).json({ error: error.message });
  }
  res.json({ session: data.session });
}

async function loginV2(req, res) {
  const { email, password } = req.body;
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return res.status(401).json({ error: error.message });
  }
  sendSuccess(res, { session: data.session });
}

/*v1.get('/whoami', verifySupabaseSession, (req, res) => {
  res.json({ userId: req.user.userId, email: req.user.email, role: req.user.role });
  });*/
async function whoamiv1(req, res) {
  res.json({ userId: req.user.userId, email: req.user.email, role: req.user.role });
}

async function whoamiv2(req, res) {
  sendSuccess(res, { userId: req.user.userId, email: req.user.email, role: req.user.role });
}

//v1.get('/posts', async (req, res) => {
async function getAllPostsV1(req, res) {
  try {
    const result = await pool.query(
      `SELECT abc_posts.id, abc_posts.title, abc_posts.content, abc_posts.created_at, abc_posts.user_id, abc_users.username AS author FROM abc_posts JOIN abc_users ON abc_posts.user_id = abc_users.id ORDER BY abc_posts.created_at DESC`
    );
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong' });
  }
}

async function getAllPostsV2(req, res) {
  try {
    const result = await pool.query(
      `SELECT abc_posts.id, abc_posts.title, abc_posts.content, abc_posts.created_at, abc_posts.user_id, abc_users.username AS author FROM abc_posts JOIN abc_users ON abc_posts.user_id = abc_users.id ORDER BY abc_posts.created_at DESC`
    );
    sendSuccess(res, result.rows, { count: result.rows.length });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong' });
  }
}

//v1.post('/posts', verifySupabaseSession, async (req, res) => {
async function createPostV1(req, res) {
  const { title, content } = req.body;
  try {
    const result = await pool.query(
      'INSERT INTO abc_posts (title, content, user_id) VALUES ($1, $2, $3) RETURNING *',
      [title, content, req.user.userId]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong' });
  }
}

async function createPostV2(req, res) {
  const { title, content } = req.body;
  try {
    const result = await pool.query(
      'INSERT INTO abc_posts (title, content, user_id) VALUES ($1, $2, $3) RETURNING *',
      [title, content, req.user.userId]
    );
    sendSuccess(res, result.rows[0], {}, 201);
    res.status(201).json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong' });
  }
}

//v1.patch('/posts/:id', verifySupabaseSession, async (req, res) => {
async function updatePostV1(req, res) {
  const { title, content } = req.body;
  try {
    const result = await pool.query(
      `UPDATE abc_posts SET title = COALESCE($1, title), content = COALESCE($2, content)
      WHERE id = $3 AND user_id = $4 RETURNING *`,
      [title, content, req.params.id, req.user.userId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Post not found, or not yours to edit' });
    }
    res.json(result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong' });
  }
}

async function updatePostV2(req, res) {
  const { title, content } = req.body;
  try {
    const result = await pool.query(
      `UPDATE abc_posts SET title = COALESCE($1, title), content = COALESCE($2, content)
      WHERE id = $3 AND user_id = $4 RETURNING *`,
      [title, content, req.params.id, req.user.userId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Post not found, or not yours to edit' });
    }
    sendSuccess(res, result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong' });
  }
}

//v1.delete('/posts/:id', verifySupabaseSession, async (req, res) => {
async function deletePostV1(req, res) {
  try {
    const result = await pool.query(
      'DELETE FROM abc_posts WHERE id = $1 AND user_id = $2 RETURNING *',
      [req.params.id, req.user.userId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Post not found, or not yours to delete' });
    }
    res.json({ deleted: result.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong' });
  }
}

async function deletePostV2(req, res) {
  try {
    const result = await pool.query(
      'DELETE FROM abc_posts WHERE id = $1 AND user_id = $2 RETURNING *',
      [req.params.id, req.user.userId]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Post not found, or not yours to delete' });
    }
    sendSuccess(res, result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong' });
  }
}

//v1.delete('/posts/:id/force', verifySupabaseSession, requireRole('admin'), async (req, res) => {
async function forceDeletePostV1(req, res) {
  try {
    const result = await pool.query(
      'DELETE FROM abc_posts WHERE id = $1 RETURNING *',
      [req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Post not found' });
    }
    res.json({ deleted: result.rows[0] });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong' });
  }
}

async function forceDeletePostV2(req, res) {
  try {
    const result = await pool.query(
      'DELETE FROM abc_posts WHERE id = $1 RETURNING *',
      [req.params.id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Post not found' });
    }
    sendSuccess(res, result.rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Something went wrong' });
  }
}

const v1 = express.Router();
v1.post('/auth/signup', signupV1);
v1.post('/auth/login', loginV1);
v1.get("/whoami", verifySupabaseSession, whoamiv1);
v1.get('/posts', getAllPostsV1);
v1.post('/posts', verifySupabaseSession, createPostV1);
v1.patch('/posts/:id', verifySupabaseSession, updatePostV1);
v1.delete('/posts/:id', verifySupabaseSession, deletePostV1);
v1.delete('/posts/:id/force', verifySupabaseSession, requireRole('admin'), forceDeletePostV1);

const v2 = express.Router();
v1.post('/auth/signup', signupV2);
v1.post('/auth/login', loginV2);
v2.get("/whoami", verifySupabaseSession, whoamiv2);
v1.get('/posts', getAllPostsV2);
v1.post('/posts', verifySupabaseSession, createPostV2);
v1.patch('/posts/:id', verifySupabaseSession, updatePostV2);
v1.delete('/posts/:id', verifySupabaseSession, deletePostV2);
v1.delete('/posts/:id/force', verifySupabaseSession, requireRole('admin'), forceDeletePostV2);

app.use("/api/v1", v1);
app.use("/api/v2", v2);

app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Mini Blog API listening on port ${PORT}`);
});
