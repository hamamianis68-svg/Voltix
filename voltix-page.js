

let currentUser =
  JSON.parse(localStorage.getItem('voltix_user') || 'null');

let token =
  localStorage.getItem('voltix_token') || '';

let cart =
  JSON.parse(localStorage.getItem('voltix_cart') || '[]');


function saveCart(){

  localStorage.setItem(
    'voltix_cart',
    JSON.stringify(cart)
  );

  updateAdminButton();

updateCartCount();

}


function updateCartCount(){

  document.getElementById('cartCount').textContent =
    cart.reduce((sum,item)=>sum + item.quantity,0);

}


function closeAll(){

  document.querySelectorAll('.modal')
    .forEach(x=>x.classList.remove('active'));

}


function openModal(id){

  closeAll();

  document.getElementById(id)
    .classList.add('active');

}


function openRegister(){

  openModal('registerModal');

}


function openLogin(){

  openModal('loginModal');

}


function openAccount(){

  openModal('accountModal');

  showAccount();

}


function openCart(){

  openModal('cartModal');

  renderCart();

}


async function register(){

  const data = {

    name:document.getElementById('regName').value.trim(),

    email:document.getElementById('regEmail').value.trim(),

    phone:document.getElementById('regPhone').value.trim(),

    password:document.getElementById('regPassword').value,

    role:document.getElementById('regRole').value

  };


  try{

    const response =
      await fetch('/register',{
        method:'POST',

        headers:{
          'Content-Type':'application/json'
        },

        body:JSON.stringify(data)

      });


    const result =
      await response.json();


    document.getElementById(
      'registerMessage'
    ).innerHTML =
      `<div class="message">${result.message}</div>`;


    if(result.success){

      currentUser = result.user;

      alert('تم إنشاء الحساب بنجاح');

      closeAll();

      openAccount();

    }

  }catch(error){

    document.getElementById(
      'registerMessage'
    ).innerHTML =
      '<div class="message">تعذر الاتصال بالخادم.</div>';

  }

}


async function login(){

  const email =
    document.getElementById('loginEmail').value.trim();

  const password =
    document.getElementById('loginPassword').value;


  try{

    const response =
      await fetch('/login',{
        method:'POST',

        headers:{
          'Content-Type':'application/json'
        },

        body:JSON.stringify({
          email,
          password
        })

      });


    const data =
      await response.json();


    document.getElementById(
      'loginMessage'
    ).innerHTML =
      `<div class="message">${data.message}</div>`;


    if(!data.success){

      return;

    }


    currentUser = data.user;

    token = data.token;


    localStorage.setItem(
      'voltix_user',
      JSON.stringify(currentUser)
    );


    localStorage.setItem(
      'voltix_token',
      token
    );


    alert('تم تسجيل الدخول بنجاح');

    closeAll();

    openAccount();


  }catch(error){

    alert('تعذر الاتصال بالخادم');

  }

}


function showAccount(){

  const status =
    document.getElementById('accountStatus');

  const actions =
    document.getElementById('accountActions');


  if(!currentUser){

    status.innerHTML =
      '<div class="message">أنت غير مسجل الدخول.</div>';

    actions.innerHTML = `

      <button onclick="openRegister()">
        إنشاء حساب
      </button>

      <button class="btn-dark" onclick="openLogin()">
        تسجيل الدخول
      </button>

    `;

    return;

  }


  status.innerHTML = `

    <div class="message">

      <b>مرحباً ${currentUser.name}</b><br>

      البريد: ${currentUser.email}<br>

      نوع الحساب:
      ${currentUser.role === 'SELLER' ? 'بائع' : 'مشتري'}

    </div>

  `;


  actions.innerHTML = `

    <button onclick="myOrders()">
      📦 طلباتي
    </button>

    <button class="btn-red" onclick="logout()">
      تسجيل الخروج
    </button>

    <div id="myOrders"></div>

  `;

}


async function logout(){

  try{

    await fetch('/logout',{
      method:'POST',

      headers:{
        'Authorization':'Bearer ' + token
      }

    });

  }catch(e){}


  localStorage.removeItem('voltix_user');

  localStorage.removeItem('voltix_token');

  currentUser = null;

  token = '';

  closeAll();

  alert('تم تسجيل الخروج');

}


