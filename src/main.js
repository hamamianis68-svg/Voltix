const { NestFactory } = require('@nestjs/core');
const {
  Module,
  Controller,
  Get,
  Post,
  Body,
  Req
} = require('@nestjs/common');

const { ServeStaticModule } = require('@nestjs/serve-static');
const path = require('path');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');

const {
  getDatabase,
  saveDatabase
} = require('./database/database');

const sessions = new Map();

function loadSessions(db) {
  const list = rows(
    db,
    `SELECT token,user_id FROM sessions`
  );

  for (const session of list) {
    sessions.set(session.token, session.user_id);
  }

  console.log(`Loaded ${list.length} saved sessions`);
}

const COMMISSION_RATE = 5;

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

function findUserById(db, id) {
  const stmt = db.prepare(`
    SELECT id,name,email,password_hash,phone,role
    FROM users
    WHERE id = ?
    LIMIT 1
  `);

  stmt.bind([id]);

  let user = null;

  if (stmt.step()) {
    user = stmt.getAsObject();
  }

  stmt.free();

  return user;
}

function findUserByEmail(db, email) {
  const stmt = db.prepare(`
    SELECT id,name,email,password_hash,phone,role
    FROM users
    WHERE email = ?
    LIMIT 1
  `);

  stmt.bind([email]);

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

  return sessions.get(token) || null;
}

function rows(db, sql, params = []) {

  const stmt = db.prepare(sql);

  if (params.length) {
    stmt.bind(params);
  }

  const result = [];

  while (stmt.step()) {
    result.push(stmt.getAsObject());
  }

  stmt.free();

  return result;
}

class AppController {

  async home() {

    return {
      name: 'VolTix',
      status: 'online',
      version: '4.0.0',
      message: 'VolTix Marketplace'
    };

  }

