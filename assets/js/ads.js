/*!
 * CalcHub ads.js — single switch for Google AdSense.
 *
 * Publisher ID: ca-pub-5063336541444741
 * - The AdSense loader script (adsbygoogle.js?client=ca-pub-5063336541444741) is
 *   included in <head> of every page (site verification + ad serving).
 * - /ads.txt declares: google.com, pub-5063336541444741, DIRECT, f08c47fec0942fa0
 *
 * HOW TO SHOW ADS (after AdSense approves the site and ad units are created):
 *   1. AdSense → Ads → By ad unit → create display ad units and copy each data-ad-slot number.
 *   2. Put the slot numbers in `slots` below and set `enabled: true`.
 *   3. Commit. Every .ad-slot[data-ad-key] then renders its ad unit and becomes visible.
 *
 * While enabled:false — or while a slot is still the 0000000000 placeholder —
 * no <ins class="adsbygoogle"> unit is created and the .ad-slot boxes stay hidden
 * (CSS shows a slot only when it has .ad-slot--live). No empty ad box is rendered.
 */
window.CALCHUB_ADS = window.CALCHUB_ADS || {
  enabled: false,
  client: 'ca-pub-5063336541444741',
  slots: {
    top: '0000000000',     // banner under the header
    inline: '0000000000',  // in-article rectangle
    bottom: '0000000000'   // footer banner
  }
};

(function () {
  'use strict';
  var cfg = window.CALCHUB_ADS;
  if (!cfg || !cfg.enabled) return;
  if (!cfg.client || cfg.client.indexOf('XXXX') !== -1) return;

  var slots = document.querySelectorAll('.ad-slot[data-ad-key]');
  var rendered = 0;
  for (var i = 0; i < slots.length; i++) {
    var el = slots[i];
    var key = el.getAttribute('data-ad-key');
    var slotId = cfg.slots && cfg.slots[key];
    if (!slotId || slotId.indexOf('0000000') !== -1) continue;
    el.classList.add('ad-slot--live');
    el.innerHTML =
      '<ins class="adsbygoogle" style="display:block" data-ad-client="' + cfg.client +
      '" data-ad-slot="' + slotId + '" data-ad-format="auto" data-full-width-responsive="true"></ins>';
    try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) {}
    rendered++;
  }

  // The loader <script> is already in <head> of every page; inject it only if a page lacks it.
  if (rendered > 0 && !document.querySelector('script[src*="adsbygoogle.js"]')) {
    var s = document.createElement('script');
    s.async = true;
    s.setAttribute('data-calchub-adsense', '1');
    s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(cfg.client);
    s.crossOrigin = 'anonymous';
    document.head.appendChild(s);
  }
})();
