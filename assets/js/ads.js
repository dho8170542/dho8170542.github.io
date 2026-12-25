/*!
 * CalcHub ads.js — single switch for Google AdSense.
 *
 * HOW TO ENABLE (after AdSense approves the site):
 *   1. AdSense → Sites → your domain → "Get code" gives your publisher ID (ca-pub-XXXXXXXXXXXXXXXX).
 *   2. Create display ad units in AdSense and copy each data-ad-slot number.
 *   3. Put the publisher ID and slot numbers below, set enabled: true.
 *   4. Optional but recommended: add the AdSense loader script to every page <head>:
 *      <script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-XXXX" crossorigin="anonymous"></script>
 *      (tools/set_ads.py can inject it automatically.)
 *
 * While enabled:false, every .ad-slot shows its reserved placeholder and no ad
 * requests are made (safe for AdSense review and for this offline preview).
 */
window.CALCHUB_ADS = window.CALCHUB_ADS || {
  enabled: false,
  client: 'ca-pub-XXXXXXXXXXXXXXXX',
  slots: {
    top: '0000000000',     // banner under the header
    inline: '0000000000',  // in-article rectangle
    bottom: '0000000000'   // footer banner
  }
};

(function () {
  'use strict';
  var cfg = window.CALCHUB_ADS;
  if (!cfg || !cfg.enabled || !cfg.client || cfg.client.indexOf('XXXX') !== -1) return;

  var slots = document.querySelectorAll('.ad-slot[data-ad-key]');
  var first = true;
  for (var i = 0; i < slots.length; i++) {
    var el = slots[i];
    var key = el.getAttribute('data-ad-key');
    var slotId = cfg.slots[key];
    if (!slotId || slotId.indexOf('0000000') !== -1) continue;
    el.classList.add('ad-slot--live');
    el.innerHTML =
      '<ins class="adsbygoogle" style="display:block" data-ad-client="' + cfg.client +
      '" data-ad-slot="' + slotId + '" data-ad-format="auto" data-full-width-responsive="true"></ins>';
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) {}
    first = false;
  }

  if (first === false && !document.querySelector('script[data-calchub-adsense]')) {
    var s = document.createElement('script');
    s.async = true;
    s.setAttribute('data-calchub-adsense', '1');
    s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(cfg.client);
    s.crossOrigin = 'anonymous';
    document.head.appendChild(s);
  }
})();