async function loadProducts(){

  try{

    const response =
      await fetch('/products');

    const products =
      await response.json();


    const container =
      document.getElementById('products');


    if(!products.length){

      container.innerHTML =
        '<div class="message">لا توجد منتجات متاحة حاليًا.</div>';

      return;

    }


    container.innerHTML =
      products.map(product => `

        <div class="product">

          ${
            product.image_url
            ?
            `<img src="${product.image_url}">`
            :
            `<div style="
              height:180px;
              display:flex;
              align-items:center;
              justify-content:center;
              background:#eee;
              border-radius:10px;
              font-size:50px">
              📦
            </div>`
          }

          <h3>${product.name}</h3>

          <p>${product.description || ''}</p>

          <div class="price">
            ${product.price} د.ت
          </div>

          <p>
            المتوفر: ${product.stock}
          </p>

          <button onclick='addToCart(${JSON.stringify(product)})'>
            🛒 أضف إلى السلة
          </button>

        </div>

      `).join('');


  }catch(error){

    document.getElementById('products').innerHTML =
      '<div class="message">تعذر تحميل المنتجات.</div>';

  }

}


function addToCart(product){

  const existing =
    cart.find(x=>x.productId === product.id);


  if(existing){

    if(existing.quantity < product.stock){

      existing.quantity++;

    }

  }else{

    cart.push({

      productId:product.id,

      name:product.name,

      price:Number(product.price),

      stock:Number(product.stock),

      quantity:1

    });

  }


  saveCart();

  alert('تمت إضافة المنتج إلى السلة');

}


function renderCart(){

  const container =
    document.getElementById('cartItems');

  const total =
    document.getElementById('cartTotal');


  if(!cart.length){

    container.innerHTML =
      '<div class="message">السلة فارغة.</div>';

    total.textContent='0';

    return;

  }


  container.innerHTML =
    cart.map((item,index)=>`

      <div class="cart-item">

        <div>

          <b>${item.name}</b><br>

          ${item.price} د.ت × ${item.quantity}

        </div>

        <div>

          <button
            onclick="removeCart(${index})"
            class="btn-red">
            حذف
          </button>

        </div>

      </div>

    `).join('');


  const sum =
    cart.reduce(
      (x,item)=>
        x + item.price * item.quantity,
      0
    );


  total.textContent =
    sum.toFixed(2);

}


function removeCart(index){

  cart.splice(index,1);

  saveCart();

  renderCart();

}


async function checkout(){

  if(!currentUser){

    alert('يجب تسجيل الدخول أولاً');

    closeAll();

    openLogin();

    return;

  }


  if(!cart.length){

    alert('السلة فارغة');

    return;

  }


  const area =
    document.getElementById('checkoutArea');


  area.innerHTML = `

    <h3>بيانات التوصيل</h3>

    <input id="addressName"
      placeholder="الاسم الكامل">

    <input id="addressPhone"
      placeholder="رقم الهاتف">

    <input id="addressCity"
      placeholder="المدينة">

    <textarea id="addressText"
      placeholder="العنوان بالتفصيل"></textarea>

    <input id="addressPostal"
      placeholder="الرمز البريدي">

    <button class="btn-green"
      onclick="sendOrder()">
      تأكيد الطلب والدفع عند الاستلام
    </button>

    <div id="orderMessage"></div>

  `;

}


async function sendOrder(){

  const items =
    cart.map(x=>({

      productId:x.productId,

      quantity:x.quantity

    }));


  const address = {

    fullName:
      document.getElementById('addressName').value.trim(),

    phone:
      document.getElementById('addressPhone').value.trim(),

    city:
      document.getElementById('addressCity').value.trim(),

    address:
      document.getElementById('addressText').value.trim(),

    postalCode:
      document.getElementById('addressPostal').value.trim()

  };


  try{

    const response =
      await fetch('/orders',{
        method:'POST',

        headers:{

          'Content-Type':'application/json',

          'Authorization':'Bearer ' + token

        },

        body:JSON.stringify({
          items,
          address
        })

      });


    const result =
      await response.json();


    document.getElementById(
      'orderMessage'
    ).innerHTML =
      `<div class="message">${result.message}</div>`;


    if(result.success){

      cart=[];

      saveCart();

      renderCart();

      alert(
        'تم إنشاء الطلب رقم ' +
        result.order.id
      );

    }


  }catch(error){

    document.getElementById(
      'orderMessage'
    ).innerHTML =
      '<div class="message">حدث خطأ في الاتصال بالخادم.</div>';

  }

}


async function myOrders(){

  const box =
    document.getElementById('myOrders');


  try{

    const response =
      await fetch('/orders/my',{
        headers:{
          'Authorization':'Bearer ' + token
        }
      });


    const data =
      await response.json();


    if(!data.success){

      box.innerHTML =
        `<div class="message">${data.message}</div>`;

      return;

    }


    if(!data.orders.length){

      box.innerHTML =
        '<div class="message">لا توجد طلبات.</div>';

      return;

    }


    box.innerHTML =
      data.orders.map(order=>`

        <div class="order">

          <b>طلب #${order.id}</b><br>

          المبلغ:
          ${order.total} د.ت<br>

          الحالة:
          ${order.status}<br>

          الدفع:
          ${order.payment_status || 'PENDING'}

        </div>

      `).join('');


  }catch(error){

    box.innerHTML =
      '<div class="message">تعذر تحميل الطلبات.</div>';

  }

}


