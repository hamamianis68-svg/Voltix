const bcrypt = require('bcryptjs');
const { getDatabase, saveDatabase } = require('../database/database');

async function registerUser(name, email, password, phone, role = 'CUSTOMER') {
  const db = await getDatabase();

  email = email.trim().toLowerCase();

  if (!name || !email || !password) {
    throw new Error('الاسم والبريد وكلمة المرور مطلوبة');
  }

  if (password.length < 6) {
    throw new Error('كلمة المرور يجب أن تكون 6 أحرف على الأقل');
  }

  const existing = db.exec(
    `SELECT id FROM users WHERE email = ?`,
    [email]
  );

  if (existing.length && existing[0].values.length) {
    throw new Error('البريد الإلكتروني مستخدم بالفعل');
  }

  const passwordHash = await bcrypt.hash(password, 10);

  const safeRole =
    role === 'SELLER' ? 'SELLER' : 'CUSTOMER';

  db.run(
    `INSERT INTO users
    (name, email, password_hash, phone, role)
    VALUES (?, ?, ?, ?, ?)`,
    [
      name.trim(),
      email,
      passwordHash,
      phone || null,
      safeRole
    ]
  );

  saveDatabase();

  const result = db.exec(
    `SELECT id, name, email, phone, role, created_at
     FROM users
     WHERE email = ?`,
    [email]
  );

  return result[0].values[0];
}

async function loginUser(email, password) {
  const db = await getDatabase();

  email = email.trim().toLowerCase();

  const result = db.exec(
    `SELECT *
     FROM users
     WHERE email = ?`,
    [email]
  );

  if (!result.length || !result[0].values.length) {
    throw new Error('البريد أو كلمة المرور غير صحيحة');
  }

  const columns = result[0].columns;
  const values = result[0].values[0];

  const user = {};

  columns.forEach((column, index) => {
    user[column] = values[index];
  });

  const valid = await bcrypt.compare(
    password,
    user.password_hash
  );

  if (!valid) {
    throw new Error('البريد أو كلمة المرور غير صحيحة');
  }

  delete user.password_hash;

  return user;
}

module.exports = {
  registerUser,
  loginUser
};
