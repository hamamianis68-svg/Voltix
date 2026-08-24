const { NestFactory } = require('@nestjs/core');
const { Module, Controller, Get, Post, Body } = require('@nestjs/common');
const { ServeStaticModule } = require('@nestjs/serve-static');
const path = require('path');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const { getDatabase, saveDatabase } = require('./database/database');

const sessions = new Map();

function clean(value) {
  return String(value ?? '').trim();
}

function userPublic(user) {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone,
    role: user.role
  };
}

function findUserByEmail(db, email) {
  const stmt = db.prepare(
    'SELECT id,name,email,password_hash,phone,role FROM users WHERE email = ? LIMIT 1'
  );

  stmt.bind([email]);

  let user = null;

  if (stmt.step()) {
    const row = stmt.getAsObject();
    user = row;
  }

  stmt.free();
  return user;
}

function findUserById(db, id) {
  const stmt = db.prepare(
    'SELECT id,name,email,password_hash,phone,role FROM users WHERE id = ? LIMIT 1'
  );

  stmt.bind([id]);

  let user = null;

  if (stmt.step()) {
    user = stmt.getAsObject();
  }

  stmt.free();
  return user;
}

function getSessionUser(req) {
  const auth = req.headers.authorization;

  if (!auth || !auth.startsWith('Bearer ')) {
    return null;
  }

  const token = auth.substring(7);
  const userId = sessions.get(token);

  if (!userId) {
    return null;
  }

  return userId;
}

class AppController {

  async home() {
    return {
      name: 'VolTix',
      status: 'online',
      version: '3.0.0',
      message: 'VolTix Marketplace'
    };
  }

  async products() {
    const db = await getDatabase();

    const result = db.exec(`
      SELECT
        p.id,
        p.name,
        p.slug,
        p.description,
        p.price,
        p.stock,
        p.image_url,
        p.status,
        p.seller_id,
        p.category_id,
        c.name AS category
      FROM products p
      LEFT JOIN categories c
        ON c.id = p.category_id
      WHERE p.status = 'ACTIVE'
      AND p.stock > 0
      ORDER BY p.created_at DESC
    `);

    if (!result.length) return [];

    const columns = result[0].columns;
    const values = result[0].values;

    return values.map(row => {
      const product = {};

      columns.forEach((column, index) => {
        product[column] = row[index];
      });

      return product;
    });
  }

  async register(body) {
    const name = clean(body.name);
    const email = clean(body.email).toLowerCase();
    const password = clean(body.password);
    const phone = clean(body.phone);

    const role = body.role === 'SELLER'
      ? 'SELLER'
      : 'CUSTOMER';

    if (!name || !email || !password) {
      return {
        success: false,
        message: 'الاسم والبريد وكلمة المرور مطلوبة'
      };
    }

    if (password.length < 6) {
      return {
        success: false,
        message: 'كلمة المرور يجب أن تحتوي على 6 أحرف على الأقل'
      };
    }

    const db = await getDatabase();

    const existing = findUserByEmail(db, email);

    if (existing) {
      return {
        success: false,
        message: 'هذا البريد الإلكتروني مستخدم بالفعل'
      };
    }

    const passwordHash = await bcrypt.hash(password, 10);

    const stmt = db.prepare(`
      INSERT INTO users
      (name,email,password_hash,phone,role,created_at,updated_at)
      VALUES (?,?,?,?,?,datetime('now'),datetime('now'))
    `);

    stmt.run([
      name,
      email,
      passwordHash,
      phone || null,
      role
    ]);

    stmt.free();

    saveDatabase();

    const user = findUserByEmail(db, email);

    return {
      success: true,
      message: 'تم إنشاء الحساب بنجاح',
      user: userPublic(user)
    };
  }

  async login(body) {
    const email = clean(body.email).toLowerCase();
    const password = clean(body.password);

    if (!email || !password) {
      return {
        success: false,
        message: 'أدخل البريد الإلكتروني وكلمة المرور'
      };
    }

    const db = await getDatabase();

    const user = findUserByEmail(db, email);

    if (!user) {
      return {
        success: false,
        message: 'البريد الإلكتروني أو كلمة المرور غير صحيحة'
      };
    }

    const valid = await bcrypt.compare(
      password,
      user.password_hash
    );

    if (!valid) {
      return {
        success: false,
        message: 'البريد الإلكتروني أو كلمة المرور غير صحيحة'
      };
    }

    const token = crypto.randomBytes(32).toString('hex');

    sessions.set(token, user.id);

    return {
      success: true,
      message: 'تم تسجيل الدخول بنجاح',
      token,
      user: userPublic(user)
    };
  }

