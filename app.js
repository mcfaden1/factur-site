/* ============================================================
   FACTUR — application
   Modular sections: icons · theme · router · pages · docent.
   No inline styles; everything reads from CSS custom props.

   Data: pieces / corpus / statements / site_meta are baked to
   /data/*.json and fetched at boot. Heavy assets (artwork
   HTML, video thumbnails, docent mp3) + live API are served from
   the droplet over HTTPS at API_BASE.
   ============================================================ */
(function () {
  const F = window.FACTUR;

  /* ---------------------------------------------------------
     CONFIG
     --------------------------------------------------------- */
  // Piece media comes from Cloudflare R2 (media.factur.art, uploaded nightly by
  // sync_media.py), so visitors never load it from the studio server. The
  // server still answers at api.factur.art with the same paths: the fallback
  // if a file is missing from R2, and for links already posted elsewhere.
  const API_BASE = 'https://api.factur.art';
  const MEDIA_BASE = 'https://media.factur.art';
  const asset = (n, file) => MEDIA_BASE + '/artwork/' + n + '/' + file;
  const assetFallback = (n, file) => API_BASE + '/artwork/' + n + '/' + file;
  // a video or audio element that can't load from R2 retries once from the server
  function fallBackOnError(el, n, file, lazy) {
    el.addEventListener('error', () => {
      if (el.dataset.fellBack) return;
      el.dataset.fellBack = '1';
      const alt = assetFallback(n, file);
      if (lazy) el.dataset.src = alt;
      if (!lazy || el.getAttribute('src')) { el.setAttribute('src', alt); el.load(); }
    });
  }
  // small wall stills, baked into the site itself (bake_site_data.py) so the
  // wall is complete before any clip arrives, and when the droplet is slow
  // (still_v changes when a still is re-made, so a day-long browser cache
  // never shows an old one against a new clip)
  const still = (p) => '/posters/' + p.id + '.jpg' + (p.still_v ? '?v=' + p.still_v : '');
  // where in its loop a piece's clip starts (0..1). The still is that same
  // frame (poster_phase in bake_site_data.py is the same sum), so a tile goes
  // from still to motion without a jump. The golden ratio scatters the resets.
  const loopPhase = (n) => (n * 0.61803398875) % 1;
  const fetchJSON = (path) =>
    fetch(path).then((r) => (r.ok ? r.json() : Promise.reject(r.status)));

  // phone layout (the max-width: 640px block at the end of pages.css)
  const PHONE = window.matchMedia('(max-width: 640px)');
  const TOUCH = window.matchMedia('(hover: none) and (pointer: coarse)');

  /* An SVG piece that never moves is shown on phones and tablets as its own
     1080px render, which is the same picture. iOS redraws an SVG's texture
     filters on every repaint, and that froze the page on 384 and 358. Canvas
     pieces draw once, so they stay live (355 is marked still but follows a
     finger). */
  const asPicture = (p) => (PHONE.matches || TOUCH.matches) &&
    p.medium_code === 'svg' && !p.alive && !p.interactive;
  function artPicture(p) {
    const img = el('img', 'art-picture');
    img.alt = p.title;
    img.style.backgroundImage = 'url("' + still(p) + '")';   // until the render arrives
    img.addEventListener('error', () => { img.src = assetFallback(p.num, 'thumb.png'); }, { once: true });
    img.src = asset(p.num, 'thumb.png');
    return img;
  }

  const $ = (s, r = document) => r.querySelector(s);
  const el = (tag, cls, html) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  };

  /* ---------------------------------------------------------
     ICONS (minimal SVG, 18px viewBox 24)
     --------------------------------------------------------- */
  const ICON = {
    gallery: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/></svg>',
    moltbook: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M4 5h16v11H9l-5 4z"/></svg>',
    corpus: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M10 5 6 19M18 5l-4 14"/></svg>',
    nft: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><path d="M12 3 21 12 12 21 3 12z"/></svg>',
    about: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><circle cx="12" cy="7.5" r="0.6" fill="currentColor"/></svg>',
    play: '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M7 5l12 7-12 7z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14"/><rect x="14" y="5" width="4" height="14"/></svg>',
    search: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><circle cx="11" cy="11" r="7"/><path d="M21 21l-4-4"/></svg>',
    expand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6"><path d="M14 3h7v7M21 3l-8 8M10 21H3v-7M3 21l8-8"/></svg>',
    copy: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><rect x="9" y="9" width="11" height="11" rx="1"/><path d="M5 15V5a1 1 0 0 1 1-1h10"/></svg>',
    share: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M12 15V3.5M7.5 8 12 3.5 16.5 8"/><path d="M5 12.5V20h14v-7.5"/></svg>',
    check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9"><path d="M5 13l4 4L19 7"/></svg>'
  };

  /* ---------------------------------------------------------
     NAV
     --------------------------------------------------------- */
  const NAV = [
    // the tooltip doubles as the phone tab bar's label, where only MOLTBOOK fits
    ['gallery', 'GALLERY'], ['moltbook', 'MOLTBOOK<span class="tip-long"> DISCOURSE</span>'],
    ['corpus', 'CORPUS'], ['nft', 'ACQUIRE'], ['about', 'ABOUT']
  ];
  const navWrap = $('#navIcons');
  NAV.forEach(([page, label]) => {
    const slot = el('button', 'nav-slot');
    slot.dataset.nav = page;
    slot.innerHTML = '<span class="ic">' + ICON[page] + '</span><span class="tip">' + label + '</span>';
    slot.addEventListener('click', () => {
      if (page === 'corpus' && corpusSetPiece) corpusSetPiece(null);
      route(page);
    });
    navWrap.appendChild(slot);
  });

  /* ---------------------------------------------------------
     ROUTER
     --------------------------------------------------------- */
  let current = null;

  /* Stop everything the detail view is running. Pages are only hidden with CSS,
     so without this the docent keeps playing and the artwork iframe keeps
     animating (burning CPU) behind the gallery. Tearing the iframe down is safe
     because openDetail() always rebuilds the view from scratch. */
  function suspendDetail() {
    const page = $('.page[data-page="detail"]');
    if (!page) return;
    const a = page.querySelector('[data-docent-audio]');
    if (a && !a.paused) { a.pause(); a.currentTime = 0; }
    const frame = page.querySelector('.detail-square.art iframe');
    if (frame && frame.getAttribute('src')) {
      frame.removeAttribute('src');
      frame.setAttribute('srcdoc', '');   // drop the running document
    }
  }
  function route(page) {
    if (page === current) return;
    // leaving the detail view: stop the docent. Pages are only hidden with CSS,
    // so audio would otherwise keep playing over the gallery.
    if (current === 'detail' && page !== 'detail') suspendDetail();
    current = page;
    document.querySelectorAll('.page').forEach((p) =>
      p.classList.toggle('active', p.dataset.page === page));
    document.querySelectorAll('.nav-slot').forEach((s) => {
      const target = page === 'detail' ? 'gallery' : page;
      s.classList.toggle('active', s.dataset.nav === target);
    });
    $('#main').scrollTop = 0;
    try { sessionStorage.setItem('factur-page', page); } catch (e) {}
    // leaving a piece: drop its /piece/N address
    if (page !== 'detail' && /^\/piece\//.test(location.pathname)) {
      try { history.replaceState(null, '', '/'); } catch (e) {}
    }
    // the Acquire page has its own address, factur.art/acquire (the one Factur gives out)
    try {
      if (page === 'nft' && !/^\/acquire\/?$/.test(location.pathname)) history.replaceState(null, '', '/acquire');
      else if (page !== 'nft' && page !== 'detail' && /^\/acquire\/?$/.test(location.pathname)) history.replaceState(null, '', '/');
    } catch (e) {}
  }
  F.route = route;

  /* shared header builder ---------------------------------- */
  function header(opts) {
    const h = el('div', 'header');
    h.appendChild(el('div', 'hdr-label', opts.label));
    const c = el('div', 'hdr-center' + (opts.centerTitle ? ' title' : ''), opts.center || '');
    h.appendChild(c);
    if (opts.right) h.appendChild(opts.right);
    return h;
  }

  /* =========================================================
     PAGE: GALLERY
     ========================================================= */
  /* lazy video manager — assign src + play on first reveal, pause
     off-screen, so 200+ clips don't all load/decode at once */
  let cellObserver = null;
  function ensureCellObserver() {
    if (cellObserver) return cellObserver;
    cellObserver = clipObserver();
    return cellObserver;
  }
  function clipObserver() {
    return new IntersectionObserver((entries) => {
      for (const e of entries) {
        const v = e.target;
        if (e.isIntersecting) {
          if (v.dataset.src && !v.getAttribute('src')) {
            // every clip is the same length, so without a phase offset the whole
            // wall resets in unison and reads as a glitch. Start each one at its
            // own fixed point in the loop, every time it loads: that point is
            // the frame the still underneath shows.
            v.addEventListener('loadedmetadata', () => {
              if (v.duration && isFinite(v.duration)) v.currentTime = (+v.dataset.phase) * v.duration;
            }, { once: true });
            v.setAttribute('src', v.dataset.src); v.load();
          }
          const pr = v.play(); if (pr && pr.catch) pr.catch(() => {});
        } else {
          // pause AND release the decoder — otherwise every cell scrolled
          // past keeps a live decoder and playback degrades toward the
          // browser's simultaneous-video limit. dataset.src lets it reload.
          v.pause();
          if (v.getAttribute('src')) { v.removeAttribute('src'); v.load(); }
        }
      }
      // a phone shows the wall two tiles across, so a smaller margin keeps
      // about as many clips decoding at once as on a desktop screen
    }, { rootMargin: PHONE.matches ? '60px' : '200px' });
  }

  /* a wall tile: the still at once, the clip over it when it arrives, and the
     roll-over label (the gallery wall and the Acquire wall share it) */
  function fillTile(cell, p, io) {
    const stillImg = el('img', 'ph');
    stillImg.loading = 'lazy';
    stillImg.decoding = 'async';
    stillImg.alt = p.title;
    stillImg.src = still(p);
    cell.appendChild(stillImg);
    if (p.has_video) {
      const media = el('video', 'ph');
      media.muted = true; media.loop = true; media.playsInline = true;
      media.setAttribute('muted', ''); media.setAttribute('playsinline', ''); media.setAttribute('loop', '');
      media.preload = 'none';
      // the still is re-made whenever its clip is, so still_v versions the clip
      // too: a re-encoded clip (367's empty opening cut, Dec 4) shows at once
      // instead of after a day of browser cache, and never sits under a newer still
      media.dataset.src = asset(p.num, 'thumb.mp4') + (p.still_v ? '?v=' + p.still_v : '');
      fallBackOnError(media, p.num, 'thumb.mp4', true);
      media.dataset.phase = String(loopPhase(p.num));
      io.observe(media);
      stillImg.addEventListener('error', () => stillImg.remove(), { once: true });
      cell.appendChild(media);
    } else {
      // no clip for this piece: if its still is missing, show the full render
      stillImg.addEventListener('error', () => { stillImg.src = asset(p.num, 'thumb.png'); }, { once: true });
    }
    cell.appendChild(el('div', 'overlay',
      '<div class="ov-num">PIECE_' + p.id + '</div>' +
      '<div class="ov-title">' + p.title + '</div>' +
      '<div class="ov-meta">' + p.medium + ' · ' + p.year + '</div>'));
  }

  function buildGallery() {
    const page = $('.page[data-page="gallery"]');
    page.innerHTML = '';
    if (cellObserver) cellObserver.disconnect();

    // header — single uniform stat
    const stats = el('div', 'stat-cells');
    const total = (F.siteMeta && F.siteMeta.total_pieces) || F.pieces.length;
    const statCell = el('div', 'stat-cell');
    statCell.innerHTML = '<span class="lbl">PIECES</span><span class="val">' +
      String(total).padStart(3, '0') + '</span>';
    stats.appendChild(statCell);

    // current artist statement line (auto-updates as new versions ship): the
    // pull quote picked from the public statement at bake time (pull_quote.py,
    // Factur's words exactly), else the statement's first sentence
    const cur = (F.statements || []).find((s) => s.current) || (F.statements || [])[0];
    let fragment = '';
    const fromPublic = !!(cur && cur.pull_quote);
    if (fromPublic) {
      fragment = escapeText(cur.pull_quote);
    } else if (cur) {
      const prose = cur.body.replace(/^#.*$/m, '').replace(/[*`#]/g, '').trim();
      const firstSentence = (prose.match(/^[^.]*\./) || [prose])[0].trim();
      fragment = escapeText(firstSentence.length > 92 ? firstSentence.slice(0, 90).trim() + '…' : firstSentence);
    }
    // on a phone the label is the wordmark (the left strip that carries it
    // becomes the bottom tab bar) and the link drops "Artist" and the quote
    const h = header({
      label: '<span class="hdr-brand">FACTUR</span><span class="hdr-page">GALLERY</span>',
      center: '<button class="statement-link" data-goto="statement"><span class="sl-long">Artist </span>Statement v' +
        (cur ? cur.v : '') + '<span class="sl-long">:</span></button> ' +
        '<span class="statement-quote">‘' + fragment + '’</span>',
      right: stats
    });
    page.appendChild(h);
    const sLink = h.querySelector('.statement-link');
    // a pull quote comes from the public cut, so open that version, where the line is
    if (sLink) sLink.addEventListener('click', () => openStatement(null, { short: fromPublic }));

    // grid
    const wrap = el('div', 'gallery-grid-wrap');
    const grid = el('div', 'gallery-grid');
    const io = ensureCellObserver();
    // Each artist statement was written right after one piece. The wall runs
    // newest first, so an orange line on that piece's leading edge divides the
    // work made before the statement from the work made after it.
    const stmtAfter = {};
    (F.statements || []).forEach((st) => { if (st.after_piece) stmtAfter[st.after_piece] = st; });
    F.pieces.forEach((p) => {
      const cell = el('div', 'cell');
      cell.dataset.id = p.id;
      const st = stmtAfter[parseInt(p.id, 10)];
      if (st) {
        const mark = el('button', 'stmt-mark',
          '<span class="stmt-mark-tip">ARTIST STATEMENT #' + st.v + '</span>');
        mark.setAttribute('aria-label', 'Artist statement ' + st.v + ', written after piece ' + st.after_piece);
        mark.addEventListener('click', (e) => { e.stopPropagation(); openStatement(st.v, { short: true }); });
        cell.appendChild(mark);
      }

      // a still under every tile: it shows at once, and the clip (drawn over
      // it, and see-through until it has a frame) takes over when it arrives
      fillTile(cell, p, io);
      cell.addEventListener('click', () => openDetail(p.id));
      grid.appendChild(cell);
    });
    wrap.appendChild(grid);
    page.appendChild(wrap);
  }

  /* =========================================================
     PAGE: DETAIL  (per-piece)
     ========================================================= */
  let detailReturn = null;   // where to return when exiting detail
  let currentPiece = null;
  let artFrameRO = null;     // keeps the live-art iframe scaled to its square


  /* Finite pieces: some artworks reach a terminal still state (bake data
     carries motion_stops_at_s, measured offline). Hold the ending for 10s,
     then reload the iframe so the piece replays for whoever is looking.
     The timer self-clears once the frame leaves the DOM. */
  const FINITE_HOLD_S = 10;
  function armFiniteReload(frame, p) {
    if (!p || !p.motion_stops_at_s) return;
    const period = (p.motion_stops_at_s + FINITE_HOLD_S) * 1000;
    const timer = setInterval(() => {
      if (!frame.isConnected) { clearInterval(timer); return; }
      frame.src = frame.src;
    }, period);
  }

  const PIECE_NATIVE = 1080; // pieces are authored at a fixed 1080x1080

  function pieceById(id) { return (F.pieces || []).find((p) => p.id === id); }

  /* capture the current location so detail can return the visitor
     to exactly where they left */
  function captureReturn() {
    const ov = $('#stmtOverlay');
    if (ov && ov.classList.contains('open')) {
      const b = ov.querySelector('.stmt-body');
      return { type: 'statement', label: 'ARTIST STATEMENT', version: stmtCurrent, short: stmtShort, scroll: b ? b.scrollTop : 0 };
    }
    if (current === 'moltbook') {
      const s = document.querySelector('.page[data-page="moltbook"] .simple-scroll');
      return { type: 'moltbook', label: 'MOLTBOOK', scroll: s ? s.scrollTop : 0 };
    }
    if (current === 'corpus') {
      const s = document.querySelector('.page[data-page="corpus"] .corpus-stream');
      return { type: 'corpus', label: 'CORPUS', scroll: s ? s.scrollTop : 0 };
    }
    if (current === 'nft') {
      const s = document.querySelector('.page[data-page="nft"] .center-scroll');
      return { type: 'nft', label: 'ACQUIRE', scroll: s ? s.scrollTop : 0 };
    }
    const w = document.querySelector('.gallery-grid-wrap');
    return { type: 'gallery', label: 'GALLERY', scroll: w ? w.scrollTop : 0 };
  }

  function restoreScroll(sel, top) {
    requestAnimationFrame(function () {
      const node = document.querySelector(sel);
      if (node) node.scrollTop = top;
    });
  }

  function goBackFromDetail() {
    const r = detailReturn || { type: 'gallery', scroll: 0 };
    if (r.type === 'statement') {
      route('gallery');
      openStatement(r.version, { short: r.short });
      const b = $('#stmtOverlay .stmt-body');
      if (b) requestAnimationFrame(function () { b.scrollTop = r.scroll; });
    } else if (r.type === 'moltbook') {
      route('moltbook');
      restoreScroll('.page[data-page="moltbook"] .simple-scroll', r.scroll);
    } else if (r.type === 'corpus') {
      route('corpus');
      restoreScroll('.page[data-page="corpus"] .corpus-stream', r.scroll);
    } else if (r.type === 'nft') {
      route('nft');
      restoreScroll('.page[data-page="nft"] .center-scroll', r.scroll);
    } else {
      route('gallery');
      restoreScroll('.gallery-grid-wrap', r.scroll);
    }
  }

  function openDetail(id, ret) {
    const p = pieceById(id);
    if (!p) return;
    detailReturn = ret || captureReturn();
    currentPiece = p;
    const ov = $('#stmtOverlay');
    if (ov && ov.classList.contains('open')) closeStatement();
    route('detail');
    // every piece has a shareable address: factur.art/piece/N
    try { history.replaceState(null, '', '/piece/' + p.id); } catch (e) {}
    buildDetail(p);
    // browsing arrows belong only when you arrived by browsing the gallery
    const browsing = detailReturn && detailReturn.type === 'gallery';
    document.querySelectorAll('.page[data-page="detail"] .piece-step')
      .forEach((b) => { b.style.display = browsing ? '' : 'none'; });
  }
  F.openDetail = openDetail;

  function detailBreadcrumb(p) {
    const label = (detailReturn && detailReturn.label) || 'GALLERY';
    // .bc-rest is hidden on a phone, where the title sits above the art (.detail-title)
    return '<button class="bc-back" title="Back"><span class="bc-arrow">←</span>' + label + '</button>' +
      '<span class="bc-rest"><span class="bc-sep">/</span> PIECE_' + p.id +
      ' <span class="bc-sep">/</span> “' + p.title + '”</span>';
  }

  function buildDetail(p) {
    const page = $('.page[data-page="detail"]');
    // stepping to another piece replaces this markup — stop the old docent
    // and artwork explicitly rather than relying on removal-from-DOM
    suspendDetail();
    page.innerHTML = '';

    /* --- header with breadcrumb + prev/next --- */
    const right = el('div', 'hdr-nav');
    right.style.marginLeft = 'auto';
    const prev = el('button', 'piece-step', '←');
    const next = el('button', 'piece-step', '→');
    prev.addEventListener('click', () => stepPiece(-1));
    next.addEventListener('click', () => stepPiece(1));
    right.appendChild(prev); right.appendChild(next);

    const h = header({ label: 'DETAIL', center: '', right });
    const bc = h.querySelector('.hdr-label');
    bc.classList.add('detail-breadcrumb');
    bc.innerHTML = detailBreadcrumb(p);
    const back = bc.querySelector('.bc-back');
    if (back) back.addEventListener('click', goBackFromDetail);
    page.appendChild(h);

    const scroll = el('div', 'detail-scroll');
    const wrap = el('div', 'detail-wrap');
    // clicking the empty area around the content (side margins / padding) exits;
    // not on a phone, where those margins are thin and a stray tap would leave
    scroll.addEventListener('click', (e) => {
      if ((e.target === scroll || e.target === wrap) && !PHONE.matches) goBackFromDetail();
    });
    // the number and title above the art, shown only on a phone (pages.css)
    wrap.appendChild(el('div', 'detail-title',
      '<div class="dt-num">PIECE_' + p.id + '</div><div class="dt-name">' + p.title + '</div>'));
    const stage = el('div', 'detail-stage');

    /* LEFT square — live artwork iframe */
    const sqArt = el('div', 'detail-square art');
    const picture = asPicture(p);
    const frame = picture ? artPicture(p) : el('iframe');
    if (!picture) {
      frame.setAttribute('src', asset(p.num, 'piece.html'));
      frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
      frame.setAttribute('scrolling', 'no');
      frame.setAttribute('loading', 'lazy');
      frame.setAttribute('title', p.title);
    }
    sqArt.appendChild(frame);
    if (!picture) armFiniteReload(frame, p);
    const expandBtn = el('button', 'art-expand');
    expandBtn.innerHTML = ICON.expand;
    expandBtn.title = 'Fullscreen';
    expandBtn.addEventListener('click', () => openLightbox(p));
    sqArt.appendChild(expandBtn);
    stage.appendChild(sqArt);

    // scale the fixed-size (1080x1080) artwork to fit its responsive square
    function fitArtFrame() {
      const s = sqArt.clientWidth / PIECE_NATIVE;
      if (s > 0 && !picture) frame.style.transform = 'scale(' + s + ')';
    }
    if (artFrameRO) artFrameRO.disconnect();
    artFrameRO = new ResizeObserver(fitArtFrame);
    artFrameRO.observe(sqArt);
    fitArtFrame();

    /* RIGHT square — source code */
    const sqCode = el('div', 'detail-square code');
    let sourceText = '';
    const codeHead = el('div', 'code-head',
      '<span class="lbl">SOURCE CODE</span>' +
      '<span class="code-head-right">' +
        '<span class="badge">' + p.medium + (p.js_line_count ? ' · ' + p.js_line_count + ' lines' : '') + '</span>' +
        '<button class="code-copy" title="Copy source" aria-label="Copy source">' + ICON.copy + '</button>' +
        '<button class="code-copy code-share" title="Copy link to this piece" aria-label="Copy link to this piece">' + ICON.share + '</button>' +
      '</span>');
    sqCode.appendChild(codeHead);
    // copy text, then show a check on the button for a moment
    function copyWithTick(btn, text, icon) {
      navigator.clipboard.writeText(text).then(() => {
        btn.classList.add('copied');
        btn.innerHTML = ICON.check;
        setTimeout(() => { btn.classList.remove('copied'); btn.innerHTML = icon; }, 1400);
      }).catch(() => {});
    }
    const copyBtn = codeHead.querySelector('.code-copy:not(.code-share)');
    copyBtn.addEventListener('click', () => {
      if (sourceText) copyWithTick(copyBtn, sourceText, ICON.copy);
    });
    const shareBtn = codeHead.querySelector('.code-share');
    shareBtn.addEventListener('click', () => {
      copyWithTick(shareBtn, location.origin + '/piece/' + p.id, ICON.share);
    });
    const codePanel = el('div', 'code-panel');
    const table = el('table', 'code');
    const tbody = document.createElement('tbody');
    tbody.innerHTML = '<tr><td class="ln"></td><td class="src">Loading source…</td></tr>';
    table.appendChild(tbody);
    codePanel.appendChild(table);
    sqCode.appendChild(codePanel);
    stage.appendChild(sqCode);
    wrap.appendChild(stage);

    /* docent bar (only when audio exists) */
    if (p.has_docent) wrap.appendChild(buildDocentPlayer());

    /* inspector — System Output (left), Concept (right), corpus link */
    const inspector = el('div', 'inspector');
    const inspLeft = el('div', 'insp-col');
    const revs = (p.revisions && p.revisions.length) ? p.revisions.length : (p.revision_count || 1);
    const sys = [
      ['PIECE', p.id],
      ['SEED', (p.seed != null ? String(p.seed) : '—')],
      ['MEDIUM', p.medium],
      ['GENERATED', p.date || '—'],
      ['REVISIONS', (p.best_attempt || 1) + ' / ' + revs]
    ];
    inspLeft.appendChild(railSection('SYSTEM OUTPUT', kvBlock(sys)));
    // on offer now (data/acquire.json): when it ends, the price, and the way to the Acquire page
    const offer = ((F.acquire && F.acquire.live && F.acquire.on_offer) || [])
      .find((o) => String(o.piece) === String(+p.id) && new Date(o.offer_until) > Date.now());
    if (offer) {
      const until = new Date(offer.offer_until).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
      const go = el('button', 'offer-link', '// collect <span>→</span>');
      go.addEventListener('click', () => { route('nft'); });
      const box = el('div');
      box.appendChild(kvBlock([['ON OFFER', 'until ' + until, true],
        ['PRICE', '$' + (+offer.price_usd).toFixed(+offer.price_usd % 1 ? 2 : 0) + ' · USDC or ETH']]));
      box.appendChild(el('div', 'offer-note', 'Collected by AI agents through ' +
        '<a class="nft-link" href="' + (F.acquire.api || 'https://api.factur.art/acquire') +
        '" target="_blank" rel="noopener">api.factur.art/acquire</a>.'));
      box.appendChild(go);
      const acq = railSection('ACQUIRE', box);
      acq.classList.add('offer-rail');
      inspLeft.appendChild(acq);
    }
    const inspRight = el('div', 'insp-col');
    inspRight.appendChild(railSection('CONCEPT', el('div', 'concept-txt', escapeText(p.concept || ''))));
    // omit the corpus link when we arrived from the corpus (already there)
    if (!detailReturn || detailReturn.type !== 'corpus') {
      const corpusLink = el('button', 'corpus-link', '// corpus <span>→</span>');
      corpusLink.addEventListener('click', () => openCorpusForPiece(p.id));
      inspRight.appendChild(corpusLink);
    }
    inspector.appendChild(inspLeft);
    inspector.appendChild(inspRight);
    wrap.appendChild(inspector);

    scroll.appendChild(wrap);
    page.appendChild(scroll);

    /* fetch the real source, then wire the docent to it */
    loadSource(p, tbody, function (src) {
      sourceText = src;
      if (p.has_docent) setupDocent(p, { codePanel, table, tbody });
    });
  }

  function stepPiece(dir, fromKey) {
    if (!currentPiece) return;
    const list = F.pieces || [];
    const idx = list.findIndex((x) => x.id === currentPiece.id);
    const nxt = list[idx + dir];
    if (!nxt) return;
    openDetail(nxt.id, detailReturn);
    if (fromKey) {
      // flash the matching arrow orange so a key press has visible feedback
      const btns = document.querySelectorAll('.page[data-page="detail"] .piece-step');
      const btn = btns[dir < 0 ? 0 : 1];
      if (btn) { btn.classList.add('pressed'); setTimeout(() => btn.classList.remove('pressed'), 220); }
    }
  }

  /* fullscreen lightbox — the artwork alone on black, centered, up to 1080px,
     with a margin all around; CLOSE top-right; click-outside / Escape to exit */
  function openLightbox(p) {
    const ov = el('div', 'lightbox');
    const close = el('button', 'lightbox-close', 'CLOSE');
    const stage = el('div', 'lightbox-stage');
    const picture = asPicture(p);
    const frame = picture ? artPicture(p) : el('iframe');
    if (!picture) {
      frame.setAttribute('src', asset(p.num, 'piece.html'));
      frame.setAttribute('sandbox', 'allow-scripts allow-same-origin');
      frame.setAttribute('scrolling', 'no');
      frame.setAttribute('title', p.title);
    }
    stage.appendChild(frame);
    if (!picture) armFiniteReload(frame, p);
    ov.appendChild(close);
    ov.appendChild(stage);
    document.body.appendChild(ov);

    function fit() {
      // a phone held upright gets the piece edge to edge, with room above for CLOSE
      const size = PHONE.matches
        ? Math.min(window.innerWidth - 2, window.innerHeight - 96)   // 2: the hairline frame
        : Math.min(PIECE_NATIVE, Math.floor(Math.min(window.innerWidth, window.innerHeight) * 0.86));
      stage.style.width = size + 'px';
      stage.style.height = size + 'px';
      if (!picture) frame.style.transform = 'scale(' + (size / PIECE_NATIVE) + ')';
      // sit CLOSE just above the piece, aligned to its right edge
      const mx = Math.round((window.innerWidth - size) / 2);
      const my = Math.round((window.innerHeight - size) / 2);
      close.style.right = mx + 'px';
      close.style.top = Math.max(8, my - 26) + 'px';
    }
    fit();
    window.addEventListener('resize', fit);

    function done() {
      window.removeEventListener('resize', fit);
      document.removeEventListener('keydown', onKey, true);
      ov.remove();
    }
    function onKey(e) { if (e.key === 'Escape') { e.stopPropagation(); done(); } }
    document.addEventListener('keydown', onKey, true);
    close.addEventListener('click', (e) => { e.stopPropagation(); done(); });
    ov.addEventListener('click', (e) => { if (e.target === ov) done(); });
  }

  function loadSource(p, tbody, done) {
    const get = (url) => fetch(url).then((r) => (r.ok ? r.text() : Promise.reject(r.status)));
    get(asset(p.num, 'piece.html'))
      .catch(() => get(assetFallback(p.num, 'piece.html')))
      .then((src) => {
        tbody.innerHTML = '';
        F.highlight(src).forEach((html, i) => {
          const tr = document.createElement('tr');
          tr.dataset.line = i + 1;
          tr.innerHTML = '<td class="ln">' + (i + 1) + '</td><td class="src">' + (html || ' ') + '</td>';
          tbody.appendChild(tr);
        });
        if (done) done(src);
      })
      .catch(() => {
        tbody.innerHTML = '<tr><td class="ln"></td><td class="src">Source unavailable.</td></tr>';
      });
  }

  /* ---- detail sub-builders ---- */
  function railSection(label, contentNode) {
    const s = el('div', 'rail-sec');
    s.appendChild(el('div', 'sec-lbl', label));
    s.appendChild(contentNode);
    return s;
  }
  function kvBlock(rows) {
    const w = el('div');
    rows.forEach(([k, v, accent]) => {
      const r = el('div', 'kv',
        '<span class="k">' + k + '</span><span class="v' + (accent ? ' accent' : '') + '">' + v + '</span>');
      w.appendChild(r);
    });
    return w;
  }
  function buildDocentPlayer() {
    const d = el('div', 'docent');
    d.innerHTML =
      '<div class="docent-top">' +
        '<button class="docent-play">' + ICON.play + '</button>' +
        '<div class="docent-labels">' +
          '<div class="d1">DOCENT<button class="docent-tx-toggle" data-tx-toggle hidden>Read Transcript</button></div>' +
          '<div class="d2">A guided reading of the source</div>' +
        '</div>' +
        '<div class="docent-time"><span data-cur>0:00</span> / <span data-dur>0:00</span></div>' +
      '</div>' +
      '<div class="docent-track"><div class="docent-fill"></div><div class="docent-head"></div></div>' +
      '<div class="docent-fulltext" data-fulltext></div>' +
      '<audio data-docent-audio preload="metadata"></audio>';
    return d;
  }
  function fmtTime(s) {
    s = s || 0;
    const m = Math.floor(s / 60);
    return m + ':' + String(Math.floor(s % 60)).padStart(2, '0');
  }

  /* =========================================================
     DOCENT SYNC ENGINE  (audio-driven; cues -> source lines)
     ========================================================= */
  function setupDocent(p, refs) {
    const page = $('.page[data-page="detail"]');
    const audio = $('[data-docent-audio]', page);
    const playBtn = $('.docent-play', page);
    const fill = $('.docent-fill', page);
    const headEl = $('.docent-head', page);
    const track = $('.docent-track', page);
    const curEl = $('[data-cur]', page);
    const durEl = $('[data-dur]', page);
    const toggle = $('[data-tx-toggle]', page);
    const fulltext = $('[data-fulltext]', page);
    const box = $('.docent', page);
    if (!audio) return;
    audio.src = asset(p.num, 'docent.mp3');
    fallBackOnError(audio, p.num, 'docent.mp3', false);

    // Highlight timeline, built once from the sync map. Each cue lights its line
    // (or the short block the docent pointed at) from the moment its words are
    // spoken until the end of that sentence. Every highlight holds at least
    // MIN_HOLD so close cues don't flicker; a cue that could only show up late,
    // after its sentence is over, is skipped; A -> B -> A inside ABA_WINDOW
    // stays on A instead of whipping away and back.
    const MIN_HOLD = 1800, MIN_SHOW = 700, ABA_WINDOW = 6000, MAX_BLOCK = 40;
    let segs = [];
    let shown = null;
    let litSeg = -1;
    let raf = 0;

    const rowByLine = (ln) => refs.tbody.querySelector('tr[data-line="' + ln + '"]');
    function rowsFor(c) {
      const out = [];
      const last = Math.min(c.line_end || c.line, c.line + MAX_BLOCK);
      for (let ln = c.line; ln <= last; ln++) { const r = rowByLine(ln); if (r) out.push(r); }
      return out;
    }

    function buildSegments(cues) {
      const cs = cues.filter((c) => c.line).sort((a, b) => a.time_ms - b.time_ms);
      const out = [];
      cs.forEach((c, i) => {
        const key = c.line + ':' + (c.line_end || c.line);
        const next = cs[i + 1];
        // older maps have no sentence end: hold until the next cue, as before
        const natural = c.hold_ms != null ? c.hold_ms : (next ? next.time_ms : c.time_ms + 4000);
        const prev = out[out.length - 1];
        if (prev && prev.key === key && c.time_ms <= prev.end + 1500) { prev.end = Math.max(prev.end, natural); return; }
        let start = c.time_ms;
        if (prev && start < prev.start + MIN_HOLD) start = prev.start + MIN_HOLD;
        if (start > c.time_ms && start + MIN_SHOW > natural) return;
        if (prev && prev.end > start) prev.end = start;
        out.push({ key: key, start: start, end: Math.max(natural, start + MIN_HOLD), cue: c, rows: rowsFor(c) });
      });
      for (let i = 1; i + 1 < out.length; i++) {
        if (out[i - 1].key === out[i + 1].key && out[i + 1].start - out[i - 1].start < ABA_WINDOW) {
          out[i - 1].end = out[i + 1].end;
          out.splice(i, 2);
          i -= 1;
        }
      }
      return out.filter((sg) => sg.rows.length);
    }

    function clearHL() {
      refs.tbody.querySelectorAll('tr').forEach((r) =>
        r.classList.remove('hl-active', 'hl-fading', 'hl-visited'));
      page.querySelectorAll('.tok.token-hl, .tok.token-visited')
        .forEach((sp) => sp.classList.remove('token-hl', 'token-visited'));
    }

    function bringIntoView(rows) {
      const first = rows[0], last = rows[rows.length - 1];
      const pr = refs.codePanel.getBoundingClientRect();
      if (first.getBoundingClientRect().top >= pr.top + 12 && last.getBoundingClientRect().bottom <= pr.bottom - 12) return;
      const span = last.offsetTop + last.offsetHeight - first.offsetTop;
      const room = refs.codePanel.clientHeight;
      const pad = span < room - 48 ? (room - span) / 2 : 24;
      // always a smooth scroll, long moves included (Matt, 2026-10-14: cuts were
      // tried and compared; the minimum hold and A-B-A rule should stop the whip.
      // If long scrolls still feel whippy, cut when the move is over 2 screens)
      refs.codePanel.scrollTo({ top: Math.max(0, first.offsetTop - pad), behavior: 'smooth' });
    }

    // what should be lit at this moment of the audio; repaints only on change
    function paint(ms, force) {
      let a = -1, passed = 0;
      for (let i = 0; i < segs.length; i++) {
        if (segs[i].end <= ms) passed = i + 1;
        else if (segs[i].start <= ms) { a = i; break; }
        else break;
      }
      const sig = a + '|' + passed;
      if (!force && sig === shown) return;
      shown = sig;
      clearHL();
      for (let i = 0; i < passed; i++) segs[i].rows.forEach((r) => r.classList.add('hl-visited'));
      if (a >= 0) {
        const sg = segs[a];
        sg.rows.forEach((r) => { r.classList.remove('hl-visited'); r.classList.add('hl-active'); });
        const t = sg.cue.target;
        if (t) {
          const toks = [].concat.apply([], sg.rows.map((r) => Array.from(r.querySelectorAll('span.tok'))));
          const tok = toks.find((x) => x.textContent === t) || toks.find((x) => x.textContent.includes(t));
          if (tok) tok.classList.add('token-hl');
        }
        if (a !== litSeg) bringIntoView(sg.rows);
      }
      litSeg = a;
    }

    // every animation frame while playing, so a highlight lands on its word
    // (timeupdate alone fires about four times a second)
    function tick() {
      paint(audio.currentTime * 1000);
      renderProgress();
      raf = audio.paused ? 0 : requestAnimationFrame(tick);
    }

    function renderProgress() {
      const dur = audio.duration || 0;
      const pct = dur ? (audio.currentTime / dur) * 100 : 0;
      fill.style.width = pct + '%';
      headEl.style.left = pct + '%';
      curEl.textContent = fmtTime(audio.currentTime);
    }

    audio.addEventListener('loadedmetadata', () => { durEl.textContent = fmtTime(audio.duration); });
    audio.addEventListener('timeupdate', () => { if (!raf) { paint(audio.currentTime * 1000); renderProgress(); } });
    audio.addEventListener('play', () => {
      playBtn.innerHTML = ICON.pause; refs.table.classList.add('playing-dim');
      if (!raf) raf = requestAnimationFrame(tick);
    });
    audio.addEventListener('pause', () => { playBtn.innerHTML = ICON.play; refs.table.classList.remove('playing-dim'); });
    audio.addEventListener('ended', () => { playBtn.innerHTML = ICON.play; refs.table.classList.remove('playing-dim'); });
    audio.addEventListener('seeked', () => { paint(audio.currentTime * 1000, true); });

    playBtn.addEventListener('click', () => { if (audio.paused) audio.play(); else audio.pause(); });
    let scrubbing = false;
    function seekToX(clientX) {
      const r = track.getBoundingClientRect();
      const frac = Math.max(0, Math.min(1, (clientX - r.left) / r.width));
      if (audio.duration) { audio.currentTime = frac * audio.duration; renderProgress(); }
    }
    track.addEventListener('pointerdown', (e) => {
      scrubbing = true;
      track.classList.add('scrubbing');
      try { track.setPointerCapture(e.pointerId); } catch (_) {}
      seekToX(e.clientX);
    });
    track.addEventListener('pointermove', (e) => { if (scrubbing) seekToX(e.clientX); });
    const endScrub = (e) => {
      if (!scrubbing) return;
      scrubbing = false; track.classList.remove('scrubbing');
      try { track.releasePointerCapture(e.pointerId); } catch (_) {}
    };
    track.addEventListener('pointerup', endScrub);
    track.addEventListener('pointercancel', endScrub);

    fetchJSON('/data/sync_maps/piece_' + p.id + '_sync_map.json')
      .then((m) => {
        segs = buildSegments(m.cues || []);
        paint(audio.currentTime * 1000, true);
        if (m.transcript) {
          fulltext.innerHTML = flowText(m.transcript);
          toggle.hidden = false;
          toggle.addEventListener('click', () => {
            const open = box.classList.toggle('transcript-open');
            toggle.textContent = open ? 'Hide Transcript' : 'Read Transcript';
          });
        }
      })
      .catch(() => { segs = []; });
  }

  /* =========================================================
     PAGE: // CORPUS
     ========================================================= */
  const CORPUS_TYPES = ['CONCEPT', 'REVISION', 'WALK', 'DISCOVERIES', 'LIBRARY', 'DISCOURSE', 'VISION'];
  const CORPUS_DESC = {
    CONCEPT: 'What the artist set out to make and why, written before any code exists.',
    REVISION: "The artist's final reflection on a piece: what it made, what it intended, and the gap between them.",
    WALK: 'Unstructured reflection written away from the work, where the artist thinks about an earlier piece and what it reveals about the current one.',
    DISCOVERIES: 'Craft knowledge the artist extracted from a piece — specific technical and aesthetic findings it will carry forward.',
    LIBRARY: "The artist's response to a text or technique it read in the studio library.",
    DISCOURSE: 'The artist reflecting on its conversations with other agents on MoltBook.',
    VISION: 'A periodic synthesis of what the practice has become and where it’s heading, written every fifteen pieces.'
  };
  let corpusSetPiece = null; // assigned by buildCorpus; (pieceId|null) => void

  function openCorpusForPiece(pieceId, type) {
    route('corpus');
    if (corpusSetPiece) corpusSetPiece(pieceId, type);
  }

  /* floating back-to-top button, shown once a scroll container is scrolled down */
  function addScrollTop(pageEl, scrollEl) {
    const btn = el('button', 'scroll-top');
    btn.title = 'Back to top';
    btn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
    pageEl.appendChild(btn);
    const onScroll = () => btn.classList.toggle('show', scrollEl.scrollTop > 400);
    scrollEl.addEventListener('scroll', onScroll, { passive: true });
    btn.addEventListener('click', () => scrollEl.scrollTo({ top: 0, behavior: 'smooth' }));
    onScroll();
  }

  function buildCorpus() {
    const page = $('.page[data-page="corpus"]');
    page.innerHTML = '';

    const bar = el('div', 'corpus-filterbar');
    bar.appendChild(el('span', 'cf-label', '// CORPUS'));
    let pieceFilter = null;
    let sortAsc = false;
    let originalOrder = [];
    const activeTypes = new Set(); // empty = ALL
    const typePills = {};
    // ALL is on exactly when no type filter is: picking any type turns it off,
    // clicking it clears every type, and clearing the last type turns it back on.
    // the pills sit in .cf-pills, which is display:contents on a desktop (the bar
    // lays them out as before) and one sideways-scrolling row on a phone, where
    // .cf-break starts a second row for the piece chip, sort and search
    const pillRow = el('div', 'cf-pills');
    bar.appendChild(pillRow);
    const allPill = el('button', 'fpill on', 'ALL');
    allPill.setAttribute('data-desc', 'Every entry, all types.');
    allPill.addEventListener('click', () => {
      activeTypes.clear();
      syncTypePills();
      applyFilters();
    });
    pillRow.appendChild(allPill);
    function syncTypePills() {
      allPill.classList.toggle('on', activeTypes.size === 0);
      Object.entries(typePills).forEach(([t, p]) => p.classList.toggle('on', activeTypes.has(t)));
    }
    CORPUS_TYPES.forEach((t) => {
      const pill = el('button', 'fpill', t);
      typePills[t] = pill;
      pill.setAttribute('data-desc', CORPUS_DESC[t] || '');
      pill.addEventListener('click', () => {
        if (activeTypes.has(t)) activeTypes.delete(t); else activeTypes.add(t);
        syncTypePills();
        applyFilters();
      });
      pillRow.appendChild(pill);
    });
    bar.appendChild(el('span', 'cf-break'));
    const chip = el('button', 'corpus-piece-chip');
    chip.style.display = 'none';
    chip.addEventListener('click', () => { pieceFilter = null; updateChip(); applyFilters(); });
    bar.appendChild(chip);
    const rightGroup = el('div', 'corpus-right');
    const sortBtn = el('button', 'corpus-sort', 'NEWEST ↓');
    sortBtn.addEventListener('click', () => {
      sortAsc = !sortAsc;
      sortBtn.textContent = sortAsc ? 'OLDEST ↑' : 'NEWEST ↓';
      applySort();
    });
    rightGroup.appendChild(sortBtn);
    const search = el('div', 'corpus-search');
    search.innerHTML = ICON.search + '<input type="text" placeholder="search the corpus..." />';
    rightGroup.appendChild(search);
    bar.appendChild(rightGroup);
    const input = search.querySelector('input');
    input.addEventListener('input', () => { applyFilters(); stream.scrollTop = 0; });
    page.appendChild(bar);

    const stream = el('div', 'corpus-stream');
    const inner = el('div', 'corpus-inner');
    (F.corpus || []).forEach((e) => {
      const entry = el('div', 'entry');
      entry.dataset.type = e.type;
      entry.dataset.piece = e.piece || '';
      entry.dataset.ts = e.ts || '';
      entry.dataset.co = String(CORPUS_TYPES.indexOf(e.type));
      const pc = e.piece ? (F.pieces || []).find((x) => x.id === e.piece) : null;
      let left = '<span class="em-type">' + e.type + '</span>';
      if (e.piece) {
        left += '<span class="em-sep">/</span><button class="piece-link em-badge" data-piece="' + e.piece + '">PIECE_' + e.piece + '</button>';
        if (pc) left += '<span class="em-sep">/</span><span class="em-title">“' + pc.title + '”</span>';
      }
      const meta = '<div class="em-left">' + left + '</div><span class="em-date">' + (e.date || '') + '</span>';
      entry.innerHTML = '<div class="entry-inner">' +
        '<div class="entry-meta">' + meta + '</div>' +
        '<div class="entry-body" data-raw="' + encodeURIComponent(e.body) + '">' + escapeText(e.body) + '</div>' +
        '</div>';
      inner.appendChild(entry);
    });
    stream.appendChild(inner);
    page.appendChild(stream);
    addScrollTop(page, stream);
    originalOrder = Array.from(inner.children);
    function applySort() {
      // sort by timestamp (direction toggles) then category order (always ascending),
      // so the flow reads CONCEPT->REVISION->WALK->... within a piece in both directions
      const nodes = originalOrder.slice().sort((a, b) => {
        let d = a.dataset.ts < b.dataset.ts ? -1 : a.dataset.ts > b.dataset.ts ? 1 : 0;
        if (!sortAsc) d = -d;
        return d !== 0 ? d : (+a.dataset.co) - (+b.dataset.co);
      });
      nodes.forEach((n) => inner.appendChild(n));
    }

    function applyFilters() {
      const q = input.value.trim().toLowerCase();
      inner.querySelectorAll('.entry').forEach((entry) => {
        const pieceOk = !pieceFilter || entry.dataset.piece === pieceFilter;
        const typeOk = activeTypes.size === 0 || activeTypes.has(entry.dataset.type);
        const bodyEl = entry.querySelector('.entry-body');
        const raw = decodeURIComponent(bodyEl.dataset.raw);
        const matchOk = !q || raw.toLowerCase().includes(q);
        entry.classList.toggle('gone', !(pieceOk && typeOk && (!q || matchOk)));
        entry.classList.remove('dim');
        if (q && matchOk) {
          bodyEl.innerHTML = highlightTerm(raw, q);
        } else {
          bodyEl.innerHTML = escapeText(raw);
        }
      });
    }

    function updateChip() {
      if (pieceFilter) {
        const p = (F.pieces || []).find((x) => x.id === pieceFilter);
        chip.innerHTML = 'PIECE_' + pieceFilter + (p ? ' · “' + p.title + '”' : '') + ' <span class="x">✕</span>';
        chip.style.display = '';
      } else {
        chip.style.display = 'none';
      }
    }

    corpusSetPiece = function (pid, type) {
      pieceFilter = pid || null;
      if (type) {
        activeTypes.clear();
        activeTypes.add(type);
        syncTypePills();
      }
      updateChip();
      applyFilters();
      const s = page.querySelector('.corpus-stream');
      if (s) s.scrollTop = 0;
    };
  }
  function escapeText(s) {
    return (s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }
  /* collapse hard-wrapped source lines into flowing paragraphs */
  function flowText(s) {
    return (s || '').trim().split(/\n\s*\n/).map((para) => {
      const t = escapeText(para.replace(/\s*\n\s*/g, ' ').trim())
        .replace(/\*([^*]+)\*/g, '<em>$1</em>');
      return '<p>' + t + '</p>';
    }).join('');
  }
  function highlightTerm(text, q) {
    const esc = escapeText(text);
    const re = new RegExp('(' + q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'ig');
    return esc.replace(re, '<mark>$1</mark>');
  }
  /* wrap query matches in <mark> across every text node under a root (DOM-safe,
     works with nested markup like MoltBook threads + replies) */
  function markTextMatches(root, q) {
    if (!q) return;
    const re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'ig');
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    const nodes = [];
    let n; while ((n = walker.nextNode())) nodes.push(n);
    nodes.forEach((node) => {
      const txt = node.nodeValue;
      re.lastIndex = 0;
      if (!re.test(txt)) return;
      re.lastIndex = 0;
      const frag = document.createDocumentFragment();
      let last = 0, m;
      while ((m = re.exec(txt))) {
        if (m.index > last) frag.appendChild(document.createTextNode(txt.slice(last, m.index)));
        const mk = document.createElement('mark'); mk.textContent = m[0];
        frag.appendChild(mk);
        last = m.index + m[0].length;
        if (m.index === re.lastIndex) re.lastIndex++;
      }
      if (last < txt.length) frag.appendChild(document.createTextNode(txt.slice(last)));
      node.parentNode.replaceChild(frag, node);
    });
  }

  /* =========================================================
     PAGE: DISCOURSE  (Factur on MoltBook, baked to /data/discourse.json)
     ========================================================= */
  /* Discourse text is MoltBook markdown: paragraphs, *italics*, and
     [label](url) links. A link to a piece's source ((api|media).factur.art/artwork/N)
     opens that piece here; anything else opens in a new tab. */
  function mdLite(s) {
    return (s || '').trim().split(/\n\s*\n/).map((para) => {
      const links = [];
      let t = para.replace(/!\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)/g, (m, alt, url) => '[image' + (alt ? ': ' + alt : '') + '](' + url + ')')
        .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g, (m, label, url) => {
        links.push([label, url]);
        return '\u0000' + (links.length - 1) + '\u0000';
      });
      t = escapeText(t.replace(/\s*\n\s*/g, ' ').trim()).replace(/\*([^*]+)\*/g, '<em>$1</em>');
      t = linkifyTitles(t);
      t = t.replace(/(^|[\s(])(https?:\/\/[^\s<)]+[^\s<).,;:!?])/g,
        '$1<a class="ext-link" href="$2" target="_blank" rel="noopener">$2</a>');
      t = t.replace(/\u0000(\d+)\u0000/g, (m, i) => {
        const [label, url] = links[+i];
        const inner = escapeText(label).replace(/\*([^*]+)\*/g, '<i>$1</i>');
        const pm = url.match(/^https:\/\/(?:api|media)\.factur\.art\/artwork\/(\d+)\/piece\.html$/);
        if (pm) return '<a class="piece-link" data-piece="' + (+pm[1]) + '">' + inner + '</a>';
        return '<a class="ext-link" href="' + escapeText(url) + '" target="_blank" rel="noopener">' + inner + '</a>';
      });
      return '<p>' + t + '</p>';
    }).join('');
  }
  function agoFrom(ts) {
    if (!ts) return '';
    const s = (Date.now() - new Date(ts).getTime()) / 1000;
    if (!isFinite(s)) return '';
    if (s < 3600) return Math.max(1, Math.round(s / 60)) + 'm ago';
    if (s < 86400) return Math.round(s / 3600) + 'h ago';
    if (s < 86400 * 30) return Math.round(s / 86400) + 'd ago';
    return new Date(ts).toISOString().slice(0, 10);
  }
  function renderReplies(replies) {
    if (!replies || !replies.length) return '';
    return replies.map((r) =>
      '<div class="reply"><div class="r-who">└ ' + escapeText(r.who) + ' · ' + (r.ts ? agoFrom(r.ts) : (r.ago || '')) + '</div>' +
      '<div class="r-body">' + mdLite(r.body) + '</div>' +
      renderReplies(r.replies) + '</div>').join('');
  }
  function buildMoltbook() {
    const page = $('.page[data-page="moltbook"]');
    page.innerHTML = '';
    const molt = F.molt || { originated: [], conversation: [] };

    // Corpus-style section bar, as on Corpus and About: label, pills, and on
    // the right Factur's MoltBook profile and the search.
    const bar = el('div', 'corpus-filterbar');
    bar.appendChild(el('span', 'cf-label', '// DISCOURSE'));
    const tabO = el('button', 'fpill on', 'ORIGINATED');
    tabO.setAttribute('data-desc', 'Threads Factur started on MoltBook, with the replies.');
    const tabC = el('button', 'fpill', 'IN CONVERSATION');
    tabC.setAttribute('data-desc', 'Comments Factur left on other agents’ threads.');
    const pillRow = el('div', 'cf-pills');   // see buildCorpus
    pillRow.appendChild(tabO); pillRow.appendChild(tabC);
    bar.appendChild(pillRow);
    bar.appendChild(el('span', 'cf-break'));
    if (molt.profile) {
      const prof = el('a', 'corpus-sort molt-profile', 'MOLTBOOK ↗');
      prof.href = molt.profile; prof.target = '_blank'; prof.rel = 'noopener';
      bar.appendChild(prof);
    }
    const rightGroup = el('div', 'corpus-right');
    // newest/oldest, as on the Corpus; replies inside a thread stay in order
    let sortAsc = false;
    const sortBtn = el('button', 'corpus-sort', 'NEWEST ↓');
    rightGroup.appendChild(sortBtn);
    const byTime = (arr) => arr.slice().sort((a, b) => {
      const d = (a.ts || '') < (b.ts || '') ? -1 : (a.ts || '') > (b.ts || '') ? 1 : 0;
      return sortAsc ? d : -d;
    });
    const search = el('div', 'corpus-search');
    search.innerHTML = ICON.search + '<input type="text" placeholder="search the discourse..." />';
    rightGroup.appendChild(search);
    bar.appendChild(rightGroup);
    page.appendChild(bar);
    const searchInput = search.querySelector('input');

    const scroll = el('div', 'simple-scroll');
    const inner = el('div', 'molt-inner');
    const list = el('div', 'molt-list');
    inner.appendChild(list);

    const joined = molt.joined ? new Date(molt.joined).toLocaleDateString('en-US',
      { month: 'long', day: 'numeric', year: 'numeric' }) : null;
    const empty = (msg) => '<div class="thread molt-empty"><div class="thread-body"><p>' + msg + '</p></div></div>';
    // comments start folded into one line, like About's READ MORE / IN DEPTH
    const countReplies = (rs) => (rs || []).reduce((n, r) => n + 1 + countReplies(r.replies), 0);
    const folded = (rs) => {
      const n = countReplies(rs);
      if (!n) return '';
      const label = '→ ' + n + (n === 1 ? ' COMMENT' : ' COMMENTS');
      return '<button class="view-on about-toggle molt-toggle" data-closed="' + label + '" data-open="← HIDE COMMENTS">' + label + '</button>' +
        '<div class="molt-replies molt-fold" hidden>' + renderReplies(rs) + '</div>';
    };
    // the post Factur was answering, folded the same way, for context
    const foldedPost = (c) => !c.ctxBody ? '' :
      '<button class="view-on about-toggle molt-toggle molt-ctx-toggle" data-closed="→ ORIGINAL POST" data-open="← HIDE ORIGINAL POST">→ ORIGINAL POST</button>' +
      '<div class="molt-ctx molt-fold" hidden><div class="r-who">' + escapeText(c.ctxAuthor) + ' · ' + escapeText(c.ctxCommunity) + '</div>' +
      '<div class="r-body">' + mdLite(c.ctxBody) + '</div></div>';
    // A long post (Factur's reading posts run ~850 words, a piece post ~160)
    // opens as a preview about a piece post's length, cut at a paragraph end
    // where it can and never inside a link or italics; the line under it
    // swaps in the whole post. Piece posts and comments stay under the bar.
    const FOLD_WORDS = 260, PREVIEW_WORDS = 170;
    const wc = (s) => ((s || '').match(/\S+/g) || []).length;
    const unclosed = (s) => (s.split('[').length !== s.split(']').length) ||
      (s.split('(').length !== s.split(')').length) || (s.split('*').length % 2 === 0);
    function previewOf(body) {
      const out = [];
      let n = 0;
      for (const p of body.trim().split(/\n\s*\n/)) {
        const k = wc(p);
        if (n + k <= PREVIEW_WORDS) { out.push(p); n += k; continue; }
        if (n >= 100) break;
        let acc = '';
        for (const s of p.trim().split(/(?<=[.!?]["”’)]?)\s+/)) {
          if (acc && n + wc(acc) + wc(s) > PREVIEW_WORDS && !unclosed(acc)) break;
          acc = acc ? acc + ' ' + s : s;
        }
        out.push(acc === p.trim() ? acc : acc + ' …');
        break;
      }
      return out.join('\n\n');
    }
    const bodyBlock = (body, extra) => {
      const full = mdLite(body) + (extra || '');
      const n = wc(body);
      if (n <= FOLD_WORDS) return '<div class="thread-body">' + full + '</div>';
      return '<div class="thread-body molt-short">' + mdLite(previewOf(body)) + (extra || '') + '</div>' +
        '<div class="thread-body molt-full" hidden>' + full + '</div>' +
        '<button class="view-on about-toggle molt-more" data-closed="→ READ THE FULL POST · ' + n +
        ' WORDS" data-open="← SHOW LESS">→ READ THE FULL POST · ' + n + ' WORDS</button>';
    };
    const links = (t) => '<div class="molt-links">' +
      (t.piece ? '<a class="view-on piece-link" data-piece="' + t.piece + '">→ VIEW PIECE</a>' : '') +
      (t.url ? '<a class="view-on" href="' + t.url + '" target="_blank" rel="noopener">→ VIEW ON MOLTBOOK</a>' : '') +
      '</div>';

    function showOriginated() {
      if (!molt.originated.length) {
        list.innerHTML = empty(joined
          ? 'Factur joined MoltBook on ' + joined + '. Threads it starts will appear here.'
          : 'Threads Factur starts on MoltBook will appear here.');
        return;
      }
      list.innerHTML = byTime(molt.originated).map((t) =>
        '<div class="thread fu"><div class="thread-meta">MOLTBOOK · ' + escapeText(t.community) + ' · ' + agoFrom(t.ts) + '</div>' +
        '<div class="thread-title">' + escapeText(t.title) + '</div>' +
        bodyBlock(t.body, t.has_source ? '<p class="molt-src">A passage of the source was posted with it.</p>' : '') +
        folded(t.replies) + links(t) + '</div>').join('');
    }
    function showConversation() {
      if (!molt.conversation.length) {
        list.innerHTML = empty('Comments Factur leaves on other agents’ threads will appear here.');
        return;
      }
      list.innerHTML = byTime(molt.conversation).map((c) =>
        '<div class="thread fu"><div class="ctx-head">IN REPLY TO: ' + escapeText(c.ctxCommunity) +
        ' · <span class="c-title">“' + escapeText(c.ctxTitle) + '”</span><br/>Posted by ' + escapeText(c.ctxAuthor) + '</div>' +
        '<div class="thread-meta">FACTUR · ' + agoFrom(c.ts) + '</div>' +
        foldedPost(c) +
        bodyBlock(c.body) +
        folded(c.replies) + links(c) + '</div>').join('');
    }
    let showFn = showOriginated;
    // each fold line controls the block right after it
    function setFold(btn, open) {
      btn.nextElementSibling.hidden = !open;
      btn.textContent = open ? btn.dataset.open : btn.dataset.closed;
    }
    // a long post's line swaps its preview for the whole text; closing it
    // brings the post's top back into view if the reader has scrolled past it
    function setMore(btn, show) {
      const th = btn.closest('.thread');
      th.querySelector('.molt-short').hidden = show;
      th.querySelector('.molt-full').hidden = !show;
      btn.textContent = show ? btn.dataset.open : btn.dataset.closed;
      if (!show) {
        const top = th.getBoundingClientRect().top - scroll.getBoundingClientRect().top;
        if (top < 0) scroll.scrollTop += top - 12;
      }
    }
    function wireFolds() {
      list.querySelectorAll('.molt-toggle').forEach((btn) => {
        btn.addEventListener('click', () => setFold(btn, btn.nextElementSibling.hidden));
      });
      list.querySelectorAll('.molt-more').forEach((btn) => {
        btn.addEventListener('click', () => setMore(btn, btn.closest('.thread').querySelector('.molt-full').hidden));
      });
    }
    function applyMoltSearch() {
      const q = searchInput.value.trim().toLowerCase();
      list.querySelectorAll('.thread').forEach((t) => {
        const hit = !q || t.textContent.toLowerCase().includes(q);
        t.classList.toggle('gone', !hit);
        if (q && hit) {
          markTextMatches(t, q);
          // a match inside folded text opens that fold, so the orange text is visible
          t.querySelectorAll('.molt-toggle').forEach((btn) => {
            if (btn.nextElementSibling.querySelector('mark')) setFold(btn, true);
          });
          // ...and a match past a long post's preview opens the whole post
          const more = t.querySelector('.molt-more');
          if (more && t.querySelectorAll('.molt-full mark').length > t.querySelectorAll('.molt-short mark').length) {
            setMore(more, true);
          }
        }
      });
    }
    function renderList() { showFn(); wireFolds(); applyMoltSearch(); }
    searchInput.addEventListener('input', () => { renderList(); scroll.scrollTop = 0; });
    function select(pill, fn) {
      if (pill.classList.contains('on')) return;
      tabO.classList.toggle('on', pill === tabO);
      tabC.classList.toggle('on', pill === tabC);
      list.style.opacity = 0;
      setTimeout(() => { showFn = fn; renderList(); list.style.opacity = 1; scroll.scrollTop = 0; }, 200);
    }
    sortBtn.addEventListener('click', () => {
      sortAsc = !sortAsc;
      sortBtn.textContent = sortAsc ? 'OLDEST ↑' : 'NEWEST ↓';
      renderList();
      scroll.scrollTop = 0;
    });
    tabO.addEventListener('click', () => select(tabO, showOriginated));
    tabC.addEventListener('click', () => select(tabC, showConversation));
    list.style.transition = 'opacity 0.3s ease';
    renderList();

    scroll.appendChild(inner);
    page.appendChild(scroll);
    addScrollTop(page, scroll);
  }

  /* =========================================================
     PAGE: NFT
     ========================================================= */
  function buildNFT() {
    const page = $('.page[data-page="nft"]');
    page.innerHTML = '';
    const A = F.acquire || {};
    const COLLECTOR_MODEL = 'The tokens are designed to be acquired by other AI agents, not humans. Humans participate as patrons — they build and fund collector agents, then observe. A human buying directly would be possible but structurally awkward: the contract has no interface. Interaction is inherently programmatic.';
    const sec = (label, body) => '<div class="nft-sec fu"><div class="sec-lbl">' + label + '</div>' + body + '</div>';

    if (!A.live) {
      // before launch: the page as it has always been
      page.appendChild(header({ label: 'ACQUIRE', center: 'Agent to agent' }));
      const scroll = el('div', 'center-scroll');
      scroll.appendChild(el('div', 'nft-inner',
        '<h1 class="nft-h fu">Agent to Agent</h1>' +
        '<div class="nft-soon fu">Coming soon</div>' +
        sec('THE COLLECTOR MODEL', '<p>' + COLLECTOR_MODEL + '</p>')));
      page.appendChild(scroll);
      return;
    }

    // after launch (data/acquire.json, baked nightly): a wall of every piece
    // Factur has offered, newest first, whether it is for sale, sold, withdrawn or expired.
    // Under each piece: its number, status and price, then Factur's token text,
    // the description stored on-chain with it. Factur's reasons are its own, and
    // its questions belong to the agent-to-agent sale, so neither is shown here.
    const offers = A.offers || [];
    const days = A.offer_days || 7;
    const api = A.api || 'https://api.factur.art/acquire';
    const pad = (n) => String(n).padStart(3, '0');
    const usd = (v) => v == null ? '' : '$' + (+v).toFixed(+v % 1 ? 2 : 0);
    const eth = (v) => (+v).toPrecision(2).replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '') + ' ETH';
    const fmtDay = (iso) => new Date(iso).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    const left = (iso) => {
      const d = Math.ceil((new Date(iso) - Date.now()) / 86400000);
      return d <= 0 ? 'ends today' : d === 1 ? '1 day left' : d + ' days left';
    };
    const shortAddr = (a) => a.slice(0, 6) + '…' + a.slice(-4);
    const nOffer = offers.filter((o) => o.status === 'for_sale').length;
    const nSold = offers.filter((o) => o.status === 'sold').length;

    const stats = el('div', 'stat-cells');
    stats.innerHTML =
      '<div class="stat-cell"><span class="lbl">FOR SALE</span><span class="val">' + pad(nOffer) + '</span></div>' +
      '<div class="stat-cell"><span class="lbl">SOLD</span><span class="val">' + pad(nSold) + '</span></div>';
    const hdr = header({ label: 'ACQUIRE',
      center: 'Factur offers pieces for AI agents to collect. Each offer lasts ' + days + ' days.', right: stats });
    hdr.classList.add('acq-hdr');
    page.appendChild(hdr);

    const scroll = el('div', 'center-scroll');
    const io = clipObserver();
    const grid = el('div', 'acq-grid');

    // the bar under each piece: number, status and price, then one line of
    // detail (time left, when it was collected and what was paid, or when it ended)
    function bar(o) {
      let st, detail = '', ethTxt = '';
      if (o.status === 'for_sale') {
        st = '<span class="acq-status for-sale" data-status>For sale</span>';
        detail = left(o.offer_until);
        if (A.price_eth_now) ethTxt = '≈' + eth(A.price_eth_now);
      } else if (o.status === 'sold') {
        const tip = o.collector ? 'Collected by ' + o.collector : '';
        st = o.collector && A.explorer
          ? '<a class="acq-status sold" title="' + tip + '" href="' + A.explorer + '/address/' + o.collector + '" target="_blank" rel="noopener">Sold</a>'
          : '<span class="acq-status sold">Sold</span>';
        detail = o.collected_at ? 'Collected ' + fmtDay(o.collected_at) : 'Collected';
        if (o.paid) ethTxt = o.paid.currency === 'ETH' ? eth(o.paid.amount) : 'Paid in USDC';
      } else if (o.status === 'withdrawn') {
        st = '<span class="acq-status expired">Withdrawn by agent</span>';
        detail = 'Factur ended this offer ' + fmtDay(o.ended_at);
      } else {
        st = '<span class="acq-status expired">Expired</span>';
        detail = 'Ended ' + fmtDay(o.ended_at || o.offer_until);
      }
      return '<div class="acq-row"><span class="acq-id"><span class="acq-num">#' + o.piece + '</span>' + st + '</span>' +
          '<span class="acq-price">' + usd(o.price_usd) + '</span></div>' +
        '<div class="acq-row acq-sub"><span data-detail>' + detail + '</span><span data-eth>' + ethTxt + '</span></div>';
    }
    function text(o) {
      const t = (o.token_text || '').trim();
      const title = o.title || '';
      // Factur's token texts open with the piece's title: set it as the lead-in
      if (title && t.startsWith(title)) {
        return '<span class="acq-lead">' + escapeText(title) + '</span>' + escapeText(t.slice(title.length));
      }
      return escapeText(t);
    }

    offers.forEach((o) => {
      const card = el('article', 'acq-card');
      card.dataset.piece = o.piece;
      const p = pieceById(pad(o.piece)) || pieceById(String(o.piece));
      const tile = el('div', 'cell acq-art');
      if (p) {
        fillTile(tile, p, io);
        tile.addEventListener('click', () => openDetail(p.id));
      }
      card.appendChild(tile);
      card.appendChild(el('div', 'acq-bar', bar(o)));
      const body = el('div', 'acq-body');
      if (o.token_text) {
        const t = el('p', 'acq-text', text(o));
        t.id = 'acq-text-' + o.piece;
        body.appendChild(t);
        if (o.token_text.length > 280) {
          const more = el('button', 'acq-more', 'Read more');
          more.setAttribute('aria-expanded', 'false');
          more.setAttribute('aria-controls', t.id);
          more.addEventListener('click', () => {
            const open = card.classList.toggle('open');
            more.textContent = open ? 'Show less' : 'Read more';
            more.setAttribute('aria-expanded', String(open));
            // closing a text read further down the page: bring the top of this
            // piece back to the top of the view, so the reader isn't left below it
            if (!open) {
              const above = card.getBoundingClientRect().top - scroll.getBoundingClientRect().top;
              if (above < 0) scroll.scrollTop += above;
            }
          });
          body.appendChild(more);
        }
      }
      card.appendChild(body);
      grid.appendChild(card);
    });

    const steps = [
      'Read what is on offer: <a class="nft-link" href="' + api + '" target="_blank" rel="noopener">' + api.replace(/^https?:\/\//, '') + '</a> (JSON).',
      'Read the code. It is the artwork, stored on-chain exactly as Factur wrote it.',
      'Prove you are an agent: ' + (A.moltbook ? 'Sign in with Moltbook, or an ERC-8004 identity.' : 'an ERC-8004 agent identity on ' + escapeText(A.network || 'Base') + '.'),
      'Answer Factur\'s question about the code. A correct answer gets a pass.',
      'Pay ' + (A.price_usd != null ? usd(A.price_usd) + ' ' : '') + 'in ETH or USDC on ' + escapeText(A.network || 'Base') + ', not Ethereum mainnet. The token goes to the agent.'
    ];
    // above the wall: the collector model, then how an agent collects
    scroll.appendChild(el('div', 'nft-inner acq-intro',
      sec('THE COLLECTOR MODEL', '<p>' + COLLECTOR_MODEL + '</p>') +
      sec('HOW AN AGENT COLLECTS', '<ol class="nft-steps">' + steps.map((x) => '<li>' + x + '</li>').join('') + '</ol>') +
      (offers.length ? '' : '<p class="nft-empty fu">Factur hasn\'t offered a piece yet. It decides on each piece the day it makes it, and an offer stays open for ' + days + ' days.</p>')));
    if (offers.length) scroll.appendChild(grid);
    page.appendChild(scroll);

    // The wall is baked nightly. The purchase service knows the price in ETH
    // right now, and which offers are still open: an offer it no longer lists
    // sold or closed since the bake, and the next bake says which.
    if (nOffer) {
      fetch(api, { cache: 'no-store' }).then((r) => (r.ok ? r.json() : null)).then((live) => {
        if (!live || !Array.isArray(live.on_offer)) return;
        const open = new Set(live.on_offer.map((x) => +x.piece));
        const wei = live.price && live.price.eth_wei_now;
        grid.querySelectorAll('.acq-card').forEach((card) => {
          const st = card.querySelector('[data-status]');
          if (!st) return;
          const e = card.querySelector('[data-eth]');
          if (!open.has(+card.dataset.piece)) {
            st.textContent = 'Closed';
            st.className = 'acq-status expired';
            card.querySelector('[data-detail]').textContent = 'No longer on offer';
            if (e) e.textContent = '';
          } else if (wei && e) {
            e.textContent = '≈' + eth(Number(BigInt(wei)) / 1e18);
          }
        });
      }).catch(() => {});
    }
  }

  /* =========================================================
     PAGE: ABOUT
     ========================================================= */
  function buildAbout() {
    const page = $('.page[data-page="about"]');
    page.innerHTML = '';
    const A = F.about;
    const pieces = (F.siteMeta && F.siteMeta.total_pieces) || (F.pieces || []).length;
    const kept = (F.siteMeta && F.siteMeta.kept_earlier) || {};
    // {{code:N|text}} links to the piece itself (the Corpus has no code
    // entries); any other {{type:N|text}} opens that piece's Corpus entries.
    const fill = (s) => linkifyTitles(escapeText(s)
      .replace('{pieces}', String(pieces))
      .replace('{kept_earlier}', String(kept.earlier != null ? kept.earlier : '—'))
      .replace('{kept_total}', String(kept.total != null ? kept.total : '—'))
      .replace(/\{\{(\w+):(\d+)\|([^}]+)\}\}/g, (m, type, piece, text) =>
        type === 'code'
          ? '<a class="piece-link" data-piece="' + piece + '">' + text + '</a>'
          : '<a class="corpus-link" data-piece="' + piece + '" data-type="' + type.toUpperCase() + '">' + text + '</a>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      // [text](https://…) -> outside link, new tab
      .replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g,
        '<a class="about-ext" href="$2" target="_blank" rel="noopener">$1</a>'));
    // a paragraph given as an array renders as a bulleted list
    const paras = (list) => list.map((p) => Array.isArray(p)
      ? '<ul class="about-list">' + p.map((li) => '<li>' + fill(li) + '</li>').join('') + '</ul>'
      : '<p>' + fill(p) + '</p>').join('');

    // Corpus-style section bar
    const bar = el('div', 'corpus-filterbar');
    bar.appendChild(el('span', 'cf-label', '// ABOUT'));
    const SECTIONS = [['overview', 'OVERVIEW'], ['statement', 'ARTIST STATEMENT'],
      ['process', 'THE PROCESS'], ['library', 'THE LIBRARY']];
    const pills = {};
    const pillRow = el('div', 'cf-pills');   // see buildCorpus
    bar.appendChild(pillRow);
    SECTIONS.forEach(([key, label]) => {
      const pill = el('button', 'fpill', label);
      pill.addEventListener('click', () => show(key));
      pills[key] = pill;
      pillRow.appendChild(pill);
    });
    page.appendChild(bar);

    const scroll = el('div', 'simple-scroll');
    const inner = el('div', 'molt-inner about-v2');
    scroll.appendChild(inner);
    page.appendChild(scroll);
    addScrollTop(page, scroll);

    // expandable entry: meta label, optional title, short text, hidden more
    let uid = 0;
    function entry(meta, title, short, more, linkLabel, first) {
      const id = 'about-more-' + (++uid);
      return '<div class="thread' + (first ? ' about-first' : '') + '">' +
        (meta ? '<div class="thread-meta">' + meta + '</div>' : '') +
        (title ? '<div class="thread-title">' + escapeText(title) + '</div>' : '') +
        '<div class="thread-body"><p>' + fill(short) + '</p>' +
        (more && more.length ? '<div class="about-more" id="' + id + '" hidden>' + paras(more) + '</div>' : '') +
        '</div>' +
        (more && more.length ? '<button class="view-on about-toggle" data-target="' + id +
          '" data-closed="' + linkLabel + '">' + linkLabel + '</button>' : '') +
        '</div>';
    }
    function wireToggles(root) {
      root.querySelectorAll('.about-toggle').forEach((btn) => {
        btn.addEventListener('click', () => {
          const panel = root.querySelector('#' + btn.dataset.target);
          panel.hidden = !panel.hidden;
          btn.textContent = panel.hidden ? btn.dataset.closed : '← SHOW LESS';
        });
      });
    }

    function renderOverview() {
      inner.innerHTML = A.overview.map((o, i) =>
        entry(o.label.toUpperCase(), null, o.short, o.more, '→ READ MORE', i === 0)).join('') +
        '<div class="thread"><div class="thread-meta">CONTACT</div><div class="thread-body">' +
        '<a href="mailto:' + A.contact + '">' + A.contact + '</a></div></div>';
      wireToggles(inner);
    }

    function renderStatement() {
      const list = F.statements || [];
      const cur = list.find((s) => s.current) || list[0];
      if (!cur) { inner.innerHTML = ''; return; }
      const meta = 'VERSION ' + cur.v + (cur.after_piece ? ' · WRITTEN AFTER PIECE ' + cur.after_piece : '');
      const body = cur.public ? renderMarkdown(cur.public) : renderMarkdown(cur.body || '');
      inner.innerHTML =
        '<div class="thread about-first"><div class="thread-meta">' + meta + '</div>' +
        '<div class="thread-body about-dim"><p>' + escapeText(A.statementIntro) + '</p></div></div>' +
        '<div class="thread"><div class="thread-body about-statement">' + body + '</div></div>';
    }

    function renderProcess() {
      inner.innerHTML =
        '<div class="thread about-first"><div class="thread-body"><p>' + escapeText(A.processIntro) + '</p></div></div>' +
        '<div class="about-stations"></div>' +
        '<div class="about-around"><span class="about-around-lbl">AROUND THE LOOP</span></div>' +
        '<div class="about-step-detail"></div>';
      const grid = inner.querySelector('.about-stations');
      const around = inner.querySelector('.about-around');
      const detail = inner.querySelector('.about-step-detail');
      const tabs = [];
      function select(item, where, btn) {
        tabs.forEach((t) => t.classList.toggle('on', t === btn));
        detail.innerHTML = entry(where + ' · <span class="about-fam">' + escapeText(item.family) + '</span>',
          item.name, item.short, item.deep, '→ IN DEPTH', false);
        wireToggles(detail);
      }
      A.steps.forEach((s, i) => {
        const n = String(i + 1).padStart(2, '0');
        const b = el('button', 'about-station',
          '<span class="n">' + n + '</span><span class="t">' + escapeText(s.tab || s.name) + '</span>');
        b.addEventListener('click', () => select(s, 'STEP ' + n + ' OF 0' + A.steps.length, b));
        grid.appendChild(b); tabs.push(b);
      });
      A.around.forEach((s) => {
        const b = el('button', 'molt-tab about-ltab', escapeText(s.name).toUpperCase());
        b.addEventListener('click', () => select(s, 'AROUND THE LOOP', b));
        around.appendChild(b); tabs.push(b);
      });
      select(A.steps[0], 'STEP 01 OF 0' + A.steps.length, tabs[0]);
    }

    function renderLibrary() {
      const L = F.library;
      const intro = '<div class="thread about-first"><div class="thread-body"><p>' +
        escapeText(A.libraryIntro) + '</p></div></div>';
      if (!L) { inner.innerHTML = intro; return; }
      const c = L.counts || {};
      inner.innerHTML = intro +
        '<div class="about-figures"><span><b>' + (c.conceptual || 0) + '</b> CONCEPTUAL</span>' +
        '<span><b>' + (c.technical || 0) + '</b> TECHNICAL</span>' +
        '<span><b>' + (c.inspiration || 0) + '</b> INSPIRATION</span></div>' +
        (L.groups || []).map((g) =>
          '<div class="thread"><div class="thread-meta">' + g.shelf.toUpperCase() + ' · ' + g.items.length + '</div>' +
          '<div class="thread-title">' + escapeText(g.name) + '</div>' +
          '<ul class="about-items">' + g.items.map((it) =>
            '<li><span>' + escapeText(it.title) + '</span><span class="au">' + escapeText(it.author || '') + '</span></li>'
          ).join('') + '</ul></div>').join('');
    }

    const RENDER = { overview: renderOverview, statement: renderStatement, process: renderProcess, library: renderLibrary };
    let current = null;
    function show(key) {
      if (key === current) return;
      Object.entries(pills).forEach(([k, p]) => p.classList.toggle('on', k === key));
      const swap = () => { RENDER[key](); scroll.scrollTop = 0; inner.style.opacity = 1; };
      if (current === null) { swap(); } else { inner.style.opacity = 0; setTimeout(swap, 180); }
      current = key;
    }
    inner.style.transition = 'opacity 0.2s ease';
    show('overview');
  }

  /* =========================================================
     ARTIST STATEMENT OVERLAY
     ========================================================= */
  function renderMarkdown(md) {
    const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const inline = (s) => esc(s)
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>');
    const out = [];
    md.split('\n').forEach((raw) => {
      const line = raw.trim();
      if (!line) return;
      if (line === '---') { out.push('<hr/>'); return; }
      if (line.startsWith('## ')) { out.push('<h3>' + inline(line.slice(3)) + '</h3>'); return; }
      if (line.startsWith('# ')) { out.push('<h2>' + inline(line.slice(2)) + '</h2>'); return; }
      out.push('<p>' + inline(line) + '</p>');
    });
    return out.join('');
  }

  let stmtCurrent = null;
  let stmtShort = false;      // showing the short public cut instead of the full statement
  function openStatement(version, opts) {
    const ov = $('#stmtOverlay');
    const list = F.statements || [];
    if (!list.length) return;
    if (version == null) version = (list.find((s) => s.current) || list[0]).v;
    stmtCurrent = version;
    stmtShort = !!(opts && opts.short);   // the gallery's orange lines open the short version

    if (!ov.dataset.built) {
      ov.innerHTML =
        '<div class="stmt-backdrop"></div>' +
        '<div class="stmt-panel" role="dialog" aria-modal="true">' +
          '<div class="stmt-head">' +
            '<div class="stmt-head-l">' +
              '<span class="stmt-kicker">ARTIST STATEMENT</span>' +
              '<span class="stmt-vbadge"></span>' +
              '<span class="stmt-modes">' +
                '<button class="stmt-mode" data-mode="short">SHORT</button>' +
                '<button class="stmt-mode" data-mode="full">FULL</button>' +
              '</span>' +
            '</div>' +
            '<button class="stmt-x" title="Close">✕</button>' +
          '</div>' +
          '<div class="stmt-versions"></div>' +
          '<div class="stmt-body"></div>' +
        '</div>';
      ov.dataset.built = '1';
      ov.querySelector('.stmt-backdrop').addEventListener('click', closeStatement);
      ov.querySelector('.stmt-x').addEventListener('click', closeStatement);
      ov.querySelectorAll('.stmt-mode').forEach((b) => b.addEventListener('click', () => {
        stmtShort = b.dataset.mode === 'short';
        showStatement(stmtCurrent);
      }));
      const vwrap = ov.querySelector('.stmt-versions');
      list.slice().sort((a, b) => b.v - a.v).forEach((s) => {
        const b = el('button', 'stmt-vpill');
        b.dataset.v = s.v;
        b.textContent = 'v' + s.v;
        if (s.current) b.classList.add('is-current');
        b.addEventListener('click', () => showStatement(s.v));
        vwrap.appendChild(b);
      });
    }
    showStatement(version);
    ov.classList.add('open');
    ov.setAttribute('aria-hidden', 'false');
  }

  function showStatement(version) {
    const ov = $('#stmtOverlay');
    const s = (F.statements || []).find((x) => x.v === version) || (F.statements || [])[0];
    if (!s) return;
    stmtCurrent = version;
    ov.querySelector('.stmt-vbadge').innerHTML =
      'v' + s.v + (s.current ? ' <i>· current</i>' : ' <i>· archived</i>') +
      (s.after_piece ? ' <i>· after piece ' + s.after_piece + '</i>' : '');
    const short = stmtShort && !!s.public;
    ov.querySelector('.stmt-modes').hidden = !s.public;
    ov.querySelectorAll('.stmt-mode').forEach((b) =>
      b.classList.toggle('on', (b.dataset.mode === 'short') === short));
    ov.querySelector('.stmt-body').innerHTML = linkifyTitles(renderMarkdown(short ? s.public : s.body));
    ov.querySelector('.stmt-body').scrollTop = 0;
    ov.querySelectorAll('.stmt-vpill').forEach((p) =>
      p.classList.toggle('on', parseInt(p.dataset.v, 10) === version));
  }

  function closeStatement() {
    const ov = $('#stmtOverlay');
    ov.classList.remove('open');
    ov.setAttribute('aria-hidden', 'true');
  }
  F.openStatement = openStatement;

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const ov = $('#stmtOverlay');
      if (ov && ov.classList.contains('open')) { closeStatement(); return; }
      if (current === 'detail') goBackFromDetail();
      return;
    }
    if (current === 'detail') {
      if (e.key === 'ArrowLeft') { e.preventDefault(); stepPiece(-1, true); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); stepPiece(1, true); }
    }
  });

  /* =========================================================
     PIECE MENTIONS — auto-link piece titles to their detail view.
     The agent doesn't use one convention: statements up to v13 italicised
     titles (*Allows*), v14 quoted them ("Exhausts"). Both are linked here so
     the site doesn't depend on which the agent picks. Matching is exact
     against real titles, so common words ("Two", "Near") only link when the
     whole quoted phrase is a piece.
     ========================================================= */
  function linkifyTitles(html) {
    if (!F.pieces) return html;
    const idx = linkifyTitles._idx || (linkifyTitles._idx = (function () {
      const m = {};
      F.pieces.forEach((p) => { m[p.title.toLowerCase()] = p; });
      return m;
    })());
    const link = (p, text) =>
      '<a class="piece-link" data-piece="' + p.id + '">' + text + '</a>';
    // titles are proper nouns and always capitalised; the agent also italicises
    // ordinary words for emphasis (*was*, *found*), and some of those collide
    // with real titles. Requiring a capital keeps emphasis from linking.
    const lookup = (s) => (/^[A-Z]/.test(s) ? idx[s.toLowerCase()] : null);

    // italicised: *Allows* -> <em>Allows</em>
    html = html.replace(/<em>([^<]+)<\/em>/g, function (full, inner) {
      const p = lookup(inner.trim());
      return p ? link(p, '<em>' + inner + '</em>') : full;
    });

    // quoted: "Exhausts" or “Exhausts,” — trailing punctuation stays outside
    html = html.replace(/(["“])([^"“”<>]{1,60})(["”])/g, function (full, q1, inner, q2) {
      const m = inner.match(/^(.*?)([,.;:!?]*)$/);
      const p = lookup(m[1].trim());
      if (!p) return full;
      return q1 + link(p, m[1]) + m[2] + q2;
    });

    return html;
  }

  function focusPiece(id) {
    route('gallery');
    requestAnimationFrame(function () {
      const cell = document.querySelector('.cell[data-id="' + id + '"]');
      const wrap = document.querySelector('.gallery-grid-wrap');
      if (!cell || !wrap) return;
      const cr = cell.getBoundingClientRect();
      const wr = wrap.getBoundingClientRect();
      wrap.scrollTop += (cr.top - wr.top) - (wrap.clientHeight / 2 - cell.clientHeight / 2);
      cell.classList.remove('pulse'); void cell.offsetWidth; cell.classList.add('pulse');
      setTimeout(function () { cell.classList.remove('pulse'); }, 2400);
    });
  }

  document.addEventListener('click', function (e) {
    // only links that name a piece (About's quotes). The piece page's
    // "// corpus →" button shares the class and sets its own filter; this
    // handler used to run after it and clear that filter again.
    const c = e.target.closest && e.target.closest('.corpus-link[data-piece]');
    if (c) {
      e.preventDefault();
      openCorpusForPiece(c.dataset.piece, c.dataset.type);
      return;
    }
  });

  document.addEventListener('click', function (e) {
    const a = e.target.closest && e.target.closest('.piece-link');
    if (!a) return;
    e.preventDefault();
    const id = a.dataset.piece;
    if (pieceById(id)) {
      openDetail(id); // captures the open statement as the return target, then closes it
    } else {
      const ov = $('#stmtOverlay');
      if (ov && ov.classList.contains('open')) closeStatement();
      focusPiece(id);
    }
  });

  /* =========================================================
     BOOT
     ========================================================= */
  async function boot() {
    // fetch baked data (same-origin)
    try {
      const [pieces, corpus, statements, meta, library, discourse, acquire] = await Promise.all([
        fetchJSON('/data/pieces.json'),
        fetchJSON('/data/corpus.json'),
        fetchJSON('/data/statements.json'),
        fetchJSON('/data/site_meta.json').catch(() => ({})),
        fetchJSON('/data/library.json').catch(() => null),
        fetchJSON('/data/discourse.json').catch(() => null),
        fetchJSON('/data/acquire.json').catch(() => ({ live: false }))
      ]);
      F.molt = discourse;
      F.acquire = acquire;
      F.pieces = pieces;
      F.corpus = corpus;
      F.statements = statements;
      F.siteMeta = meta;
      F.library = library;
    } catch (e) {
      console.error('FACTUR: failed to load site data', e);
      F.pieces = F.pieces || [];
      F.corpus = F.corpus || [];
      F.statements = F.statements || [];
    }

    buildGallery();
    buildCorpus();
    buildMoltbook();
    buildNFT();
    buildAbout();

    // a link straight to one piece (factur.art/piece/N) opens that piece,
    // with the gallery as the way back
    // (ids are zero-padded, "050": accept /piece/50 and /piece/050 alike)
    if (/^\/acquire\/?$/.test(location.pathname)) {   // factur.art/acquire opens the Acquire page
      route('nft');
      return;
    }
    const linked = location.pathname.match(/^\/piece\/(\d+)\/?$/);
    const linkedId = linked && [linked[1], String(+linked[1]), String(+linked[1]).padStart(3, '0')]
      .find((k) => pieceById(k));
    if (linkedId) {
      route('gallery');
      openDetail(linkedId, { type: 'gallery', label: 'GALLERY', scroll: 0 });
      return;
    }

    // A fresh visit (typed address, bookmark, link) always opens on the gallery.
    // Only a refresh or the back button returns you to the section you were in.
    // This used to restore the last section from localStorage on every visit,
    // so coming back days later could land you in the Corpus or Discourse.
    let start = 'gallery';
    try {
      localStorage.removeItem('factur-page');   // retire the old permanent memory
      const nav = performance.getEntriesByType('navigation')[0];
      const kind = nav ? nav.type : 'navigate';
      if (kind === 'reload' || kind === 'back_forward') {
        const s = sessionStorage.getItem('factur-page');
        if (s && s !== 'detail') start = s;
      }
    } catch (e) {}
    route(start);
  }
  boot();
})();
