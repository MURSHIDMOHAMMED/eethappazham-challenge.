/* ==========================================================================
   Eethappazham Challenge — Malayalam & English Translations
   ========================================================================== */

(function () {
  const DEFAULT_LANG = 'ml';
  const STORAGE_KEY = 'epz_lang';

  const DICT = {
    ml: {
      // Brand & Nav
      campaign_title: 'ഈത്തപ്പഴം ചലഞ്ച്',
      org_name: 'ഊരകം പഞ്ചായത്ത് ജിദ്ദ കെഎംസിസി & പാലിയേറ്റീവ് കെയർ',
      nav_overview: 'അവലോകനം',
      nav_about: 'ലക്ഷ്യം',
      nav_participate: 'പങ്കാളിയാകാം',
      nav_admin: 'അഡ്മിൻ',

      // Hero
      hero_bismillah: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
      hero_pill: 'കാരുണ്യത്തിന്റെ മധുര പങ്കാളിത്തം',
      hero_title_1: 'ഈത്തപ്പഴം',
      hero_title_2: 'ചലഞ്ച്',
      hero_subtitle:
        'ഊരകം പഞ്ചായത്ത് ജിദ്ദ കെഎംസിസി & പാലിയേറ്റീവ് കെയറിന്റെ കാരുണ്യ പ്രവർത്തനങ്ങൾക്ക് കൈത്താങ്ങായി ഈത്തപ്പഴ ബോക്സുകൾ സമർപ്പിച്ച് ഈ സദുദ്യമത്തിൽ പങ്കാളിയാകൂ.',
      hero_cta_join: 'ചലഞ്ചിൽ പങ്കാളിയാകൂ',
      hero_cta_learn: 'കൂടുതൽ അറിയാൻ',
      status_open: 'ചലഞ്ച് സജീവമാണ്',
      status_closed: 'ചലഞ്ച് താൽക്കാലികമായി നിർത്തിവച്ചു',

      // Stats
      stat_total_boxes: 'ആകെ ലഭിച്ച ബോക്സുകൾ',
      stat_participants: 'ആകെ പങ്കാളികൾ',
      stat_target: 'ലക്ഷ്യം',
      stat_boxes_unit: 'ബോക്സുകൾ',
      stat_box_unit_single: 'ബോക്സ്',
      stat_progress_label: 'ലക്ഷ്യത്തിലേക്കുള്ള പുരോഗതി',
      stat_live_label: 'തത്സമയ കണക്ക്',
      stat_refresh: 'പുതുക്കുക',

      // About Section
      about_eyebrow: 'കാരുണ്യ ദൗത്യം',
      about_heading: 'നന്മയുടെ ഒരു ബോക്സ്, ഒരു കുടുംബത്തിന്റെ സന്തോഷം',
      about_desc:
        'വേദനയനുഭവിക്കുന്നവർക്കും അർഹരായ കുടുംബങ്ങൾക്കും സാന്ത്വനമേകാൻ ഊരകം പഞ്ചായത്ത് ജിദ്ദ കെഎംസിസി & പാലിയേറ്റീവ് കെയർ സംഘടിപ്പിക്കുന്ന ഈത്തപ്പഴം ചലഞ്ചിലേക്ക് ഏവർക്കും സ്വാഗതം.',
      step1_title: 'വിവരങ്ങൾ നൽകുക',
      step1_desc: 'നിങ്ങളുടെ പേരും മൊബൈൽ നമ്പറും സമർപ്പിക്കുന്ന ബോക്സുകളുടെ എണ്ണവും രേഖപ്പെടുത്തുക.',
      step2_title: 'യുണീക് ഐഡി നേടുക',
      step2_desc: 'രജിസ്ട്രേഷൻ പൂർത്തിയാകുമ്പോൾ തന്നെ നിങ്ങളുടെ പ്രത്യേക പങ്കാളിത്ത ഐഡി ലഭ്യമാകും.',
      step3_title: 'കാർഡ് പങ്കുവെക്കുക',
      step3_desc: 'നിങ്ങളുടെ പേരോടുകൂടിയ മനോഹരമായ പങ്കാളിത്ത കാർഡ് ഡൗൺലോഡ് ചെയ്ത് വാട്‌സ്ആപ്പിൽ പങ്കിടൂ.',

      // Form
      form_side_badge: 'പങ്കാളിത്ത ഫോം',
      form_side_title: 'ഈ പുണ്യ കർമ്മത്തിൽ നിങ്ങളും പങ്കാളിയാകൂ',
      form_side_text:
        'നിങ്ങൾ സമർപ്പിക്കുന്ന ഓരോ ഈത്തപ്പഴ ബോക്സും പാലിയേറ്റീവ് കെയർ പ്രവർത്തനങ്ങൾക്കും സാമൂഹിക ക്ഷേമ പദ്ധതികൾക്കും വലിയ കരുത്താകും.',
      form_trust_1: 'സുരക്ഷിതമായ രജിസ്ട്രേഷൻ സംവിധാനം',
      form_trust_2: 'വ്യക്തിഗത വിവരങ്ങൾ പൂർണ്ണമായും സ്വകാര്യമായിരിക്കും',
      form_trust_3: 'ഉടൻ ലഭിക്കുന്ന ഡിജിറ്റൽ പങ്കാളിത്ത കാർഡ്',

      form_heading: 'നിങ്ങളുടെ പങ്കാളിത്തം രേഖപ്പെടുത്തുക',
      form_subheading: 'താഴെ പറയുന്ന വിവരങ്ങൾ കൃത്യമായി പൂരിപ്പിക്കുക.',
      label_name: 'പൂർണ്ണ നാമം',
      placeholder_name: 'നിങ്ങളുടെ പേര് നൽകുക',
      label_phone: 'മൊബൈൽ നമ്പർ',
      placeholder_phone: 'ഉദാ: 9876543210 അല്ലെങ്കിൽ +966 5XXXXXXXX',
      hint_phone: 'ഇന്ത്യൻ അല്ലെങ്കിൽ അന്തർദേശീയ മൊബൈൽ നമ്പർ നൽകാം.',
      label_collector_phone: 'ശേഖരിക്കുന്ന ആളുടെ മൊബൈൽ നമ്പർ',
      placeholder_collector_phone: 'ഉദാ: 9876543210 (നിങ്ങളുടെയോ വോളണ്ടിയറുടെയോ)',
      hint_collector_phone: 'ബോക്സ്/തുക ശേഖരിക്കാൻ വിളിക്കേണ്ട നമ്പർ.',
      err_collector_phone_invalid: 'ദയവായി സാധുവായ ഒരു മൊബൈൽ നമ്പർ നൽകുക (8–15 അക്കങ്ങൾ).',
      label_boxes: 'ബോക്സുകളുടെ എണ്ണം',
      label_quick_select: 'പെട്ടെന്ന് തിരഞ്ഞെടുക്കാം:',
      label_delivery_address: 'ഡെലിവറി വിലാസം',
      label_optional: 'ഐച്ഛികം',
      placeholder_delivery_address: 'വീട്ടുപേര്, സ്ഥലം, ലാൻഡ്‌മാർക്ക്...',
      btn_pick_on_map: 'മാപ്പിൽ തിരഞ്ഞെടുക്കുക',
      btn_hide_map: 'മാപ്പ് മറയ്ക്കുക',
      btn_use_my_location: 'എന്റെ ലൊക്കേഷൻ',
      btn_clear_location: 'ഒഴിവാക്കുക',
      placeholder_map_search: 'സ്ഥലം തിരയുക (ഉദാ: ഊരകം, മലപ്പുറം)...',
      btn_map_search: 'തിരയുക',
      hint_map_pick: 'മാപ്പിൽ ക്ലിക്ക് ചെയ്യുക അല്ലെങ്കിൽ പിൻ നീക്കുക.',
      map_selected_prefix: 'തിരഞ്ഞെടുത്ത ലൊക്കേഷൻ',
      map_searching: 'തിരയുന്നു...',
      map_no_results: 'സ്ഥലങ്ങൾ ഒന്നും കണ്ടെത്തിയില്ല.',
      map_locating: 'ലൊക്കേഷൻ കണ്ടെത്തുന്നു...',
      map_geo_error: 'ലൊക്കേഷൻ ലഭ്യമായില്ല. മാപ്പിൽ ക്ലിക്ക് ചെയ്ത് തിരഞ്ഞെടുക്കുക.',
      map_geo_unsupported: 'ഈ ബ്രൗസറിൽ ലൊക്കേഷൻ പിന്തുണയില്ല.',
      map_search_error: 'മാപ്പ് തിരച്ചിൽ പരാജയപ്പെട്ടു. വീണ്ടും ശ്രമിക്കുക.',
      err_address_length: 'ഡെലിവറി വിലാസം 400 അക്ഷരങ്ങളിൽ താഴെയായിരിക്കണം.',
      err_location_invalid: 'തിരഞ്ഞെടുത്ത ലൊക്കേഷൻ സാധുവല്ല.',
      btn_submit: 'ചലഞ്ചിൽ ചേരുക',
      btn_submitting: 'സമർപ്പിക്കുന്നു...',
      privacy_note:
        'നിങ്ങളുടെ മൊബൈൽ നമ്പറും പേരും പൊതു വെബ്‌സൈറ്റിൽ പ്രദർശിപ്പിക്കില്ല. ആകെ പങ്കാളികളുടെയും ബോക്സുകളുടെയും എണ്ണം മാത്രമേ പൊതുവായി കാണിക്കുകയുള്ളൂ.',
      closed_title: 'ചലഞ്ച് ഇപ്പോൾ അടച്ചിരിക്കുകയാണ്',
      closed_desc: 'നിലവിൽ പുതിയ പങ്കാളിത്തങ്ങൾ സ്വീകരിക്കുന്നില്ല. കൂടുതൽ വിവരങ്ങൾക്ക് സംഘാടകരുമായി ബന്ധപ്പെടുക.',

      // Validation & Alerts
      err_name_required: 'ദയവായി നിങ്ങളുടെ പൂർണ്ണ നാമം നൽകുക (കുറഞ്ഞത് 2 അക്ഷരങ്ങൾ).',
      err_phone_invalid: 'ദയവായി സാധുവായ ഒരു മൊബൈൽ നമ്പർ നൽകുക (8–15 അക്കങ്ങൾ).',
      err_boxes_invalid: 'കുറഞ്ഞത് 1 ബോക്സ് എങ്കിലും നൽകുക (പരമാവധി 10,000).',
      err_duplicate_phone: 'ഈ മൊബൈൽ നമ്പർ ഇതിനകം ചലഞ്ചിൽ രജിസ്റ്റർ ചെയ്തിട്ടുണ്ട്.',
      err_campaign_closed: 'ചലഞ്ച് നിലവിൽ അടച്ചിരിക്കുകയാണ്. പുതിയ പങ്കാളിത്തം സ്വീകരിക്കാൻ കഴിയില്ല.',
      err_network: 'സെർവറുമായി ബന്ധപ്പെടാൻ കഴിഞ്ഞില്ല. ദയവായി വീണ്ടും ശ്രമിക്കുക.',
      err_not_configured: 'ഡാറ്റാബേസ് കോൺഫിഗർ ചെയ്തിട്ടില്ല. README ഫയലിലെ നിർദ്ദേശങ്ങൾ പാലിച്ച് assets/js/supabase.js അപ്‌ഡേറ്റ് ചെയ്യുക.',
      msg_success_redirect: 'നിങ്ങളുടെ പങ്കാളിത്തം വിജയകരമായി രേഖപ്പെടുത്തി!',

      // Success / Card page
      success_title: 'നിങ്ങൾ ഇപ്പോൾ പങ്കാളിയായി!',
      success_subtitle: 'നിങ്ങളുടെ വിലപ്പെട്ട പങ്കാളിത്തത്തിന് നന്ദി!',
      card_i_participated: 'I Participated!',
      card_name_label: 'പങ്കാളി',
      card_thankyou: 'നിങ്ങളുടെ വിലപ്പെട്ട പങ്കാളിത്തത്തിന് നന്ദി!',
      card_id_label: 'പങ്കാളിത്ത ഐഡി',
      card_date_label: 'തീയതി',
      btn_download: 'പങ്കാളിത്ത കാർഡ് ഡൗൺലോഡ് ചെയ്യുക',
      btn_downloading: 'ചിത്രം തയ്യാറാക്കുന്നു...',
      btn_whatsapp: 'വാട്‌സ്ആപ്പിൽ പങ്കിടുക',
      btn_home: 'ഹോം പേജിലേക്ക് മടങ്ങുക',
      no_receipt_title: 'പങ്കാളിത്ത വിവരങ്ങൾ ലഭ്യമല്ല',
      no_receipt_desc: 'പുതിയ പങ്കാളിത്ത കാർഡ് ലഭിക്കുന്നതിനായി ദയവായി ചലഞ്ചിൽ രജിസ്റ്റർ ചെയ്യുക.',
      wa_share_text:
        'ഞാൻ ഊരകം പഞ്ചായത്ത് ജിദ്ദ കെഎംസിസി & പാലിയേറ്റീവ് കെയറിന്റെ ഈത്തപ്പഴം ചലഞ്ചിൽ {boxes} ബോക്സ് നൽകി പങ്കാളിയായി! (ID: {id})\nനിങ്ങളും ഈ കാരുണ്യ പ്രവർത്തനത്തിൽ പങ്കാളിയാകൂ: {url}',

      // Footer
      footer_note: 'കാരുണ്യത്തിന്റെയും സേവനത്തിന്റെയും പാതയിൽ ഒത്തുചേരാം.',
      footer_admin_link: 'അഡ്മിൻ പോർട്ടൽ',
      footer_rights: 'എല്ലാ അവകാശങ്ങളും നിക്ഷിപ്തം.',
    },

    en: {
      // Brand & Nav
      campaign_title: 'Eethappazham Challenge',
      org_name: 'Oorakam Panchayath Jeddah KMCC & Palliative Care',
      nav_overview: 'Overview',
      nav_about: 'Mission',
      nav_participate: 'Participate',
      nav_admin: 'Admin',

      // Hero
      hero_bismillah: 'بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ',
      hero_pill: 'Sweetness of Charity & Care',
      hero_title_1: 'Eethappazham',
      hero_title_2: 'Challenge',
      hero_subtitle:
        'Support the humanitarian and palliative care initiatives of Oorakam Panchayath Jeddah KMCC & Palliative Care by contributing boxes of dates.',
      hero_cta_join: 'Join the Challenge',
      hero_cta_learn: 'Learn More',
      status_open: 'Campaign is Open',
      status_closed: 'Campaign is Currently Closed',

      // Stats
      stat_total_boxes: 'Total Boxes Collected',
      stat_participants: 'Total Participants',
      stat_target: 'Target',
      stat_boxes_unit: 'Boxes',
      stat_box_unit_single: 'Box',
      stat_progress_label: 'Progress Toward Campaign Target',
      stat_live_label: 'Live Count',
      stat_refresh: 'Refresh',

      // About Section
      about_eyebrow: 'Our Charity Mission',
      about_heading: 'One Box of Dates, A Meaningful Act of Compassion',
      about_desc:
        'Every box you contribute strengthens our palliative care outreach and supports deserving families in our community with dignity and warmth.',
      step1_title: 'Submit Your Pledge',
      step1_desc: 'Enter your full name, mobile number, and the number of date boxes you wish to contribute.',
      step2_title: 'Get a Unique ID',
      step2_desc: 'Receive an instant, unique participation ID for your record upon submission.',
      step3_title: 'Share Your Card',
      step3_desc: 'Download your personalized participation card as a crisp PNG and share it on WhatsApp.',

      // Form
      form_side_badge: 'Contribution Form',
      form_side_title: 'Be Part of This Blessed Effort',
      form_side_text:
        'Join hundreds of generous hearts helping palliative care patients and families through the Eethappazham Challenge.',
      form_trust_1: 'Secure, protected registration',
      form_trust_2: 'Your personal details stay completely private',
      form_trust_3: 'Instant downloadable participation card',

      form_heading: 'Record Your Participation',
      form_subheading: 'Please fill in your details accurately below.',
      label_name: 'Full Name',
      placeholder_name: 'Enter your full name',
      label_phone: 'Mobile Number',
      placeholder_phone: 'e.g. 9876543210 or +966 5XXXXXXXX',
      hint_phone: 'Indian or international mobile numbers are accepted.',
      label_collector_phone: 'Collecting Person Number',
      placeholder_collector_phone: 'e.g. 9876543210',
      hint_collector_phone: 'Contact number for box/payment collection.',
      err_collector_phone_invalid: 'Please enter a valid collecting person mobile number (8–15 digits).',
      label_boxes: 'Number of Boxes',
      label_quick_select: 'Quick select:',
      label_delivery_address: 'Delivery Address',
      label_optional: 'Optional',
      placeholder_delivery_address: 'House name, place, landmark...',
      btn_pick_on_map: 'Select on Map',
      btn_hide_map: 'Hide Map',
      btn_use_my_location: 'My Location',
      btn_clear_location: 'Clear',
      placeholder_map_search: 'Search place (e.g. Oorakam, Malappuram)...',
      btn_map_search: 'Search',
      hint_map_pick: 'Tap on the map or drag the pin to set location.',
      map_selected_prefix: 'Pin selected',
      map_searching: 'Searching...',
      map_no_results: 'No places found.',
      map_locating: 'Detecting location...',
      map_geo_error: 'Could not detect location. Please tap on the map instead.',
      map_geo_unsupported: 'Geolocation is not supported in this browser.',
      map_search_error: 'Map search failed. Please try again.',
      err_address_length: 'Delivery address must be 400 characters or fewer.',
      err_location_invalid: 'Selected location coordinates are invalid.',
      btn_submit: 'Join the Challenge',
      btn_submitting: 'Submitting...',
      privacy_note:
        'Your name, mobile number, and payment status are never shown publicly. Only aggregated totals are displayed on the homepage.',
      closed_title: 'Campaign is Currently Closed',
      closed_desc: 'New contributions are not being accepted at the moment. Please contact the organizers for assistance.',

      // Validation & Alerts
      err_name_required: 'Please enter your full name (at least 2 characters).',
      err_phone_invalid: 'Please enter a valid mobile number (8–15 digits).',
      err_boxes_invalid: 'Please enter a valid whole number of boxes (1 to 10,000).',
      err_duplicate_phone: 'This mobile number has already joined the challenge.',
      err_campaign_closed: 'The campaign is currently closed for new submissions.',
      err_network: 'Could not reach the server. Please check your connection and try again.',
      err_not_configured: 'Database is not configured yet. Please update assets/js/supabase.js as described in README.md.',
      msg_success_redirect: 'Your participation has been recorded!',

      // Success / Card page
      success_title: 'You Have Now Participated!',
      success_subtitle: 'Thank you for your participation!',
      card_i_participated: 'I Participated!',
      card_name_label: 'Contributor',
      card_thankyou: 'നിങ്ങളുടെ വിലപ്പെട്ട പങ്കാളിത്തത്തിന് നന്ദി!',
      card_id_label: 'Participation ID',
      card_date_label: 'Date',
      btn_download: 'Download Participation Image',
      btn_downloading: 'Generating image...',
      btn_whatsapp: 'Share on WhatsApp',
      btn_home: 'Back to Home',
      no_receipt_title: 'No Participation Card Found',
      no_receipt_desc: 'Please join the challenge first to generate your personalized participation card.',
      wa_share_text:
        'I participated in the Eethappazham Challenge by Oorakam Panchayath Jeddah KMCC & Palliative Care with {boxes} box(es)! (ID: {id})\nJoin this noble cause: {url}',

      // Footer
      footer_note: 'United in compassion, service, and community care.',
      footer_admin_link: 'Admin Portal',
      footer_rights: 'All rights reserved.',
    },
  };

  function getLang() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      return saved === 'en' || saved === 'ml' ? saved : DEFAULT_LANG;
    } catch {
      return DEFAULT_LANG;
    }
  }

  function setLang(lang) {
    const safeLang = lang === 'en' ? 'en' : 'ml';
    try {
      localStorage.setItem(STORAGE_KEY, safeLang);
    } catch {
      // ignore storage errors
    }
    document.documentElement.setAttribute('lang', safeLang);
    applyTranslations(safeLang);
    document.dispatchEvent(new CustomEvent('epz:langchange', { detail: { lang: safeLang } }));
  }

  function t(key, vars = {}, lang = getLang()) {
    let str = (DICT[lang] && DICT[lang][key]) || DICT.ml[key] || key;
    Object.keys(vars).forEach((k) => {
      str = str.replaceAll(`{${k}}`, String(vars[k]));
    });
    return str;
  }

  function applyTranslations(lang = getLang()) {
    document.documentElement.setAttribute('lang', lang);

    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const key = el.getAttribute('data-i18n');
      if (key) el.textContent = t(key, {}, lang);
    });

    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const key = el.getAttribute('data-i18n-placeholder');
      if (key) el.setAttribute('placeholder', t(key, {}, lang));
    });

    document.querySelectorAll('[data-i18n-title]').forEach((el) => {
      const key = el.getAttribute('data-i18n-title');
      if (key) el.setAttribute('title', t(key, {}, lang));
    });

    document.querySelectorAll('.lang-btn').forEach((btn) => {
      const isActive = btn.getAttribute('data-lang') === lang;
      btn.classList.toggle('active', isActive);
      btn.setAttribute('aria-pressed', String(isActive));
    });
  }

  window.EPZ_I18N = {
    getLang,
    setLang,
    t,
    applyTranslations,
  };

  document.addEventListener('DOMContentLoaded', () => {
    applyTranslations(getLang());
    document.querySelectorAll('.lang-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        setLang(btn.getAttribute('data-lang'));
      });
    });
  });
})();
