/* ==========================================================================
   Eethappazham Challenge — Public Homepage Logic (index.html)
   --------------------------------------------------------------------------
   SECURITY:
   - Reads aggregated campaign stats ONLY via get_public_stats() RPC.
   - Submits contributions ONLY via submit_contribution() RPC.
   - Never queries the private `contributors` table directly.
   ========================================================================== */

(function () {
  const RECEIPT_KEY = 'epz_last_receipt';
  const COOLDOWN_MS = 3500;

  let isSubmitting = false;
  let lastSubmitAt = 0;
  let campaignState = {
    is_open: true,
    target_boxes: 1000,
    total_boxes: 0,
    total_participants: 0,
    campaign_title_ml: '',
    campaign_title_en: '',
    org_name_ml: '',
    org_name_en: '',
  };

  function animateCounter(el, target) {
    if (!el) return;
    const end = Math.max(0, Math.floor(Number(target) || 0));
    const start = Math.max(0, Math.floor(Number(el.dataset.currentValue || 0)));
    el.dataset.currentValue = String(end);

    if (start === end) {
      el.textContent = window.EPZ.formatNumber(end);
      return;
    }

    const duration = 850;
    const startTime = performance.now();

    function frame(now) {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(start + (end - start) * eased);
      el.textContent = window.EPZ.formatNumber(current);
      if (progress < 1) {
        requestAnimationFrame(frame);
      } else {
        el.textContent = window.EPZ.formatNumber(end);
      }
    }
    requestAnimationFrame(frame);
  }

  function applyDynamicCampaignText() {
    const lang = window.EPZ_I18N ? window.EPZ_I18N.getLang() : 'ml';
    const title = lang === 'en' ? campaignState.campaign_title_en : campaignState.campaign_title_ml;
    const org = lang === 'en' ? campaignState.org_name_en : campaignState.org_name_ml;

    if (title) {
      document.querySelectorAll('[data-dynamic="campaign-title"]').forEach((el) => {
        el.textContent = title;
      });
    }
    if (org) {
      document.querySelectorAll('[data-dynamic="org-name"]').forEach((el) => {
        el.textContent = org;
      });
    }

    const statusBadge = document.getElementById('campaignStatusBadge');
    const statusText = document.getElementById('campaignStatusText');
    const closedBox = document.getElementById('campaignClosedBox');
    const formEl = document.getElementById('contributionForm');

    const t = window.EPZ_I18N ? window.EPZ_I18N.t : (k) => k;
    if (statusBadge && statusText) {
      statusBadge.classList.toggle('open', !!campaignState.is_open);
      statusBadge.classList.toggle('closed', !campaignState.is_open);
      statusText.textContent = campaignState.is_open ? t('status_open') : t('status_closed');
    }

    if (closedBox && formEl) {
      closedBox.classList.toggle('d-none', !!campaignState.is_open);
      formEl.querySelectorAll('input, button').forEach((ctrl) => {
        if (!ctrl.classList.contains('btn-allow-closed')) {
          ctrl.disabled = !campaignState.is_open;
        }
      });
    }
  }

  function renderStats(stats) {
    campaignState = { ...campaignState, ...stats };

    const totalBoxesEl = document.getElementById('statTotalBoxes');
    const totalParticipantsEl = document.getElementById('statTotalParticipants');
    const targetBoxesEl = document.getElementById('statTargetBoxes');
    const progressBar = document.getElementById('campaignProgressBar');
    const progressPct = document.getElementById('campaignProgressPct');
    const progressSection = document.getElementById('campaignProgressWrap');

    animateCounter(totalBoxesEl, stats.total_boxes);
    animateCounter(totalParticipantsEl, stats.total_participants);

    const target = Number(stats.target_boxes) || 0;
    if (progressSection) {
      if (target > 0) {
        progressSection.classList.remove('d-none');
        if (targetBoxesEl) targetBoxesEl.textContent = window.EPZ.formatNumber(target);
        const pct = Math.min(100, Math.round(((Number(stats.total_boxes) || 0) / target) * 100));
        if (progressBar) {
          progressBar.style.width = `${pct}%`;
          progressBar.setAttribute('aria-valuenow', String(pct));
        }
        if (progressPct) progressPct.textContent = `${pct}%`;
      } else {
        progressSection.classList.add('d-none');
      }
    }

    applyDynamicCampaignText();
  }

  async function loadPublicStats(showSpin = false) {
    const refreshBtn = document.getElementById('refreshStatsBtn');
    const refreshIcon = refreshBtn ? refreshBtn.querySelector('i') : null;
    const setupBanner = document.getElementById('supabaseSetupBanner');

    if (!window.EPZ.isSupabaseConfigured()) {
      if (setupBanner) setupBanner.classList.remove('d-none');
      renderStats({
        total_boxes: 0,
        total_participants: 0,
        target_boxes: 1000,
        is_open: true,
      });
      return;
    }

    if (setupBanner) setupBanner.classList.add('d-none');
    if (showSpin && refreshIcon) refreshIcon.classList.add('spin-icon');

    try {
      const client = window.EPZ.getSupabaseClient();
      const { data, error } = await client.rpc('get_public_stats');
      if (error) throw error;
      if (data) {
        renderStats(data);
      }
    } catch (err) {
      console.error('Failed to fetch public stats:', err);
    } finally {
      if (refreshIcon) {
        setTimeout(() => refreshIcon.classList.remove('spin-icon'), 350);
      }
    }
  }

  function showFormAlert(message, type = 'danger') {
    const box = document.getElementById('formAlertBox');
    if (!box) return;
    if (!message) {
      box.className = 'alert d-none';
      box.textContent = '';
      return;
    }
    const icon = type === 'success' ? 'bi-check-circle-fill' : 'bi-exclamation-triangle-fill';
    box.className = `alert alert-${type} d-flex align-items-start gap-2 rounded-3`;
    box.innerHTML = `<i class="bi ${icon} mt-1 flex-shrink-0"></i><div>${window.EPZ.escapeHtml(message)}</div>`;
  }

  function setFieldError(inputId, errorId, message) {
    const input = document.getElementById(inputId);
    const errEl = document.getElementById(errorId);
    if (input) input.classList.toggle('is-invalid', !!message);
    if (errEl) errEl.textContent = message || '';
  }

  function clearFieldErrors() {
    setFieldError('contributorName', 'nameError', '');
    setFieldError('contributorPhone', 'phoneError', '');
    setFieldError('contributorBoxes', 'boxesError', '');
  }

  function initQuickBoxChips() {
    const chips = document.querySelectorAll('.box-chip');
    const input = document.getElementById('contributorBoxes');
    if (!chips.length || !input) return;

    function syncActive() {
      const val = String(input.value || '').trim();
      chips.forEach((chip) => {
        chip.classList.toggle('active', chip.getAttribute('data-boxes') === val);
      });
    }

    chips.forEach((chip) => {
      chip.addEventListener('click', () => {
        if (input.disabled) return;
        input.value = chip.getAttribute('data-boxes');
        syncActive();
        setFieldError('contributorBoxes', 'boxesError', '');
      });
    });

    input.addEventListener('input', syncActive);
    syncActive();
  }

  async function handleFormSubmit(e) {
    e.preventDefault();
    const t = window.EPZ_I18N.t;

    if (isSubmitting) return;
    if (Date.now() - lastSubmitAt < COOLDOWN_MS) return;

    clearFieldErrors();
    showFormAlert('');

    if (!window.EPZ.isSupabaseConfigured()) {
      showFormAlert(t('err_not_configured'), 'warning');
      return;
    }

    if (!campaignState.is_open) {
      showFormAlert(t('err_campaign_closed'), 'warning');
      return;
    }

    const nameInput = document.getElementById('contributorName');
    const phoneInput = document.getElementById('contributorPhone');
    const boxesInput = document.getElementById('contributorBoxes');
    const submitBtn = document.getElementById('submitContributionBtn');

    const name = nameInput.value.trim().replace(/\s+/g, ' ');
    const phone = phoneInput.value.trim();
    const boxesRaw = boxesInput.value.trim();
    const boxes = Number(boxesRaw);

    let hasError = false;
    if (name.length < 2 || name.length > 120) {
      setFieldError('contributorName', 'nameError', t('err_name_required'));
      hasError = true;
    }
    if (!window.EPZ.validatePhone(phone)) {
      setFieldError('contributorPhone', 'phoneError', t('err_phone_invalid'));
      hasError = true;
    }
    if (!boxesRaw || !Number.isInteger(boxes) || boxes < 1 || boxes > 10000) {
      setFieldError('contributorBoxes', 'boxesError', t('err_boxes_invalid'));
      hasError = true;
    }

    if (hasError) return;

    isSubmitting = true;
    lastSubmitAt = Date.now();
    const originalBtnHtml = submitBtn.innerHTML;
    submitBtn.disabled = true;
    submitBtn.innerHTML = `<span class="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true"></span>${window.EPZ.escapeHtml(t('btn_submitting'))}`;

    try {
      const client = window.EPZ.getSupabaseClient();
      const { data, error } = await client.rpc('submit_contribution', {
        p_name: name,
        p_phone: phone,
        p_boxes: boxes,
      });

      if (error) throw error;
      if (!data || !data.participation_id) {
        throw new Error(t('err_network'));
      }

      // Store ONLY non-sensitive participation card receipt (never phone or payment status!)
      const receipt = {
        participation_id: data.participation_id,
        name: data.name,
        boxes: data.boxes,
        created_at: data.created_at,
        org_name_ml: campaignState.org_name_ml,
        org_name_en: campaignState.org_name_en,
        campaign_title_ml: campaignState.campaign_title_ml,
        campaign_title_en: campaignState.campaign_title_en,
      };
      sessionStorage.setItem(RECEIPT_KEY, JSON.stringify(receipt));

      showFormAlert(t('msg_success_redirect'), 'success');
      window.EPZ.showToast(t('msg_success_redirect'), 'success');

      setTimeout(() => {
        window.location.href = 'success.html';
      }, 650);
    } catch (err) {
      console.error('Submission error:', err);
      const friendly = window.EPZ.parseSupabaseError(err);
      showFormAlert(friendly, 'danger');
      window.EPZ.showToast(friendly, 'danger');
      submitBtn.disabled = false;
      submitBtn.innerHTML = originalBtnHtml;
      isSubmitting = false;
    }
  }

  function initScrollEffects() {
    const navbar = document.querySelector('.site-navbar');
    window.addEventListener('scroll', () => {
      if (navbar) navbar.classList.toggle('scrolled', window.scrollY > 36);
    }, { passive: true });

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('visible');
            observer.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.12 }
    );

    document.querySelectorAll('.fade-up').forEach((el) => observer.observe(el));
  }

  document.addEventListener('DOMContentLoaded', () => {
    initScrollEffects();
    initQuickBoxChips();
    loadPublicStats(false);

    const form = document.getElementById('contributionForm');
    if (form) form.addEventListener('submit', handleFormSubmit);

    const refreshBtn = document.getElementById('refreshStatsBtn');
    if (refreshBtn) refreshBtn.addEventListener('click', () => loadPublicStats(true));

    document.addEventListener('epz:langchange', () => {
      applyDynamicCampaignText();
      clearFieldErrors();
    });

    // Subtle live counter refresh every 45s while tab is visible
    setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadPublicStats(false);
      }
    }, 45000);

    // Clear inline validation errors on input
    ['contributorName', 'contributorPhone', 'contributorBoxes'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('input', () => el.classList.remove('is-invalid'));
      }
    });
  });
})();
