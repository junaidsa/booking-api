/* Guesty Booking – WordPress plugin script. Mirrors index.php / details.php / app.js of the standalone project. */
(function () {
  'use strict';

  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const nice = s => String(s).replace(/_/g, ' ').toLowerCase().replace(/\b\w/g, c => c.toUpperCase());
  const img = l => l.picture?.regular || l.picture?.large || l.picture?.thumbnail || l.pictures?.[0]?.original || l.pictures?.[0]?.regular || l.pictures?.[0]?.thumbnail || '';

  function init(root) {
    const apiBase = root.dataset.api;
    const mode = root.dataset.mode || 'auto';          // list | details | auto
    const id = mode === 'list' ? '' : root.dataset.id;
    const detailsUrl = root.dataset.detailsUrl || '';   // page that shows [guesty_booking_details]
    const listUrl = root.dataset.listUrl || '';         // page that shows [guesty_booking_list]
    const $ = s => root.querySelector(s);

    async function api(path, params = {}, body = null) {
      const u = new URL(apiBase + path, location.href);
      Object.entries(params).forEach(([k, v]) => { if (v !== null && v !== undefined && v !== '') u.searchParams.set(k, v); });
      const r = await fetch(u, body ? {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)} : undefined);
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.message || j.error || ('HTTP ' + r.status));
      return j;
    }

    // page URL helpers (keep other query params, e.g. WP page_id)
    const pageUrl = (set = {}, drop = []) => {
      const u = new URL(location.href);
      drop.forEach(k => u.searchParams.delete(k));
      Object.entries(set).forEach(([k, v]) => u.searchParams.set(k, v));
      return u.pathname + u.search;
    };

    /* ---------------- list ---------------- */
    function card(l) {
      const href = esc(detailsUrl ? detailsUrl + (detailsUrl.includes('?') ? '&' : '?') + 'id=' + encodeURIComponent(l._id) : pageUrl({id: l._id}, ['checkIn', 'checkOut']));
      const desc = (l.publicDescription?.summary || l.description || '').toString().trim();
      const short = desc.length > 90 ? desc.slice(0, 90).trim() + '...' : desc;
      const p = l.prices?.basePrice ?? l.prices?.price;
      const a = l.address || {};
      const city = a.full || [a.street, a.neighborhood, a.city, a.state, a.country].filter(Boolean).filter((x, i, arr) => arr.indexOf(x) === i).join(', ');
      const num = (v, one, many) => v == null || v === '' ? '' : `${esc(v)} ${Number(v) === 1 ? one : many}`;
      const meta = [num(l.accommodates, 'Guest', 'Guests'), num(l.bedrooms, 'Bedroom', 'Bedrooms'), num(l.bathrooms, 'Bathroom', 'Bathrooms')].filter(Boolean).join(' · ');
      return `<div class="room">
        <a class="room-img" href="${href}">
          <img loading="lazy" src="${esc(img(l))}" alt="${esc(l.title || '')}">
          ${city ? `<span class="badge-city">${esc(city)}</span>` : ''}
          ${p != null ? `<span class="badge-price">${esc(l.prices?.currency || '')} ${Number(p).toLocaleString()} / Night</span>` : ''}
        </a>
        <h3>${esc(l.title || l.nickname || 'Untitled')}</h3>
        <div class="room-meta">${meta}</div>
        <p>${esc(short)}</p>
        <a class="book-now" href="${href}">Book Now</a>
      </div>`;
    }

    function initList() {
      const SIZE = 9;
      let cursors = [null], page = 0, nextCursor = null, total = 0;
      root.innerHTML = `<div class="msg"></div><div class="slider">
        <button type="button" class="arrow" data-prev aria-label="Previous">&#8249;</button>
        <div class="grid"></div>
        <button type="button" class="arrow" data-next aria-label="Next">&#8250;</button></div>`;
      const grid = $('.grid'), msg = $('.msg'), prev = $('[data-prev]'), next = $('[data-next]');

      async function load() {
        msg.innerHTML = '';
        grid.innerHTML = '<div class="skel"></div>'.repeat(6);
        try {
          const j = await api('listings', {limit: SIZE, cursor: cursors[page]});
          const rows = j.results || [];
          total = j.pagination?.total ?? total;
          const more = total ? (page * SIZE + rows.length) < total : rows.length === SIZE;
          nextCursor = more ? (j.pagination?.cursor?.next || null) : null;
          cursors[page + 1] = nextCursor;
          grid.innerHTML = rows.map(card).join('');
          if (!rows.length) msg.innerHTML = '<div class="state">No listings found.</div>';
          prev.disabled = page === 0;
          next.disabled = !nextCursor;
        } catch (e) {
          grid.innerHTML = '';
          msg.innerHTML = `<div class="err">${esc(e.message)}</div>`;
        }
      }
      prev.onclick = () => { if (page) { page--; load(); } };
      next.onclick = () => { if (nextCursor) { page++; load(); } };
      load();
    }

    /* ---------------- details ---------------- */
    const pad = n => String(n).padStart(2, '0');
    const ymd = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
    const parse = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
    const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
    const nightsBetween = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
    const fmtField = s => s ? pad(parse(s).getMonth() + 1) + '/' + pad(parse(s).getDate()) + '/' + parse(s).getFullYear() : '';
    const money = (n, cur) => (cur ? cur + ' ' : '') + Number(n || 0).toLocaleString(undefined, {maximumFractionDigits: 2});

    function render(l) {
      const ci0 = root.dataset.checkIn || '', co0 = root.dataset.checkOut || '';
      const pics = (l.pictures || []).map(p => p.original || p.large || p.regular || p.thumbnail).filter(Boolean);
      if (!pics.length && img(l)) pics.push(img(l));
      const d = l.publicDescription || {};
      const summary = d.summary || '';
      const para = t => `<p>${esc(t).replace(/\n/g, '<br>')}</p>`;
      const full = [d.summary, d.space, d.access, d.neighborhood, d.transit].filter(Boolean).map(para).join('');
      const rules = [d.houseRules, d.notes].filter(Boolean).map(para).join('');
      const amen = (l.amenities || []).map(a => `<span>${esc(nice(a))}</span>`).join('');
      const a = l.address || {};
      const p = l.prices?.basePrice ?? l.prices?.price;
      const coords = l.location?.coordinates || l.geo?.coordinates || l.address?.location?.coordinates; // GeoJSON [lng, lat]
      const lat = parseFloat(a.lat ?? a.latitude ?? l.lat ?? l.latitude ?? coords?.[1]);
      const lng = parseFloat(a.lng ?? a.lon ?? a.longitude ?? l.lng ?? l.longitude ?? coords?.[0]);
      const hasCoords = isFinite(lat) && isFinite(lng) && (lat !== 0 || lng !== 0);
      const mapQ = hasCoords ? `${lat},${lng}` : (a.full || [a.street, a.city, a.country].filter(Boolean).join(', '));
      const map = mapQ
        ? `<div class="d-h">Location</div>
           <iframe class="d-map" loading="lazy" referrerpolicy="no-referrer-when-downgrade" title="Map" src="https://maps.google.com/maps?q=${encodeURIComponent(mapQ)}&z=15&output=embed"></iframe>
           <a class="d-maplink" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(mapQ)}">Open in Google Maps ↗</a>` : '';
      if (!mapQ) console.warn('Guesty Booking: listing has no coordinates or address for the map', l.address);
      const fullAddr = a.full || [a.street, a.neighborhood, a.city, a.state, a.country].filter(Boolean).filter((x, i, arr) => arr.indexOf(x) === i).join(', ');
      const shareUrl = location.origin + pageUrl({id}, ['checkIn', 'checkOut']);
      const shareTitle = l.title || l.nickname || '';
      const area = l.areaSquareFeet ? Math.round(l.areaSquareFeet * 0.0929) : null;
      const cur = l.prices?.currency || '';
      const baseMin = l.terms?.minNights || 1;

      root.classList.add('is-detail');
      root.innerHTML = `
      <section class="d-hero" style="${pics[0] ? `background-image:url('${esc(pics[0])}')` : ''}">
        <div class="d-in">
          <a class="d-back" href="${esc(listUrl || pageUrl({}, ['id', 'checkIn', 'checkOut']))}">← All properties</a>
          <div class="d-tag">Holiday Vacation Homes</div>
          <h1>${esc(l.title || l.nickname)}</h1>
          <div class="d-city">${esc(fullAddr)}</div>
          ${summary ? `<p>${esc(summary.length > 260 ? summary.slice(0, 260).trim() + '…' : summary)}</p>` : ''}
        </div>
      </section>
      <div class="d-main">
        <div class="d-card">
          <div class="d-main-img">${pics[0] ? `<img data-big src="${esc(pics[0])}" alt="">` : ''}</div>
          ${pics.length > 1 ? `<div class="d-thumbs"><button type="button" data-gp>‹</button><div class="d-strip" data-strip></div><button type="button" data-gn>›</button></div>` : ''}
          <div class="d-meta">
            <span>🛏 ${esc(l.beds ?? l.bedrooms ?? '-')} Beds</span>
            <span>🛁 ${esc(l.bathrooms ?? '-')} Bath</span>
            <span>👥 ${esc(l.accommodates ?? '-')} Guests</span>
            ${area ? `<span>📐 ${area} sqm</span>` : ''}
            <div class="d-share">
              <a class="fb" target="_blank" rel="noopener" href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(shareUrl)}">Facebook</a>
              <a class="tw" target="_blank" rel="noopener" href="https://twitter.com/intent/tweet?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent(shareTitle)}">Twitter</a>
              <a class="li" target="_blank" rel="noopener" href="https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(shareUrl)}">LinkedIn</a>
              <a class="pi" target="_blank" rel="noopener" href="https://pinterest.com/pin/create/button/?url=${encodeURIComponent(shareUrl)}&media=${encodeURIComponent(pics[0] || '')}&description=${encodeURIComponent(shareTitle)}">Pinterest</a>
            </div>
          </div>
          ${full ? `<div class="d-desc clamp" data-desc>${full}</div><button type="button" class="d-more" data-more>Read More</button>` : ''}
          ${amen ? `<div class="d-h">Amenities</div><div class="d-amen">${amen}</div>` : ''}
          ${rules ? `<div class="d-h">Conditions of reservation</div><div class="d-desc clamp" data-rules>${rules}</div><button type="button" class="d-more" data-more2>Read More</button>` : ''}
        </div>
        <aside class="d-side">
          <h3 class="d-title">Add dates for prices</h3>
          ${p != null ? `<div class="d-from">From <b>${esc(cur)} ${esc(p)}</b> / Night</div>` : ''}
          <div class="dp-box">
            <div class="dp-fields">
              <button type="button" class="dp-field" data-f-ci><span>CHECK-IN</span><em data-ci-txt>Add date</em></button>
              <button type="button" class="dp-field" data-f-co><span>CHECKOUT</span><em data-co-txt>Add date</em></button>
            </div>
            <div class="dp-guests"><button type="button" class="dp-gbtn" data-gbtn aria-expanded="false"><span>GUESTS</span><em data-gtxt>1 guest</em></button>
              <div class="dp-gpanel" data-gpanel hidden></div></div>
            <div class="dp-pop" data-pop hidden></div>
          </div>
          <button type="button" class="d-book" data-chk>Check availability</button>
          <div class="avail" data-avail></div>
          ${map}
        </aside>
      </div>`;

      // gallery
      let start = 0;
      const strip = $('[data-strip]'), big = $('[data-big]');
      const draw = () => {
        strip.innerHTML = pics.slice(start, start + 4).map(u => `<img src="${esc(u)}" class="${u === big.src ? 'on' : ''}" data-u="${esc(u)}" alt="">`).join('');
      };
      if (strip && big) {
        draw();
        strip.onclick = e => { if (e.target.dataset.u) { big.src = e.target.dataset.u; draw(); } };
        $('[data-gp]').onclick = () => { start = (start - 1 + pics.length) % pics.length; draw(); };
        $('[data-gn]').onclick = () => { start = (start + 1) % pics.length; draw(); };
      }
      const toggle = (btn, el) => btn && (btn.onclick = () => { const c = el.classList.toggle('clamp'); btn.textContent = c ? 'Read More' : 'Read Less'; });
      toggle($('[data-more]'), $('[data-desc]'));
      toggle($('[data-more2]'), $('[data-rules]'));

      /* ---- guests dropdown ---- */
      const G = {a: 1, c: 0, i: 0, p: 0};
      const maxG = Math.max(1, +l.accommodates || 1);
      const gpanel = $('[data-gpanel]'), gbtn = $('[data-gbtn]');
      const gRows = [['a', 'Adults', 'Age 13+', 1], ['c', 'Children', 'Ages 2–12', 0], ['i', 'Infants', 'Under 2', 0], ['p', 'Pets', '<a href="https://www.airbnb.com/help/article/1607" target="_blank" rel="noopener">Bringing a service animal?</a>', 0]];
      function gText() {
        const n = G.a + G.c, t = [`${n} guest${n > 1 ? 's' : ''}`];
        if (G.i) t.push(`${G.i} infant${G.i > 1 ? 's' : ''}`);
        if (G.p) t.push(`${G.p} pet${G.p > 1 ? 's' : ''}`);
        return t.join(', ');
      }
      function drawGuests() {
        const full = G.a + G.c >= maxG;
        gpanel.innerHTML = gRows.map(([k, name, sub, min]) => {
          const plus = (k === 'a' || k === 'c') ? full : (k === 'i' ? G.i >= 5 : G.p >= 5);
          return `<div class="dp-grow"><div><b>${name}</b><small>${sub}</small></div>
            <div class="dp-step"><button type="button" data-g="${k}" data-s="-1" ${G[k] <= min ? 'disabled' : ''} aria-label="Fewer ${name}">−</button><span>${G[k]}</span><button type="button" data-g="${k}" data-s="1" ${plus ? 'disabled' : ''} aria-label="More ${name}">+</button></div></div>`;
        }).join('') + `<p class="dp-gnote">This place has a maximum of ${maxG} guest${maxG > 1 ? 's' : ''}, not including infants.</p><div class="dp-gfoot"><button type="button" data-gclose>Close</button></div>`;
        gpanel.querySelectorAll('[data-g]').forEach(b => b.onclick = () => {
          G[b.dataset.g] += +b.dataset.s; $('[data-gtxt]').textContent = gText(); drawGuests();
          if (ci && co) getQuote();
        });
        gpanel.querySelector('[data-gclose]').onclick = closeGuests;
      }
      function closeGuests() { gpanel.hidden = true; gbtn.setAttribute('aria-expanded', 'false'); gbtn.classList.remove('on'); }
      gbtn.onclick = () => {
        if (!gpanel.hidden) return closeGuests();
        closeCal(); drawGuests(); gpanel.hidden = false; gbtn.setAttribute('aria-expanded', 'true'); gbtn.classList.add('on');
      };

      /* ---- date-range calendar (availability from Guesty /listings/{id}/calendar) ---- */
      const pop = $('[data-pop]'), avail = $('[data-avail]');
      const today = ymd(new Date());
      let days = null;                 // date -> {status,minNights,cta,ctd}
      let ci = '', co = '';
      let view = parse(today); view.setDate(1);
      let focus = 'ci';

      const day = s => days && days[s];
      const free = s => s >= today && day(s)?.status === 'available';
      const minN = s => day(s)?.minNights || baseMin;
      const canCheckIn = s => free(s) && !day(s).cta;
      function canCheckOut(s) {            // ci chosen, s > ci
        const n = nightsBetween(ci, s);
        if (n < minN(ci)) return false;
        for (let i = 0; i < n; i++) if (!free(addDays(ci, i))) return false;
        return !day(s)?.ctd;
      }
      const setFields = () => {
        $('[data-ci-txt]').textContent = ci ? fmtField(ci) : 'Add date';
        $('[data-co-txt]').textContent = co ? fmtField(co) : 'Add date';
        $('[data-f-ci]').classList.toggle('on', !pop.hidden && focus === 'ci');
        $('[data-f-co]').classList.toggle('on', !pop.hidden && focus === 'co');
      };

      function month(first) {
        const y = first.getFullYear(), m = first.getMonth();
        const lead = new Date(y, m, 1).getDay(), total = new Date(y, m + 1, 0).getDate();
        let cells = '';
        for (let i = 0; i < lead; i++) cells += '<span></span>';
        for (let n = 1; n <= total; n++) {
          const s = y + '-' + pad(m + 1) + '-' + pad(n);
          let ok;
          if (ci && !co && s > ci) ok = canCheckOut(s); else ok = canCheckIn(s);
          if (ci && !co && s === ci) ok = true;
          const cls = ['dp-d'];
          if (!ok) cls.push('dis');
          if (s === ci || s === co) cls.push('sel');
          if (ci && co && s > ci && s < co) cls.push('mid');
          if (s === ci && co) cls.push('first');
          if (s === co) cls.push('last');
          cells += `<button type="button" class="${cls.join(' ')}" data-d="${s}" ${ok ? '' : 'disabled'}>${n}</button>`;
        }
        return `<div class="dp-m"><div class="dp-title">${first.toLocaleString(undefined, {month: 'long', year: 'numeric'})}</div>
          <div class="dp-wk"><span>S</span><span>M</span><span>T</span><span>W</span><span>T</span><span>F</span><span>S</span></div>
          <div class="dp-g">${cells}</div></div>`;
      }

      function drawCal() {
        const second = new Date(view.getFullYear(), view.getMonth() + 1, 1);
        const minView = parse(today); minView.setDate(1);
        const need = ci && !co ? `<div class="dp-hint">Minimum stay: ${minN(ci)} Night${minN(ci) > 1 ? 's' : ''}</div>` : '';
        pop.innerHTML = `
          <div class="dp-head">
            <div><h4>Select dates</h4><p>Add your travel dates for exact pricing</p></div>
            <div class="dp-fields">
              <button type="button" class="dp-field ${focus === 'ci' ? 'on' : ''}" data-f-ci2><span>CHECK-IN</span><em>${ci ? fmtField(ci) : 'MM/DD/YYYY'}</em></button>
              <button type="button" class="dp-field ${focus === 'co' ? 'on' : ''}" data-f-co2><span>CHECKOUT</span><em>${co ? fmtField(co) : 'Add date'}</em></button>
            </div>
          </div>
          <div class="dp-nav"><button type="button" data-pm ${view <= minView ? 'disabled' : ''} aria-label="Previous month">‹</button><button type="button" data-nm aria-label="Next month">›</button></div>
          <div class="dp-months">${month(view)}${month(second)}</div>
          ${need}
          <div class="dp-foot"><button type="button" class="dp-clear" data-clr>Clear dates</button><button type="button" class="dp-close" data-cls>Close</button></div>`;
        pop.querySelector('[data-pm]').onclick = () => { view = new Date(view.getFullYear(), view.getMonth() - 1, 1); drawCal(); };
        pop.querySelector('[data-nm]').onclick = () => { view = new Date(view.getFullYear(), view.getMonth() + 1, 1); drawCal(); };
        pop.querySelector('[data-clr]').onclick = () => { ci = co = ''; focus = 'ci'; avail.innerHTML = ''; setFields(); drawCal(); };
        pop.querySelector('[data-cls]').onclick = closeCal;
        pop.querySelector('[data-f-ci2]').onclick = () => { ci = co = ''; focus = 'ci'; setFields(); drawCal(); };
        pop.querySelector('[data-f-co2]').onclick = () => { if (ci) { co = ''; focus = 'co'; setFields(); drawCal(); } };
        pop.querySelectorAll('[data-d]').forEach(b => b.onclick = () => pick(b.dataset.d));
      }

      function pick(s) {
        if (!ci || co || s <= ci) { ci = s; co = ''; focus = 'co'; avail.innerHTML = ''; }
        else { co = s; focus = 'ci'; }
        setFields(); drawCal();
        if (ci && co) { syncUrl(); setTimeout(closeCal, 250); getQuote(); }
      }

      function openCal(which) {
        closeGuests();
        focus = which;
        if (ci) { view = parse(ci); view.setDate(1); }
        pop.hidden = false; setFields();
        if (!days) { pop.innerHTML = '<div class="dp-loading">Loading availability…</div>'; loadDays().then(drawCal); } else drawCal();
      }
      function closeCal() { pop.hidden = true; setFields(); }

      async function loadDays() {
        try {
          const j = await api('calendar/' + encodeURIComponent(id), {from: today, to: addDays(today, 540)});
          const list = Array.isArray(j) ? j : (j.days || j.results || []);
          days = {};
          list.forEach(x => { days[x.date] = x; });
        } catch (e) {
          days = {};
          avail.innerHTML = `<span class="chip bad">${esc(e.message)}</span>`;
        }
      }

      function syncUrl() {
        try { history.replaceState(null, '', pageUrl({id, checkIn: ci, checkOut: co})); } catch (e) { /* ignore */ }
      }

      async function getQuote() {
        avail.innerHTML = '<span class="chip">Checking price…</span>';
        try {
          const q = await api('quote', {}, {listingId: id, checkIn: ci, checkOut: co, guests: G.a + G.c, adults: G.a, children: G.c, infants: G.i, pets: G.p});
          const plan = q.rates?.ratePlans?.[0]?.ratePlan;
          const m = plan?.money;
          if (!m) throw new Error('No price returned for these dates.');
          const n = nightsBetween(ci, co);
          const c = m.currency || cur;
          const acc = m.fareAccommodationAdjusted ?? m.fareAccommodation ?? 0;
          const clean = m.fareCleaning ?? 0;
          const tax = m.totalTaxes ?? 0;
          const sub = m.subTotalPrice ?? (acc + clean);
          avail.innerHTML = `<div class="chip ok">✓ Available ${esc(ci)} → ${esc(co)}</div>
            <div class="dp-quote">
              <div><span>${n} Night${n > 1 ? 's' : ''}</span><b>${esc(money(acc, c))}</b></div>
              ${clean ? `<div><span>Cleaning fee</span><b>${esc(money(clean, c))}</b></div>` : ''}
              ${tax ? `<div><span>Taxes</span><b>${esc(money(tax, c))}</b></div>` : ''}
              <div class="tot"><span>Total</span><b>${esc(money(sub + tax, c))}</b></div>
            </div>`;
        } catch (e) {
          avail.innerHTML = `<span class="chip bad">✕ ${esc(e.message || 'Not available for these dates.')}</span>`;
        }
      }

      $('[data-f-ci]').onclick = () => openCal('ci');
      $('[data-f-co]').onclick = () => openCal(ci ? 'co' : 'ci');
      $('[data-chk]').onclick = () => {
        if (!ci || !co) { avail.innerHTML = '<span class="chip bad">Please choose check-in and check-out dates.</span>'; openCal(ci ? 'co' : 'ci'); return; }
        getQuote();
      };
      document.addEventListener('click', e => { if (!gpanel.hidden && !e.target.closest('.dp-guests')) closeGuests(); if (!pop.hidden && !root.querySelector('.d-side').contains(e.target)) closeCal(); });

      if (ci0 && co0) { ci = ci0; co = co0; setFields(); loadDays().then(() => { if (!free(ci)) { ci = co = ''; setFields(); } else getQuote(); }); }
    }

    /* ---------------- boot ---------------- */
    root.innerHTML = '<div class="skel"></div>';
    if (!id) return mode === 'details' ? (root.innerHTML = '<div class="state">Please choose a property from the listings page.</div>') : initList();
    api('listing/' + encodeURIComponent(id))
      
      .then(l => (l && l.results && !Array.isArray(l.results)) ? l.results : l)
      .then(l => { document.title = l.title || document.title; render(l); })
      .catch(e => { root.innerHTML = `<div class="err">${esc(e.message)}</div>`; });
  }

  const boot = () => document.querySelectorAll('.guesty-booking').forEach(init);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
})();
