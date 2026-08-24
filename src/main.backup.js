const { NestFactory } = require('@nestjs/core');
const { Module, Controller, Get } = require('@nestjs/common');
const { ServeStaticModule } = require('@nestjs/serve-static');
const path = require('path');

const { getDatabase } = require('./database/database');

class AppController {

  async home() {
    return {
      name: 'VolTix',
      status: 'online',
      version: '1.0.0'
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
      WHERE p.status = 'APPROVED'
      ORDER BY p.created_at DESC
    `);

    if (!result.length) {
      return [];
    }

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
  console.log('       VolTix STORE ONLINE');
  console.log('================================');
  console.log('http://127.0.0.1:3000');
  console.log('================================');
}

bootstrap();const { NestFactory } = require('@nestjs/core');
const { Module, Controller, Get } = require('@nestjs/common');
const { ServeStaticModule } = require('@nestjs/serve-static');
const path = require('path');

class AppController {

  home() {
    return {
      name: 'VolTix',
      status: 'online',
      version: '1.0.0'
    };
  }

  products() {
    return [
      {
        id: 1,
        name: 'سماعات لاسلكية Pro',
        price: 129.90,
        currency: 'TND',
        category: 'إلكترونيات'
      },
      {
        id: 2,
        name: 'ساعة ذكية Ultra',
        price: 249.00,
        currency: 'TND',
        category: 'إلكترونيات'
      },
      {
        id: 3,
        name: 'حقيبة ظهر Premium',
        price: 89.90,
        currency: 'TND',
        category: 'أزياء'
      },
      {
        id: 4,
        name: 'حذاء رياضي',
        price: 179.00,
        currency: 'TND',
        category: 'أزياء'
      }
    ];
  }
}

Controller()(AppController);

Get('api')(AppController.prototype, 'home',
  Object.getOwnPropertyDescriptor(AppController.prototype, 'home'));

Get('products')(AppController.prototype, 'products',
  Object.getOwnPropertyDescriptor(AppController.prototype, 'products'));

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
  console.log('       VolTix STORE ONLINE');
  console.log('================================');
  console.log('http://127.0.0.1:3000');
  console.log('================================');

}

bootstrap();