function openSeller(){

  if(!currentUser){

    alert('يجب تسجيل الدخول أولاً');

    openLogin();

    return;

  }


  if(currentUser.role !== 'SELLER'){

    alert('هذه الصفحة مخصصة للبائعين فقط');

    return;

  }


  openModal('sellerModal');

  loadSellerOrders();

}


async function addProduct(){

  const data = {

    name:
      document.getElementById('pname').value.trim(),

    description:
      document.getElementById('pdescription').value.trim(),

    price:
      Number(document.getElementById('pprice').value),

    stock:
      Number(document.getElementById('pstock').value),

    imageUrl:
      document.getElementById('pimage').value.trim(),

    category:
      document.getElementById('pcategory').value.trim()

  };


  try{

    const response =
      await fetch('/seller/products',{
        method:'POST',

        headers:{

          'Content-Type':'application/json',

          'Authorization':'Bearer ' + token

        },

        body:JSON.stringify(data)

      });


    const result =
      await response.json();


    document.getElementById(
      'sellerMessage'
    ).innerHTML =
      `<div class="message">${result.message}</div>`;


    if(result.success){

      document.getElementById('pname').value='';

      document.getElementById('pdescription').value='';

      document.getElementById('pprice').value='';

      document.getElementById('pstock').value='';

      document.getElementById('pimage').value='';

      document.getElementById('pcategory').value='';

      loadProducts();

    }


  }catch(error){

    document.getElementById(
      'sellerMessage'
    ).innerHTML =
      '<div class="message">حدث خطأ في الاتصال بالخادم.</div>';

  }

}


async function loadSellerOrders(){

  const box =
    document.getElementById('sellerOrders');


  try{

    const response =
      await fetch('/seller/orders',{
        headers:{
          'Authorization':'Bearer ' + token
        }
      });


    const data =
      await response.json();


    if(!data.success){

      box.innerHTML =
        `<div class="message">${data.message}</div>`;

      return;

    }


    if(!data.orders.length){

      box.innerHTML =
        '<div class="message">لا توجد طلبات حتى الآن.</div>';

      return;

    }


    box.innerHTML =
      data.orders.map(order=>`

        <div class="order">

          <b>طلب #${order.id}</b><br>

          العميل:
          ${order.customer_name}<br>

          الهاتف:
          ${order.customer_phone || ''}<br>

          المجموع:
          ${order.total} د.ت<br>

          الحالة:
          ${order.status}

        </div>

      `).join('');


  }catch(error){

    box.innerHTML =
      '<div class="message">تعذر تحميل الطلبات.</div>';

  }

}



/* ==========================================
   ADMIN DASHBOARD
========================================== */

function updateAdminButton(){

  const button =
    document.getElementById('adminButton');

  if(!button){
    return;
  }

  if(
    currentUser &&
    currentUser.role === 'ADMIN' &&
    token
  ){

    button.classList.add('visible');

  }else{

    button.classList.remove('visible');

  }

}


function openAdmin(){

  if(!currentUser || currentUser.role !== 'ADMIN'){

    alert('صلاحيات الإدارة مطلوبة');

    return;

  }

  openModal('adminModal');

  loadAdminDashboard();

}


async function loadAdminDashboard(){

  if(!currentUser || currentUser.role !== 'ADMIN'){

    return;

  }

  const message =
    document.getElementById('adminMessage');

  message.innerHTML =
    '<div class="message">جاري تحميل بيانات الإدارة...</div>';

  try{

    const statsResponse =
      await fetch('/admin/stats',{
        headers:{
          'Authorization':'Bearer ' + token
        }
      });

    const statsData =
      await statsResponse.json();

    if(!statsData.success){

      message.innerHTML =
        `<div class="message">${statsData.message}</div>`;

      return;

    }

    const stats = statsData.stats;

    document.getElementById('adminUsers').textContent =
      Number(stats.users || 0);

    document.getElementById('adminProducts').textContent =
      Number(stats.products || 0);

    document.getElementById('adminOrders').textContent =
      Number(stats.orders || 0);

    document.getElementById('adminSales').textContent =
      Number(stats.sales || 0).toFixed(2) + ' د.ت';

    document.getElementById('adminCommissions').textContent =
      Number(stats.commissions || 0).toFixed(2) + ' د.ت';


    await loadAdminSellerRequests();

    message.innerHTML =
      '<div class="message">تم تحديث لوحة الإدارة بنجاح.</div>';

  }catch(error){

    console.error(error);

    message.innerHTML =
      '<div class="message">تعذر الاتصال بخادم الإدارة.</div>';

  }

}


