/* =====================================================================
   THE DAILY EDITION: render + motion
   Content comes from js/content.js. Motion uses GSAP + ScrollTrigger
   and Lenis smooth scroll; if those CDNs fail to load, the page
   still renders fully, just without the choreography.
   ===================================================================== */
(() => {
  'use strict';

  const C = window.PORTFOLIO || {};
  const html = document.documentElement;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const pad = (n, l = 2) => String(n).padStart(l, '0');
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const finePointer = matchMedia('(hover: hover) and (pointer: fine)').matches;

  const name = C.name || 'Your Name';
  const first = (C.firstName || name.split(' ')[0]).toUpperCase();
  const initials = name.split(/\s+/).map((w) => w[0]).join('').slice(0, 3).toUpperCase();
  const now = new Date();
  const dateLong = now.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const dateShort = `${pad(now.getDate())}·${pad(now.getMonth() + 1)}·${String(now.getFullYear()).slice(2)}`;
  const links = (C.links || []).filter((l) => l.url);

  const NAV = [
    ['front', 'Front Page'], ['story', 'The Story'], ['work', 'Selected Work'],
    ['career', 'Career'], ['bulletin', 'Bulletin'], ['classifieds', 'Classifieds']
  ];

  const ICON_MOON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5Z"/></svg>';
  const ICON_SUN = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4"/></svg>';

  /* ---------- helpers ---------- */
  const chars = (text) => Array.from(text).map((c) =>
    c === ' ' ? '<span class="ch">&nbsp;</span>' : `<span class="ch">${esc(c)}</span>`).join('');
  const words = (text) => String(text).split(/\s+/).filter(Boolean)
    .map((w) => `<span class="w"><span class="wi">${esc(w)}</span></span>`).join(' ');
  const ext = (url) => /^https?:/i.test(url) ? ' target="_blank" rel="noopener"' : '';

  function portraitPlaceholder() {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 500">
      <defs>
        <radialGradient id="g" cx="50%" cy="32%" r="75%"><stop offset="0" stop-color="#e4d6bb"/><stop offset="1" stop-color="#8f7d63"/></radialGradient>
        <pattern id="d" width="7" height="7" patternUnits="userSpaceOnUse"><circle cx="3.5" cy="3.5" r="1.4" fill="#2a2119" opacity=".28"/></pattern>
        <linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a2f24"/><stop offset="1" stop-color="#1d1712"/></linearGradient>
      </defs>
      <rect width="400" height="500" fill="url(#g)"/>
      <g stroke="#2a2119" stroke-opacity=".18">${Array.from({ length: 12 }, (_, i) => `<line x1="0" x2="400" y1="${40 + i * 40}" y2="${40 + i * 40}"/>`).join('')}</g>
      <path d="M172 250h56v60h-56Z" fill="url(#s)"/>
      <ellipse cx="200" cy="182" rx="70" ry="84" fill="url(#s)"/>
      <path d="M18 500C26 392 92 330 168 312h64c76 18 142 80 150 188Z" fill="url(#s)"/>
      <rect width="400" height="500" fill="url(#d)"/>
    </svg>`;
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  }
  const PLACEHOLDER = portraitPlaceholder();

  const secHead = (left, right, title) => `
    <div class="sec-label"><span>${esc(left)}</span><span class="fill rule-draw"></span><span>${esc(right)}</span></div>
    <h2 class="sec-title" data-split>${words(title)}</h2>
    <div class="rule-double rule-draw"></div>`;

  const themeBtn = (cls = '') => `<button class="theme-btn ${cls}" type="button" data-theme-toggle aria-label="Toggle night edition">
      <i class="ti">${html.dataset.theme === 'night' ? ICON_SUN : ICON_MOON}</i><span>${html.dataset.theme === 'night' ? 'Day edition' : 'Night edition'}</span></button>`;

  /* ---------- render ---------- */
  function render() {
    document.title = `${name}: The Daily Edition`;
    const tick = (C.ticker || []).map((t) => `<span class="tk-item">${esc(t)}</span><span class="tk-sep">✦</span>`).join('');
    const hero = C.hero || {};
    const about = C.about || {};
    const work = C.work || {};
    const career = C.career || {};
    const bul = C.bulletin || {};
    const cls = C.classifieds || {};
    const projects = work.projects || [];

    const artMedia = (p, i) => p.image
      ? `<img class="art-media" src="${esc(p.image)}" alt="${esc(p.title)}" loading="lazy">`
      : `<div class="art-media art-gen" style="--h:${p.hue ?? (i * 67 + 340) % 360}">
           <span class="art-word">${esc(p.artWord || (p.title || '').split(' ')[0])}</span>
           <span class="art-lines"></span><span class="art-num">${pad(i + 1)}</span></div>`;

    const storyLinks = (p) => {
      const ls = (p.links || []).filter((l) => l.url);
      return ls.length ? `<div class="story-links">${ls.map((l) => `<a class="ulink" href="${esc(l.url)}"${ext(l.url)}>${esc(l.label)} →</a>`).join('')}</div>` : '';
    };

    const story = (p, i, feature) => `
      <article class="story ${feature ? 'story-feature' : ''}">
        <a class="art" href="${esc((p.links || []).find((l) => l.url)?.url || '#work')}" data-cursor="View" data-tilt aria-label="${esc(p.title)}">
          <div class="art-inner">${artMedia(p, i)}</div>
          ${feature ? '<span class="art-badge glass">Exclusive</span>' : ''}
          <span class="art-glare"></span>
        </a>
        <div class="story-text" data-reveal>
          <div class="story-kicker">${esc(p.kicker)}</div>
          <h3>${esc(p.title)}</h3>
          <p>${esc(p.deck)}</p>
          ${(p.tags || []).length ? `<div class="tags">${p.tags.map((t) => `<span class="tag">${esc(t)}</span>`).join('')}</div>` : ''}
          ${storyLinks(p)}
        </div>
      </article>`;

    const paras = (about.paragraphs || []).map((t, i) => {
      if (i === 0 && t) return `<p><span class="dropcap">${esc(t[0])}</span>${esc(t.slice(1))}</p>`;
      return `<p>${esc(t)}</p>`;
    }).join('');

    const mq = (C.marquee || []).map((t) => `<span>${esc(t)}</span><span class="star">✦</span>`).join('');

    $('#app').innerHTML = `
      <div class="ticker" role="marquee" aria-label="Breaking news"><span class="tk-tag"><i></i>Breaking</span>
        <div class="tk-track"><div class="tk-move">${tick}${tick}</div></div></div>

      <div class="sheet">
        <div class="meta-row"><span>Vol. I · No. 001</span><span>${esc(dateLong)}</span><span>${esc(C.edition || '')}</span></div>

        <header class="masthead" id="top">
          <div class="ear ear-l glass"><b>✦</b><span>Independent</span><span>Ideas Daily</span></div>
          <h1 class="mast-name"><span class="line-in mast-in">${esc(name)}</span></h1>
          <div class="ear ear-r glass"><b>✦</b><span>Est. ${esc(C.founded || now.getFullYear())}</span><span>Price: one coffee</span></div>
        </header>

        <nav class="mast-nav" aria-label="Sections">
          ${NAV.slice(1).map(([id, label]) => `<a href="#${id}">${label}</a>`).join('')}
          ${themeBtn()}
        </nav>

        <section class="hero" id="front">
          <div class="hero-kicker"><span>${esc(hero.eyebrow || 'Special Edition')}</span><span>Front page · ${esc(dateShort)}</span></div>
          <div class="hero-grid">
            <figure class="mug">
              <div class="mug-frame">
                <div class="mug-photo" data-cursor="Zoom">
                  <img class="mug-img" src="${esc(C.photo || PLACEHOLDER)}" alt="Portrait of ${esc(name)}">
                  <span class="mug-initials" aria-hidden="true">${esc(initials)}</span>
                  <span class="mug-ruler"></span>
                  <div class="placard"><b>${esc(name)}</b><small>No. 001 · ${esc(dateShort)}</small></div>
                  <div class="lens"><div class="lens-in"><img alt=""></div></div>
                </div>
              </div>
              <figcaption><span>${esc(C.role || '')}${C.company ? `, ${esc(C.company)}` : ''}</span><span>Exhibit A</span></figcaption>
            </figure>

            <div class="hero-main">
              <div class="eyebrow"><span class="dot"></span>${esc(C.location || 'Now reporting')}</div>
              <h2 class="hero-title" aria-label="Who is ${esc(first)}?">
                <span class="line" aria-hidden="true"><span class="line-in"><span class="hl"><span class="hl-bg"></span>${chars('WHO')}</span>${chars(' IS')}</span></span>
                <span class="line" aria-hidden="true"><span class="line-in">${chars(first)}<span class="q-mark">${chars('?')}</span></span></span>
              </h2>
              <p class="hero-quote">“${esc(hero.tagline || '')}”</p>
              <p class="hero-deck">${esc(hero.deck || '')}</p>
              <div class="hero-cta">
                <a class="btn btn-ink magnetic" href="#work">Read the stories <span class="arr">→</span></a>
                <a class="btn btn-glass magnetic" href="#classifieds">Place an inquiry</a>
              </div>
            </div>

            <aside class="dispatch glass" aria-label="The Dispatch">
              <div class="dispatch-head">✦ The Dispatch</div>
              ${(C.dispatch || []).map((d) => `<div class="dispatch-item"><small>${d.live ? '<span class="dot"></span>' : ''}${esc(d.label)}</small><p>${esc(d.text)}</p></div>`).join('')}
              <div class="dispatch-item"><a href="#story">Read the full story ↓</a></div>
            </aside>
          </div>
        </section>

        <section class="section about" id="story">
          ${secHead(about.label || 'The Story', about.page || 'Page A2', about.title || 'The Story')}
          <p class="about-deck" data-reveal>${esc(about.deck)}</p>
          <div class="about-grid">
            <div class="cols" data-reveal>${paras}</div>
            <aside class="about-side">
              <blockquote class="pull glass" data-reveal><span class="pull-mark">“</span><p>${esc(about.quote)}</p><cite>${esc(about.quoteBy)}</cite></blockquote>
              <ul class="facts" data-reveal>${(about.facts || []).map((f) => `<li><b>${esc(f.year)}</b><span>${esc(f.text)}</span></li>`).join('')}</ul>
            </aside>
          </div>
        </section>

        <section class="section work" id="work">
          ${secHead(work.label || 'Selected Work', work.page || 'Page A4', work.title || 'Selected Work')}
          <div class="stories">
            ${projects[0] ? story(projects[0], 0, true) : ''}
            ${projects.length > 1 ? `<div class="story-grid">${projects.slice(1).map((p, i) => story(p, i + 1, false)).join('')}</div>` : ''}
          </div>
        </section>

        <section class="section career" id="career">
          <div class="career-grid">
            <div>
              ${secHead(career.label || 'Career', career.page || 'Page B1', career.title || 'Career')}
              <div class="chron">
                <span class="chron-line"></span>
                ${(career.roles || []).map((r) => `
                  <article class="chron-item" data-reveal>
                    <div class="chron-when">${esc(r.period)}<small>${esc(r.where)}</small></div>
                    <span class="chron-dot"></span>
                    <div class="chron-what"><h3>${esc(r.role)}</h3><div class="chron-org">${esc(r.org)}</div><p>${esc(r.summary)}</p></div>
                  </article>`).join('')}
              </div>
            </div>
            <aside class="sec-sm" id="bulletin">
              ${secHead(bul.label || 'Skills', bul.page || 'Page B2', bul.title || 'Skills')}
              <div class="bulletin glass" data-reveal>
                ${(bul.groups || []).map((g, i) => `
                  <div class="b-group"><h3><span>${pad(i + 1)}</span>${esc(g.name)}</h3>
                    <div class="chips">${(g.items || []).map((s) => `<span class="chip">${esc(s)}</span>`).join('')}</div></div>`).join('')}
              </div>
            </aside>
          </div>
        </section>

        <section class="section classifieds" id="classifieds">
          <div class="sec-label"><span>${esc(cls.label || 'Classifieds')}</span><span class="fill rule-draw"></span><span>${esc(cls.right || '')}</span></div>
          <div class="ad-box">
            <div class="ad-left">
              <div class="ad-kicker" data-reveal>${esc(cls.kicker)}</div>
              <h2 class="ad-title" data-split>${words(cls.title || '')}</h2>
              <p class="ad-quote" data-reveal>“${esc(cls.quote)}”</p>
              <p class="ad-body" data-reveal>${esc(cls.body)}</p>
            </div>
            <div class="ad-card glass" data-reveal>
              <div class="ad-card-label">Write to the desk</div>
              ${C.email ? `<button class="email-btn" type="button" data-copy="${esc(C.email)}" data-cursor="Copy">
                <span aria-hidden="true">✉</span><span class="em">${C.email.split('@').map(esc).join('<wbr>@')}</span><span class="copy-hint">Copy</span></button>
              <a class="btn btn-ink magnetic" href="mailto:${esc(C.email)}">Send a dispatch <span class="arr">→</span></a>` : ''}
              ${links.length ? `<div class="ad-links">${links.map((l) => `<a class="ulink" href="${esc(l.url)}"${ext(l.url)}>${esc(l.label)}</a>`).join('')}</div>` : ''}
            </div>
          </div>
        </section>
      </div>

      <div class="marquee" aria-hidden="true"><div class="mq-move">${mq.repeat(4)}</div></div>

      <footer class="footer sheet">
        <div class="foot-top"><span>✦ The ${esc(name)} Press</span><a class="ulink" href="#top">Back to top ↑</a></div>
        <div class="foot-end"><span class="fill rule-draw"></span><b>✦ End of this edition ✦</b><span class="fill rule-draw"></span></div>
        <div class="foot-bottom"><span>© ${now.getFullYear()} ${esc(name)}</span><span>Printed with care${C.location ? ` · ${esc(C.location)}` : ''}</span></div>
      </footer>`;

    // floating glass nav
    $('#pill').innerHTML = `
      <a class="pill-brand" href="#top">${esc(name)}</a>
      <div class="pill-links">${NAV.map(([id, label]) => `<a href="#${id}" data-nav="${id}">${label}</a>`).join('')}</div>
      ${themeBtn()}
      <button class="menu-btn" type="button" aria-expanded="false" aria-controls="pillMenu">Sections</button>
      <span class="pill-progress"></span>`;
    const menu = document.createElement('div');
    menu.className = 'pill-menu glass';
    menu.id = 'pillMenu';
    menu.innerHTML = NAV.map(([id, label], i) => `<a href="#${id}">${label}<small>${pad(i + 1)}</small></a>`).join('');
    document.body.appendChild(menu);

    // photo with placeholder fallback; lens mirrors whatever is shown
    const img = $('.mug-img');
    const lensImg = $('.lens-in img');
    const syncLens = () => {
      lensImg.src = img.currentSrc || img.src;
      img.closest('.mug-photo').classList.toggle('has-photo', img.src !== PLACEHOLDER);
    };
    img.addEventListener('error', () => { if (img.src !== PLACEHOLDER) img.src = PLACEHOLDER; }, { once: false });
    img.addEventListener('load', syncLens);
    if (img.complete && img.naturalWidth) syncLens();
  }

  /* ---------- fit headline text to its column ---------- */
  // Max size comes from the element's --fit-max CSS variable (falls back to `max`)
  function fitText(el, max, min = 24) {
    if (!el) return;
    const cssMax = parseFloat(getComputedStyle(el).getPropertyValue('--fit-max'));
    if (Number.isFinite(cssMax) && cssMax > 0) max = cssMax;
    const prevTransition = el.style.transition;
    el.style.transition = 'none';
    el.style.fontSize = '100px';
    void el.offsetWidth;
    let w = 0;
    $$('.line-in', el).forEach((l) => { w = Math.max(w, l.scrollWidth); });
    const avail = el.clientWidth;
    if (!w || !avail) { el.style.transition = prevTransition; return; }
    const size = Math.max(min, Math.min(max, (100 * avail / w) * 0.985));
    el.style.fontSize = size + 'px';
    void el.offsetWidth;
    el.style.transition = prevTransition;
  }
  function fitAll() {
    fitText($('.mast-name'), 150);
    fitText($('.hero-title'), 124);
  }

  /* ---------- interactions that work with or without GSAP ---------- */
  let lenis = null;

  function scrollToTarget(id) {
    const el = id === 'top' ? document.body : document.getElementById(id);
    if (!el) return;
    if (lenis) lenis.scrollTo(id === 'top' ? 0 : el, { offset: -84, duration: 1.6, easing: (t) => 1 - Math.pow(1 - t, 4) });
    else el.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
  }

  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove('show'), 2200);
  }

  function setThemeButtons() {
    const night = html.dataset.theme === 'night';
    $$('[data-theme-toggle]').forEach((b) => {
      b.querySelector('.ti').innerHTML = night ? ICON_SUN : ICON_MOON;
      const s = b.querySelector('span'); if (s) s.textContent = night ? 'Day edition' : 'Night edition';
    });
    const meta = $('meta[name="theme-color"]');
    if (meta) meta.content = night ? '#13100c' : '#efe7d6';
  }

  function toggleTheme(e) {
    const next = html.dataset.theme === 'night' ? 'day' : 'night';
    const apply = () => {
      html.dataset.theme = next;
      try { localStorage.setItem('edition-theme', next); } catch (err) { /* storage unavailable */ }
      setThemeButtons();
    };
    if (!document.startViewTransition || reduceMotion) { apply(); return; }
    const x = e && e.clientX ? e.clientX : innerWidth / 2;
    const y = e && e.clientY ? e.clientY : 60;
    const r = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
    const vt = document.startViewTransition(apply);
    vt.ready.then(() => {
      html.animate(
        { clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`] },
        { duration: 950, easing: 'cubic-bezier(.22,1,.36,1)', pseudoElement: '::view-transition-new(root)' }
      );
    }).catch(() => {});
  }

  function bindUI() {
    const menu = $('#pillMenu');
    const menuBtn = $('.menu-btn');
    const closeMenu = () => { menu.classList.remove('open'); menuBtn.setAttribute('aria-expanded', 'false'); };

    document.addEventListener('click', (e) => {
      const a = e.target.closest('a[href^="#"]');
      if (a) {
        const id = a.getAttribute('href').slice(1);
        if (id) { e.preventDefault(); closeMenu(); scrollToTarget(id); }
        return;
      }
      const tb = e.target.closest('[data-theme-toggle]');
      if (tb) { toggleTheme(e); return; }
      const cp = e.target.closest('[data-copy]');
      if (cp) {
        const v = cp.dataset.copy;
        const done = () => toast('Copied to the press desk ✦');
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(v).then(done, () => { location.href = 'mailto:' + v; });
        else location.href = 'mailto:' + v;
        return;
      }
      if (e.target.closest('.menu-btn')) {
        const open = !menu.classList.contains('open');
        menu.classList.toggle('open', open);
        menuBtn.setAttribute('aria-expanded', String(open));
        return;
      }
      if (!e.target.closest('.pill-menu')) closeMenu();
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenu(); });

    // magnifying lens on the mugshot
    const photo = $('.mug-photo');
    const lens = $('.lens');
    const lensIn = $('.lens-in');
    const Z = 2.2;
    const sizeLens = () => {
      lensIn.style.width = photo.clientWidth + 'px';
      lensIn.style.height = photo.clientHeight + 'px';
    };
    sizeLens();
    addEventListener('resize', sizeLens);
    photo.addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      const b = photo.getBoundingClientRect();
      // rect is the rotated bounding box; good enough for a small tilt
      const x = (e.clientX - b.left) * (photo.clientWidth / b.width);
      const y = (e.clientY - b.top) * (photo.clientHeight / b.height);
      const r = lens.offsetWidth / 2;
      lens.style.left = x + 'px';
      lens.style.top = y + 'px';
      lensIn.style.transform = `translate(${r - x * Z}px, ${r - y * Z}px) scale(${Z})`;
    });
  }

  /* ---------- motion ---------- */
  function hideLoaderStatic() {
    html.classList.add('is-static');
    document.body.classList.remove('is-loading');
    setTimeout(() => { const l = $('#loader'); if (l) l.remove(); }, 700);
  }

  function motion() {
    const G = window.gsap, ST = window.ScrollTrigger;
    if (!G || !ST || reduceMotion) { hideLoaderStatic(); staticNav(); return; }
    G.registerPlugin(ST);
    html.classList.add('is-anim');

    if (window.Lenis) {
      lenis = new window.Lenis({ lerp: 0.085, smoothWheel: true, wheelMultiplier: 1 });
      lenis.on('scroll', ST.update);
      G.ticker.add((t) => lenis.raf(t * 1000));
      G.ticker.lagSmoothing(0);
      lenis.stop();
    }

    /* intro: initial states */
    G.set(['.ticker', '.meta-row', '.mast-nav', '.hero-kicker'], { autoAlpha: 0, y: -14 });
    G.set('.ear', { autoAlpha: 0, scale: .9 });
    G.set('.mast-in', { clipPath: 'inset(0% 100% 0% 0%)', filter: 'blur(12px)' });
    G.set('.hero-title .ch', { yPercent: 118 });
    G.set('.hl-bg', { scaleX: 0 });
    G.set(['.eyebrow', '.hero-quote', '.hero-deck', '.hero-cta > *'], { autoAlpha: 0, y: 26 });
    G.set('.mug', { autoAlpha: 0, y: 90, rotation: -8 });
    G.set('.dispatch', { autoAlpha: 0, x: 40 });
    G.set('.dispatch-item, .dispatch-head', { autoAlpha: 0, y: 16 });

    const intro = () => G.timeline({ defaults: { ease: 'expo.out', duration: 1.2 } })
      .to(['.ticker', '.meta-row'], { autoAlpha: 1, y: 0, stagger: .08, duration: .9 })
      .to('.mast-in', { clipPath: 'inset(0% 0% 0% 0%)', filter: 'blur(0px)', duration: 1.7, ease: 'power3.inOut' }, '<.05')
      .to('.ear', { autoAlpha: 1, scale: 1, stagger: .1, duration: 1 }, '<.7')
      .to(['.mast-nav', '.hero-kicker'], { autoAlpha: 1, y: 0, stagger: .08 }, '<.15')
      .to('.mug', { autoAlpha: 1, y: 0, rotation: -1.5, duration: 1.8 }, '<-.1')
      .to('.hero-title .ch', { yPercent: 0, stagger: .035, duration: 1.2 }, '<.1')
      .to('.hl-bg', { scaleX: 1, duration: 1, ease: 'expo.inOut' }, '<.35')
      .to(['.eyebrow', '.hero-quote', '.hero-deck', '.hero-cta > *'], { autoAlpha: 1, y: 0, stagger: .08 }, '<.15')
      .to('.dispatch', { autoAlpha: 1, x: 0, duration: 1.4 }, '<')
      .to('.dispatch-head, .dispatch-item', { autoAlpha: 1, y: 0, stagger: .07 }, '<.2');

    /* loader */
    const num = $('#loaderNum');
    const counter = { v: 0 };
    const tl = G.timeline({ delay: .15 });
    tl.to(counter, { v: 100, duration: 1.6, ease: 'power2.inOut', onUpdate: () => { num.textContent = pad(Math.round(counter.v), 3); } }, 0)
      .to('.loader-bar i', { scaleX: 1, duration: 1.6, ease: 'power2.inOut' }, 0)
      .to('.loader-card', { y: -24, autoAlpha: 0, duration: .55, ease: 'power3.in' })
      .addLabel('lift')
      .to('#loader', { clipPath: 'inset(0% 0% 100% 0%)', duration: 1.1, ease: 'expo.inOut' }, 'lift-=.05')
      .add(intro(), 'lift+=.45')
      .call(() => {
        $('#loader')?.remove();
        document.body.classList.remove('is-loading');
        if (lenis) lenis.start();
        ST.refresh();
      }, null, 'lift+=1.05');

    /* scroll choreography */
    G.utils.toArray('.rule-draw').forEach((el) => {
      G.fromTo(el, { scaleX: 0 }, { scaleX: 1, duration: 1.6, ease: 'expo.inOut', scrollTrigger: { trigger: el, start: 'top 92%' } });
    });

    G.utils.toArray('[data-split]').forEach((el) => {
      G.from($$('.wi', el), { yPercent: 120, rotation: 4, duration: 1.3, ease: 'expo.out', stagger: .055, scrollTrigger: { trigger: el, start: 'top 88%' } });
    });

    G.set('[data-reveal]', { autoAlpha: 0, y: 46 });
    ST.batch('[data-reveal]', {
      start: 'top 90%',
      onEnter: (b) => G.to(b, { autoAlpha: 1, y: 0, duration: 1.2, ease: 'expo.out', stagger: .1, overwrite: true })
    });

    G.from('.dropcap', { scale: .4, rotation: -12, autoAlpha: 0, duration: 1.4, ease: 'back.out(1.6)', transformOrigin: '50% 80%', scrollTrigger: { trigger: '.cols', start: 'top 85%' } });

    G.utils.toArray('.art').forEach((el) => {
      const inner = $('.art-inner', el);
      G.timeline({ scrollTrigger: { trigger: el, start: 'top 86%' } })
        .fromTo(el, { clipPath: 'inset(16% 12% 16% 12% round 4px)' }, { clipPath: 'inset(0% 0% 0% 0% round 4px)', duration: 1.6, ease: 'expo.inOut' })
        .fromTo(inner, { scale: 1.4 }, { scale: 1, duration: 2, ease: 'expo.out' }, 0);
      G.fromTo(inner, { yPercent: -3 }, { yPercent: 3, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true } });
    });

    G.fromTo('.chron-line', { scaleY: 0 }, { scaleY: 1, ease: 'none', scrollTrigger: { trigger: '.chron', start: 'top 75%', end: 'bottom 70%', scrub: .8 } });
    G.utils.toArray('.chron-dot').forEach((d) => {
      G.from(d, { scale: 0, duration: .9, ease: 'back.out(2.2)', scrollTrigger: { trigger: d, start: 'top 82%' } });
    });

    G.set('.chip', { autoAlpha: 0, y: 12, scale: .92 });
    ST.batch('.chip', { start: 'top 94%', onEnter: (b) => G.to(b, { autoAlpha: 1, y: 0, scale: 1, duration: .8, ease: 'expo.out', stagger: .035, overwrite: true }) });

    // hero depth on scroll
    G.to('.mug', { yPercent: -10, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
    G.to('.hero-title', { yPercent: -14, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
    G.to('.mast-name', { yPercent: 18, autoAlpha: .35, ease: 'none', scrollTrigger: { trigger: '.masthead', start: 'top top', end: 'bottom top', scrub: true } });

    // floating nav + progress + active section
    const pill = $('#pill');
    ST.create({ trigger: '.mast-nav', start: 'bottom top', onEnter: () => pill.classList.add('show'), onLeaveBack: () => pill.classList.remove('show') });
    ST.create({ start: 0, end: 'max', onUpdate: (s) => pill.style.setProperty('--p', s.progress.toFixed(4)) });
    NAV.forEach(([id]) => {
      const sec = document.getElementById(id);
      if (!sec) return;
      if (id === 'bulletin' && matchMedia('(min-width: 861px)').matches) return; // shares #career's band on desktop
      ST.create({
        trigger: sec, start: 'top 45%', end: 'bottom 45%',
        onToggle: (s) => { if (s.isActive) $$('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === id)); }
      });
    });

    // marquee driven by time + scroll velocity
    const track = $('.mq-move');
    let x = 0, dir = -1, boost = 0;
    const skew = G.quickTo('.marquee', 'skewY', { duration: .6, ease: 'power3' });
    ST.create({
      onUpdate: (s) => {
        const v = s.getVelocity();
        dir = s.direction === 1 ? -1 : 1;
        boost = Math.min(Math.abs(v) / 220, 9);
        skew(G.utils.clamp(-2.5, 2.5, v / -900));
      }
    });
    G.ticker.add((_, dt) => {
      const half = track.scrollWidth / 2;
      if (!half) return;
      boost *= .94;
      x += dir * 0.055 * dt * (1 + boost);
      if (x <= -half) x += half;
      if (x > 0) x -= half;
      track.style.transform = `translate3d(${x}px,0,0)`;
      if (boost < .05) skew(0);
    });

    // fine-pointer extras
    if (finePointer) pointerFX(G);

    // refit on resize
    let rz;
    addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { fitAll(); ST.refresh(); }, 180); });
  }

  function staticNav() {
    const pill = $('#pill');
    const navBottom = () => $('.mast-nav').getBoundingClientRect().bottom;
    const secs = NAV.map(([id]) => document.getElementById(id))
      .filter((s) => s && !(s.id === 'bulletin' && matchMedia('(min-width: 861px)').matches));
    const onScroll = () => {
      pill.classList.toggle('show', navBottom() < 0);
      const max = document.documentElement.scrollHeight - innerHeight;
      pill.style.setProperty('--p', max > 0 ? (scrollY / max).toFixed(4) : 0);
      let cur = secs[0] && secs[0].id;
      secs.forEach((s) => { if (s.getBoundingClientRect().top < innerHeight * .45) cur = s.id; });
      $$('[data-nav]').forEach((a) => a.classList.toggle('active', a.dataset.nav === cur));
    };
    addEventListener('scroll', onScroll, { passive: true });
    onScroll();
    addEventListener('resize', fitAll);
  }

  function pointerFX(G) {
    html.classList.add('has-cursor');
    const cur = $('.cursor');
    const label = $('.cursor-label');
    const xTo = G.quickTo(cur, 'x', { duration: .5, ease: 'power3' });
    const yTo = G.quickTo(cur, 'y', { duration: .5, ease: 'power3' });
    let primed = false;
    addEventListener('pointermove', (e) => {
      if (!primed) { primed = true; G.set(cur, { x: e.clientX, y: e.clientY }); cur.classList.remove('is-hidden'); }
      xTo(e.clientX); yTo(e.clientY);
    }, { passive: true });
    document.addEventListener('pointerleave', () => cur.classList.add('is-hidden'));
    document.addEventListener('pointerenter', () => cur.classList.remove('is-hidden'));

    document.addEventListener('pointerover', (e) => {
      const t = e.target.closest('a, button, [data-cursor]');
      if (!t) return;
      const lab = t.closest('[data-cursor]')?.dataset.cursor;
      cur.classList.add('is-hover');
      if (lab) { label.textContent = lab; cur.classList.add('has-label'); }
    });
    document.addEventListener('pointerout', (e) => {
      const t = e.target.closest('a, button, [data-cursor]');
      if (!t || (e.relatedTarget && t.contains(e.relatedTarget))) return;
      cur.classList.remove('is-hover', 'has-label');
    });

    // magnetic buttons
    $$('.magnetic').forEach((el) => {
      const mx = G.quickTo(el, 'x', { duration: .8, ease: 'elastic.out(1,.4)' });
      const my = G.quickTo(el, 'y', { duration: .8, ease: 'elastic.out(1,.4)' });
      el.addEventListener('pointermove', (e) => {
        const b = el.getBoundingClientRect();
        mx((e.clientX - (b.left + b.width / 2)) * .3);
        my((e.clientY - (b.top + b.height / 2)) * .4);
      });
      el.addEventListener('pointerleave', () => { mx(0); my(0); });
    });

    // 3D tilt + glare on project art
    $$('[data-tilt]').forEach((el) => {
      const rx = G.quickTo(el, 'rotationX', { duration: .9, ease: 'power3' });
      const ry = G.quickTo(el, 'rotationY', { duration: .9, ease: 'power3' });
      G.set(el, { transformPerspective: 1100 });
      el.addEventListener('pointermove', (e) => {
        const b = el.getBoundingClientRect();
        const px = (e.clientX - b.left) / b.width;
        const py = (e.clientY - b.top) / b.height;
        ry((px - .5) * 8);
        rx((.5 - py) * 8);
        el.style.setProperty('--mx', (px * 100).toFixed(1) + '%');
        el.style.setProperty('--my', (py * 100).toFixed(1) + '%');
      });
      el.addEventListener('pointerleave', () => { rx(0); ry(0); });
    });
  }

  /* ---------- boot ---------- */
  render();
  bindUI();
  setThemeButtons();
  const fontsReady = document.fonts && document.fonts.ready ? Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 2500))]) : Promise.resolve();
  fontsReady.then(() => { fitAll(); motion(); });
  if (document.fonts && document.fonts.load) {
    document.fonts.load('800 1em "Schibsted Grotesk"').then(() => {
      fitAll();
      if (window.ScrollTrigger) window.ScrollTrigger.refresh();
    }).catch(() => {});
  }
})();
