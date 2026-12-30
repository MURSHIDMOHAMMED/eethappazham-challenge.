/* ==========================================================================
   Eethappazham Challenge — Participation Card Generator (success.html)
   Uses html2canvas for high-resolution PNG export & WhatsApp sharing.
   NOTE: Payment status and phone number are NEVER displayed on the card.
   ========================================================================== */

(function () {
  const RECEIPT_KEY = 'epz_last_receipt';
  let currentReceipt = null;
  let cachedBlob = null;

  function loadReceipt() {
    try {
      const raw = sessionStorage.getItem(RECEIPT_KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw);
      if (!parsed || !parsed.participation_id || !parsed.name) return null;
      return parsed;
    } catch {
      return null;
    }
  }

  function scaleCardToFrame() {
    const frame = document.getElementById('cardFrame');
    const card = document.getElementById('participationCard');
    if (!frame || !card) return;
    const available = frame.clientWidth;
    if (available <= 0) return;
    const scale = Math.min(1, available / 560);
    card.style.transform = `scale(${scale})`;
    frame.style.height = `${Math.round(560 * scale)}px`;
  }

  function renderCard(receipt) {
    const cardSection = document.getElementById('cardContentSection');
    const emptySection = document.getElementById('noReceiptSection');

    if (!receipt) {
      if (cardSection) cardSection.classList.add('d-none');
      if (emptySection) emptySection.classList.remove('d-none');
      return;
    }

    currentReceipt = receipt;
    if (cardSection) cardSection.classList.remove('d-none');
    if (emptySection) emptySection.classList.add('d-none');

    const lang = window.EPZ_I18N ? window.EPZ_I18N.getLang() : 'ml';
    const boxWord =
      Number(receipt.boxes) === 1
        ? (lang === 'en' ? 'Box' : 'ബോക്സ്')
        : (lang === 'en' ? 'Boxes' : 'ബോക്സുകൾ');

    const elOrg = document.getElementById('pcOrgName');
    const elTitle = document.getElementById('pcTitleMl');
    const elName = document.getElementById('pcContributorName');
    const elBoxes = document.getElementById('pcBoxesCount');
    const elBoxLabel = document.getElementById('pcBoxesLabel');
    const elId = document.getElementById('pcParticipationId');
    const elDate = document.getElementById('pcDate');
    const elSummaryId = document.getElementById('summaryParticipationId');

    if (elOrg) {
      elOrg.textContent = receipt.org_name_ml || 'ഊരകം പഞ്ചായത്ത് ജിദ്ദ കെഎംസിസി & പാലിയേറ്റീവ് കെയർ';
    }
    if (elTitle) {
      elTitle.textContent = receipt.campaign_title_ml || 'ഈത്തപ്പഴം ചലഞ്ച്';
    }
    if (elName) elName.textContent = receipt.name;
    if (elBoxes) elBoxes.textContent = String(receipt.boxes);
    if (elBoxLabel) elBoxLabel.textContent = boxWord;
    if (elId) elId.textContent = receipt.participation_id;
    if (elSummaryId) elSummaryId.textContent = receipt.participation_id;
    if (elDate) elDate.textContent = window.EPZ.formatDate(receipt.created_at);

    scaleCardToFrame();
  }

  async function waitForCardAssets() {
    if (document.fonts && document.fonts.ready) {
      await document.fonts.ready;
    }
    const imgs = document.querySelectorAll('#participationCard img');
    await Promise.all(
      Array.from(imgs).map((img) => {
        if (img.complete && img.naturalWidth > 0) return Promise.resolve();
        return new Promise((resolve) => {
          img.addEventListener('load', resolve, { once: true });
          img.addEventListener('error', resolve, { once: true });
        });
      })
    );
  }

  async function generateCardBlob() {
    const card = document.getElementById('participationCard');
    if (!card || typeof window.html2canvas !== 'function') {
      throw new Error('html2canvas library failed to load.');
    }

    await waitForCardAssets();

    // Render off-screen clone at native 560x560 with zero CSS transform so
    // mobile scaling never clips or distorts the exported PNG!
    const clone = card.cloneNode(true);
    clone.style.transform = 'none';
    clone.style.position = 'fixed';
    clone.style.left = '-9999px';
    clone.style.top = '0';
    clone.style.width = '560px';
    clone.style.height = '560px';
    clone.style.zIndex = '-1';
    document.body.appendChild(clone);

    try {
      const canvas = await window.html2canvas(clone, {
        scale: 3, // 1680 x 1680 sharp PNG
        useCORS: true,
        allowTaint: false,
        backgroundColor: '#fdfaf3',
        logging: false,
        width: 560,
        height: 560,
      });

      const blob = await new Promise((resolve, reject) => {
        canvas.toBlob((b) => {
          if (b) resolve(b);
          else reject(new Error('Could not export image blob.'));
        }, 'image/png', 1.0);
      });
      cachedBlob = blob;
      return blob;
    } finally {
      clone.remove();
    }
  }

  async function handleDownload() {
    if (!currentReceipt) return;
    const btn = document.getElementById('downloadCardBtn');
    const t = window.EPZ_I18N.t;
    const orig = btn.innerHTML;

    btn.disabled = true;
    btn.innerHTML = `<span class="spinner-border spinner-border-sm me-2" role="status"></span>${window.EPZ.escapeHtml(t('btn_downloading'))}`;

    try {
      const blob = await generateCardBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const safeId = String(currentReceipt.participation_id).replace(/[^a-zA-Z0-9_-]/g, '');
      a.download = `Eethappazham-Challenge-${safeId}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      window.EPZ.showToast('Participation card downloaded!', 'success');
    } catch (err) {
      console.error('Download failed:', err);
      window.EPZ.showToast('Could not generate image. Please try again.', 'danger');
    } finally {
      btn.disabled = false;
      btn.innerHTML = orig;
    }
  }

  async function handleWhatsAppShare() {
    if (!currentReceipt) return;
    const t = window.EPZ_I18N.t;
    const shareUrl = new URL('index.html', window.location.href).href;
    const message = t('wa_share_text', {
      boxes: currentReceipt.boxes,
      id: currentReceipt.participation_id,
      url: shareUrl,
    });

    // Try sharing actual PNG via Web Share API on mobile devices
    if (navigator.canShare && typeof File === 'function') {
      try {
        const blob = cachedBlob || (await generateCardBlob());
        const file = new File([blob], `Eethappazham-${currentReceipt.participation_id}.png`, {
          type: 'image/png',
        });
        if (navigator.canShare({ files: [file] })) {
          await navigator.share({
            files: [file],
            title: 'ഈത്തപ്പഴം ചലഞ്ച്',
            text: message,
          });
          return;
        }
      } catch (err) {
        if (err && err.name === 'AbortError') return;
        // Fall through to WhatsApp URL share
      }
    }

    const waUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  }

  document.addEventListener('DOMContentLoaded', () => {
    const receipt = loadReceipt();
    renderCard(receipt);

    const downloadBtn = document.getElementById('downloadCardBtn');
    const waBtn = document.getElementById('whatsappShareBtn');
    if (downloadBtn) downloadBtn.addEventListener('click', handleDownload);
    if (waBtn) waBtn.addEventListener('click', handleWhatsAppShare);

    window.addEventListener('resize', scaleCardToFrame);
    document.addEventListener('epz:langchange', () => {
      cachedBlob = null;
      if (currentReceipt) renderCard(currentReceipt);
    });
  });
})();
