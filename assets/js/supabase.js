/* ==========================================================================
   Eethappazham Challenge — Supabase Client & Shared Helpers
   --------------------------------------------------------------------------
   SECURITY WARNING:
   ONLY use your Supabase Project URL and ANON / PUBLISHABLE key below.
   NEVER put the Supabase service_role key in any frontend file!
   ========================================================================== */

(function () {
  const EPZ_CONFIG = {
    SUPABASE_URL: 'https://bpwarcqdvmxbowzwpmle.supabase.co',
    SUPABASE_ANON_KEY: 'sb_publishable_awDB7dQy9N015K8qha3rJA_9lLhGopM',
  };

  // Allow optional runtime override via window.EPZ_ENV (useful for build injection)
  const runtimeUrl = (window.EPZ_ENV && window.EPZ_ENV.SUPABASE_URL) || EPZ_CONFIG.SUPABASE_URL;
  const runtimeKey = (window.EPZ_ENV && window.EPZ_ENV.SUPABASE_ANON_KEY) || EPZ_CONFIG.SUPABASE_ANON_KEY;

  function isSupabaseConfigured() {
    return (
      typeof runtimeUrl === 'string' &&
      runtimeUrl.startsWith('https://') &&
      !runtimeUrl.includes('YOUR_PROJECT_ID') &&
      typeof runtimeKey === 'string' &&
      runtimeKey.length > 20 &&
      !runtimeKey.includes('YOUR_SUPABASE_ANON')
    );
  }

  let _client = null;

  function getSupabaseClient() {
    if (!isSupabaseConfigured()) return null;
    if (_client) return _client;

    if (!window.supabase || typeof window.supabase.createClient !== 'function') {
      console.error('Supabase JS SDK is not loaded.');
      return null;
    }

    _client = window.supabase.createClient(runtimeUrl, runtimeKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: false,
      },
    });
    return _client;
  }

  function escapeHtml(value) {
    const str = value === null || value === undefined ? '' : String(value);
    return str
      .replaceAll('&', '&amp;')
      .replaceAll('<', '&lt;')
      .replaceAll('>', '&gt;')
      .replaceAll('"', '&quot;')
      .replaceAll("'", '&#39;');
  }

  function formatNumber(num) {
    const n = Number(num) || 0;
    return n.toLocaleString('en-IN');
  }

  function formatDate(isoString, withTime = false) {
    if (!isoString) return '—';
    const d = new Date(isoString);
    if (Number.isNaN(d.getTime())) return '—';
    const opts = {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    };
    if (withTime) {
      opts.hour = '2-digit';
      opts.minute = '2-digit';
    }
    return d.toLocaleString('en-IN', opts);
  }

  function normalizePhoneClient(phone) {
    let digits = String(phone || '').replace(/\D/g, '');
    if (digits.startsWith('00')) digits = digits.slice(2);
    if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2);
    if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1);
    return digits;
  }

  function validatePhone(phone) {
    const trimmed = String(phone || '').trim();
    if (!/^[+\d\s\-()]+$/.test(trimmed)) return false;
    const digits = normalizePhoneClient(trimmed);
    return digits.length >= 8 && digits.length <= 15;
  }

  function parseSupabaseError(err) {
    const msg = String((err && (err.message || err.details || err.hint)) || '');
    const code = String((err && err.code) || '');
    const t = window.EPZ_I18N ? window.EPZ_I18N.t : (k) => k;

    if (msg.includes('DUPLICATE_PHONE') || code === '23505') {
      return t('err_duplicate_phone');
    }
    if (msg.includes('CAMPAIGN_CLOSED')) {
      return t('err_campaign_closed');
    }
    if (msg.includes('INVALID_PHONE')) {
      return t('err_phone_invalid');
    }
    if (msg.includes('INVALID_NAME')) {
      return t('err_name_required');
    }
    if (msg.includes('INVALID_BOXES')) {
      return t('err_boxes_invalid');
    }
    if (msg.includes('INVALID_ADDRESS')) {
      return t('err_address_length');
    }
    if (msg.includes('INVALID_LOCATION')) {
      return t('err_location_invalid');
    }
    if (msg.includes('INVALID_COLLECTOR_PHONE')) {
      return t('err_collector_phone_invalid');
    }
    return msg || t('err_network');
  }

  function showToast(message, type = 'success') {
    let container = document.getElementById('epzToastContainer');
    if (!container) {
      container = document.createElement('div');
      container.id = 'epzToastContainer';
      container.className = 'toast-container position-fixed top-0 end-0 p-3 toast-container-custom';
      document.body.appendChild(container);
    }

    const palette = {
      success: { bg: 'bg-success text-white', icon: 'bi-check-circle-fill' },
      danger: { bg: 'bg-danger text-white', icon: 'bi-exclamation-triangle-fill' },
      warning: { bg: 'bg-warning text-dark', icon: 'bi-exclamation-circle-fill' },
      info: { bg: 'bg-dark text-white', icon: 'bi-info-circle-fill' },
    };
    const style = palette[type] || palette.info;

    const toastEl = document.createElement('div');
    toastEl.className = `toast align-items-center ${style.bg} border-0 toast-emerald`;
    toastEl.setAttribute('role', 'alert');
    toastEl.setAttribute('aria-live', 'assertive');
    toastEl.setAttribute('aria-atomic', 'true');
    toastEl.innerHTML = `
      <div class="d-flex">
        <div class="toast-body d-flex align-items-center gap-2 fw-semibold">
          <i class="bi ${style.icon} fs-5"></i>
          <span>${escapeHtml(message)}</span>
        </div>
        <button type="button" class="btn-close ${type === 'warning' ? '' : 'btn-close-white'} me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
      </div>
    `;
    container.appendChild(toastEl);

    if (window.bootstrap && window.bootstrap.Toast) {
      const bsToast = new window.bootstrap.Toast(toastEl, { delay: 4200 });
      toastEl.addEventListener('hidden.bs.toast', () => toastEl.remove());
      bsToast.show();
    } else {
      toastEl.classList.add('show');
      setTimeout(() => toastEl.remove(), 4200);
    }
  }

  window.EPZ = {
    config: EPZ_CONFIG,
    isSupabaseConfigured,
    getSupabaseClient,
    escapeHtml,
    formatNumber,
    formatDate,
    normalizePhoneClient,
    validatePhone,
    parseSupabaseError,
    showToast,
  };
})();
