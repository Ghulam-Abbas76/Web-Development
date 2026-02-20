import express from 'express';
import session from 'express-session';
import bcrypt from 'bcrypt';
import dotenv from 'dotenv';
import { all, get, initDb, run } from './src/db.js';
import { generateOpportunities, generateRoadmap } from './src/ai.js';

dotenv.config();
initDb();

const app = express();
const PORT = process.env.PORT || 3000;

app.set('view engine', 'ejs');
app.set('views', './views');
app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static('public'));
app.use(
  session({
    secret: process.env.SESSION_SECRET || 'dev-secret-change-me',
    resave: false,
    saveUninitialized: false,
    cookie: { maxAge: 1000 * 60 * 60 * 24 }
  })
);

const authOnly = (req, res, next) => {
  if (!req.session.user) return res.redirect('/login');
  return next();
};

const progressForUser = async (userId) => {
  const row = await get('SELECT COUNT(*) as total, SUM(completed) as done FROM tasks WHERE user_id = ?', [userId]);
  const total = row?.total || 0;
  const completed = row?.done || 0;
  const percentage = total > 0 ? Number(((completed / total) * 100).toFixed(1)) : 0;
  const readiness = Math.min(100, Math.round((percentage * 0.7) + (total >= 7 ? 30 : total * 3)));

  const existing = await get('SELECT id FROM progress WHERE user_id = ?', [userId]);
  if (!existing) {
    await run(
      'INSERT INTO progress (user_id, completed_tasks, total_tasks, progress_percentage, income_readiness_score) VALUES (?, ?, ?, ?, ?)',
      [userId, completed, total, percentage, readiness]
    );
  } else {
    await run(
      'UPDATE progress SET completed_tasks = ?, total_tasks = ?, progress_percentage = ?, income_readiness_score = ?, updated_at = CURRENT_TIMESTAMP WHERE user_id = ?',
      [completed, total, percentage, readiness, userId]
    );
  }

  return { completed, total, percentage, readiness };
};

app.get('/', (req, res) => {
  res.render('landing', { user: req.session.user });
});

app.get('/signup', (req, res) => res.render('signup', { error: null }));
app.post('/signup', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    const hash = await bcrypt.hash(password, 10);
    const created = await run('INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)', [name, email, hash]);
    req.session.user = { id: created.lastID, name, email, subscription_plan: 'free' };
    res.redirect('/app/dashboard');
  } catch {
    res.render('signup', { error: 'Email already exists or invalid input.' });
  }
});

app.get('/login', (req, res) => res.render('login', { error: null }));
app.post('/login', async (req, res) => {
  const { email, password } = req.body;
  const user = await get('SELECT * FROM users WHERE email = ?', [email]);
  if (!user) return res.render('login', { error: 'Invalid credentials.' });

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) return res.render('login', { error: 'Invalid credentials.' });

  req.session.user = {
    id: user.id,
    name: user.name,
    email: user.email,
    subscription_plan: user.subscription_plan
  };

  return res.redirect('/app/dashboard');
});

app.get('/logout', (req, res) => req.session.destroy(() => res.redirect('/')));

app.get('/app/dashboard', authOnly, async (req, res) => {
  const profile = await get('SELECT * FROM user_profiles WHERE user_id = ?', [req.session.user.id]);
  const progress = await progressForUser(req.session.user.id);
  const roadmap = await get('SELECT * FROM roadmaps WHERE user_id = ? ORDER BY id DESC LIMIT 1', [req.session.user.id]);
  const todayTasks = await all('SELECT * FROM tasks WHERE user_id = ? AND completed = 0 LIMIT 4', [req.session.user.id]);

  res.render('dashboard', { user: req.session.user, profile, progress, roadmap, todayTasks });
});

app.get('/app/setup', authOnly, async (req, res) => {
  const profile = await get('SELECT * FROM user_profiles WHERE user_id = ?', [req.session.user.id]);
  res.render('setup', { user: req.session.user, profile });
});

