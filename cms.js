/* Next Level MMA mini-CMS
   Reads the published Google Sheet (CSV) set in cms-config.js and fills every
   element marked data-cms / data-cms-link / data-cms-img on the page.
   If the sheet can't be reached, the text already in the HTML stays as-is. */
(function () {
  var cfg = window.NLMMA_CMS || {};
  var url = (cfg.csvUrl || '').trim();
  if (!url || url.indexOf('PASTE') === 0) return;
  var CACHE = 'nlmma_cms_cache';

  function parseCSV(text) {
    var rows = [], row = [], field = '', q = false;
    for (var i = 0; i < text.length; i++) {
      var c = text[i];
      if (q) {
        if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else q = false; }
        else field += c;
      } else if (c === '"') q = true;
      else if (c === ',') { row.push(field); field = ''; }
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(field); rows.push(row); row = []; field = '';
      } else field += c;
    }
    if (field || row.length) { row.push(field); rows.push(row); }
    var map = {};
    rows.slice(1).forEach(function (r) {
      var k = (r[0] || '').trim();
      if (k && k !== 'SECTION') map[k] = (r[1] || '').trim();
    });
    return map;
  }

  function apply(c) {
    document.querySelectorAll('[data-cms]').forEach(function (el) {
      var k = el.getAttribute('data-cms');
      if (!(k in c)) return;
      var v = c[k];
      if (el.hasAttribute('data-cms-hide-empty')) {
        el.hidden = !v;
        if (!v) return;
      } else if (!v) return; // empty cell keeps the default text
      el.textContent = v;
      var h = el.getAttribute('data-cms-href');
      if (h === 'tel') { var d = v.replace(/[^\d+]/g, ''); if (d.replace(/\D/g, '').length >= 7) el.setAttribute('href', 'tel:' + d); }
      if (h === 'mailto' && /^[^\s@\[\]]+@[^\s@]+\.[^\s@]+$/.test(v)) el.setAttribute('href', 'mailto:' + v);
    });
    document.querySelectorAll('[data-cms-link]').forEach(function (el) {
      var k = el.getAttribute('data-cms-link');
      if (!(k in c)) return;
      var v = c[k];
      if (/^https?:\/\//i.test(v)) { el.href = v; el.hidden = false; el.target = '_blank'; el.rel = 'noopener'; }
      else el.hidden = true;
    });
    document.querySelectorAll('[data-cms-img]').forEach(function (box) {
      var v = c[box.getAttribute('data-cms-img')];
      var img = box.querySelector('img[data-cms-photo]');
      var ph = box.querySelector('.ph');
      if (v && /^https?:\/\//i.test(v)) {
        if (!img) {
          img = document.createElement('img');
          img.setAttribute('data-cms-photo', '');
          img.alt = 'Training at Next Level MMA';
          box.insertBefore(img, box.firstChild);
        }
        if (img.getAttribute('src') !== v) {
          var def = img.getAttribute('data-default');
          if (def && !img.getAttribute('data-fallback')) {
            // If the sheet's link isn't a direct image (e.g. a Google Drive page), go back to the built-in photo.
            img.setAttribute('data-fallback', '1');
            img.addEventListener('error', function () {
              if (img.getAttribute('src') === def) return;
              img.src = def; img.setAttribute('srcset', img.getAttribute('data-srcset') || '');
            });
          }
          if (img.hasAttribute('srcset')) img.setAttribute('data-srcset', img.getAttribute('srcset'));
          img.removeAttribute('srcset'); img.src = v;
        }
        if (ph) ph.hidden = true;
      } else if (img && img.getAttribute('data-default')) {
        // Empty cell: keep the photo that ships with the site
        if (ph) ph.hidden = true;
      } else {
        if (img) img.remove();
        if (ph) ph.hidden = false;
      }
    });
  }

  try { var cached = JSON.parse(localStorage.getItem(CACHE)); if (cached) apply(cached); } catch (e) {}

  fetch(url + (url.indexOf('?') > -1 ? '&' : '?') + '_=' + Date.now(), { cache: 'no-store' })
    .then(function (r) { if (!r.ok) throw new Error(r.status); return r.text(); })
    .then(function (t) {
      var c = parseCSV(t);
      apply(c);
      try { localStorage.setItem(CACHE, JSON.stringify(c)); } catch (e) {}
    })
    .catch(function () { /* keep whatever is showing */ });
})();
