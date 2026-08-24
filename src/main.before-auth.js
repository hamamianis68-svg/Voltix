const { NestFactory } = require('@nestjs/core');
const { Module, Controller, Get, Post, Body } = require('@nestjs/common');
const { ServeStaticModule } = require('@nestjs/serve-static');
const path = require('path');
const bcrypt = require('bcryptjs');

const { getDatabase } = require('./database/database');

class AppController {

  async home() {
    return {
      name: 'VolTix',
      status: 'online',
      version: '2.0.0',
      message: 'Marketplace API is running'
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
      WHERE p.status IN ('APPROVED', 'ACTIVE')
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
    const { name, email, password, phone, role } = body;

    if (!name || !email || !password) {
      return {
        success: false,
        message: 'الاسم والبريد وكلمة المرور مطلوبة'
      };
    }

    const selectedRole =
      role === 'SELLER' ? 'SELLER' : 'CUSTOMER';

    const db = await getDatabase();

    const existing = db.exec(
      `SELECT id FROM users WHERE email = '${email.replace(/'/g, "''")}' LIMIT 1`
    );

    if (existing.length && existing[0].values.length) {
      return {
        success: false,
        message: 'هذا البريد مستخدم بالفعل'
      };
    }

    const passwordHash = await bcrypt.hash(password, 10);

    db.run(`
      INSERT INTO users
      (name, email, password_hash, phone, role, created_at, updated_at)
      VALUES (
        '${name.replace(/'/g, "''")}',
        '${email.replace(/'/g, "''")}',
        '${passwordHash}',
        '${phone ? phone.replace(/'/g, "''") : ''}',
        '${selectedRole}',
        datetime('now'),
        datetime('now')
      )
    `);

    return {
      success: true,
      message: 'تم إنشاء الحساب بنجاح',
      role: selectedRole
    };
  }
}

Controller()(AppController);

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
  console.log('        VolTix MARKETPLACE');
  console.log('================================');
  console.log('API:     http://127.0.0.1:3000/api');
  console.log('Products:http://127.0.0.1:3000/products');
  console.log('Store:   http://127.0.0.1:3000');
  console.log('================================');
}

bootstrap();
