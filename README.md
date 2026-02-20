# Skill and Business Advisor PRO

Production-oriented full-stack SaaS platform that helps users go from **Confused → Skilled → Income Ready → Earning**.

## Features
- Landing page with premium dark UI and SaaS layout
- Authentication (signup/login/logout)
- Structured skill and goal setup
- AI roadmap generation (OpenAI + local fallback)
- Daily tasks with checkbox-based progress tracking
- Income readiness score
- Opportunities generation (freelance, projects, business, portfolio)
- Profile management
- Free/Pro subscription field with Pro feature placeholders

## Tech Stack
- Node.js + Express
- EJS server-side rendering
- SQLite database
- Session-based authentication

## Run Locally
```bash
npm install
npm run dev
```
Open `http://localhost:3000`

## Environment Variables
Create `.env` (optional):
```bash
SESSION_SECRET=replace-with-strong-secret
OPENAI_API_KEY=your_key_here
OPENAI_MODEL=gpt-4o-mini
PORT=3000
```

Without an OpenAI key, the app uses deterministic execution-focused fallback generators.

## Database Tables
- `users`
- `user_profiles`
- `roadmaps`
- `tasks`
- `progress`
- `opportunities`