async function loadAdminSellerRequests(){

  const box =
    document.getElementById('adminSellerRequests');

  box.innerHTML =
    '<div class="message">جاري تحميل طلبات التجار...</div>';

  try{

    const response =
      await fetch('/admin/seller-requests',{
        headers:{
          'Authorization':'Bearer ' + token
        }
      });

    const data =
      await response.json();

    if(!data.success){

      box.innerHTML =
        `<div class="message">${data.message}</div>`;

      return;

    }

    if(!data.requests.length){

      box.innerHTML =
        '<div class="message">لا توجد طلبات تجار.</div>';

      return;

    }


    box.innerHTML =
      data.requests.map(request => {

        let statusText = request.status;
        let statusClass = 'status-pending';

        if(request.status === 'APPROVED'){
          statusText = 'تمت الموافقة';
          statusClass = 'status-approved';
        }

        if(request.status === 'REJECTED'){
          statusText = 'مرفوض';
          statusClass = 'status-rejected';
        }

        if(request.status === 'PENDING'){
          statusText = 'قيد المراجعة';
          statusClass = 'status-pending';
        }


        return `

          <div class="admin-request">

            <div class="admin-request-header">

              <div class="admin-request-title">
                🏪 ${escapeAdminHtml(request.business_name || 'بدون اسم')}
              </div>

              <span class="status-badge ${statusClass}">
                ${statusText}
              </span>

            </div>

            <div>
              <b>صاحب الطلب:</b>
              ${escapeAdminHtml(request.user_name || '')}
            </div>

            <div>
              <b>البريد:</b>
              ${escapeAdminHtml(request.user_email || '')}
            </div>

            <div>
              <b>الهاتف:</b>
              ${escapeAdminHtml(request.phone || '')}
            </div>

            <div>
              <b>الوصف:</b>
              ${escapeAdminHtml(request.description || '')}
            </div>

            <div>
              <b>تاريخ الطلب:</b>
              ${escapeAdminHtml(request.created_at || '')}
            </div>

            ${
              request.admin_note
              ? `
                <div class="message">
                  <b>ملاحظة الإدارة:</b><br>
                  ${escapeAdminHtml(request.admin_note)}
                </div>
              `
              : ''
            }

            ${
              request.status === 'PENDING'
              ? `
                <div class="admin-actions">

                  <button
                    class="btn-green"
                    onclick="approveAdminSeller(${Number(request.id)})">
                    ✅ الموافقة
                  </button>

                  <button
                    class="btn-red"
                    onclick="rejectAdminSeller(${Number(request.id)})">
                    ❌ رفض الطلب
                  </button>

                </div>
              `
              : ''
            }

          </div>

        `;

      }).join('');

  }catch(error){

    console.error(error);

    box.innerHTML =
      '<div class="message">تعذر تحميل طلبات التجار.</div>';

  }

}


async function approveAdminSeller(id){

  if(!confirm('هل تريد الموافقة على طلب هذا التاجر؟')){

    return;

  }

  try{

    const response =
      await fetch(
        '/admin/seller-requests/' + id + '/approve',
        {
          method:'POST',
          headers:{
            'Authorization':'Bearer ' + token
          }
        }
      );

    const data =
      await response.json();

    alert(data.message);

    if(data.success){

      await loadAdminDashboard();

    }

  }catch(error){

    alert('حدث خطأ أثناء الموافقة على الطلب.');

  }

}


async function rejectAdminSeller(id){

  const note =
    prompt(
      'اكتب سبب رفض طلب التاجر (اختياري):'
    );

  if(note === null){

    return;

  }

  try{

    const response =
      await fetch(
        '/admin/seller-requests/' + id + '/reject',
        {
          method:'POST',
          headers:{
            'Content-Type':'application/json',
            'Authorization':'Bearer ' + token
          },
          body:JSON.stringify({
            adminNote: note.trim()
          })
        }
      );

    const data =
      await response.json();

    alert(data.message);

    if(data.success){

      await loadAdminDashboard();

    }

  }catch(error){

    alert('حدث خطأ أثناء رفض الطلب.');

  }

}


function escapeAdminHtml(value){

  return String(value ?? '')
    .replace(/&/g,'&amp;')
    .replace(/</g,'&lt;')
    .replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;')
    .replace(/'/g,'&#039;');

}


function showHome(){

  closeAll();

  window.scrollTo({
    top:0,
    behavior:'smooth'
  });

}


updateCartCount();

loadProducts();

if(currentUser){

  fetch('/me',{
    headers:{
      'Authorization':'Bearer ' + token
    }
  }).catch(()=>{});

}