  async me(req) {
    const userId = getSessionUser(req);

    if (!userId) {
      return {
        success: false,
        message: 'غير مسجل الدخول'
      };
    }

    const db = await getDatabase();
    const user = findUserById(db, userId);

    if (!user) {
      return {
        success: false,
        message: 'المستخدم غير موجود'
      };
    }

    return {
      success: true,
      user: userPublic(user)
    };
  }

  async logout(req) {
    const auth = req.headers.authorization;

    if (auth && auth.startsWith('Bearer ')) {
      const token = auth.substring(7);
      sessions.delete(token);
    }

    return {
      success: true,
      message: 'تم تسجيل الخروج'
    };
  }

  async addProduct(req, body) {
    const userId = getSessionUser(req);

    if (!userId) {
      return {
        success: false,
        message: 'يجب تسجيل الدخول أولاً'
      };
    }

    const db = await getDatabase();
    const user = findUserById(db, userId);

    if (!user || user.role !== 'SELLER') {
      return {
        success: false,
        message: 'هذه العملية متاحة للبائعين فقط'
      };
    }

    const name = clean(body.name);
    const description = clean(body.description);
    const price = Number(body.price);
    const stock = Number(body.stock);
    const imageUrl = clean(body.imageUrl);
    const categoryName = clean(body.category) || 'أخرى';

    if (!name || !Number.isFinite(price) || price <= 0) {
      return {
        success: false,
        message: 'أدخل اسم المنتج وسعرًا صحيحًا'
      };
    }

    if (!Number.isInteger(stock) || stock < 0) {
      return {
        success: false,
        message: 'الكمية غير صحيحة'
      };
    }

    let category;

    const categoryQuery = db.prepare(
      'SELECT id,name FROM categories WHERE name = ? LIMIT 1'
    );

    categoryQuery.bind([categoryName]);

    if (categoryQuery.step()) {
      category = categoryQuery.getAsObject();
    }

    categoryQuery.free();

    if (!category) {
      const slug = 'cat-' + Date.now();

      const createCategory = db.prepare(`
        INSERT INTO categories(name,slug,created_at)
        VALUES(?,?,datetime('now'))
      `);

      createCategory.run([categoryName, slug]);
      createCategory.free();

      const newCategoryQuery = db.prepare(
        'SELECT id,name FROM categories WHERE name = ? LIMIT 1'
      );

      newCategoryQuery.bind([categoryName]);

      if (newCategoryQuery.step()) {
        category = newCategoryQuery.getAsObject();
      }

      newCategoryQuery.free();
    }

    const slug =
      name
        .toLowerCase()
        .replace(/[^a-z0-9\u0600-\u06ff]+/g, '-')
        .replace(/^-|-$/g, '') +
      '-' +
      Date.now();

    const product = db.prepare(`
      INSERT INTO products
      (
        name,
        slug,
        description,
        price,
        stock,
        image_url,
        status,
        seller_id,
        category_id,
        created_at,
        updated_at
      )
      VALUES(?,?,?,?,?,?,?,?,?,datetime('now'),datetime('now'))
    `);

    product.run([
      name,
      slug,
      description || null,
      price,
      stock,
      imageUrl || null,
      'ACTIVE',
      userId,
      category.id
    ]);

    product.free();

    saveDatabase();

    return {
      success: true,
      message: 'تمت إضافة المنتج بنجاح'
    };
  }
}

Controller()(AppController);

Get('api')(
  AppController.prototype,
  'home',
  Object.getOwnPropertyDescriptor(AppController.prototype, 'home')
);

Get('products')(
  AppController.prototype,
  'products',
  Object.getOwnPropertyDescriptor(AppController.prototype, 'products')
);

Post('register')(
  AppController.prototype,
  'register',
  Object.getOwnPropertyDescriptor(AppController.prototype, 'register')
);

Post('login')(
  AppController.prototype,
  'login',
  Object.getOwnPropertyDescriptor(AppController.prototype, 'login')
);

Get('me')(
  AppController.prototype,
  'me',
  Object.getOwnPropertyDescriptor(AppController.prototype, 'me')
);

Post('logout')(
  AppController.prototype,
  'logout',
  Object.getOwnPropertyDescriptor(AppController.prototype, 'logout')
);

Post('seller/products')(
  AppController.prototype,
  'addProduct',
  Object.getOwnPropertyDescriptor(AppController.prototype, 'addProduct')
);

class AppModule {}

Module({
  imports: [
    ServeStaticModule.forRoot({
      rootPath: path.join(__dirname, '..', 'public')
    })
  ],
  controllers: [AppController]
})(AppModule);

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.enableCors();

  await app.listen(3000, '0.0.0.0');

  console.log('');
  console.log('================================');
  console.log('       VolTix MARKETPLACE');
  console.log('================================');
  console.log('API:      http://127.0.0.1:3000/api');
  console.log('Products: http://127.0.0.1:3000/products');
  console.log('Store:    http://127.0.0.1:3000');
  console.log('================================');
}

bootstrap();
