const mysql = require('mysql2/promise');

let pool;

function getPool() {
  if (pool) return pool;

  const host = process.env.MYSQL_HOST;
  const user = process.env.MYSQL_USER;
  if (!host || !user) {
    throw new Error('MYSQL_HOST and MYSQL_USER must be configured.');
  }

  pool = mysql.createPool({
    host,
    port: Number(process.env.MYSQL_PORT || 3306),
    user,
    password: process.env.MYSQL_PASSWORD || '',
    database: process.env.MYSQL_DATABASE || 'grapact_db',
    waitForConnections: true,
    connectionLimit: 10,
    queueLimit: 0,
    supportBigNumbers: true,
    bigNumberStrings: true,
    charset: 'utf8mb4'
  });

  return pool;
}

module.exports = { getPool };
