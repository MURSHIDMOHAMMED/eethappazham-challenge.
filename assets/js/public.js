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
      formEl.querySelectorAll('input, textarea, button').forEach((ctrl) => {
        if (!ctrl.classList.contains('btn-allow-closed')) {
          ctrl.disabled = !campaignState.is_open;
        }
      });
    }

    const mapWrap = document.getElementById('mapPickerWrap');
    const toggleBtnText = document.getElementById('toggleMapBtnText');
    if (mapWrap && toggleBtnText) {
      const isVisible = !mapWrap.classList.contains('d-none');
      toggleBtnText.textContent = isVisible ? t('btn_hide_map') : t('btn_pick_on_map');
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
    setFieldError('collectorPhone', 'collectorPhoneError', '');
    setFieldError('contributorBoxes', 'boxesError', '');
    setFieldError('contributorAddress', 'addressError', '');
  }

  // --------------------------------------------------------------------------
  // Free OpenStreetMap (Leaflet + Nominatim) Location Picker
  // --------------------------------------------------------------------------
  const DEFAULT_MAP_CENTER = [11.0908, 75.9675]; // Oorakam, Malappuram, Kerala
  const DEFAULT_MAP_ZOOM = 12;
  let deliveryMap = null;
  let deliveryMarker = null;
  let searchDebounceTimer = null;

  function setMapStatus(message) {
    const el = document.getElementById('mapStatusText');
    if (el) el.textContent = message;
  }

  function updateCoordsUI(lat, lng) {
    const latInput = document.getElementById('deliveryLat');
    const lngInput = document.getElementById('deliveryLng');
    const badge = document.getElementById('selectedCoordsBadge');
    const badgeText = document.getElementById('selectedCoordsText');
    const clearBtn = document.getElementById('clearLocationBtn');
    const addrInput = document.getElementById('contributorAddress');
    const t = window.EPZ_I18N ? window.EPZ_I18N.t : (k) => k;

    const hasCoords =
      lat !== null &&
      lat !== undefined &&
      lng !== null &&
      lng !== undefined &&
      Number.isFinite(Number(lat)) &&
      Number.isFinite(Number(lng));

    if (latInput) latInput.value = hasCoords ? Number(lat).toFixed(6) : '';
    if (lngInput) lngInput.value = hasCoords ? Number(lng).toFixed(6) : '';

    if (badge && badgeText) {
      if (hasCoords) {
        badgeText.textContent = `${t('map_selected_prefix')}: ${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`;
        badge.classList.remove('d-none');
      } else {
        badge.classList.add('d-none');
      }
    }

    if (clearBtn) {
      const hasAddress = addrInput && addrInput.value.trim().length > 0;
      clearBtn.classList.toggle('d-none', !hasCoords && !hasAddress);
    }
  }

  function ensureMapInitialized() {
    const mapEl = document.getElementById('deliveryMap');
    if (!mapEl) return false;
    if (typeof window.L === 'undefined') {
      setMapStatus('Map library failed to load. You can still type your address above.');
      return false;
    }

    if (!deliveryMap) {
      deliveryMap = window.L.map(mapEl, {
        center: DEFAULT_MAP_CENTER,
        zoom: DEFAULT_MAP_ZOOM,
        scrollWheelZoom: false,
      });

      window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; OpenStreetMap contributors',
      }).addTo(deliveryMap);

      deliveryMap.on('click', (ev) => {
        if (!campaignState.is_open) return;
        placeMarker(ev.latlng.lat, ev.latlng.lng, true, null);
      });
    }

    setTimeout(() => {
      if (deliveryMap) deliveryMap.invalidateSize();
    }, 120);
    return true;
  }

  async function reverseGeocode(lat, lng) {
    const addrInput = document.getElementById('contributorAddress');
    const t = window.EPZ_I18N.t;
    setMapStatus(t('map_searching'));
    try {
      const url =
        `https://nominatim.openstreetmap.org/reverse?format=jsonv2` +
        `&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}` +
        `&zoom=18&addressdetails=1&accept-language=en,ml`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error('Reverse geocode failed');
      const data = await res.json();
      if (data && data.display_name && addrInput) {
        addrInput.value = String(data.display_name).slice(0, 400);
        addrInput.classList.remove('is-invalid');
        updateCoordsUI(lat, lng);
      }
      setMapStatus(t('hint_map_pick'));
    } catch (err) {
      console.warn('Nominatim reverse error:', err);
      setMapStatus(t('hint_map_pick'));
    }
  }

  function placeMarker(lat, lng, shouldReverse = true, knownAddress = null, zoomLevel = 16) {
    if (!ensureMapInitialized()) return;

    const latNum = Number(lat);
    const lngNum = Number(lng);
    if (!Number.isFinite(latNum) || !Number.isFinite(lngNum)) return;

    if (!deliveryMarker) {
      deliveryMarker = window.L.marker([latNum, lngNum], { draggable: true }).addTo(deliveryMap);
      deliveryMarker.on('dragend', () => {
        const pos = deliveryMarker.getLatLng();
        updateCoordsUI(pos.lat, pos.lng);
        reverseGeocode(pos.lat, pos.lng);
      });
    } else {
      deliveryMarker.setLatLng([latNum, lngNum]);
    }

    deliveryMap.setView([latNum, lngNum], Math.max(deliveryMap.getZoom(), zoomLevel));
    updateCoordsUI(latNum, lngNum);

    if (knownAddress) {
      const addrInput = document.getElementById('contributorAddress');
      if (addrInput) {
        addrInput.value = String(knownAddress).slice(0, 400);
        addrInput.classList.remove('is-invalid');
      }
      updateCoordsUI(latNum, lngNum);
    } else if (shouldReverse) {
      reverseGeocode(latNum, lngNum);
    }
  }

  function toggleMapPicker(forceShow = null) {
    const wrap = document.getElementById('mapPickerWrap');
    const textEl = document.getElementById('toggleMapBtnText');
    if (!wrap) return;
    const shouldShow = forceShow !== null ? forceShow : wrap.classList.contains('d-none');
    wrap.classList.toggle('d-none', !shouldShow);
    if (textEl && window.EPZ_I18N) {
      textEl.textContent = shouldShow
        ? window.EPZ_I18N.t('btn_hide_map')
        : window.EPZ_I18N.t('btn_pick_on_map');
    }
    if (shouldShow) {
      ensureMapInitialized();
    }
  }

  function hideSearchResults() {
    const list = document.getElementById('mapSearchResults');
    if (list) {
      list.classList.add('d-none');
      list.innerHTML = '';
    }
  }

  async function searchPlacesNominatim() {
    const input = document.getElementById('mapSearchInput');
    const list = document.getElementById('mapSearchResults');
    const t = window.EPZ_I18N.t;
    if (!input || !list) return;

    const query = input.value.trim();
    if (query.length < 2) {
      hideSearchResults();
      return;
    }

    list.classList.remove('d-none');
    list.innerHTML = `<div class="p-2 small text-muted text-center">${window.EPZ.escapeHtml(t('map_searching'))}</div>`;

    try {
      const url =
        `https://nominatim.openstreetmap.org/search?format=jsonv2` +
        `&q=${encodeURIComponent(query)}&limit=5&addressdetails=1&accept-language=en,ml`;
      const res = await fetch(url, { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error('Search failed');
      const results = await res.json();

      if (!Array.isArray(results) || results.length === 0) {
        list.innerHTML = `<div class="p-2 small text-muted text-center">${window.EPZ.escapeHtml(t('map_no_results'))}</div>`;
        return;
      }

      list.innerHTML = results
        .map(
          (r) => `
          <button type="button" class="map-search-item" data-lat="${window.EPZ.escapeHtml(r.lat)}" data-lng="${window.EPZ.escapeHtml(r.lon)}" data-label="${window.EPZ.escapeHtml(r.display_name)}">
            <i class="bi bi-geo-alt-fill text-success mt-1 flex-shrink-0"></i>
            <span>${window.EPZ.escapeHtml(r.display_name)}</span>
          </button>`
        )
        .join('');

      list.querySelectorAll('.map-search-item').forEach((btn) => {
        btn.addEventListener('click', () => {
          const lat = Number(btn.getAttribute('data-lat'));
          const lng = Number(btn.getAttribute('data-lng'));
          const label = btn.getAttribute('data-label') || '';
          placeMarker(lat, lng, false, label, 16);
          input.value = '';
          hideSearchResults();
          setMapStatus(t('hint_map_pick'));
        });
      });
    } catch (err) {
      console.warn('Nominatim search error:', err);
      list.innerHTML = `<div class="p-2 small text-danger text-center">${window.EPZ.escapeHtml(t('map_search_error'))}</div>`;
    }
  }

  function handleUseMyLocation() {
    const t = window.EPZ_I18N.t;
    if (!navigator.geolocation) {
      window.EPZ.showToast(t('map_geo_unsupported'), 'warning');
      return;
    }

    const btn = document.getElementById('useMyLocationBtn');
    const orig = btn ? btn.innerHTML : '';
    if (btn) {
      btn.disabled = true;
      btn.innerHTML = `<span class="spinner-border spinner-border-sm me-1"></span>${window.EPZ.escapeHtml(t('map_locating'))}`;
    }

    toggleMapPicker(true);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        placeMarker(pos.coords.latitude, pos.coords.longitude, true, null, 17);
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = orig;
        }
      },
      (err) => {
        console.warn('Geolocation error:', err);
        window.EPZ.showToast(t('map_geo_error'), 'warning');
        setMapStatus(t('map_geo_error'));
        if (btn) {
          btn.disabled = false;
          btn.innerHTML = orig;
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 60000 }
    );
  }

  function clearDeliveryLocation() {
    const addrInput = document.getElementById('contributorAddress');
    if (addrInput) addrInput.value = '';
    if (deliveryMarker && deliveryMap) {
      deliveryMap.removeLayer(deliveryMarker);
      deliveryMarker = null;
    }
    hideSearchResults();
    updateCoordsUI(null, null);
    setFieldError('contributorAddress', 'addressError', '');
  }

  function initMapPicker() {
    const toggleBtn = document.getElementById('toggleMapBtn');
    const locBtn = document.getElementById('useMyLocationBtn');
    const clearBtn = document.getElementById('clearLocationBtn');
    const searchInput = document.getElementById('mapSearchInput');
    const searchBtn = document.getElementById('mapSearchBtn');
    const addrInput = document.getElementById('contributorAddress');

    toggleBtn?.addEventListener('click', () => toggleMapPicker());
    locBtn?.addEventListener('click', handleUseMyLocation);
    clearBtn?.addEventListener('click', clearDeliveryLocation);
    searchBtn?.addEventListener('click', searchPlacesNominatim);

    searchInput?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        clearTimeout(searchDebounceTimer);
        searchPlacesNominatim();
      }
    });

    searchInput?.addEventListener('input', () => {
      clearTimeout(searchDebounceTimer);
      const q = searchInput.value.trim();
      if (q.length < 3) {
        hideSearchResults();
        return;
      }
      searchDebounceTimer = setTimeout(searchPlacesNominatim, 550);
    });

    addrInput?.addEventListener('input', () => {
      addrInput.classList.remove('is-invalid');
      const lat = document.getElementById('deliveryLat')?.value;
      const lng = document.getElementById('deliveryLng')?.value;
      updateCoordsUI(lat ? Number(lat) : null, lng ? Number(lng) : null);
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.map-search-wrap')) {
        hideSearchResults();
      }
    });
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
    const collectorPhoneInput = document.getElementById('collectorPhone');
    const boxesInput = document.getElementById('contributorBoxes');
    const addressInput = document.getElementById('contributorAddress');
    const latInput = document.getElementById('deliveryLat');
    const lngInput = document.getElementById('deliveryLng');
    const submitBtn = document.getElementById('submitContributionBtn');

    const name = nameInput.value.trim().replace(/\s+/g, ' ');
    const phone = phoneInput.value.trim();
    const collectorPhone = collectorPhoneInput ? collectorPhoneInput.value.trim() : '';
    const boxesRaw = boxesInput.value.trim();
    const boxes = Number(boxesRaw);
    const deliveryAddress = addressInput ? addressInput.value.trim().replace(/\s+/g, ' ') : '';
    const latRaw = latInput ? latInput.value.trim() : '';
    const lngRaw = lngInput ? lngInput.value.trim() : '';
    const deliveryLat = latRaw !== '' && lngRaw !== '' ? Number(latRaw) : null;
    const deliveryLng = latRaw !== '' && lngRaw !== '' ? Number(lngRaw) : null;

    let hasError = false;
    if (name.length < 2 || name.length > 120) {
      setFieldError('contributorName', 'nameError', t('err_name_required'));
      hasError = true;
    }
    if (!window.EPZ.validatePhone(phone)) {
      setFieldError('contributorPhone', 'phoneError', t('err_phone_invalid'));
      hasError = true;
    }
    if (collectorPhone && !window.EPZ.validatePhone(collectorPhone)) {
      setFieldError('collectorPhone', 'collectorPhoneError', t('err_collector_phone_invalid'));
      hasError = true;
    }
    if (!boxesRaw || !Number.isInteger(boxes) || boxes < 1 || boxes > 10000) {
      setFieldError('contributorBoxes', 'boxesError', t('err_boxes_invalid'));
      hasError = true;
    }
    if (deliveryAddress.length > 400) {
      setFieldError('contributorAddress', 'addressError', t('err_address_length'));
      hasError = true;
    }
    if (
      deliveryLat !== null &&
      (!Number.isFinite(deliveryLat) ||
        !Number.isFinite(deliveryLng) ||
        deliveryLat < -90 ||
        deliveryLat > 90 ||
        deliveryLng < -180 ||
        deliveryLng > 180)
    ) {
      setFieldError('contributorAddress', 'addressError', t('err_location_invalid'));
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
        p_delivery_address: deliveryAddress,
        p_delivery_lat: deliveryLat,
        p_delivery_lng: deliveryLng,
        p_collector_phone: collectorPhone,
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
    initMapPicker();
    loadPublicStats(false);

    const form = document.getElementById('contributionForm');
    if (form) form.addEventListener('submit', handleFormSubmit);

    const refreshBtn = document.getElementById('refreshStatsBtn');
    if (refreshBtn) refreshBtn.addEventListener('click', () => loadPublicStats(true));

    document.addEventListener('epz:langchange', () => {
      applyDynamicCampaignText();
      clearFieldErrors();
      const lat = document.getElementById('deliveryLat')?.value;
      const lng = document.getElementById('deliveryLng')?.value;
      updateCoordsUI(lat ? Number(lat) : null, lng ? Number(lng) : null);
    });

    // Subtle live counter refresh every 45s while tab is visible
    setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadPublicStats(false);
      }
    }, 45000);

    // Clear inline validation errors on input
    ['contributorName', 'contributorPhone', 'collectorPhone', 'contributorBoxes'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.addEventListener('input', () => el.classList.remove('is-invalid'));
      }
    });
  });
})();