app.post('/app/setup', authOnly, async (req, res) => {
  const { country, city, skill, current_level, income_goal, time_per_day, focus_type } = req.body;
  const existing = await get('SELECT id FROM user_profiles WHERE user_id = ?', [req.session.user.id]);
  if (existing) {
    await run(`UPDATE user_profiles SET country=?, city=?, skill=?, current_level=?, income_goal=?, time_per_day=?, focus_type=? WHERE user_id=?`,
      [country, city, skill, current_level, income_goal, time_per_day, focus_type, req.session.user.id]);
  } else {
    await run(`INSERT INTO user_profiles (user_id, country, city, skill, current_level, income_goal, time_per_day, focus_type) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [req.session.user.id, country, city, skill, current_level, income_goal, time_per_day, focus_type]);
  }

  res.redirect('/app/roadmap');
});

app.get('/app/roadmap', authOnly, async (req, res) => {
  const roadmap = await get('SELECT * FROM roadmaps WHERE user_id = ? ORDER BY id DESC LIMIT 1', [req.session.user.id]);
  const tasks = roadmap ? await all('SELECT * FROM tasks WHERE roadmap_id = ? ORDER BY id ASC', [roadmap.id]) : [];
  res.render('roadmap', { user: req.session.user, roadmap, tasks });
});

app.post('/app/roadmap/generate', authOnly, async (req, res) => {
  const profile = await get('SELECT * FROM user_profiles WHERE user_id = ?', [req.session.user.id]);
  if (!profile) return res.redirect('/app/setup');

  const generated = await generateRoadmap(profile);

  const savedRoadmap = await run(
    'INSERT INTO roadmaps (user_id, title, estimated_time_to_income, resources, projects, milestones) VALUES (?, ?, ?, ?, ?, ?)',
    [
      req.session.user.id,
      generated.title,
      generated.estimated_time_to_income,
      JSON.stringify(generated.resources || []),
      JSON.stringify(generated.projects || []),
      JSON.stringify(generated.milestones || [])
    ]
  );

  await run('DELETE FROM tasks WHERE user_id = ?', [req.session.user.id]);

  for (const item of generated.tasks || []) {
    await run('INSERT INTO tasks (roadmap_id, user_id, day_label, task_text) VALUES (?, ?, ?, ?)', [
      savedRoadmap.lastID,
      req.session.user.id,
      item.day,
      item.task
    ]);
  }

  await progressForUser(req.session.user.id);
  res.redirect('/app/roadmap');
});

app.get('/app/progress', authOnly, async (req, res) => {
  const tasks = await all('SELECT * FROM tasks WHERE user_id = ? ORDER BY id ASC', [req.session.user.id]);
  const progress = await progressForUser(req.session.user.id);
  res.render('progress', { user: req.session.user, tasks, progress });
});

app.post('/app/tasks/:id/toggle', authOnly, async (req, res) => {
  const task = await get('SELECT * FROM tasks WHERE id = ? AND user_id = ?', [req.params.id, req.session.user.id]);
  if (!task) return res.status(404).json({ error: 'Task not found' });
  await run('UPDATE tasks SET completed = ? WHERE id = ?', [task.completed ? 0 : 1, task.id]);
  const progress = await progressForUser(req.session.user.id);
  return res.json(progress);
});

app.get('/app/opportunities', authOnly, async (req, res) => {
  let saved = await get('SELECT * FROM opportunities WHERE user_id = ?', [req.session.user.id]);

  if (!saved) {
    const profile = await get('SELECT * FROM user_profiles WHERE user_id = ?', [req.session.user.id]);
    if (profile) {
      const generated = await generateOpportunities(profile);
      await run(
        `INSERT INTO opportunities (user_id, freelance_ideas, project_ideas, business_ideas, portfolio_ideas)
         VALUES (?, ?, ?, ?, ?)`,
        [
          req.session.user.id,
          JSON.stringify(generated.freelance),
          JSON.stringify(generated.projects),
          JSON.stringify(generated.business),
          JSON.stringify(generated.portfolio)
        ]
      );
      saved = await get('SELECT * FROM opportunities WHERE user_id = ?', [req.session.user.id]);
    }
  }

  const isPro = req.session.user.subscription_plan === 'pro';
  res.render('opportunities', { user: req.session.user, data: saved, isPro });
});

app.post('/app/opportunities/refresh', authOnly, async (req, res) => {
  const profile = await get('SELECT * FROM user_profiles WHERE user_id = ?', [req.session.user.id]);
  if (!profile) return res.redirect('/app/setup');

  const generated = await generateOpportunities(profile);
  await run(
    `INSERT INTO opportunities (user_id, freelance_ideas, project_ideas, business_ideas, portfolio_ideas)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET
      freelance_ideas=excluded.freelance_ideas,
      project_ideas=excluded.project_ideas,
      business_ideas=excluded.business_ideas,
      portfolio_ideas=excluded.portfolio_ideas,
      updated_at=CURRENT_TIMESTAMP`,
    [
      req.session.user.id,
      JSON.stringify(generated.freelance),
      JSON.stringify(generated.projects),
      JSON.stringify(generated.business),
      JSON.stringify(generated.portfolio)
    ]
  );

  res.redirect('/app/opportunities');
});

app.get('/app/profile', authOnly, async (req, res) => {
  const profile = await get('SELECT * FROM user_profiles WHERE user_id = ?', [req.session.user.id]);
  res.render('profile', { user: req.session.user, profile });
});

app.post('/app/profile', authOnly, async (req, res) => {
  const { skill, income_goal, country, time_per_day } = req.body;
  await run('UPDATE user_profiles SET skill = ?, income_goal = ?, country = ?, time_per_day = ? WHERE user_id = ?',
    [skill, income_goal, country, time_per_day, req.session.user.id]);
  res.redirect('/app/dashboard');
});

app.listen(PORT, () => {
  console.log(`Skill and Business Advisor PRO running on http://localhost:${PORT}`);
});
