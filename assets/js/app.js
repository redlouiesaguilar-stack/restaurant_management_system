const API_BASE = 'api/v1';
let authToken = localStorage.getItem('rms_token') || '';
let currentUser = JSON.parse(localStorage.getItem('rms_user') || 'null');
let menuCache = [];
let cart = [];
let activeCategory = 'all';
let inactivityTimer = null;

function showAlert(msg, type = 'success') {
    const html = `<div class="alert alert-${type} alert-dismissible fade show rounded-4" role="alert">
        ${msg}
        <button type="button" class="btn-close" data-bs-dismiss="alert"></button>
    </div>`;
    $('#alertBox').html(html);
}

function apiCall(endpoint, method = 'GET', data = null, isFormData = false) {
    resetInactivityTimer();
    const opts = {
        url: `${API_BASE}/${endpoint}`,
        method: method,
        headers: {}
    };
    if (authToken) {
        opts.headers['Authorization'] = `Bearer ${authToken}`;
    }
    if (data) {
        if (isFormData) {
            opts.data = data;
            opts.processData = false;
            opts.contentType = false;
        } else if (method !== 'GET') {
            opts.headers['Content-Type'] = 'application/json';
            opts.data = JSON.stringify(data);
        } else {
            opts.data = data;
        }
    }
    return $.ajax(opts);
}

function resetInactivityTimer() {
    clearTimeout(inactivityTimer);
    if (authToken) {
        inactivityTimer = setTimeout(() => {
            logoutUser('Session ended after 30 minutes of inactivity.');
        }, 30 * 60 * 1000);
    }
}

function updateAuthUI() {
    if (currentUser && authToken) {
        $('#currentUserBadge').text(`${currentUser.full_name} (${currentUser.role.toUpperCase()})`);
        $('#loggedInActions').removeClass('d-none');
    } else {
        $('#currentUserBadge').text('Sign In');
        $('#loggedInActions').addClass('d-none');
    }
}

function logoutUser(reason = 'Logged out.') {
    authToken = '';
    currentUser = null;
    localStorage.removeItem('rms_token');
    localStorage.removeItem('rms_user');
    updateAuthUI();
    showAlert(reason, 'warning');
}

function switchView(viewName) {
    $('[id^="view-"]').addClass('d-none');
    $(`#view-${viewName === 'menu' ? 'home' : viewName}`).removeClass('d-none');
    $('.rms-nav-link').removeClass('active');
    $(`.rms-nav-link[data-view="${viewName}"]`).addClass('active');

    if (viewName === 'home' || viewName === 'menu') loadMenu();
    if (viewName === 'orders') loadOrders();
    if (viewName === 'reservations') { loadTables(); loadReservations(); }
    if (viewName === 'operations') { loadInventory(); loadReports(); loadStaff(); }
}

function renderProductCards(items) {
    const grid = $('#productGrid');
    grid.empty();
    if (!items.length) {
        grid.html('<div class="col-12 text-center py-4 text-muted">No menu items found.</div>');
        return;
    }
    items.forEach(item => {
        const soldOut = parseInt(item.is_available, 10) === 0;
        const card = $(`
            <div class="rms-product-card ${soldOut ? 'sold-out' : ''}">
                <div class="rms-product-title">${item.name}</div>
                <div class="rms-product-price">PHP ${parseFloat(item.price).toFixed(2)}</div>
                <div class="rms-product-cat">${item.category} ${soldOut ? '• SOLD OUT' : ''}</div>
            </div>
        `);
        if (!soldOut) {
            card.on('click', () => addToCart(item));
        }
        grid.append(card);
    });
}

