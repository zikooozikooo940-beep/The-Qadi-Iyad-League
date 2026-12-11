require('dotenv').config();
const app = require('./app');
const connectDB = require('./config/db');

const port = Number(process.env.PORT || 4000);
if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is required. Copy .env.example to .env and set it first.');
if (!process.env.ADMIN_PASSWORD && !process.env.ADMIN_PASSWORD_HASH) throw new Error('Set ADMIN_PASSWORD or ADMIN_PASSWORD_HASH in .env before starting the API.');
connectDB().then(() => app.listen(port, () => console.log(`API listening on http://localhost:${port}`)))
  .catch(error => { console.error('Startup failed:', error); process.exit(1); });