  async products() {

    const db = await getDatabase();

    return rows(db, `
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

  }

  async register(body) {

    const name = clean(body.name);
    const email = clean(body.email).toLowerCase();
    const password = clean(body.password);
    const phone = clean(body.phone);

    const requestedRole = clean(body.role).toUpperCase();
    const role = requestedRole === 'SELLER' ? 'SELLER' : 'CUSTOMER';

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

    if (findUserByEmail(db, email)) {

      return {
        success: false,
        message: 'هذا البريد الإلكتروني مستخدم بالفعل'
      };

    }

    const passwordHash =
      await bcrypt.hash(password, 10);

    const stmt = db.prepare(`
      INSERT INTO users
      (
        name,
        email,
        password_hash,
        phone,
        role,
        created_at,
        updated_at
      )
      VALUES (
        ?,
        ?,
        ?,
        ?,
        ?,
        datetime('now'),
        datetime('now')
      )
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

    const token = crypto.randomBytes(32).toString('hex');

    sessions.set(token, user.id);

    const sessionStmt = db.prepare(`
      INSERT OR REPLACE INTO sessions
      (token,user_id,created_at,updated_at)
      VALUES (?, ?, datetime('now'), datetime('now'))
    `);

    sessionStmt.run([token, user.id]);
    sessionStmt.free();

    saveDatabase();

    return {
      success: true,
      message: 'تم إنشاء الحساب وتسجيل الدخول بنجاح',
      token,
      user: userPublic(user)
    };

  }

  async login(body) {

    const email =
      clean(body.email).toLowerCase();

    const password =
      clean(body.password);

    const db = await getDatabase();

    const user =
      findUserByEmail(db, email);

    if (!user) {

      return {
        success: false,
        message: 'البريد الإلكتروني أو كلمة المرور غير صحيحة'
      };

    }

    const valid =
      await bcrypt.compare(
        password,
        user.password_hash
      );

    if (!valid) {

      return {
        success: false,
        message: 'البريد الإلكتروني أو كلمة المرور غير صحيحة'
      };

    }

    const token =
      crypto.randomBytes(32).toString('hex');

    sessions.set(token, user.id);

    const sessionStmt = db.prepare(`
      INSERT OR REPLACE INTO sessions
      (token,user_id,created_at,updated_at)
      VALUES (?, ?, datetime('now'), datetime('now'))
    `);

    sessionStmt.run([token, user.id]);
    sessionStmt.free();

    saveDatabase();

    return {
      success: true,
      message: 'تم تسجيل الدخول بنجاح',
      token,
      user: userPublic(user)
    };

  }

  async me(req) {

    const userId =
      getSessionUser(req);

    if (!userId) {

      return {
        success: false,
        message: 'غير مسجل الدخول'
      };

    }

    const db = await getDatabase();

    const user =
      findUserById(db, userId);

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

    const auth =
      req.headers.authorization;

    if (auth && auth.startsWith('Bearer ')) {

      const token =
        auth.substring(7);

      sessions.delete(token);

      const db = await getDatabase();

      const stmt = db.prepare(`
        DELETE FROM sessions
        WHERE token = ?
      `);

      stmt.run([token]);
      stmt.free();

      saveDatabase();

    }

    return {
      success: true,
      message: 'تم تسجيل الخروج'
    };

  }
async requestSeller(req, body) {
  const userId = getSessionUser(req);

  if (!userId) {
    return {
      success: false,
      message: 'يجب تسجيل الدخول أولاً'
    };
  }

  const businessName = clean(body.businessName);
  const description = clean(body.description);
  const phone = clean(body.phone);

  if (!businessName) {
    return {
      success: false,
      message: 'اسم المتجر مطلوب'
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

  if (user.role === 'SELLER') {
    return {
      success: false,
      message: 'أنت تاجر بالفعل'
    };
  }

  if (user.role === 'ADMIN') {
    return {
      success: false,
      message: 'حساب الإدارة لا يحتاج إلى طلب تاجر'
    };
  }

  const existing = rows(
    db,
    `
      SELECT id, status
      FROM seller_requests
      WHERE user_id = ?
      LIMIT 1
    `,
    [userId]
  )[0];

  if (existing) {
    if (existing.status === 'PENDING') {
      return {
        success: false,
        message: 'لديك طلب تاجر قيد المراجعة'
      };
    }

    if (existing.status === 'APPROVED') {
      return {
        success: false,
        message: 'تمت الموافقة على طلبك'
      };
    }
  }

  const stmt = db.prepare(`
    INSERT INTO seller_requests
    (
      user_id,
      business_name,
      description,
      phone,
      status,
      created_at,
      updated_at
    )
    VALUES (?, ?, ?, ?, 'PENDING', datetime('now'), datetime('now'))
  `);

  stmt.run([
    userId,
    businessName,
    description || null,
    phone || user.phone || null
  ]);

  stmt.free();

  saveDatabase();

  return {
    success: true,
    message: 'تم إرسال طلب التاجر بنجاح، وسيتم مراجعته من الإدارة'
  };
}
  async addProduct(req, body) {

    const userId =
      getSessionUser(req);

    if (!userId) {

      return {
        success: false,
        message: 'يجب تسجيل الدخول أولاً'
      };

    }

    const db = await getDatabase();

    const user =
      findUserById(db, userId);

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
    const categoryName =
      clean(body.category) || 'أخرى';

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

    let category =
      rows(
        db,
        'SELECT id,name FROM categories WHERE name = ? LIMIT 1',
        [categoryName]
      )[0];

    if (!category) {

      const stmt = db.prepare(`
        INSERT INTO categories
        (name,slug,created_at)
        VALUES (?,?,datetime('now'))
      `);

      stmt.run([
        categoryName,
        'cat-' + Date.now()
      ]);

      stmt.free();

      category =
        rows(
          db,
          'SELECT id,name FROM categories WHERE name = ? LIMIT 1',
          [categoryName]
        )[0];

    }

    const slug =
      'product-' +
      Date.now() +
      '-' +
      crypto.randomBytes(3).toString('hex');

    const stmt = db.prepare(`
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
      VALUES (
        ?,?,?,?,?,?,
        'ACTIVE',
        ?,?,
        datetime('now'),
        datetime('now')
      )
    `);

    stmt.run([
      name,
      slug,
      description || null,
      price,
      stock,
      imageUrl || null,
      userId,
      category.id
    ]);

    stmt.free();

    saveDatabase();

    return {
      success: true,
      message: 'تمت إضافة المنتج بنجاح'
    };

  }

  async createOrder(req, body) {

    const userId =
      getSessionUser(req);

    if (!userId) {

      return {
        success: false,
        message: 'يجب تسجيل الدخول أولاً'
      };

    }

    const items =
      Array.isArray(body.items)
        ? body.items
        : [];

    const address =
      body.address || {};

    if (!items.length) {

      return {
        success: false,
        message: 'السلة فارغة'
      };

    }

    if (
      !clean(address.fullName) ||
      !clean(address.phone) ||
      !clean(address.city) ||
      !clean(address.address)
    ) {

      return {
        success: false,
        message: 'بيانات التوصيل غير مكتملة'
      };

    }

    const db = await getDatabase();

    let total = 0;
    const checkedItems = [];

    for (const item of items) {

      const productId =
        Number(item.productId);

      const quantity =
        Number(item.quantity);

      if (
        !Number.isInteger(productId) ||
        !Number.isInteger(quantity) ||
        quantity <= 0
      ) {

        return {
          success: false,
          message: 'بيانات المنتج غير صحيحة'
        };

      }

      const product =
        rows(
          db,
          `
          SELECT id,name,price,stock,status
          FROM products
          WHERE id = ?
          LIMIT 1
          `,
          [productId]
        )[0];

      if (!product) {

        return {
          success: false,
          message: 'أحد المنتجات غير موجود'
        };

      }

      if (
        product.status !== 'ACTIVE' ||
        product.stock < quantity
      ) {

        return {
          success: false,
          message:
            `المنتج "${product.name}" غير متوفر بالكمية المطلوبة`
        };

      }

      total +=
        Number(product.price) * quantity;

      checkedItems.push({
        product,
        quantity
      });

    }

    const addressStmt = db.prepare(`
      INSERT INTO addresses
      (
        full_name,
        phone,
        city,
        address,
        postal_code,
        user_id
      )
      VALUES (?,?,?,?,?,?)
    `);

    addressStmt.run([
      clean(address.fullName),
      clean(address.phone),
      clean(address.city),
      clean(address.address),
      clean(address.postalCode) || null,
      userId
    ]);

    addressStmt.free();

    const addressRow =
      rows(
        db,
        `
        SELECT id
        FROM addresses
        WHERE user_id = ?
        ORDER BY id DESC
        LIMIT 1
        `,
        [userId]
      )[0];

    const orderStmt = db.prepare(`
      INSERT INTO orders
      (
        user_id,
        address_id,
        status,
        total,
        created_at,
        updated_at
      )
      VALUES (
        ?,
        ?,
        'PENDING',
        ?,
        datetime('now'),
        datetime('now')
      )
    `);

    orderStmt.run([
      userId,
      addressRow.id,
      total
    ]);

    orderStmt.free();

    const order =
      rows(
        db,
        `
        SELECT id,total,status
        FROM orders
        WHERE user_id = ?
        ORDER BY id DESC
        LIMIT 1
        `,
        [userId]
      )[0];

    for (const item of checkedItems) {

      const itemStmt = db.prepare(`
        INSERT INTO order_items
        (
          order_id,
          product_id,
          quantity,
          price
        )
        VALUES (?,?,?,?)
      `);

      itemStmt.run([
        order.id,
        item.product.id,
        item.quantity,
        item.product.price
      ]);

      itemStmt.free();

      const stockStmt = db.prepare(`
        UPDATE products
        SET stock = stock - ?,
            updated_at = datetime('now')
        WHERE id = ?
      `);

      stockStmt.run([
        item.quantity,
        item.product.id
      ]);

      stockStmt.free();

    }

    const paymentStmt = db.prepare(`
      INSERT INTO payments
      (
        order_id,
        method,
        status,
        amount,
        created_at,
        updated_at
      )
      VALUES (
        ?,
        'COD',
        'PENDING',
        ?,
        datetime('now'),
        datetime('now')
      )
    `);

    paymentStmt.run([
      order.id,
      total
    ]);

    paymentStmt.free();

    const commission =
      Number(
        (total * COMMISSION_RATE / 100).toFixed(2)
      );

    const commissionStmt = db.prepare(`
      INSERT INTO commissions
      (
        order_id,
        amount,
        rate,
        status,
        created_at
      )
      VALUES (
        ?,
        ?,
        ?,
        'PENDING',
        datetime('now')
      )
    `);

    commissionStmt.run([
      order.id,
      commission,
      COMMISSION_RATE
    ]);

    commissionStmt.free();

    saveDatabase();

    return {
      success: true,
      message: 'تم إنشاء الطلب بنجاح',
      order: {
        id: order.id,
        total,
        payment: 'COD',
        status: 'PENDING',
        commission: commission
      }
    };

  }

  async myOrders(req) {

    const userId =
      getSessionUser(req);

    if (!userId) {

      return {
        success: false,
        message: 'يجب تسجيل الدخول'
      };

    }

    const db = await getDatabase();

    const orders =
      rows(
        db,
        `
        SELECT
          o.id,
          o.total,
          o.status,
          o.created_at,
          p.status AS payment_status
        FROM orders o
        LEFT JOIN payments p
          ON p.order_id = o.id
        WHERE o.user_id = ?
        ORDER BY o.created_at DESC
        `,
        [userId]
      );

    return {
      success: true,
      orders
    };

  }

  async sellerOrders(req) {

    const userId =
      getSessionUser(req);

    if (!userId) {

      return {
        success: false,
        message: 'يجب تسجيل الدخول'
      };

    }

    const db = await getDatabase();

    const user =
      findUserById(db, userId);

    if (!user || user.role !== 'SELLER') {

      return {
        success: false,
        message: 'البائع فقط يستطيع رؤية الطلبات'
      };

    }

    const orders =
      rows(
        db,
        `
        SELECT DISTINCT
          o.id,
          o.status,
          o.total,
          o.created_at,
          u.name AS customer_name,
          u.phone AS customer_phone
        FROM orders o
        JOIN users u
          ON u.id = o.user_id
        JOIN order_items oi
          ON oi.order_id = o.id
        JOIN products p
          ON p.id = oi.product_id
        WHERE p.seller_id = ?
        ORDER BY o.created_at DESC
        `,
        [userId]
      );

    return {
      success: true,
      orders
    };

  }

  async adminSellerRequests(req) {
    const userId = getSessionUser(req);

    if (!userId) {
      return {
        success: false,
        message: 'يجب تسجيل الدخول'
      };
    }

    const db = await getDatabase();
    const user = findUserById(db, userId);

    if (!user || user.role !== 'ADMIN') {
      return {
        success: false,
        message: 'صلاحيات الإدارة مطلوبة'
      };
    }

    const requests = rows(
      db,
      `
        SELECT
          sr.id,
          sr.user_id,
          sr.business_name,
          sr.description,
          sr.phone,
          sr.status,
          sr.admin_note,
          sr.created_at,
          u.name AS user_name,
          u.email AS user_email
        FROM seller_requests sr
        JOIN users u ON u.id = sr.user_id
        ORDER BY sr.created_at DESC
      `
    );

    return {
      success: true,
      requests
    };
  }

  async approveSellerRequest(req) {
    const userId = getSessionUser(req);

    if (!userId) {
      return {
        success: false,
        message: 'يجب تسجيل الدخول'
      };
    }

    const db = await getDatabase();
    const admin = findUserById(db, userId);

    if (!admin || admin.role !== 'ADMIN') {
      return {
        success: false,
        message: 'صلاحيات الإدارة مطلوبة'
      };
    }

    const requestId = Number(req.params.id);

    if (!Number.isInteger(requestId)) {
      return {
        success: false,
        message: 'رقم الطلب غير صحيح'
      };
    }

    const request = rows(
      db,
      `
        SELECT id, user_id, status
        FROM seller_requests
        WHERE id = ?
        LIMIT 1
      `,
      [requestId]
    )[0];

    if (!request) {
      return {
        success: false,
        message: 'طلب التاجر غير موجود'
      };
    }

    if (request.status !== 'PENDING') {
      return {
        success: false,
        message: 'هذا الطلب تمت معالجته مسبقًا'
      };
    }

    const user = findUserById(db, request.user_id);

    if (!user) {
      return {
        success: false,
        message: 'المستخدم غير موجود'
      };
    }

    db.run(`
      UPDATE users
      SET role = 'SELLER',
          updated_at = datetime('now')
      WHERE id = ?
    `, [request.user_id]);

    db.run(`
      UPDATE seller_requests
      SET status = 'APPROVED',
          updated_at = datetime('now')
      WHERE id = ?
    `, [requestId]);

    saveDatabase();

    return {
      success: true,
      message: 'تمت الموافقة على طلب التاجر',
      userId: request.user_id,
      role: 'SELLER'
    };
  }

  async rejectSellerRequest(req, body) {
    const userId = getSessionUser(req);

    if (!userId) {
      return {
        success: false,
        message: 'يجب تسجيل الدخول'
      };
    }

    const db = await getDatabase();
    const admin = findUserById(db, userId);

    if (!admin || admin.role !== 'ADMIN') {
      return {
        success: false,
        message: 'صلاحيات الإدارة مطلوبة'
      };
    }

    const requestId = Number(req.params.id);

    if (!Number.isInteger(requestId)) {
      return {
        success: false,
        message: 'رقم الطلب غير صحيح'
      };
    }

    const request = rows(
      db,
      `
        SELECT id, status
        FROM seller_requests
        WHERE id = ?
        LIMIT 1
      `,
      [requestId]
    )[0];

    if (!request) {
      return {
        success: false,
        message: 'طلب التاجر غير موجود'
      };
    }

    if (request.status !== 'PENDING') {
      return {
        success: false,
        message: 'هذا الطلب تمت معالجته مسبقًا'
      };
    }

    const adminNote = clean(body && body.adminNote);

    const stmt = db.prepare(`
      UPDATE seller_requests
      SET status = 'REJECTED',
          admin_note = ?,
          updated_at = datetime('now')
      WHERE id = ?
    `);

    stmt.run([
      adminNote || null,
      requestId
    ]);

    stmt.free();

    saveDatabase();

    return {
      success: true,
      message: 'تم رفض طلب التاجر'
    };
  }

  async adminStats(req) {

    const userId =
      getSessionUser(req);

    if (!userId) {

      return {
        success: false,
        message: 'يجب تسجيل الدخول'
      };

    }

    const db = await getDatabase();

    const user =
      findUserById(db, userId);

    if (!user || user.role !== 'ADMIN') {

      return {
        success: false,
        message: 'صلاحيات الإدارة مطلوبة'
      };

    }

    const users =
      rows(
        db,
        'SELECT COUNT(*) AS total FROM users'
      )[0];

    const products =
      rows(
        db,
        'SELECT COUNT(*) AS total FROM products'
      )[0];

    const orders =
      rows(
        db,
        'SELECT COUNT(*) AS total FROM orders'
      )[0];

    const revenue =
      rows(
        db,
        `
        SELECT
          COALESCE(SUM(total),0) AS total
        FROM orders
        WHERE status != 'CANCELLED'
        `
      )[0];

    const commissions =
      rows(
        db,
        `
        SELECT
          COALESCE(SUM(amount),0) AS total
        FROM commissions
        WHERE status != 'REFUNDED'
        `
      )[0];

    return {
      success: true,
      stats: {
        users: Number(users.total),
        products: Number(products.total),
        orders: Number(orders.total),
        sales: Number(revenue.total),
        commissions: Number(commissions.total)
      }
    };

  }


  async settingsMe(req) {
    try {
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

    } catch (error) {
      console.error('SETTINGS_ME_ERROR:', error);

      return {
        success: false,
        message: 'حدث خطأ في إعدادات الحساب'
      };
    }
  }

  async settingsProfile(req, body) {
    try {
      const userId = getSessionUser(req);

      if (!userId) {
        return {
          success: false,
          message: 'يجب تسجيل الدخول أولًا'
        };
      }

      const name = clean(body.name);
      const phone = clean(body.phone);

      if (!name) {
        return {
          success: false,
          message: 'الاسم مطلوب'
        };
      }

      const db = await getDatabase();

      const stmt = db.prepare(`
        UPDATE users
        SET name = ?, phone = ?
        WHERE id = ?
      `);

      stmt.run([name, phone || null, userId]);
      stmt.free();

      saveDatabase();

      const user = findUserById(db, userId);

      return {
        success: true,
        message: 'تم حفظ معلومات الحساب',
        user: userPublic(user)
      };

    } catch (error) {
      console.error('SETTINGS_PROFILE_ERROR:', error);

      return {
        success: false,
        message: 'تعذر حفظ معلومات الحساب'
      };
    }
  }

  async settingsPassword(req, body) {
    try {
      const userId = getSessionUser(req);

      if (!userId) {
        return {
          success: false,
          message: 'يجب تسجيل الدخول أولًا'
        };
      }

      const currentPassword = String(
        body.currentPassword || ''
      );

      const newPassword = String(
        body.newPassword || ''
      );

      if (!currentPassword || !newPassword) {
        return {
          success: false,
          message: 'أدخل كلمة المرور الحالية والجديدة'
        };
      }

      if (newPassword.length < 6) {
        return {
          success: false,
          message: 'كلمة المرور الجديدة يجب أن تحتوي على 6 أحرف على الأقل'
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

      const valid = await bcrypt.compare(
        currentPassword,
        user.password_hash
      );

      if (!valid) {
        return {
          success: false,
          message: 'كلمة المرور الحالية غير صحيحة'
        };
      }

      const passwordHash =
        await bcrypt.hash(newPassword, 10);

      const stmt = db.prepare(`
        UPDATE users
        SET password_hash = ?
        WHERE id = ?
      `);

      stmt.run([passwordHash, userId]);
      stmt.free();

      saveDatabase();

      return {
        success: true,
        message: 'تم تغيير كلمة المرور بنجاح'
      };

    } catch (error) {
      console.error('SETTINGS_PASSWORD_ERROR:', error);

      return {
        success: false,
        message: 'تعذر تغيير كلمة المرور'
      };
    }
  }

}

Controller()(AppController);

Get('settings/me')(
  AppController.prototype,
  'settingsMe',
  Object.getOwnPropertyDescriptor(
    AppController.prototype,
    'settingsMe'
  )
);

Req()(AppController.prototype, 'settingsMe', 0);

Post('settings/profile')(
  AppController.prototype,
  'settingsProfile',
  Object.getOwnPropertyDescriptor(
    AppController.prototype,
    'settingsProfile'
  )
);

Req()(AppController.prototype, 'settingsProfile', 0);
Body()(AppController.prototype, 'settingsProfile', 1);

Post('settings/password')(
  AppController.prototype,
  'settingsPassword',
  Object.getOwnPropertyDescriptor(
    AppController.prototype,
    'settingsPassword'
  )
);

Req()(AppController.prototype, 'settingsPassword', 0);
Body()(AppController.prototype, 'settingsPassword', 1);



Get('api')(
  AppController.prototype,
  'home',
  Object.getOwnPropertyDescriptor(
    AppController.prototype,
    'home'
  )
);

Get('products')(
  AppController.prototype,
  'products',
  Object.getOwnPropertyDescriptor(
    AppController.prototype,
    'products'
  )
);

Post('register')(
  AppController.prototype,
  'register',
  Object.getOwnPropertyDescriptor(
    AppController.prototype,
    'register'
  )
);

Body()(AppController.prototype, 'register', 0);

Post('login')(
  AppController.prototype,
  'login',
  Object.getOwnPropertyDescriptor(
    AppController.prototype,
    'login'
  )
);

Body()(AppController.prototype, 'login', 0);

Get('me')(
  AppController.prototype,
  'me',
  Object.getOwnPropertyDescriptor(
    AppController.prototype,
    'me'
  )
);

Req()(AppController.prototype, 'me', 0);

Post('logout')(
  AppController.prototype,
  'logout',
  Object.getOwnPropertyDescriptor(
    AppController.prototype,
    'logout'
  )
);

Req()(AppController.prototype, 'logout', 0);

Post('seller/products')(
  AppController.prototype,
  'addProduct',
  Object.getOwnPropertyDescriptor(
    AppController.prototype,
    'addProduct'
  )
);

Req()(AppController.prototype, 'addProduct', 0);
Body()(AppController.prototype, 'addProduct', 1);

Post('orders')(
  AppController.prototype,
  'createOrder',
  Object.getOwnPropertyDescriptor(
    AppController.prototype,
    'createOrder'
  )
);

Req()(AppController.prototype, 'createOrder', 0);
Body()(AppController.prototype, 'createOrder', 1);

Get('orders/my')(
  AppController.prototype,
  'myOrders',
  Object.getOwnPropertyDescriptor(
    AppController.prototype,
    'myOrders'
  )
);

Req()(AppController.prototype, 'myOrders', 0);

Get('seller/orders')(
  AppController.prototype,
  'sellerOrders',
  Object.getOwnPropertyDescriptor(
    AppController.prototype,
    'sellerOrders'
  )
);

Req()(AppController.prototype, 'sellerOrders', 0);

Get('admin/seller-requests')(
  AppController.prototype,
  'adminSellerRequests',
  Object.getOwnPropertyDescriptor(
    AppController.prototype,
    'adminSellerRequests'
  )
);

Req()(AppController.prototype, 'adminSellerRequests', 0);

Post('admin/seller-requests/:id/approve')(
  AppController.prototype,
  'approveSellerRequest',
  Object.getOwnPropertyDescriptor(
    AppController.prototype,
    'approveSellerRequest'
  )
);

Req()(AppController.prototype, 'approveSellerRequest', 0);

Post('admin/seller-requests/:id/reject')(
  AppController.prototype,
  'rejectSellerRequest',
  Object.getOwnPropertyDescriptor(
    AppController.prototype,
    'rejectSellerRequest'
  )
);

Req()(AppController.prototype, 'rejectSellerRequest', 0);
Body()(AppController.prototype, 'rejectSellerRequest', 1);

Get('admin/stats')(
  AppController.prototype,
  'adminStats',
  Object.getOwnPropertyDescriptor(
    AppController.prototype,
    'adminStats'
  )
);

Req()(AppController.prototype, 'adminStats', 0);

Post('seller/request')(
  AppController.prototype,
  'requestSeller',
  Object.getOwnPropertyDescriptor(
    AppController.prototype,
    'requestSeller'
  )
);

Req()(AppController.prototype, 'requestSeller', 0);

Body()(AppController.prototype, 'requestSeller', 1);

class AppModule {}

Module({
  imports: [
    ServeStaticModule.forRoot({
      rootPath: path.join(
        __dirname,
        '..',
        'public'
      )
    })
  ],
  controllers: [AppController]
})(AppModule);

async function bootstrap() {

  const app =
    await NestFactory.create(AppModule, {
      bodyParser: true
    });
  const database = await getDatabase();
  loadSessions(database);


  app.useBodyParser('json', { limit: '5mb' });
  app.useBodyParser('urlencoded', {
    extended: true,
    limit: '5mb'
  });

  app.enableCors();


  // =======================================================
  // VolTix Account Settings API
  // =======================================================

  const port = process.env.PORT || 10000;

  await app.listen(
    port,
    '0.0.0.0'
  );

  console.log('');
  console.log('================================');
  console.log('       VolTix MARKETPLACE');
  console.log('================================');
  console.log(`API:      http://localhost:${port}/api`);
  console.log(`Products: http://localhost:${port}/products`);
  console.log(`Orders:   http://localhost:${port}/orders`);
  console.log(`Store:    http://localhost:${port}`);
  console.log('Commission: 5%');
  console.log('================================');

}

bootstrap();