function loadMenu() {
    if (!authToken) {
        const fallback = [
            { item_id: 1, name: 'Tapsilog Special', price: 145, category: 'main course', is_available: 1 },
            { item_id: 2, name: 'Tocilog Classic', price: 130, category: 'main course', is_available: 1 },
            { item_id: 3, name: 'Longsilog Feast', price: 135, category: 'main course', is_available: 1 },
            { item_id: 4, name: 'Bangsilog Crispy', price: 155, category: 'main course', is_available: 1 },
            { item_id: 5, name: 'Lumpiang Shanghai', price: 95, category: 'appetizer', is_available: 1 },
            { item_id: 6, name: 'Sizzling Tofu', price: 110, category: 'appetizer', is_available: 1 },
            { item_id: 7, name: 'Leche Flan', price: 75, category: 'dessert', is_available: 1 },
            { item_id: 8, name: 'Iced Calamansi Juice', price: 55, category: 'drinks', is_available: 1 }
        ];
        renderProductCards(fallback);
        return;
    }
    const q = $('#globalSearchInput').val().trim();
    apiCall(`menu-items?category=${encodeURIComponent(activeCategory)}&q=${encodeURIComponent(q)}`)
        .done(res => {
            menuCache = res.data || [];
            renderProductCards(menuCache);
            renderAdminMenuTable(menuCache);
        })
        .fail(err => {
            if (err.status === 401) $('#loginModal').modal('show');
        });
}

function addToCart(item) {
    if (!authToken) {
        $('#loginModal').modal('show');
        return;
    }
    const existing = cart.find(c => c.item_id === item.item_id);
    if (existing) {
        existing.quantity += 1;
    } else {
        cart.push({ item_id: item.item_id, name: item.name, price: parseFloat(item.price), quantity: 1 });
    }
    updateCartUI();
    showAlert(`Added <strong>${item.name}</strong> to Order Tray.`, 'success');
}

