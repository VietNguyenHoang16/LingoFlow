const { Pool } = require('pg');

const rejectUnauthorized = process.env.DB_SSL_REJECT_UNAUTHORIZED === 'true';

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: { rejectUnauthorized },
});

async function query(sql, params = []) {
  const result = await pool.query(sql, params);
  return result.rows;
}

module.exports = {
  pool,
  query,
};
