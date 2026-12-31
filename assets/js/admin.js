/* ==========================================================================
   Eethappazham Challenge — Admin Authentication & Dashboard Logic
   --------------------------------------------------------------------------
   SECURITY:
   - Never trusts client-side state alone.
   - Verifies active admin role via server-side `is_admin()` RPC & RLS.
   - All reads/writes go through protected Supabase RLS policies.
   ========================================================================== */

(function () {
  const PAGE_SIZE = 15;

  const state = {
    client: null,
    adminProfile: null,
    page: 1,
    totalCount: 0,
    search: '',
    statusFilter: 'all',
    sortBy: 'created_at_desc',
    rows: [],
    pendingDeleteId: null,
    settings: null,
    importParsedRows: [],
    isImporting: false,
  };

  function debounce(fn, delay = 320) {
    let timer;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), delay);
    };
  }

  async function verifyAdminAccess(client) {
    const { data: sessionData, error: sessErr } = await client.auth.getSession();
    if (sessErr || !sessionData || !sessionData.session) {
      return { authorized: false, reason: 'unauthenticated' };
    }

    const { data: isAdmin, error: rpcErr } = await client.rpc('is_admin');
    if (rpcErr || isAdmin !== true) {
      return { authorized: false, reason: 'unauthorized', user: sessionData.session.user };
    }

    // Read own admin profile row (gated by admins_select_own RLS policy)
    const { data: profile } = await client
      .from('admins')
      .select('user_id, email, full_name, role')
      .eq('user_id', sessionData.session.user.id)
      .maybeSingle();

    return {
      authorized: true,
      user: sessionData.session.user,
      profile: profile || {
        email: sessionData.session.user.email,
        full_name: 'Administrator',
        role: 'admin',
      },
    };
  }

  // --------------------------------------------------------------------------
  // LOGIN PAGE (admin/login.html)
  // --------------------------------------------------------------------------
  async function initLoginPage() {
    const form = document.getElementById('adminLoginForm');
    if (!form) return;

    const alertBox = document.getElementById('loginAlert');
    const setupWarn = document.getElementById('loginSetupWarning');
    const submitBtn = document.getElementById('loginSubmitBtn');
    const togglePwdBtn = document.getElementById('togglePasswordBtn');
    const pwdInput = document.getElementById('adminPassword');

    if (togglePwdBtn && pwdInput) {
      togglePwdBtn.addEventListener('click', () => {
        const show = pwdInput.type === 'password';
        pwdInput.type = show ? 'text' : 'password';
        togglePwdBtn.innerHTML = show ? '<i class="bi bi-eye-slash"></i>' : '<i class="bi bi-eye"></i>';
      });
    }

    function showLoginAlert(msg, type = 'danger') {
      if (!alertBox) return;
      if (!msg) {
        alertBox.className = 'alert d-none';
        return;
      }
      alertBox.className = `alert alert-${type} rounded-3 small d-flex align-items-start gap-2`;
      alertBox.innerHTML = `<i class="bi bi-exclamation-triangle-fill mt-1"></i><div>${window.EPZ.escapeHtml(msg)}</div>`;
    }

    if (!window.EPZ.isSupabaseConfigured()) {
      if (setupWarn) setupWarn.classList.remove('d-none');
      submitBtn.disabled = true;
      return;
    }

    const client = window.EPZ.getSupabaseClient();

    // Redirect immediately if already authenticated as an active admin
    const check = await verifyAdminAccess(client);
    if (check.authorized) {
      window.location.replace('dashboard.html');
      return;
    }

    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      showLoginAlert('');

      const email = document.getElementById('adminEmail').value.trim();
      const password = pwdInput.value;

      if (!email || !password) {
        showLoginAlert('Please enter both email and password.');
        return;
      }

      const orig = submitBtn.innerHTML;
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Signing in...';

      try {
        const { error } = await client.auth.signInWithPassword({ email, password });
        if (error) throw error;

        const adminCheck = await verifyAdminAccess(client);
        if (!adminCheck.authorized) {
          await client.auth.signOut();
          showLoginAlert(
            'This account is not authorized as an administrator. Ask the super admin to add your user ID to the public.admins table.'
          );
          submitBtn.disabled = false;
          submitBtn.innerHTML = orig;
          return;
        }

        window.location.replace('dashboard.html');
      } catch (err) {
        console.error('Login error:', err);
        showLoginAlert(err.message || 'Invalid email or password.');
        submitBtn.disabled = false;
        submitBtn.innerHTML = orig;
      }
    });
  }

  // --------------------------------------------------------------------------
  // DASHBOARD PAGE (admin/dashboard.html)
  // --------------------------------------------------------------------------
  async function loadStats() {
    const { data, error } = await state.client.rpc('get_admin_stats');
    if (error) {
      console.error('Stats load error:', error);
      return;
    }

    const totalContributors = Number(data.total_contributors) || 0;
    const totalBoxes = Number(data.total_boxes) || 0;
    const paidBoxes = Number(data.paid_boxes) || 0;
    const unpaidBoxes = Number(data.unpaid_boxes) || 0;
    const paidContributors = Number(data.paid_contributors) || 0;
    const unpaidContributors = Number(data.unpaid_contributors) || 0;

    const set = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.textContent = window.EPZ.formatNumber(val);
    };

    set('kpiTotalContributors', totalContributors);
    set('kpiTotalBoxes', totalBoxes);
    set('kpiPaidBoxes', paidBoxes);
    set('kpiUnpaidBoxes', unpaidBoxes);
    set('kpiPaidContributors', paidContributors);
    set('kpiUnpaidContributors', unpaidContributors);

    const pct = totalBoxes > 0 ? Math.round((paidBoxes / totalBoxes) * 100) : 0;
    const rateEl = document.getElementById('collectionRateLabel');
    const barEl = document.getElementById('collectionRateBar');
    if (rateEl) rateEl.textContent = `${pct}%`;
    if (barEl) barEl.style.width = `${pct}%`;
  }

  function applySort(query) {
    switch (state.sortBy) {
      case 'created_at_asc':
        return query.order('created_at', { ascending: true });
      case 'boxes_desc':
        return query.order('boxes', { ascending: false }).order('created_at', { ascending: false });
      case 'name_asc':
        return query.order('name', { ascending: true });
      case 'created_at_desc':
      default:
        return query.order('created_at', { ascending: false });
    }
  }

  function buildFilterQuery(selectColumns = '*', withCount = false) {
    let query = state.client
      .from('contributors')
      .select(selectColumns, withCount ? { count: 'exact' } : undefined);

    if (state.statusFilter === 'paid' || state.statusFilter === 'unpaid') {
      query = query.eq('payment_status', state.statusFilter);
    }

    if (state.search) {
      // Escape PostgREST special filter characters safely
      const term = state.search.replace(/[,()%*\\]/g, '').trim();
      if (term) {
        query = query.or(
          `name.ilike.%${term}%,phone.ilike.%${term}%,collector_phone.ilike.%${term}%,participation_id.ilike.%${term}%,delivery_address.ilike.%${term}%`
        );
      }
    }

    return applySort(query);
  }

  async function loadContributors() {
    const tbody = document.getElementById('contributorsTableBody');
    const mobileList = document.getElementById('contributorsMobileList');
    const rangeInfo = document.getElementById('tableRangeInfo');

    if (tbody) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" class="text-center py-5 text-muted">
            <div class="spinner-border spinner-border-sm text-success me-2"></div>Loading contributors...
          </td>
        </tr>`;
    }

    const from = (state.page - 1) * PAGE_SIZE;
    const to = from + PAGE_SIZE - 1;

    const { data, count, error } = await buildFilterQuery(
      'id, participation_id, name, phone, collector_phone, boxes, payment_status, delivery_address, delivery_lat, delivery_lng, notes, created_at',
      true
    ).range(from, to);

    if (error) {
      console.error('Failed to fetch contributors:', error);
      window.EPZ.showToast('Failed to load contributors: ' + error.message, 'danger');
      if (tbody) {
        tbody.innerHTML = `<tr><td colspan="7" class="text-center py-4 text-danger">Error loading records.</td></tr>`;
      }
      return;
    }

    state.rows = data || [];
    state.totalCount = Number(count) || 0;

    // Handle edge case where deleting last row on a page leaves it empty
    if (state.rows.length === 0 && state.page > 1 && state.totalCount > 0) {
      state.page -= 1;
      return loadContributors();
    }

    renderTable(from);
    renderMobileCards(from);
    renderPagination();

    if (rangeInfo) {
      if (state.totalCount === 0) {
        rangeInfo.textContent = 'Showing 0 records';
      } else {
        rangeInfo.textContent = `Showing ${from + 1}–${Math.min(from + state.rows.length, state.totalCount)} of ${window.EPZ.formatNumber(state.totalCount)} records`;
      }
    }
  }

  function renderTable(offset) {
    const tbody = document.getElementById('contributorsTableBody');
    if (!tbody) return;

    if (!state.rows.length) {
      tbody.innerHTML = `
        <tr>
          <td colspan="7" class="text-center py-5 text-muted">
            <i class="bi bi-inbox fs-2 d-block mb-2 opacity-50"></i>
            No matching contributors found.
          </td>
        </tr>`;
      return;
    }

    const esc = window.EPZ.escapeHtml;
    const mapLinkFor = (row) =>
      row.delivery_lat !== null &&
      row.delivery_lat !== undefined &&
      row.delivery_lng !== null &&
      row.delivery_lng !== undefined
        ? `https://www.openstreetmap.org/?mlat=${encodeURIComponent(row.delivery_lat)}&mlon=${encodeURIComponent(row.delivery_lng)}#map=17/${encodeURIComponent(row.delivery_lat)}/${encodeURIComponent(row.delivery_lng)}`
        : '';

    tbody.innerHTML = state.rows
      .map((row, idx) => {
        const isPaid = row.payment_status === 'paid';
        const statusLabel = isPaid ? 'Paid' : 'Unpaid';
        const statusIcon = isPaid ? 'bi-check-circle-fill' : 'bi-clock-history';
        const osmUrl = mapLinkFor(row);
        const addrLine = row.delivery_address || osmUrl
          ? `<div class="small text-muted mt-1 text-truncate" style="max-width: 240px;" title="${esc(row.delivery_address || '')}">
              <i class="bi bi-geo-alt-fill text-success me-1"></i>${
                osmUrl
                  ? `<a href="${esc(osmUrl)}" target="_blank" rel="noopener" class="text-decoration-none text-success fw-semibold">${esc(row.delivery_address || 'View Map Pin')}</a>`
                  : esc(row.delivery_address)
              }
            </div>`
          : '';
        return `
          <tr>
            <td class="text-muted fw-semibold">${offset + idx + 1}</td>
            <td>
              <div class="fw-bold text-dark">${esc(row.name)}</div>
              <span class="pid-code">${esc(row.participation_id)}</span>
              ${addrLine}
            </td>
            <td>
              <a href="tel:${esc(row.phone)}" class="text-decoration-none text-dark fw-semibold">
                ${esc(row.phone)}
              </a>
              ${
                row.collector_phone
                  ? `<div class="small text-muted mt-1" title="Collecting Person Number">
                      <i class="bi bi-person-lines-fill me-1"></i><a href="tel:${esc(row.collector_phone)}" class="text-decoration-none text-secondary">${esc(row.collector_phone)}</a>
                    </div>`
                  : ''
              }
            </td>
            <td>
              <span class="badge rounded-pill bg-success-subtle text-success-emphasis fs-6 px-3">
                ${window.EPZ.formatNumber(row.boxes)}
              </span>
            </td>
            <td>
              <button type="button"
                class="status-pill ${isPaid ? 'paid' : 'unpaid'}"
                data-action="toggle-status"
                data-id="${esc(row.id)}"
                title="Click to toggle Paid / Unpaid">
                <i class="bi ${statusIcon}"></i>${statusLabel}
              </button>
            </td>
            <td class="small text-muted text-nowrap">${esc(window.EPZ.formatDate(row.created_at, true))}</td>
            <td class="text-end text-nowrap">
              <div class="d-inline-flex gap-1">
                <button type="button" class="action-btn" data-action="view" data-id="${esc(row.id)}" title="View Details">
                  <i class="bi bi-eye"></i>
                </button>
                <button type="button" class="action-btn" data-action="edit" data-id="${esc(row.id)}" title="Edit">
                  <i class="bi bi-pencil"></i>
                </button>
                <button type="button" class="action-btn danger" data-action="delete" data-id="${esc(row.id)}" title="Delete">
                  <i class="bi bi-trash"></i>
                </button>
              </div>
            </td>
          </tr>`;
      })
      .join('');
  }

  function renderMobileCards(offset) {
    const container = document.getElementById('contributorsMobileList');
    if (!container) return;

    if (!state.rows.length) {
      container.innerHTML = `<div class="text-center py-4 text-muted">No matching contributors found.</div>`;
      return;
    }

    const esc = window.EPZ.escapeHtml;
    container.innerHTML = state.rows
      .map((row, idx) => {
        const isPaid = row.payment_status === 'paid';
        const hasCoords =
          row.delivery_lat !== null &&
          row.delivery_lat !== undefined &&
          row.delivery_lng !== null &&
          row.delivery_lng !== undefined;
        const osmUrl = hasCoords
          ? `https://www.openstreetmap.org/?mlat=${encodeURIComponent(row.delivery_lat)}&mlon=${encodeURIComponent(row.delivery_lng)}#map=17/${encodeURIComponent(row.delivery_lat)}/${encodeURIComponent(row.delivery_lng)}`
          : '';
        return `
          <div class="border rounded-4 p-3 mb-2 bg-white shadow-sm">
            <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
              <div class="min-w-0">
                <div class="small text-muted">#${offset + idx + 1} · <span class="pid-code">${esc(row.participation_id)}</span></div>
                <div class="fw-bold fs-6 mt-1">${esc(row.name)}</div>
                <a href="tel:${esc(row.phone)}" class="small text-decoration-none text-secondary">
                  <i class="bi bi-telephone me-1"></i>${esc(row.phone)}
                </a>
                ${
                  row.collector_phone
                    ? `<div class="small text-muted">
                        <i class="bi bi-person-lines-fill me-1"></i>Collector: <a href="tel:${esc(row.collector_phone)}" class="text-decoration-none text-secondary">${esc(row.collector_phone)}</a>
                      </div>`
                    : ''
                }
                ${
                  row.delivery_address || hasCoords
                    ? `<div class="small text-muted mt-1">
                        <i class="bi bi-geo-alt-fill text-success me-1"></i>${esc(row.delivery_address || 'Map pin saved')}
                        ${hasCoords ? ` · <a href="${esc(osmUrl)}" target="_blank" rel="noopener" class="fw-semibold text-success">Map</a>` : ''}
                      </div>`
                    : ''
                }
              </div>
              <span class="badge rounded-pill bg-success-subtle text-success-emphasis fs-6 px-3">
                ${window.EPZ.formatNumber(row.boxes)} box${row.boxes === 1 ? '' : 'es'}
              </span>
            </div>
            <div class="d-flex justify-content-between align-items-center pt-2 border-top">
              <button type="button"
                class="status-pill ${isPaid ? 'paid' : 'unpaid'}"
                data-action="toggle-status"
                data-id="${esc(row.id)}">
                <i class="bi ${isPaid ? 'bi-check-circle-fill' : 'bi-clock-history'}"></i>
                ${isPaid ? 'Paid' : 'Unpaid'}
              </button>
              <div class="d-flex gap-1">
                <button type="button" class="action-btn" data-action="view" data-id="${esc(row.id)}"><i class="bi bi-eye"></i></button>
                <button type="button" class="action-btn" data-action="edit" data-id="${esc(row.id)}"><i class="bi bi-pencil"></i></button>
                <button type="button" class="action-btn danger" data-action="delete" data-id="${esc(row.id)}"><i class="bi bi-trash"></i></button>
              </div>
            </div>
          </div>`;
      })
      .join('');
  }

  function renderPagination() {
    const ul = document.getElementById('paginationNav');
    if (!ul) return;

    const totalPages = Math.max(1, Math.ceil(state.totalCount / PAGE_SIZE));
    if (totalPages <= 1) {
      ul.innerHTML = '';
      return;
    }

    const items = [];
    const addBtn = (label, page, disabled = false, active = false) => {
      items.push(`
        <li class="page-item ${disabled ? 'disabled' : ''} ${active ? 'active' : ''}">
          <button type="button" class="page-link" data-page="${page}" ${disabled ? 'disabled' : ''}>${label}</button>
        </li>`);
    };

    addBtn('&laquo;', state.page - 1, state.page <= 1);
    const start = Math.max(1, state.page - 2);
    const end = Math.min(totalPages, state.page + 2);
    for (let p = start; p <= end; p++) {
      addBtn(String(p), p, false, p === state.page);
    }
    addBtn('&raquo;', state.page + 1, state.page >= totalPages);

    ul.innerHTML = items.join('');
    ul.querySelectorAll('button[data-page]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextPage = Number(btn.getAttribute('data-page'));
        if (nextPage >= 1 && nextPage <= totalPages && nextPage !== state.page) {
          state.page = nextPage;
          loadContributors();
        }
      });
    });
  }

  function findRowById(id) {
    return state.rows.find((r) => String(r.id) === String(id)) || null;
  }

  async function togglePaymentStatus(id) {
    const row = findRowById(id);
    if (!row) return;
    const nextStatus = row.payment_status === 'paid' ? 'unpaid' : 'paid';

    const { error } = await state.client
      .from('contributors')
      .update({ payment_status: nextStatus })
      .eq('id', row.id);

    if (error) {
      window.EPZ.showToast('Failed to update payment status: ' + error.message, 'danger');
      return;
    }

    window.EPZ.showToast(
      `${row.name} marked as ${nextStatus === 'paid' ? 'Paid' : 'Unpaid'}.`,
      'success'
    );
    await Promise.all([loadStats(), loadContributors()]);
  }

  function openViewModal(row) {
    if (!row) return;
    const esc = window.EPZ.escapeHtml;
    const isPaid = row.payment_status === 'paid';
    const waPhone = window.EPZ.normalizePhoneClient(row.phone);
    const waLink = waPhone.length === 10 ? `91${waPhone}` : waPhone;
    const hasCoords =
      row.delivery_lat !== null &&
      row.delivery_lat !== undefined &&
      row.delivery_lng !== null &&
      row.delivery_lng !== undefined;
    const osmUrl = hasCoords
      ? `https://www.openstreetmap.org/?mlat=${encodeURIComponent(row.delivery_lat)}&mlon=${encodeURIComponent(row.delivery_lng)}#map=17/${encodeURIComponent(row.delivery_lat)}/${encodeURIComponent(row.delivery_lng)}`
      : '';

    document.getElementById('viewModalBody').innerHTML = `
      <div class="text-center mb-3">
        <span class="pid-code fs-6 px-3 py-1">${esc(row.participation_id)}</span>
        <h5 class="fw-bold mt-2 mb-1">${esc(row.name)}</h5>
        <span class="status-pill ${isPaid ? 'paid' : 'unpaid'}">
          <i class="bi ${isPaid ? 'bi-check-circle-fill' : 'bi-clock-history'}"></i>
          ${isPaid ? 'Paid' : 'Unpaid'}
        </span>
      </div>
      <div class="list-group list-group-flush border rounded-3 overflow-hidden">
        <div class="list-group-item d-flex justify-content-between">
          <span class="text-muted">Mobile Number</span>
          <a href="tel:${esc(row.phone)}" class="fw-semibold text-decoration-none">${esc(row.phone)}</a>
        </div>
        <div class="list-group-item d-flex justify-content-between">
          <span class="text-muted">Collecting Person No.</span>
          ${
            row.collector_phone
              ? `<a href="tel:${esc(row.collector_phone)}" class="fw-semibold text-decoration-none">${esc(row.collector_phone)}</a>`
              : '<span class="text-muted fst-italic">Not provided</span>'
          }
        </div>
        <div class="list-group-item d-flex justify-content-between">
          <span class="text-muted">Number of Boxes</span>
          <span class="fw-bold text-success">${window.EPZ.formatNumber(row.boxes)}</span>
        </div>
        <div class="list-group-item d-flex justify-content-between">
          <span class="text-muted">Registered On</span>
          <span class="fw-semibold">${esc(window.EPZ.formatDate(row.created_at, true))}</span>
        </div>
        <div class="list-group-item">
          <div class="text-muted small mb-1"><i class="bi bi-geo-alt-fill text-success me-1"></i>Delivery Address</div>
          <div>${row.delivery_address ? esc(row.delivery_address) : '<span class="text-muted fst-italic">Not provided</span>'}</div>
          ${
            hasCoords
              ? `<div class="mt-2 d-flex flex-wrap align-items-center gap-2">
                  <span class="small text-muted font-monospace">${esc(Number(row.delivery_lat).toFixed(5))}, ${esc(Number(row.delivery_lng).toFixed(5))}</span>
                  <a href="${esc(osmUrl)}" target="_blank" rel="noopener" class="btn btn-sm btn-outline-success rounded-pill px-3 py-0">
                    <i class="bi bi-map me-1"></i>Open Map
                  </a>
                </div>`
              : ''
          }
        </div>
        <div class="list-group-item">
          <div class="text-muted small mb-1">Admin Notes</div>
          <div>${row.notes ? esc(row.notes) : '<span class="text-muted fst-italic">No notes</span>'}</div>
        </div>
      </div>
      <div class="d-flex gap-2 mt-3">
        <a href="https://wa.me/${esc(waLink)}" target="_blank" rel="noopener" class="btn btn-success flex-fill rounded-pill btn-sm py-2">
          <i class="bi bi-whatsapp me-1"></i>WhatsApp
        </a>
        <a href="tel:${esc(row.phone)}" class="btn btn-outline-secondary flex-fill rounded-pill btn-sm py-2">
          <i class="bi bi-telephone me-1"></i>Call
        </a>
      </div>`;

    new window.bootstrap.Modal(document.getElementById('viewModal')).show();
  }

  function openEditModal(row) {
    const isNew = !row;
    document.getElementById('editModalTitle').textContent = isNew
      ? 'Add Contributor'
      : 'Edit Contributor';
    document.getElementById('editContributorId').value = isNew ? '' : row.id;
    document.getElementById('editName').value = isNew ? '' : row.name;
    document.getElementById('editPhone').value = isNew ? '' : row.phone;
    document.getElementById('editCollectorPhone').value = isNew ? '' : (row.collector_phone || '');
    document.getElementById('editBoxes').value = isNew ? 1 : row.boxes;
    document.getElementById('editPaymentStatus').value = isNew ? 'unpaid' : row.payment_status;
    document.getElementById('editAddress').value = isNew ? '' : (row.delivery_address || '');
    document.getElementById('editLat').value = !isNew && row.delivery_lat !== null && row.delivery_lat !== undefined ? row.delivery_lat : '';
    document.getElementById('editLng').value = !isNew && row.delivery_lng !== null && row.delivery_lng !== undefined ? row.delivery_lng : '';
    document.getElementById('editNotes').value = isNew ? '' : (row.notes || '');
    document.getElementById('editModalAlert').className = 'alert d-none';

    new window.bootstrap.Modal(document.getElementById('editModal')).show();
  }

  async function handleSaveContributor(e) {
    e.preventDefault();
    const alertEl = document.getElementById('editModalAlert');
    const saveBtn = document.getElementById('editSaveBtn');

    const id = document.getElementById('editContributorId').value.trim();
    const latRaw = document.getElementById('editLat').value.trim();
    const lngRaw = document.getElementById('editLng').value.trim();
    const deliveryLat = latRaw !== '' ? Number(latRaw) : null;
    const deliveryLng = lngRaw !== '' ? Number(lngRaw) : null;

    if ((deliveryLat === null) !== (deliveryLng === null)) {
      alertEl.className = 'alert alert-danger small';
      alertEl.textContent = 'Enter both latitude and longitude, or leave both empty.';
      return;
    }

    const payload = {
      name: document.getElementById('editName').value.trim(),
      phone: document.getElementById('editPhone').value.trim(),
      collector_phone: document.getElementById('editCollectorPhone').value.trim(),
      boxes: Number(document.getElementById('editBoxes').value),
      payment_status: document.getElementById('editPaymentStatus').value,
      delivery_address: document.getElementById('editAddress').value.trim(),
      delivery_lat: deliveryLat,
      delivery_lng: deliveryLng,
      notes: document.getElementById('editNotes').value.trim(),
    };

    if (payload.collector_phone && !window.EPZ.validatePhone(payload.collector_phone)) {
      alertEl.className = 'alert alert-danger small';
      alertEl.textContent = 'Please enter a valid collecting person mobile number (8–15 digits).';
      return;
    }

    if (payload.name.length < 2) {
      alertEl.className = 'alert alert-danger small';
      alertEl.textContent = 'Name must be at least 2 characters.';
      return;
    }
    if (!window.EPZ.validatePhone(payload.phone)) {
      alertEl.className = 'alert alert-danger small';
      alertEl.textContent = 'Please enter a valid mobile number (8–15 digits).';
      return;
    }
    if (!Number.isInteger(payload.boxes) || payload.boxes < 1) {
      alertEl.className = 'alert alert-danger small';
      alertEl.textContent = 'Boxes must be a whole number of at least 1.';
      return;
    }

    const orig = saveBtn.innerHTML;
    saveBtn.disabled = true;
    saveBtn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Saving...';

    try {
      let error;
      if (id) {
        ({ error } = await state.client.from('contributors').update(payload).eq('id', id));
      } else {
        ({ error } = await state.client.from('contributors').insert(payload));
      }

      if (error) throw error;

      window.bootstrap.Modal.getInstance(document.getElementById('editModal')).hide();
      window.EPZ.showToast(id ? 'Contributor updated.' : 'Contributor added.', 'success');
      await Promise.all([loadStats(), loadContributors()]);
    } catch (err) {
      alertEl.className = 'alert alert-danger small';
      alertEl.textContent = window.EPZ.parseSupabaseError(err);
    } finally {
      saveBtn.disabled = false;
      saveBtn.innerHTML = orig;
    }
  }

  function openDeleteModal(row) {
    if (!row) return;
    state.pendingDeleteId = row.id;
    document.getElementById('deleteTargetName').textContent = `${row.name} (${row.participation_id})`;
    new window.bootstrap.Modal(document.getElementById('deleteModal')).show();
  }

  async function confirmDelete() {
    if (!state.pendingDeleteId) return;
    const btn = document.getElementById('confirmDeleteBtn');
    const orig = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Deleting...';

    try {
      const { error } = await state.client
        .from('contributors')
        .delete()
        .eq('id', state.pendingDeleteId);
      if (error) throw error;

      window.bootstrap.Modal.getInstance(document.getElementById('deleteModal')).hide();
      window.EPZ.showToast('Contributor record deleted.', 'success');
      state.pendingDeleteId = null;
      await Promise.all([loadStats(), loadContributors()]);
    } catch (err) {
      window.EPZ.showToast('Delete failed: ' + err.message, 'danger');
    } finally {
      btn.disabled = false;
      btn.innerHTML = orig;
    }
  }

  // --------------------------------------------------------------------------
  // Campaign Settings
  // --------------------------------------------------------------------------
  async function loadSettings() {
    const { data, error } = await state.client
      .from('campaign_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle();

    if (error || !data) return;
    state.settings = data;

    const pill = document.getElementById('topCampaignStatusPill');
    if (pill) {
      pill.className = `badge rounded-pill ${data.is_open ? 'bg-success' : 'bg-danger'} px-3 py-2`;
      pill.innerHTML = data.is_open
        ? '<i class="bi bi-unlock-fill me-1"></i>Campaign Open'
        : '<i class="bi bi-lock-fill me-1"></i>Campaign Closed';
    }

    const setVal = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.value = val ?? '';
    };
    const setChk = (id, val) => {
      const el = document.getElementById(id);
      if (el) el.checked = !!val;
    };

    setVal('setTitleMl', data.campaign_title_ml);
    setVal('setTitleEn', data.campaign_title_en);
    setVal('setOrgMl', data.org_name_ml);
    setVal('setOrgEn', data.org_name_en);
    setVal('setTargetBoxes', data.target_boxes);
    setChk('setIsOpen', data.is_open);
    setChk('setAllowDuplicate', data.allow_duplicate_phone);
  }

  async function handleSaveSettings(e) {
    e.preventDefault();
    const btn = document.getElementById('saveSettingsBtn');
    const orig = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Saving...';

    const payload = {
      campaign_title_ml: document.getElementById('setTitleMl').value.trim(),
      campaign_title_en: document.getElementById('setTitleEn').value.trim(),
      org_name_ml: document.getElementById('setOrgMl').value.trim(),
      org_name_en: document.getElementById('setOrgEn').value.trim(),
      target_boxes: Math.max(1, Number(document.getElementById('setTargetBoxes').value) || 1000),
      is_open: document.getElementById('setIsOpen').checked,
      allow_duplicate_phone: document.getElementById('setAllowDuplicate').checked,
    };

    try {
      const { error } = await state.client
        .from('campaign_settings')
        .update(payload)
        .eq('id', 1);
      if (error) throw error;

      window.EPZ.showToast('Campaign settings updated successfully.', 'success');
      await loadSettings();
    } catch (err) {
      window.EPZ.showToast('Failed to save settings: ' + err.message, 'danger');
    } finally {
      btn.disabled = false;
      btn.innerHTML = orig;
    }
  }

  // --------------------------------------------------------------------------
  // Excel Export (SheetJS)
  // --------------------------------------------------------------------------
  async function exportToExcel() {
    if (typeof window.XLSX === 'undefined') {
      window.EPZ.showToast('Excel export library is not loaded.', 'danger');
      return;
    }

    const btn = document.getElementById('exportExcelBtn');
    const orig = btn.innerHTML;
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner-border spinner-border-sm me-2"></span>Exporting...';

    try {
      // Fetch all matching records across pages safely in chunks of 1000
      const allRows = [];
      let offset = 0;
      const chunk = 1000;
      while (true) {
        const { data, error } = await buildFilterQuery(
          'participation_id, name, phone, collector_phone, boxes, payment_status, delivery_address, delivery_lat, delivery_lng, notes, created_at',
          false
        ).range(offset, offset + chunk - 1);

        if (error) throw error;
        if (!data || data.length === 0) break;
        allRows.push(...data);
        if (data.length < chunk) break;
        offset += chunk;
      }

      if (allRows.length === 0) {
        window.EPZ.showToast('No records available to export.', 'warning');
        return;
      }

      const sheetData = allRows.map((r, i) => {
        const hasCoords =
          r.delivery_lat !== null &&
          r.delivery_lat !== undefined &&
          r.delivery_lng !== null &&
          r.delivery_lng !== undefined;
        return {
          'Sl. No': i + 1,
          'Participation ID': r.participation_id,
          'Contributor Name': r.name,
          'Mobile Number': String(r.phone), // kept as string to preserve leading zeros
          'Collecting Person Number': r.collector_phone ? String(r.collector_phone) : '',
          'Boxes': Number(r.boxes),
          'Payment Status': r.payment_status === 'paid' ? 'Paid' : 'Unpaid',
          'Delivery Address': r.delivery_address || '',
          'Map Link': hasCoords
            ? `https://www.openstreetmap.org/?mlat=${r.delivery_lat}&mlon=${r.delivery_lng}#map=17/${r.delivery_lat}/${r.delivery_lng}`
            : '',
          'Notes': r.notes || '',
          'Registration Date': window.EPZ.formatDate(r.created_at, true),
        };
      });

      const totalBoxes = allRows.reduce((s, r) => s + (Number(r.boxes) || 0), 0);
      const paidBoxes = allRows
        .filter((r) => r.payment_status === 'paid')
        .reduce((s, r) => s + (Number(r.boxes) || 0), 0);
      const unpaidBoxes = totalBoxes - paidBoxes;
      const paidCount = allRows.filter((r) => r.payment_status === 'paid').length;

      const summaryData = [
        { Metric: 'Organisation', Value: 'ഊരകം പഞ്ചായത്ത് ജിദ്ദ കെഎംസിസി & പാലിയേറ്റീവ് കെയർ' },
        { Metric: 'Campaign', Value: 'Eethappazham Challenge' },
        { Metric: 'Filter Applied', Value: state.statusFilter.toUpperCase() },
        { Metric: 'Exported On', Value: new Date().toLocaleString('en-IN') },
        { Metric: 'Total Contributors', Value: allRows.length },
        { Metric: 'Total Boxes', Value: totalBoxes },
        { Metric: 'Paid Contributors', Value: paidCount },
        { Metric: 'Unpaid Contributors', Value: allRows.length - paidCount },
        { Metric: 'Paid Boxes', Value: paidBoxes },
        { Metric: 'Unpaid Boxes', Value: unpaidBoxes },
      ];

      const wb = window.XLSX.utils.book_new();
      const wsContributors = window.XLSX.utils.json_to_sheet(sheetData);
      wsContributors['!cols'] = [
        { wch: 8 },
        { wch: 18 },
        { wch: 28 },
        { wch: 18 },
        { wch: 22 },
        { wch: 10 },
        { wch: 15 },
        { wch: 36 },
        { wch: 38 },
        { wch: 24 },
        { wch: 22 },
      ];

      const wsSummary = window.XLSX.utils.json_to_sheet(summaryData);
      wsSummary['!cols'] = [{ wch: 22 }, { wch: 48 }];

      window.XLSX.utils.book_append_sheet(wb, wsContributors, 'Contributors');
      window.XLSX.utils.book_append_sheet(wb, wsSummary, 'Summary');

      const dateTag = new Date().toISOString().slice(0, 10);
      window.XLSX.writeFile(wb, `Eethappazham-Contributors-${dateTag}.xlsx`);
      window.EPZ.showToast(`Exported ${allRows.length} contributor records to Excel.`, 'success');
    } catch (err) {
      console.error('Excel export failed:', err);
      window.EPZ.showToast('Excel export failed: ' + err.message, 'danger');
    } finally {
      btn.disabled = false;
      btn.innerHTML = orig;
    }
  }

  // --------------------------------------------------------------------------
  // Bulk CSV / Excel Import (SheetJS)
  // --------------------------------------------------------------------------
  function downloadCsvTemplate() {
    const csv = 'name,phone,boxes,payment_status,collector_phone,delivery_address,notes\n';
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'eethappazham-import-template.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  }

  function normalizeHeaderKey(key) {
    return String(key || '')
      .toLowerCase()
      .replace(/^\uFEFF/, '')
      .replace(/[^a-z0-9]/g, '');
  }

  function pickColumnValue(rowObj, aliases) {
    const entries = Object.entries(rowObj);
    for (const [k, v] of entries) {
      if (aliases.includes(normalizeHeaderKey(k))) {
        return v === null || v === undefined ? '' : String(v).trim();
      }
    }
    return '';
  }

  function parseImportRow(rawRow, rowNum) {
    const name = pickColumnValue(rawRow, ['name', 'fullname', 'contributor', 'contributorname']).replace(/\s+/g, ' ');
    const phone = pickColumnValue(rawRow, ['phone', 'mobile', 'mobilenumber', 'phonenumber', 'contact', 'tel']);
    const collectorPhone = pickColumnValue(rawRow, ['collectorphone', 'collectingpersonnumber', 'collectornumber', 'collectingperson', 'collector', 'volunteerphone', 'agentphone']);
    const boxesRaw = pickColumnValue(rawRow, ['boxes', 'box', 'count', 'qty', 'quantity', 'noofboxes', 'numberofboxes']);
    const statusRaw = pickColumnValue(rawRow, ['paymentstatus', 'status', 'paid', 'payment']).toLowerCase();
    const deliveryAddress = pickColumnValue(rawRow, ['deliveryaddress', 'address', 'location', 'place']).slice(0, 400);
    const notes = pickColumnValue(rawRow, ['notes', 'note', 'remark', 'remarks']).slice(0, 300);

    const boxesNum = Number(String(boxesRaw).replace(/,/g, ''));
    let paymentStatus = 'unpaid';
    if (['paid', 'yes', 'true', '1', 'done'].includes(statusRaw)) {
      paymentStatus = 'paid';
    } else if (statusRaw && !['unpaid', 'pending', 'no', 'false', '0'].includes(statusRaw)) {
      return {
        rowNum,
        name,
        phone,
        boxes: boxesRaw,
        payment_status: statusRaw,
        notes,
        valid: false,
        error: `Invalid status "${statusRaw}" (use paid/unpaid)`,
      };
    }

    const errors = [];
    if (name.length < 2 || name.length > 120) errors.push('Invalid name');
    if (!window.EPZ.validatePhone(phone)) errors.push('Invalid mobile');
    if (collectorPhone && !window.EPZ.validatePhone(collectorPhone)) errors.push('Invalid collector phone');
    if (!boxesRaw || !Number.isInteger(boxesNum) || boxesNum < 1 || boxesNum > 10000) {
      errors.push('Invalid boxes');
    }

    return {
      rowNum,
      name,
      phone,
      collector_phone: collectorPhone,
      boxes: errors.includes('Invalid boxes') ? boxesRaw : boxesNum,
      payment_status: paymentStatus,
      delivery_address: deliveryAddress,
      notes,
      valid: errors.length === 0,
      error: errors.join(', '),
    };
  }

  function resetImportModal() {
    state.importParsedRows = [];
    document.getElementById('csvFileInput').value = '';
    document.getElementById('importAlert').className = 'alert d-none small';
    document.getElementById('importPreviewSection').classList.add('d-none');
    document.getElementById('importProgressSection').classList.add('d-none');
    document.getElementById('importResultSection').classList.add('d-none');
    document.getElementById('importErrorsList').innerHTML = '';
    document.getElementById('importPreviewBody').innerHTML = '';
    document.getElementById('importPreviewNote').textContent = '';
    document.getElementById('startImportBtn').disabled = true;
    document.getElementById('startImportBtn').innerHTML =
      '<i class="bi bi-cloud-arrow-up-fill me-1"></i>Import Valid Rows';
  }

  function openImportModal() {
    resetImportModal();
    new window.bootstrap.Modal(document.getElementById('importCsvModal')).show();
  }

  async function handleCsvFileSelected(e) {
    const file = e.target.files && e.target.files[0];
    const alertEl = document.getElementById('importAlert');
    const previewSection = document.getElementById('importPreviewSection');
    const resultSection = document.getElementById('importResultSection');
    const startBtn = document.getElementById('startImportBtn');

    alertEl.className = 'alert d-none small';
    previewSection.classList.add('d-none');
    resultSection.classList.add('d-none');
    startBtn.disabled = true;
    state.importParsedRows = [];

    if (!file) return;
    if (typeof window.XLSX === 'undefined') {
      alertEl.className = 'alert alert-danger small';
      alertEl.textContent = 'Spreadsheet parser library is not loaded.';
      return;
    }

    try {
      const buffer = await file.arrayBuffer();
      const workbook = window.XLSX.read(buffer, { type: 'array', raw: false });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) throw new Error('File contains no sheets.');

      const sheet = workbook.Sheets[firstSheetName];
      const rawRows = window.XLSX.utils.sheet_to_json(sheet, { defval: '', raw: false });

      if (!rawRows.length) {
        alertEl.className = 'alert alert-warning small';
        alertEl.textContent = 'No data rows found in the selected file.';
        return;
      }

      // Skip completely blank lines
      const parsed = [];
      rawRows.forEach((rawRow, idx) => {
        const hasAnyValue = Object.values(rawRow).some((v) => String(v || '').trim() !== '');
        if (hasAnyValue) {
          parsed.push(parseImportRow(rawRow, idx + 2));
        }
      });

      if (!parsed.length) {
        alertEl.className = 'alert alert-warning small';
        alertEl.textContent = 'All rows in the file appear empty.';
        return;
      }

      state.importParsedRows = parsed;
      const validCount = parsed.filter((r) => r.valid).length;
      const invalidCount = parsed.length - validCount;

      document.getElementById('importTotalCount').textContent = String(parsed.length);
      document.getElementById('importValidCount').textContent = String(validCount);
      document.getElementById('importInvalidCount').textContent = String(invalidCount);

      const esc = window.EPZ.escapeHtml;
      const previewLimit = 50;
      document.getElementById('importPreviewBody').innerHTML = parsed
        .slice(0, previewLimit)
        .map(
          (r) => `
          <tr class="${r.valid ? '' : 'table-danger'}">
            <td class="text-muted">${r.rowNum}</td>
            <td>${esc(r.name || '—')}</td>
            <td>${esc(r.phone || '—')}</td>
            <td>${esc(r.boxes || '—')}</td>
            <td>${esc(r.payment_status)}</td>
            <td>${
              r.valid
                ? '<span class="text-success fw-semibold"><i class="bi bi-check-circle-fill me-1"></i>OK</span>'
                : `<span class="text-danger fw-semibold">${esc(r.error)}</span>`
            }</td>
          </tr>`
        )
        .join('');

      document.getElementById('importPreviewNote').textContent =
        parsed.length > previewLimit
          ? `Showing first ${previewLimit} of ${parsed.length} rows.`
          : '';

      previewSection.classList.remove('d-none');
      startBtn.disabled = validCount === 0;
    } catch (err) {
      console.error('CSV parse error:', err);
      alertEl.className = 'alert alert-danger small';
      alertEl.textContent = 'Could not read file: ' + (err.message || 'Invalid format');
    }
  }

  async function handleStartImport() {
    if (state.isImporting) return;
    const validRows = state.importParsedRows.filter((r) => r.valid);
    if (!validRows.length) return;

    const skipDuplicates = document.getElementById('importSkipDuplicates').checked;
    const startBtn = document.getElementById('startImportBtn');
    const closeBtn = document.getElementById('importModalCloseBtn');
    const cancelBtn = document.getElementById('importCancelBtn');
    const fileInput = document.getElementById('csvFileInput');
    const progressSection = document.getElementById('importProgressSection');
    const progressBar = document.getElementById('importProgressBar');
    const progressText = document.getElementById('importProgressText');
    const progressPct = document.getElementById('importProgressPct');
    const resultSection = document.getElementById('importResultSection');
    const errorsList = document.getElementById('importErrorsList');

    state.isImporting = true;
    startBtn.disabled = true;
    closeBtn.disabled = true;
    cancelBtn.disabled = true;
    fileInput.disabled = true;
    progressBar.style.width = '0%';
    progressBar.classList.add('progress-bar-striped', 'progress-bar-animated');
    progressPct.textContent = '0%';
    progressText.textContent = 'Starting import...';
    progressSection.classList.remove('d-none');
    resultSection.classList.add('d-none');
    errorsList.innerHTML = '';

    let imported = 0;
    let skipped = 0;
    let failed = 0;
    const errorMessages = [];

    const total = validRows.length;
    for (let i = 0; i < total; i++) {
      const row = validRows[i];
      const { error } = await state.client.from('contributors').insert({
        name: row.name,
        phone: row.phone,
        collector_phone: row.collector_phone || '',
        boxes: row.boxes,
        payment_status: row.payment_status,
        delivery_address: row.delivery_address || '',
        notes: row.notes,
      });

      if (!error) {
        imported += 1;
      } else {
        const msg = String(error.message || '');
        const isDup = error.code === '23505' || msg.includes('DUPLICATE_PHONE');
        if (isDup && skipDuplicates) {
          skipped += 1;
        } else {
          failed += 1;
          errorMessages.push(
            `Row ${row.rowNum} (${row.name}): ${window.EPZ.parseSupabaseError(error)}`
          );
        }
      }

      const pct = Math.round(((i + 1) / total) * 100);
      progressBar.style.width = `${pct}%`;
      progressPct.textContent = `${pct}%`;
      progressText.textContent = `Processing ${i + 1} of ${total}...`;
    }

    progressBar.classList.remove('progress-bar-animated', 'progress-bar-striped');
    progressText.textContent = 'Import complete';

    document.getElementById('resImportedCount').textContent = String(imported);
    document.getElementById('resSkippedCount').textContent = String(skipped);
    document.getElementById('resFailedCount').textContent = String(failed);

    if (errorMessages.length) {
      const esc = window.EPZ.escapeHtml;
      errorsList.innerHTML = errorMessages.map((m) => `<div>• ${esc(m)}</div>`).join('');
    }

    resultSection.classList.remove('d-none');
    state.isImporting = false;
    closeBtn.disabled = false;
    cancelBtn.disabled = false;
    fileInput.disabled = false;

    if (imported > 0) {
      await Promise.all([loadStats(), loadContributors()]);
      window.EPZ.showToast(`Imported ${imported} contributor${imported === 1 ? '' : 's'}.`, 'success');
    } else if (skipped > 0 && failed === 0) {
      window.EPZ.showToast(`All ${skipped} row(s) were skipped as duplicates.`, 'warning');
    } else {
      window.EPZ.showToast('Import finished with errors. See summary.', 'danger');
    }
  }

  // --------------------------------------------------------------------------
  // Section Switching & Mobile Drawer
  // --------------------------------------------------------------------------
  function switchTab(tab) {
    document.querySelectorAll('[data-tab-panel]').forEach((panel) => {
      panel.classList.toggle('d-none', panel.getAttribute('data-tab-panel') !== tab);
    });
    document.querySelectorAll('.sidebar-link[data-tab]').forEach((link) => {
      link.classList.toggle('active', link.getAttribute('data-tab') === tab);
    });
    const titleEl = document.getElementById('topbarTitle');
    if (titleEl) {
      titleEl.textContent = tab === 'settings' ? 'Campaign Settings' : 'Dashboard Overview';
    }
    closeSidebar();
  }

  function closeSidebar() {
    document.getElementById('adminSidebar')?.classList.remove('open');
    document.getElementById('adminBackdrop')?.classList.remove('show');
  }

  async function initDashboardPage() {
    const appShell = document.getElementById('adminAppShell');
    if (!appShell) return;
    const gate = document.getElementById('authGateLoader');

    if (!window.EPZ.isSupabaseConfigured()) {
      window.location.replace('login.html');
      return;
    }

    const client = window.EPZ.getSupabaseClient();
    state.client = client;

    const auth = await verifyAdminAccess(client);
    if (!auth.authorized) {
      if (auth.reason === 'unauthorized') {
        await client.auth.signOut();
      }
      window.location.replace('login.html');
      return;
    }

    state.adminProfile = auth.profile;
    document.getElementById('adminNameDisplay').textContent = auth.profile.full_name || 'Admin';
    document.getElementById('adminEmailDisplay').textContent = auth.profile.email || '';

    if (gate) gate.classList.add('d-none');
    appShell.classList.remove('d-none');

    // React to session sign-out / expiry
    client.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        window.location.replace('login.html');
      }
    });

    // Event bindings
    document.getElementById('sidebarToggleBtn')?.addEventListener('click', () => {
      document.getElementById('adminSidebar')?.classList.toggle('open');
      document.getElementById('adminBackdrop')?.classList.toggle('show');
    });
    document.getElementById('adminBackdrop')?.addEventListener('click', closeSidebar);

    document.querySelectorAll('.sidebar-link[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => switchTab(btn.getAttribute('data-tab')));
    });

    document.getElementById('logoutBtn')?.addEventListener('click', async () => {
      await client.auth.signOut();
      window.location.replace('login.html');
    });

    document.getElementById('addContributorBtn')?.addEventListener('click', () => openEditModal(null));
    document.getElementById('importCsvBtn')?.addEventListener('click', openImportModal);
    document.getElementById('downloadCsvTemplateBtn')?.addEventListener('click', downloadCsvTemplate);
    document.getElementById('csvFileInput')?.addEventListener('change', handleCsvFileSelected);
    document.getElementById('startImportBtn')?.addEventListener('click', handleStartImport);
    document.getElementById('editForm')?.addEventListener('submit', handleSaveContributor);
    document.getElementById('editClearCoordsBtn')?.addEventListener('click', () => {
      document.getElementById('editLat').value = '';
      document.getElementById('editLng').value = '';
    });
    document.getElementById('confirmDeleteBtn')?.addEventListener('click', confirmDelete);
    document.getElementById('exportExcelBtn')?.addEventListener('click', exportToExcel);
    document.getElementById('settingsForm')?.addEventListener('submit', handleSaveSettings);
    document.getElementById('refreshDashboardBtn')?.addEventListener('click', () => {
      loadStats();
      loadContributors();
      loadSettings();
      window.EPZ.showToast('Dashboard refreshed.', 'info');
    });

    const searchInput = document.getElementById('searchInput');
    if (searchInput) {
      searchInput.addEventListener(
        'input',
        debounce(() => {
          state.search = searchInput.value.trim();
          state.page = 1;
          loadContributors();
        }, 300)
      );
    }

    document.getElementById('statusFilter')?.addEventListener('change', (e) => {
      state.statusFilter = e.target.value;
      state.page = 1;
      loadContributors();
    });

    document.getElementById('sortSelect')?.addEventListener('change', (e) => {
      state.sortBy = e.target.value;
      state.page = 1;
      loadContributors();
    });

    // Delegated row actions (desktop table & mobile card list)
    const handleActionClick = (e) => {
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const action = btn.getAttribute('data-action');
      const id = btn.getAttribute('data-id');
      const row = findRowById(id);
      if (!row) return;

      if (action === 'toggle-status') togglePaymentStatus(id);
      else if (action === 'view') openViewModal(row);
      else if (action === 'edit') openEditModal(row);
      else if (action === 'delete') openDeleteModal(row);
    };

    document.getElementById('contributorsTableBody')?.addEventListener('click', handleActionClick);
    document.getElementById('contributorsMobileList')?.addEventListener('click', handleActionClick);

    await Promise.all([loadStats(), loadContributors(), loadSettings()]);
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (document.getElementById('adminLoginForm')) {
      initLoginPage();
    } else if (document.getElementById('adminAppShell')) {
      initDashboardPage();
    }
  });
})();
