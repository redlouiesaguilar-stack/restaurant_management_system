const API_BASE = 'api/v1';
let authToken = localStorage.getItem('rms_token') || '';
let currentUser = JSON.parse(localStorage.getItem('rms_user') || 'null');
let cart = [];
let activeCategory = 'all';

function showAlert(msg, type = 'success') {
    $('#alertBox').html(`
        <div class="alert alert-${type} alert-dismissible fade show rounded-4" role="alert">
            ${msg}
            <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
        </div>
    `);
}

function apiCall(endpoint, method = 'GET', data = null) {
    const opts = { url: ${API_BASE}/${endpoint}, method, headers: {} };
    if (authToken) opts.headers['Authorization'] = Bearer ${authToken};
    if (data && method !== 'GET') {
        opts.headers['Content-Type'] = 'application/json';
        opts.data = JSON.stringify(data);
    }
    return $.ajax(opts);
}

function updateAuthUI() {
    if (currentUser && authToken) {
        $('#currentUserBadge').text(${currentUser.full_name} (${currentUser.role.toUpperCase()}));
        $('#loggedInActions').removeClass('d-none');
    } else {
        $('#currentUserBadge').text('Sign In');
        $('#loggedInActions').addClass('d-none');
    }
}

function switchView(viewName) {
    $('[id^="view-"]').addClass('d-none');
    const target = (viewName === 'menu') ? 'home' : viewName;
    $(#view-${target}).removeClass('d-none');
    $('.rms-nav-link').removeClass('active');
    $(.rms-nav-link[data-view="${viewName}"]).addClass('active');

    if (target === 'home') loadMenu();
    if (target === 'orders') loadOrders();
}

function renderProductCards(items) {
    const grid = $('#productGrid');
    grid.empty();
    items.forEach(item => {
        const soldOut = parseInt(item.is_available, 10) === 0;
        const card = $(`
            <div class="rms-product-card ${soldOut ? 'sold-out' : ''}">
                <div class="rms-product-title">${item.name}</div>
                <div class="rms-product-price">PHP ${parseFloat(item.price).toFixed(2)}</div>
                <div class="rms-product-cat">${item.category} ${soldOut ? '• SOLD OUT' : ''}</div>
            </div>
        `);
        if (!soldOut) card.on('click', () => addToCart(item));
        grid.append(card);
    });
}

function loadMenu() {
    if (!authToken) {
        renderProductCards([
            { item_id: 1, name: 'Tapsilog Special', price: 145, category: 'main course', is_available: 1 },
            { item_id: 2, name: 'Tocilog Classic', price: 130, category: 'main course', is_available: 1 },
            { item_id: 3, name: 'Longsilog Feast', price: 135, category: 'main course', is_available: 1 },
            { item_id: 4, name: 'Bangsilog Crispy', price: 155, category: 'main course', is_available: 1 },
            { item_id: 5, name: 'Lumpiang Shanghai', price: 95, category: 'appetizer', is_available: 1 },
            { item_id: 6, name: 'Sizzling Tofu', price: 110, category: 'appetizer', is_available: 1 },
            { item_id: 7, name: 'Leche Flan', price: 75, category: 'dessert', is_available: 1 },
            { item_id: 8, name: 'Iced Calamansi Juice', price: 55, category: 'drinks', is_available: 1 }
        ]);
        return;
    }
    const q = $('#globalSearchInput').val().trim();
    apiCall(menu-items?category=${encodeURIComponent(activeCategory)}&q=${encodeURIComponent(q)})
        .done(res => renderProductCards(res.data || []))
        .fail(err => { if (err.status === 401) $('#loginModal').modal('show'); });
}

function addToCart(item) {
    if (!authToken) { $('#loginModal').modal('show'); return; }
    const existing = cart.find(c => c.item_id === item.item_id);
    if (existing) existing.quantity += 1;
    else cart.push({ item_id: item.item_id, name: item.name, price: parseFloat(item.price), quantity: 1 });
    updateCartUI();
    showAlert(Added <strong>${item.name}</strong> to Order Tray.);
}

function updateCartUI() {
    const count = cart.reduce((sum, i) => sum + i.quantity, 0);
    $('#cartCount').text(count);
    $('#openCartBtn').toggleClass('d-none', count === 0);

    const list = $('#cartItemsList').empty();
    let subtotal = 0;
    cart.forEach((c, idx) => {
        const line = c.price * c.quantity;
        subtotal += line;
        list.append(`
            <div class="d-flex justify-content-between align-items-center border-bottom py-2">
                <div><strong>${c.name}</strong> (PHP ${c.price.toFixed(2)})</div>
                <div class="d-flex align-items-center gap-2">
                    <button class="btn btn-sm btn-outline-secondary" onclick="changeQty(${idx}, -1)">-</button>
                    <span>${c.quantity}</span>
                    <button class="btn btn-sm btn-outline-secondary" onclick="changeQty(${idx}, 1)">+</button>
                    <strong class="ms-2">PHP ${line.toFixed(2)}</strong>
                </div>
            </div>
        `);
    });
    $('#cartSubtotal').text(subtotal.toFixed(2));
}

window.changeQty = function(idx, delta) {
    cart[idx].quantity += delta;
    if (cart[idx].quantity <= 0) cart.splice(idx, 1);
    updateCartUI();
};

function loadTables() {
    if (!authToken) return;
    apiCall('tables').done(res => {
        const sel = $('#orderTableSelect').empty();
        (res.data || []).forEach(t => {
            sel.append(<option value="${t.table_id}">${t.table_no} (${t.status})</option>);
        });
    });
}

function loadOrders() {
    if (!authToken) { $('#loginModal').modal('show'); return; }
    const status = $('#orderStatusFilter').val();
    apiCall(orders?status=${encodeURIComponent(status)}).done(res => {
        const container = $('#ordersListContainer').empty();
        (res.data || []).forEach(o => {
            const itemsHtml = (o.items || []).map(i => <li>${i.quantity}x ${i.name}</li>).join('');
            let actions = '';
            if (currentUser.role === 'chef' && o.status === 'Pending') {
                actions += <button class="btn btn-sm btn-warning me-1" onclick="setOrderStatus(${o.order_id}, 'Preparing')">Mark Preparing</button>;
            }
            if (currentUser.role === 'waiter' && o.status === 'Preparing') {
                actions += <button class="btn btn-sm btn-primary me-1" onclick="setOrderStatus(${o.order_id}, 'Served')">Mark Served</button>;
            }
            if ((currentUser.role === 'waiter' || currentUser.role === 'admin') && !['Paid', 'Cancelled'].includes(o.status)) {
                actions += <button class="btn btn-sm btn-outline-danger" onclick="cancelOrder(${o.order_id})">Cancel</button>;
            }
            container.append(`
                <div class="col-md-6">
                    <div class="kitchen-card p-3 h-100">
                        <div class="d-flex justify-content-between align-items-center mb-2">
                            <strong>${o.order_no} (${o.order_type.toUpperCase()} ${o.table_no ? '- ' + o.table_no : ''})</strong>
                            <span class="badge-status status-${o.status}">${o.status}</span>
                        </div>
                        <ul class="mb-2">${itemsHtml}</ul>
                        <div class="d-flex justify-content-between align-items-center">
                            <span class="fw-bold">Subtotal: PHP ${parseFloat(o.subtotal).toFixed(2)}</span>
                            <div>${actions}</div>
                        </div>
                    </div>
                </div>
            `);
        });
    });
}

window.setOrderStatus = function(id, status) {
    apiCall(orders/${id}/status, 'PATCH', { status })
        .done(() => { loadOrders(); showAlert(Order updated to ${status}); })
        .fail(err => showAlert(err.responseJSON?.error?.message || 'Error updating status', 'danger'));
};

window.cancelOrder = function(id) {
    const reason = prompt('Enter cancellation reason:');
    if (!reason) return;
    apiCall(orders/${id}/status, 'PATCH', { status: 'Cancelled', cancellation_reason: reason })
        .done(() => { loadOrders(); showAlert('Order cancelled', 'warning'); })
        .fail(err => showAlert(err.responseJSON?.error?.message || 'Error cancelling order', 'danger'));
};

$(document).ready(() => {
    updateAuthUI();
    loadMenu();
    if (authToken) loadTables();

    $('.rms-nav-link, .rms-brand').on('click', function(e) {
        e.preventDefault();
        switchView($(this).data('view'));
    });

    $('#profileBtn').on('click', () => $('#loginModal').modal('show'));

    $('#loginForm').on('submit', function(e) {
        e.preventDefault();
        apiCall('auth/login', 'POST', {
            email: $('#loginEmail').val(),
            password: $('#loginPassword').val()
        }).done(res => {
            authToken = res.token;
            currentUser = res.user;
            localStorage.setItem('rms_token', authToken);
            localStorage.setItem('rms_user', JSON.stringify(currentUser));
            updateAuthUI();
            $('#loginModal').modal('hide');
            loadMenu();
            loadTables();
            showAlert(Signed in as ${currentUser.full_name} (${currentUser.role}));
        }).fail(err => showAlert(err.responseJSON?.error?.message || 'Login failed', 'danger'));
    });

    $('#logoutBtn').on('click', () => {
        apiCall('auth/logout', 'POST').always(() => {
            authToken = '';
            currentUser = null;
            localStorage.removeItem('rms_token');
            localStorage.removeItem('rms_user');
            updateAuthUI();
            $('#loginModal').modal('hide');
            showAlert('Logged out.', 'warning');
        });
    });

    $('#filterToggleBtn').on('click', () => $('#categoryFilterBar').toggleClass('d-none'));
    $('.cat-chip').on('click', function() {
        $('.cat-chip').removeClass('btn-rms').addClass('btn-outline-success rounded-pill');
        $(this).removeClass('btn-outline-success rounded-pill').addClass('btn-rms');
        activeCategory = $(this).data('cat');
        loadMenu();
    });

    $('#globalSearchInput').on('input', () => loadMenu());

    $('#heroActionBtn, #openCartBtn').on('click', () => {
        if (!authToken) { $('#loginModal').modal('show'); return; }
        loadTables();
        $('#orderTrayModal').modal('show');
    });

    $('#orderTypeSelect').on('change', function() {
        const val = $(this).val();
        $('#dineInTableField').toggleClass('d-none', val !== 'dine-in');
        $('#deliveryFields').toggleClass('d-none', val !== 'delivery');
    });

    $('#submitOrderBtn').on('click', () => {
        apiCall('orders', 'POST', {
            order_type: $('#orderTypeSelect').val(),
            table_id: $('#orderTableSelect').val(),
            customer_name: $('#delivName').val(),
            customer_mobile: $('#delivMobile').val(),
            delivery_address: $('#delivAddress').val(),
            items: cart.map(c => ({ item_id: c.item_id, quantity: c.quantity }))
        }).done(res => {
            cart = [];
            updateCartUI();
            $('#orderTrayModal').modal('hide');
            showAlert(Order <strong>${res.order_no}</strong> sent to kitchen!);
        }).fail(err => showAlert(err.responseJSON?.error?.message || 'Order failed', 'danger'));
    });

    $('#orderStatusFilter, #refreshOrdersBtn').on('change click', () => loadOrders());
});