function updateCartUI() {
    const totalCount = cart.reduce((sum, i) => sum + i.quantity, 0);
    $('#cartCount').text(totalCount);
    if (totalCount > 0) {
        $('#openCartBtn').removeClass('d-none');
    } else {
        $('#openCartBtn').addClass('d-none');
    }

    const list = $('#cartItemsList');
    list.empty();
    let subtotal = 0;
    cart.forEach((c, idx) => {
        const line = c.price * c.quantity;
        subtotal += line;
        list.append(`
            <div class="d-flex justify-content-between align-items-center border-bottom py-2">
                <div><strong>${c.name}</strong> <span class="text-muted">(PHP ${c.price.toFixed(2)})</span></div>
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
        const tables = res.data || [];
        const map = $('#tableMapContainer');
        const orderSel = $('#orderTableSelect');
        const resSel = $('#resTableId');
        map.empty(); orderSel.empty(); resSel.empty();

        tables.forEach(t => {
            map.append(`
                <div class="col-6 col-md-2">
                    <div class="table-card table-${t.status}">
                        <div>${t.table_no}</div>
                        <div class="small fw-normal">${t.capacity} seats</div>
                        <div class="small mt-1">${t.status}</div>
                    </div>
                </div>
            `);
            orderSel.append(`<option value="${t.table_id}">${t.table_no} (${t.status})</option>`);
            resSel.append(`<option value="${t.table_id}">${t.table_no} - ${t.capacity} guests</option>`);
        });
    });
}

function loadOrders() {
    if (!authToken) { $('#loginModal').modal('show'); return; }
    const status = $('#orderStatusFilter').val();
    apiCall(`orders?status=${encodeURIComponent(status)}`).done(res => {
        const container = $('#ordersListContainer');
        container.empty();
        (res.data || []).forEach(o => {
            const itemsHtml = (o.items || []).map(i => `<li>${i.quantity}x ${i.name}</li>`).join('');
            let actions = '';
            if (currentUser.role === 'chef' && o.status === 'Pending') {
                actions += `<button class="btn btn-sm btn-warning me-1" onclick="setOrderStatus(${o.order_id}, 'Preparing')">Mark Preparing</button>`;
            }
            if (currentUser.role === 'waiter' && o.status === 'Preparing') {
                actions += `<button class="btn btn-sm btn-primary me-1" onclick="setOrderStatus(${o.order_id}, 'Served')">Mark Served</button>`;
            }
            if (currentUser.role === 'cashier' && o.status !== 'Paid' && o.status !== 'Cancelled') {
                actions += `<button class="btn btn-sm btn-rms me-1" onclick="openPaymentModal(${o.order_id}, '${o.order_no}', ${o.subtotal})">Bill & Pay</button>`;
            }
            if ((currentUser.role === 'waiter' || currentUser.role === 'admin') && !['Paid', 'Cancelled'].includes(o.status)) {
                actions += `<button class="btn btn-sm btn-outline-danger" onclick="cancelOrder(${o.order_id})">Cancel</button>`;
            }

            container.append(`
                <div class="col-md-6">
                    <div class="kitchen-card p-3 h-100">
                        <div class="d-flex justify-content-between align-items-center mb-2">
                            <strong>${o.order_no} (${o.order_type.toUpperCase()} ${o.table_no ? '- ' + o.table_no : ''})</strong>
                            <span class="badge-status status-${o.status}">${o.status}</span>
                        </div>
                        <ul class="mb-2">${itemsHtml}</ul>
                        <div class="d-flex justify-content-between align-items-center mt-2">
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
    apiCall(`orders/${id}/status`, 'PATCH', { status })
        .done(() => { loadOrders(); showAlert(`Order updated to ${status}`); })
        .fail(err => showAlert(err.responseJSON?.error?.message || 'Error updating status', 'danger'));
};

window.cancelOrder = function(id) {
    const reason = prompt('Enter cancellation reason:');
    if (!reason) return;
    apiCall(`orders/${id}/status`, 'PATCH', { status: 'Cancelled', cancellation_reason: reason })
        .done(() => { loadOrders(); loadTables(); showAlert('Order cancelled', 'warning'); })
        .fail(err => showAlert(err.responseJSON?.error?.message || 'Unable to cancel', 'danger'));
};

window.openPaymentModal = function(orderId, orderNo, subtotal) {
    $('#payOrderId').val(orderId);
    $('#payOrderNo').text(orderNo);
    $('#paySubtotal').text(parseFloat(subtotal).toFixed(2));
    $('#payTendered').val((parseFloat(subtotal) * 1.12).toFixed(2));
    $('#receiptPreview').addClass('d-none').empty();
    $('#paymentModal').modal('show');
};

function loadReservations() {
    if (!authToken) return;
    apiCall('reservations').done(res => {
        const tbody = $('#reservationsTableBody');
        tbody.empty();
        (res.data || []).forEach(r => {
            const cancelBtn = r.status === 'Confirmed'
                ? `<button class="btn btn-sm btn-outline-danger" onclick="cancelReservation(${r.reservation_id})">Cancel</button>`
                : '-';
            tbody.append(`
                <tr>
                    <td>${r.table_no}</td>
                    <td>${r.customer_name}<br><small class="text-muted">${r.mobile_no}</small></td>
                    <td>${r.reserved_at}</td>
                    <td>${r.guests}</td>
                    <td><span class="badge bg-success">${r.status}</span></td>
                    <td>${cancelBtn}</td>
                </tr>
            `);
        });
    });
}

window.cancelReservation = function(id) {
    apiCall(`reservations/${id}`, 'PATCH', { status: 'Cancelled' })
        .done(() => { loadReservations(); loadTables(); showAlert('Reservation cancelled and SMS sent.'); });
};

function loadInventory() {
    if (!authToken || !['admin', 'chef'].includes(currentUser.role)) return;
    apiCall('inventory-items').done(res => {
        const tbody = $('#inventoryTableBody');
        tbody.empty();
        (res.data || []).forEach(i => {
            const low = parseInt(i.is_low_stock, 10) === 1;
            tbody.append(`
                <tr>
                    <td>${i.name}</td>
                    <td>${i.supplier_name || '-'}</td>
                    <td><strong>${i.quantity}</strong> ${i.unit}</td>
                    <td>${i.reorder_level} ${i.unit}</td>
                    <td>${low ? '<span class="badge bg-danger">Low Stock</span>' : '<span class="badge bg-success">OK</span>'}</td>
                    <td>
                        <button class="btn btn-sm btn-outline-primary" onclick="recordStock(${i.stock_id}, 'usage')">- Use</button>
                        ${currentUser.role === 'admin' ? `<button class="btn btn-sm btn-outline-success" onclick="recordStock(${i.stock_id}, 'delivery')">+ Delivery</button>` : ''}
                    </td>
                </tr>
            `);
        });
    });
}

window.recordStock = function(stockId, type) {
    const qty = parseFloat(prompt(`Enter ${type} quantity:`));
    if (!qty || qty <= 0) return;
    apiCall(`inventory-items/${stockId}/movements`, 'POST', { type, quantity: qty })
        .done(res => {
            loadInventory();
            if (res.low_stock_alert) showAlert('Low-stock alert triggered for this item!', 'warning');
        })
        .fail(err => showAlert(err.responseJSON?.error?.message || 'Error recording stock', 'danger'));
};

function renderAdminMenuTable(items) {
    if (!currentUser || !['admin', 'chef'].includes(currentUser.role)) return;
    let html = '<table class="table table-sm"><thead><tr><th>Name</th><th>Category</th><th>Price</th><th>Availability</th><th>Actions</th></tr></thead><tbody>';
    items.forEach(m => {
        const avail = parseInt(m.is_available, 10) === 1;
        html += `<tr>
            <td>${m.name}</td>
            <td>${m.category}</td>
            <td>PHP ${parseFloat(m.price).toFixed(2)}</td>
            <td>${avail ? 'Available' : 'Sold Out'}</td>
            <td>
                <button class="btn btn-sm btn-outline-secondary" onclick="toggleAvailability(${m.item_id}, ${avail ? 0 : 1})">
                    Mark ${avail ? 'Sold Out' : 'Available'}
                </button>
                ${currentUser.role === 'admin' ? `<button class="btn btn-sm btn-outline-danger ms-1" onclick="deleteMenu(${m.item_id})">Delete</button>` : ''}
            </td>
        </tr>`;
    });
    html += '</tbody></table>';
    $('#adminMenuList').html(html);
}

window.toggleAvailability = function(id, isAvailable) {
    apiCall(`menu-items/${id}`, 'PATCH', { is_available: isAvailable }).done(() => loadMenu());
};

window.deleteMenu = function(id) {
    apiCall(`menu-items/${id}`, 'DELETE').done(() => loadMenu());
};

function loadReports() {
    if (!authToken || !['admin', 'cashier'].includes(currentUser.role)) return;
    const period = $('#reportPeriodSelect').val();
    apiCall(`reports/sales?period=${period}`).done(res => {
        const tbody = $('#salesReportBody');
        tbody.empty();
        (res.data || []).forEach(r => {
            tbody.append(`<tr>
                <td>${r.report_date}</td>
                <td>${r.order_count}</td>
                <td>PHP ${parseFloat(r.gross_sales).toFixed(2)}</td>
                <td>PHP ${parseFloat(r.total_vat).toFixed(2)}</td>
                <td>PHP ${parseFloat(r.total_discounts).toFixed(2)}</td>
                <td><strong>PHP ${parseFloat(r.net_sales).toFixed(2)}</strong></td>
            </tr>`);
        });
    });
}

function loadStaff() {
    if (!authToken || currentUser.role !== 'admin') return;
    apiCall('users').done(res => {
        const tbody = $('#staffTableBody');
        tbody.empty();
        (res.data || []).forEach(u => {
            tbody.append(`<tr>
                <td>${u.full_name}</td>
                <td>${u.email}</td>
                <td>${u.role}</td>
                <td>${parseInt(u.is_active, 10) ? 'Active' : 'Inactive'}</td>
                <td><button class="btn btn-sm btn-outline-secondary" onclick="issueResetToken(${u.user_id})">Reset Token</button></td>
            </tr>`);
        });
    });
}

window.issueResetToken = function(id) {
    apiCall(`users/${id}/reset-tokens`, 'POST').done(res => {
        alert(`One-time reset token (valid 15 mins): ${res.reset_token}`);
    });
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
            showAlert(`Welcome back, ${currentUser.full_name}!`);
        }).fail(err => {
            showAlert(err.responseJSON?.error?.message || 'Login failed', 'danger');
        });
    });

    $('#logoutBtn').on('click', () => {
        apiCall('auth/logout', 'POST').always(() => {
            $('#loginModal').modal('hide');
            logoutUser();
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
        const payload = {
            order_type: $('#orderTypeSelect').val(),
            table_id: $('#orderTableSelect').val(),
            customer_name: $('#delivName').val(),
            customer_mobile: $('#delivMobile').val(),
            delivery_address: $('#delivAddress').val(),
            items: cart.map(c => ({ item_id: c.item_id, quantity: c.quantity }))
        };
        apiCall('orders', 'POST', payload).done(res => {
            cart = [];
            updateCartUI();
            $('#orderTrayModal').modal('hide');
            showAlert(`Order <strong>${res.order_no}</strong> sent to kitchen!`);
        }).fail(err => {
            showAlert(err.responseJSON?.error?.message || 'Order failed', 'danger');
        });
    });

    $('#orderStatusFilter, #refreshOrdersBtn').on('change click', () => loadOrders());

    $('#payDiscountType').on('change', function() {
        $('#discountIdWrap').toggleClass('d-none', $(this).val() === 'none');
    });

    $('#payMethod').on('change', function() {
        $('#cashTenderedWrap').toggleClass('d-none', $(this).val() !== 'cash');
    });

    $('#confirmPaymentBtn').on('click', () => {
        const orderId = $('#payOrderId').val();
        const payload = {
            method: $('#payMethod').val(),
            discount_type: $('#payDiscountType').val(),
            discount_id_no: $('#payDiscountIdNo').val(),
            amount_tendered: $('#payTendered').val()
        };
        apiCall(`orders/${orderId}/payments`, 'POST', payload).done(res => {
            loadOrders();
            $('#receiptPreview').removeClass('d-none').html(`
                <strong>OFFICIAL INTERNAL RECEIPT</strong><br>
                Receipt No: ${res.receipt_no}<br>
                Subtotal: PHP ${res.subtotal.toFixed(2)}<br>
                VAT: PHP ${res.vat_amount.toFixed(2)}<br>
                Discount: PHP ${res.discount_amount.toFixed(2)}<br>
                Total: PHP ${res.total.toFixed(2)}<br>
                ${res.change_amount !== null ? `Change: PHP ${res.change_amount.toFixed(2)}<br>` : ''}
                ${res.paymongo_ref ? `PayMongo Ref: ${res.paymongo_ref}<br>` : ''}
                Status: ${res.status.toUpperCase()}
            `);
        }).fail(err => {
            showAlert(err.responseJSON?.error?.message || 'Payment error', 'danger');
        });
    });

    $('#reservationForm').on('submit', function(e) {
        e.preventDefault();
        const dt = $('#resDateTime').val().replace('T', ' ') + ':00';
        apiCall('reservations', 'POST', {
            table_id: $('#resTableId').val(),
            customer_name: $('#resCustomerName').val(),
            mobile_no: $('#resMobileNo').val(),
            reserved_at: dt,
            guests: $('#resGuests').val()
        }).done(res => {
            this.reset();
            loadReservations();
            loadTables();
            showAlert(`Reservation confirmed! SMS status: ${res.sms_status}`);
        }).fail(err => {
            showAlert(err.responseJSON?.error?.message || 'Reservation conflict', 'danger');
        });
    });

    $('.ops-tab').on('click', function() {
        $('.ops-tab').removeClass('btn-rms').addClass('btn-outline-success rounded-pill');
        $(this).removeClass('btn-outline-success rounded-pill').addClass('btn-rms');
        const tab = $(this).data('tab');
        $('[id^="ops-"]').addClass('d-none');
        $(`#ops-${tab}`).removeClass('d-none');
    });

    $('#addMenuForm').on('submit', function(e) {
        e.preventDefault();
        const fd = new FormData(this);
        apiCall('menu-items', 'POST', fd, true).done(() => {
            this.reset();
            loadMenu();
            showAlert('Menu item added!');
        }).fail(err => showAlert(err.responseJSON?.error?.message || 'Error adding item', 'danger'));
    });

    $('#reportPeriodSelect').on('change', () => loadReports());

    $('#exportCsvBtn').on('click', () => {
        let csv = 'Date,Orders,Gross Sales,VAT,Discounts,Net Sales\n';
        $('#salesReportBody tr').each(function() {
            const cols = $(this).find('td').map((i, td) => $(td).text().replace('PHP ', '')).get();
            csv += cols.join(',') + '\n';
        });
        const blob = new Blob([csv], { type: 'text/csv' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = 'rms_sales_report.csv';
        a.click();
    });

    $('#createStaffForm').on('submit', function(e) {
        e.preventDefault();
        apiCall('users', 'POST', {
            full_name: $('#staffName').val(),
            email: $('#staffEmail').val(),
            mobile_no: $('#staffMobile').val(),
            role: $('#staffRole').val()
        }).done(() => {
            this.reset();
            loadStaff();
            showAlert('Staff account created with default password Password123!');
        });
    });
});
