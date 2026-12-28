(() => {
  'use strict';

  const $ = (sel, root = document) => root.querySelector(sel);
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));

  const scene = $('#scene');
  const stage = $('#stage');
  const flight = $('#flight');
  const reader = $('#reader');
  const spread = $('#spread');
  const frame = $('#rdFrame');
  const letterArea = $('#letterArea');
  const lightbox = $('#lightbox');

  // ---------- Utilidades ----------
  function hash(str) {
    let h = 2166136261;
    for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  // Generador determinista: el mismo viaje siempre produce el mismo libro.
  function rng(seed) {
    let a = seed || 1;
    return () => {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const pick = (r, arr) => arr[Math.floor(r() * arr.length)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  const tripDay = (v) => new Date(`${v.fecha}T00:00:00`);
  const isLocked = (v) => Date.now() < tripDay(v).getTime();
  const longDate = (v) => tripDay(v).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
  const shortDate = (v) => tripDay(v).toLocaleDateString('es-ES', { day: 'numeric', month: 'short', year: 'numeric' }).replace('.', '');
  const daysLeft = (v) => Math.ceil((tripDay(v).getTime() - Date.now()) / 86400000);

  // ---------- Escala de la escena ----------
  function fit() {
    const s = Math.min(innerWidth / 800, (innerHeight - 40) / 1060) * 0.97;
    scene.style.setProperty('--s', s.toFixed(4));
  }
  fit();
  addEventListener('resize', fit);

  // ---------- Polvo en el haz de luz ----------
  (function dust() {
    const box = $('#dust');
    const r = rng(7);
    for (let i = 0; i < 28; i++) {
      const d = document.createElement('i');
      d.style.left = `${32 + r() * 36}%`;
      d.style.top = `${12 + r() * 70}%`;
      d.style.animationDuration = `${10 + r() * 14}s`;
      d.style.animationDelay = `${-r() * 20}s`;
      d.style.setProperty('--dx', `${(r() - 0.5) * 120}px`);
      d.style.setProperty('--dy', `${-60 - r() * 140}px`);
      const size = 1.5 + r() * 2.5;
      d.style.width = d.style.height = `${size}px`;
      box.appendChild(d);
    }
  })();

  // ---------- Libros ----------
  const PALETA = ['#6e1f25', '#23412f', '#1f2e4a', '#7a5520', '#4a2438', '#1e4a4a', '#5a3a1e', '#2b3b2a', '#5d2a1a', '#33304a'];
  const ESTILOS = ['bandas', 'etiqueta', 'lisa', 'tela'];
  const CINTAS = ['#8c1d22', '#1f3d6e', '#2f5a32', '#b8893b'];

  function lookFor(v) {
    const r = rng(hash(v.id));
    const l = v.lomo || {};
    const look = {
      c: pick(r, PALETA),
      h: Math.round(160 + r() * 52),
      w: Math.round(42 + r() * 16),
      estilo: pick(r, ESTILOS),
      tilt: r() < 0.3 ? (0.8 + r() * 2.2) * (r() < 0.5 ? -1 : 1) : 0,
      setback: r() < 0.22,
      ribbon: r() < 0.4,
      rb: pick(r, CINTAS),
    };
    if (l.color) look.c = l.color;
    if (l.alto) look.h = l.alto;
    if (l.ancho) look.w = l.ancho;
    if (l.estilo) look.estilo = l.estilo;
    // El título tiene que caber a lo largo del lomo.
    const room = look.h - 74;
    look.fs = Math.max(10, Math.min(look.w * 0.34, 19, room / (v.titulo.length * 0.92)));
    return look;
  }

  function spineHtml(v, look) {
    const deco = look.estilo === 'bandas' ? '<span class="band b1"></span><span class="band b2"></span>'
      : look.estilo === 'lisa' ? '<span class="emblem"></span>' : '';
    return `<span class="spine s-${look.estilo}" style="--c:${look.c};--fs:${look.fs}px">
        ${deco}<span class="title">${esc(v.titulo)}</span><span class="year">${v.fecha.slice(0, 4)}</span>
        ${isLocked(v) ? '<span class="clasp" aria-hidden="true"></span>' : ''}
      </span>`;
  }

  const viajes = [...VIAJES].sort((a, b) => a.fecha.localeCompare(b.fecha));
  if (viajes.length > CAPACIDAD) console.warn(`La estantería tiene sitio para ${CAPACIDAD} viajes; sobran ${viajes.length - CAPACIDAD}.`);
  const enEstanteria = viajes.slice(0, CAPACIDAD);
  const looks = new Map(enEstanteria.map((v) => [v.id, lookFor(v)]));

  function buildShelves() {
    const baldas = [$('#balda1'), $('#balda2')];
    enEstanteria.forEach((v, i) => {
      const look = looks.get(v.id);
      const locked = isLocked(v);
      const book = document.createElement('div');
      book.className = `book${look.setback ? ' setback' : ''}`;
      book.setAttribute('role', 'listitem');
      book.dataset.id = v.id;
      const gap = Math.ceil((Math.abs(look.tilt) * Math.PI / 180) * look.h * 0.5);
      book.style.cssText = `--h:${look.h}px;--w:${look.w}px;--tilt:${look.tilt}deg;--gap:${gap}px;--rb:${look.rb}`;
      book.innerHTML = `
        <button class="spine-btn" type="button" aria-label="${esc(`${v.titulo}, ${longDate(v)}. ${locked ? 'La carta todavía está cerrada.' : 'Con carta dentro.'} Abrir el libro.`)}">
          ${locked ? '' : '<span class="peek" aria-hidden="true"></span>'}
          ${spineHtml(v, look)}
          ${look.ribbon ? '<span class="ribbon" aria-hidden="true"></span>' : ''}
        </button>
        <span class="tag" aria-hidden="true">${esc(v.titulo)} · ${esc(shortDate(v))}</span>`;
      book.querySelector('.spine-btn').addEventListener('click', () => openTrip(v.id, true));
      baldas[Math.floor(i / POR_BALDA)].appendChild(book);
    });
    // Un sujetalibros tras el último libro de cada balda con libros, para que no se caigan.
    baldas.forEach((b) => {
      if (!b.children.length) return;
      const last = b.lastElementChild;
      const look = looks.get(last.dataset.id);
      if (!look.tilt && b.children.length > 1) last.style.setProperty('--tilt', '2.2deg');
      const end = document.createElement('span');
      end.className = 'bookend';
      end.setAttribute('aria-hidden', 'true');
      b.appendChild(end);
    });
  }
  buildShelves();

  // ---------- Bola del mundo ----------
  (function globe() {
    const btn = $('#globe');
    let raf = 0;
    btn.addEventListener('click', () => {
      const anim = btn.querySelector('.spin').getAnimations()[0];
      if (!anim) return;
      cancelAnimationFrame(raf);
      const t0 = performance.now();
      const step = (t) => {
        const k = Math.min(1, (t - t0) / 3200);
        anim.playbackRate = 14 - 13 * (1 - Math.pow(1 - k, 3));
        if (k < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    });
  })();

  // ---------- Abrir y cerrar el libro ----------
  let current = null;      // viaje abierto
  let pushed = false;      // si abrir añadió una entrada al historial
  let busy = false;
  let closeQueued = false; // atrás o Escape pulsados mientras el libro aún se abría
  let geom = null;         // medidas del vuelo, para poder deshacerlo al cerrar

  function bookSize() {
    let H = Math.min(innerHeight * 0.62, 540);
    let W = H * 0.7;
    if (W * 2 > innerWidth * 0.92) { W = innerWidth * 0.46; H = W / 0.7; }
    return { W, H };
  }

  function fillReader(v) {
    const look = looks.get(v.id);
    $('#rdTitle').textContent = v.subtitulo ? `${v.titulo} · ${v.subtitulo}` : v.titulo;
    $('#rdDate').textContent = longDate(v);
    $('#rdExternal').href = v.url;
    spread.style.setProperty('--c', look.c);
    if (frame.dataset.src !== v.url) { frame.src = v.url; frame.dataset.src = v.url; }
    setPage(innerWidth <= 820 && !isLocked(v) && location.hash.endsWith('/carta') ? 'right' : 'left');
    renderLetter(v);
  }

  // La web del itinerario está pensada para móviles de 390 px o más: en una página más
  // estrecha se dibuja a ese ancho y se reduce, en vez de dejar que se corte.
  const MIN_FRAME = 390;
  const frameWrap = $('.frame-wrap');
  function fitFrame() {
    const w = frameWrap.clientWidth - 2 * parseFloat(getComputedStyle(frameWrap).paddingLeft || 0);
    const h = frameWrap.clientHeight - 2 * parseFloat(getComputedStyle(frameWrap).paddingTop || 0);
    if (w > 0 && w < MIN_FRAME) {
      const k = w / MIN_FRAME;
      frame.style.width = `${MIN_FRAME}px`;
      frame.style.height = `${h / k}px`;
      frame.style.transform = `scale(${k})`;
      frame.style.transformOrigin = '0 0';
    } else {
      frame.style.width = frame.style.height = frame.style.transform = '';
    }
  }
  new ResizeObserver(fitFrame).observe(frameWrap);

  function setPage(p) {
    spread.dataset.page = p;
    reader.querySelectorAll('.page-tabs button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.page === p)));
  }
  reader.querySelectorAll('.page-tabs button').forEach((b) => b.addEventListener('click', () => setPage(b.dataset.page)));

  function buildFlight(v, look, W, H, T) {
    flight.innerHTML = `
      <div class="dim"></div>
      <div class="b3d" style="--W:${W}px;--H:${H}px;--T:${T}px;--c:${look.c}">
        <div class="f-back"></div>
        <div class="f-side"></div>
        <div class="f-block"></div>
        <div class="f-spine"><div style="position:absolute;left:0;top:0;width:${look.w}px;height:${look.h}px;transform:scale(${H / look.h});transform-origin:0 0">${spineHtml(v, look)}</div></div>
        <div class="cover">
          <div class="cover-out">
            <span class="c-sub">${esc(v.subtitulo || 'Cuaderno de viaje')}</span>
            <span class="c-rule"></span>
            <span class="c-title">${esc(v.titulo)}</span>
            <span class="c-rule"></span>
            <span class="c-date">${esc(longDate(v))}</span>
          </div>
          <div class="cover-in"></div>
        </div>
      </div>`;
    flight.hidden = false;
    return { b3d: $('.b3d', flight), cover: $('.cover', flight), dim: $('.dim', flight) };
  }

  const flyFrom = (g) => `translate(${g.dx}px, ${g.dy}px) scale(${g.s0}) rotateY(90deg)`;
  const centered = 'translate(0px, 0px) scale(1) rotateY(0deg)';
  const openShift = (g) => `translate(${g.W / 2}px, 0px) scale(1) rotateY(0deg)`;
  const coverShut = (g) => `translateZ(${g.T}px) rotateY(0deg)`;
  const coverOpen = (g) => `translateZ(${g.T}px) rotateY(-180deg)`;

  function measure(v) {
    const el = scene.querySelector(`.book[data-id="${CSS.escape(v.id)}"] .spine`);
    const rect = el.getBoundingClientRect();
    const { W, H } = bookSize();
    const T = Math.max(14, (rect.width / rect.height) * H);
    const cx = innerWidth / 2, cy = innerHeight / 2;
    return {
      W, H, T,
      dx: rect.left + rect.width / 2 - (cx - W / 2),
      dy: rect.top + rect.height / 2 - cy,
      s0: rect.height / H,
      R0: { left: cx - W, top: cy - H / 2, width: W * 2, height: H },
    };
  }

  function flipFrom(R0) {
    const Rf = spread.getBoundingClientRect();
    return `translate(${R0.left - Rf.left}px, ${R0.top - Rf.top}px) scale(${R0.width / Rf.width}, ${R0.height / Rf.height})`;
  }

  async function openTrip(id, push) {
    const v = enEstanteria.find((x) => x.id === id);
    if (!v || busy || current) return;
    busy = true;
    current = v;
    if (push) { history.pushState({ libro: id }, '', `#${id}`); pushed = true; }
    const bookEl = scene.querySelector(`.book[data-id="${CSS.escape(id)}"]`);
    fillReader(v);
    stage.inert = true;
    document.title = `${v.titulo} · Nuestros viajes`;

    if (reduceMotion.matches) {
      reader.hidden = false;
      $('#closeBook').focus();
      doneOpening();
      return;
    }

    const look = looks.get(id);
    geom = measure(v);
    const g = geom;
    const { b3d, cover, dim } = buildFlight(v, look, g.W, g.H, g.T);
    bookEl.classList.add('pulled');
    b3d.style.transform = flyFrom(g);
    cover.style.transform = coverShut(g);

    // 1. Sale de la balda, se gira y viene al centro enseñando la portada.
    dim.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 900, fill: 'forwards' });
    await b3d.animate([
      { transform: flyFrom(g) },
      { offset: 0.2, transform: `translate(${g.dx}px, ${g.dy - 14}px) scale(${g.s0 * 1.12}) rotateY(90deg)` },
      { transform: centered },
    ], { duration: 950, easing: 'cubic-bezier(.5, 0, .2, 1)' }).finished;
    b3d.style.transform = centered;
    await wait(140);

    // 2. Se abre por la mitad.
    b3d.animate([{ transform: centered }, { transform: openShift(g) }], { duration: 900, easing: 'cubic-bezier(.6, 0, .25, 1)', fill: 'forwards' });
    await cover.animate([{ transform: coverShut(g) }, { transform: coverOpen(g) }], { duration: 900, easing: 'cubic-bezier(.6, 0, .25, 1)', fill: 'forwards' }).finished;
    b3d.style.transform = openShift(g);
    cover.style.transform = coverOpen(g);

    // 3. Las páginas crecen hasta ocupar la pantalla.
    spread.style.setProperty('--content', '0');
    reader.hidden = false;
    const from = flipFrom(g.R0);
    $('.reader-bg', reader).animate([{ opacity: 0 }, { opacity: 1 }], { duration: 300 });
    flight.hidden = true;
    await spread.animate([{ transform: from }, { transform: 'none' }], { duration: 620, easing: 'cubic-bezier(.3, .8, .25, 1)' }).finished;
    spread.style.setProperty('--content', '1');
    $('#closeBook').focus();
    doneOpening();
  }

  function doneOpening() {
    busy = false;
    if (closeQueued) { closeQueued = false; closeTrip(); }
  }

  async function closeTrip() {
    if (!current) return;
    if (busy) { closeQueued = true; return; }
    busy = true;
    const v = current;
    const bookEl = scene.querySelector(`.book[data-id="${CSS.escape(v.id)}"]`);
    closeLightbox();

    if (reduceMotion.matches || !geom) {
      reader.hidden = true;
      finishClose(bookEl);
      return;
    }

    spread.style.setProperty('--content', '0');
    await wait(260);
    const g = { ...geom, ...measure(v) };
    const to = flipFrom(g.R0);
    $('.reader-bg', reader).animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, fill: 'forwards' });
    await spread.animate([{ transform: 'none' }, { transform: to }], { duration: 520, easing: 'cubic-bezier(.5, 0, .7, .4)' }).finished;

    const { b3d, cover, dim } = buildFlight(v, looks.get(v.id), g.W, g.H, g.T);
    dim.style.opacity = '1';
    b3d.style.transform = openShift(g);
    cover.style.transform = coverOpen(g);
    reader.hidden = true;
    $('.reader-bg', reader).getAnimations().forEach((a) => a.cancel());

    b3d.animate([{ transform: openShift(g) }, { transform: centered }], { duration: 800, easing: 'cubic-bezier(.6, 0, .25, 1)', fill: 'forwards' });
    await cover.animate([{ transform: coverOpen(g) }, { transform: coverShut(g) }], { duration: 800, easing: 'cubic-bezier(.6, 0, .25, 1)', fill: 'forwards' }).finished;
    await wait(80);
    dim.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 850, fill: 'forwards' });
    await b3d.animate([
      { transform: centered },
      { offset: 0.8, transform: `translate(${g.dx}px, ${g.dy - 14}px) scale(${g.s0 * 1.1}) rotateY(90deg)` },
      { transform: flyFrom(g) },
    ], { duration: 850, easing: 'cubic-bezier(.5, 0, .3, 1)', fill: 'forwards' }).finished;
    finishClose(bookEl);
  }

  function finishClose(bookEl) {
    bookEl.classList.remove('pulled');
    flight.hidden = true;
    flight.innerHTML = '';
    stage.inert = false;
    current = null;
    geom = null;
    busy = false;
    closeQueued = false;
    document.title = 'Nuestros viajes';
    bookEl.querySelector('.spine-btn').focus({ preventScroll: true });
  }

  $('#closeBook').addEventListener('click', () => {
    // Volver atrás deja el historial limpio, pero Safari a veces lo ignora:
    // si no llega el popstate en un momento, se cierra igualmente.
    if (pushed) {
      pushed = false;
      history.back();
      setTimeout(() => {
        if (!current) return;
        if (location.hash) history.replaceState(null, '', location.pathname + location.search);
        closeTrip();
      }, 400);
      return;
    }
    history.replaceState(null, '', location.pathname + location.search);
    closeTrip();
  });
  addEventListener('popstate', () => {
    const id = location.hash.slice(1);
    if (current && current.id !== id) { pushed = false; closeTrip(); }
    else if (!current && id) openTrip(id, false);
  });

  addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!lightbox.hidden) { closeLightbox(); return; }
    if (current && !busy) $('#closeBook').click();
  });

  // ---------- Dónde se guardan las fotos y las notas ----------
  // Con FIREBASE_CONFIG relleno van a Firestore y las veis los dos desde cualquier sitio.
  // Sin él se quedan en este navegador (IndexedDB). Las dos versiones tienen la misma forma:
  // cada foto es { uid, viaje, pie, creado, src }.
  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`);
  const blobToDataUrl = (b) => new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = rej; fr.readAsDataURL(b); });

  async function decode(file) {
    try { return await createImageBitmap(file); } catch {
      return new Promise((res, rej) => {
        const img = new Image();
        img.onload = () => res(img);
        img.onerror = rej;
        img.src = URL.createObjectURL(file);
      });
    }
  }
  // Las fotos del móvil pesan mucho: se guardan reducidas, de sobra para verlas a pantalla completa.
  async function shrink(file, max = 1800, quality = 0.86) {
    const src = await decode(file);
    const w = src.width || src.naturalWidth, h = src.height || src.naturalHeight;
    const k = Math.min(1, max / Math.max(w, h));
    const c = document.createElement('canvas');
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    c.getContext('2d').drawImage(src, 0, 0, c.width, c.height);
    return (await new Promise((r) => c.toBlob(r, 'image/jpeg', quality))) || file;
  }
  // Un documento de Firestore admite como mucho 1 MiB: se baja la calidad hasta que quepa.
  async function fitForCloud(file) {
    for (const [max, q] of [[1600, 0.82], [1400, 0.78], [1200, 0.74], [1000, 0.7], [800, 0.66]]) {
      const datos = await blobToDataUrl(await shrink(file, max, q));
      if (datos.length < 980000) return datos;
    }
    throw new Error('La foto no cabe ni reducida');
  }
  const dataUrlToBlob = async (d) => (await fetch(d)).blob();
  // Firestore reintenta en silencio sin red: con un límite, la carta avisa en vez de quedarse esperando.
  const within = (ms, promise) => Promise.race([promise, wait(ms).then(() => { throw new Error('Sin respuesta a tiempo'); })]);

  function localStore() {
    let opening;
    let urls = [];
    const req = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    function open() {
      opening ||= new Promise((res, rej) => {
        const r = indexedDB.open('nuestros-viajes', 1);
        r.onupgradeneeded = () => {
          const db = r.result;
          db.createObjectStore('fotos', { keyPath: 'uid' }).createIndex('viaje', 'viaje');
          db.createObjectStore('notas', { keyPath: 'viaje' });
        };
        r.onsuccess = () => res(r.result);
        r.onerror = () => rej(r.error);
      });
      return opening;
    }
    async function store(name, mode) { return (await open()).transaction(name, mode).objectStore(name); }
    return {
      nube: false,
      necesitaLlave: () => false,
      async fotos(viaje) {
        urls.forEach((u) => URL.revokeObjectURL(u));
        urls = [];
        const list = await req((await store('fotos', 'readonly')).index('viaje').getAll(viaje));
        return list.sort((a, b) => a.creado - b.creado).map((f) => {
          const src = URL.createObjectURL(f.blob);
          urls.push(src);
          return { uid: f.uid, viaje: f.viaje, pie: f.pie, creado: f.creado, src, blob: f.blob };
        });
      },
      async anadirFoto(viaje, file, creado) {
        const blob = await shrink(file);
        await req((await store('fotos', 'readwrite')).put({ uid: uid(), viaje, blob, pie: '', creado }));
      },
      async guardarPie(f, pie) { await req((await store('fotos', 'readwrite')).put({ uid: f.uid, viaje: f.viaje, blob: f.blob, pie, creado: f.creado })); },
      async borrarFoto(id) { await req((await store('fotos', 'readwrite')).delete(id)); },
      async nota(viaje) { return (await req((await store('notas', 'readonly')).get(viaje)))?.texto || ''; },
      async guardarNota(viaje, texto) { await req((await store('notas', 'readwrite')).put({ viaje, texto })); },
      async todasNotas() { return req((await store('notas', 'readonly')).getAll()); },
      async exportarFotos() {
        const all = await req((await store('fotos', 'readonly')).getAll());
        return Promise.all(all.map(async (f) => ({ uid: f.uid, viaje: f.viaje, pie: f.pie, creado: f.creado, datos: await blobToDataUrl(f.blob) })));
      },
      async importarFoto(f) {
        if (await req((await store('fotos', 'readonly')).get(f.uid))) return false;
        await req((await store('fotos', 'readwrite')).put({ uid: f.uid, viaje: f.viaje, blob: await dataUrlToBlob(f.datos), pie: f.pie || '', creado: f.creado || Date.now() }));
        return true;
      },
    };
  }

  // La llave forma parte de la ruta de los documentos y las reglas de Firestore solo dejan
  // leer o escribir bajo la ruta correcta: sin ella no se ve nada, aunque la configuración
  // del proyecto sea pública en el código.
  const LLAVE_KEY = 'npv-llave-estanteria';
  const readLlave = () => { try { return localStorage.getItem(LLAVE_KEY) || ''; } catch { return ''; } };

  function cloudStore(config) {
    const V = '12.6.0';
    let ready;
    let llave = readLlave();
    function fs() {
      ready ||= Promise.all([
        import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
        import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`),
      ]).then(([app, f]) => ({ f, db: f.getFirestore(app.initializeApp(config)) }));
      return ready;
    }
    const col = async (name) => { const { f, db } = await fs(); return f.collection(db, 'estanteria', llave, name); };
    const ref = async (name, id) => { const { f, db } = await fs(); return f.doc(db, 'estanteria', llave, name, id); };
    return {
      nube: true,
      necesitaLlave: () => !(llave ||= readLlave()),
      async probarLlave(intento) {
        const { f, db } = await fs();
        try {
          // Firestore reintenta en silencio si no hay red: mejor avisar que esperar sin más.
          await Promise.race([
            f.getDocFromServer(f.doc(db, 'estanteria', intento, 'notas', '_llave')),
            wait(12000).then(() => { throw new Error('Sin respuesta de Firestore'); }),
          ]);
        } catch (err) {
          if (err.code === 'permission-denied') return false;
          throw err;
        }
        llave = intento;
        try { localStorage.setItem(LLAVE_KEY, intento); } catch { /* se volverá a pedir */ }
        return true;
      },
      async fotos(viaje) {
        const { f } = await fs();
        // Siempre del servidor: sin red, la caché podría dar una lista vacía y parecer que no hay fotos.
        const snap = await within(20000, f.getDocsFromServer(f.query(await col('fotos'), f.where('viaje', '==', viaje))));
        return snap.docs.map((d) => ({ uid: d.id, ...d.data() }))
          .sort((a, b) => a.creado - b.creado)
          .map((x) => ({ uid: x.uid, viaje: x.viaje, pie: x.pie || '', creado: x.creado, src: x.datos }));
      },
      async anadirFoto(viaje, file, creado) {
        const { f } = await fs();
        const datos = await fitForCloud(file);
        await within(45000, f.setDoc(await ref('fotos', uid()), { viaje, pie: '', creado, datos }));
      },
      async guardarPie(x, pie) { const { f } = await fs(); await within(20000, f.updateDoc(await ref('fotos', x.uid), { pie })); },
      async borrarFoto(id) { const { f } = await fs(); await within(20000, f.deleteDoc(await ref('fotos', id))); },
      async nota(viaje) { const { f } = await fs(); const d = await within(20000, f.getDocFromServer(await ref('notas', viaje))); return d.exists() ? d.data().texto || '' : ''; },
      async guardarNota(viaje, texto) { const { f } = await fs(); await within(20000, f.setDoc(await ref('notas', viaje), { texto })); },
      async todasNotas() {
        const { f } = await fs();
        return (await within(60000, f.getDocsFromServer(await col('notas')))).docs.filter((d) => d.id !== '_llave').map((d) => ({ viaje: d.id, texto: d.data().texto || '' }));
      },
      async exportarFotos() {
        const { f } = await fs();
        return (await within(60000, f.getDocsFromServer(await col('fotos')))).docs.map((d) => { const x = d.data(); return { uid: d.id, viaje: x.viaje, pie: x.pie, creado: x.creado, datos: x.datos }; });
      },
      async importarFoto(x) {
        const { f } = await fs();
        const r = await ref('fotos', x.uid);
        if ((await within(20000, f.getDocFromServer(r))).exists()) return false;
        await within(45000, f.setDoc(r, { viaje: x.viaje, pie: x.pie || '', creado: x.creado || Date.now(), datos: await fitForCloud(await dataUrlToBlob(x.datos)) }));
        return true;
      },
    };
  }

  const DB = typeof FIREBASE_CONFIG !== 'undefined' && FIREBASE_CONFIG ? cloudStore(FIREBASE_CONFIG) : localStore();

  // ---------- La carta ----------
  const openedKey = (v) => `npv-carta-abierta:${v.id}`;
  const wasOpened = (v) => { try { return localStorage.getItem(openedKey(v)) === '1'; } catch { return false; } };
  const markOpened = (v) => { try { localStorage.setItem(openedKey(v), '1'); } catch { /* sin almacenamiento: se vuelve a ver el sobre */ } };

  function envelopeHtml(locked) {
    return `
      <span class="env-back"></span>
      <span class="env-letter"></span>
      <span class="env-front"></span>
      <span class="env-flap"><svg viewBox="0 0 100 62" preserveAspectRatio="none" aria-hidden="true"><path d="M1 1 L50 61 L99 1" fill="none" stroke="#120b06" stroke-width="2.5" vector-effect="non-scaling-stroke"/></svg></span>
      <span class="seal">${locked ? '🔒' : 'A·A'}</span>`;
  }

  function renderLetter(v) {
    if (isLocked(v)) {
      const d = daysLeft(v);
      letterArea.innerHTML = `
        <div class="envelope-wrap">
          <button class="envelope locked" type="button" disabled aria-label="Carta cerrada">${envelopeHtml(true)}</button>
          <p class="env-title">Todavía sin carta</p>
          <p class="env-text">Esta carta se abre el ${esc(longDate(v))}, cuando ya tengamos fotos del viaje.</p>
          <p class="env-count">${d === 1 ? 'Falta 1 día' : `Faltan ${d} días`}</p>
        </div>`;
      return;
    }
    if (!wasOpened(v)) {
      letterArea.innerHTML = `
        <div class="envelope-wrap">
          <button class="envelope" type="button" aria-label="Abrir la carta">${envelopeHtml(false)}</button>
          <p class="env-title">Una carta para ${esc(v.titulo)}</p>
          <p class="env-text">Dentro van las fotos del viaje, con su pie de foto y lo que no queramos olvidar. Rompe el sello.</p>
        </div>`;
      const env = $('.envelope', letterArea);
      env.addEventListener('click', async () => {
        env.disabled = true;
        env.classList.add('opening');
        markOpened(v);
        await wait(reduceMotion.matches ? 0 : 1350);
        if (current === v) renderLetterContent(v);
      }, { once: true });
      return;
    }
    renderLetterContent(v);
  }

  // Con las fotos en la nube, la primera vez en cada dispositivo se pide la llave.
  function askLlave(v) {
    letterArea.innerHTML = `
      <div class="envelope-wrap">
        <p class="env-title">La llave de la carta</p>
        <p class="env-text">Es la misma contraseña que abría el candado del viaje a Madrid. Solo se pide una vez en cada dispositivo.</p>
        <form class="llave-form">
          <input type="text" name="username" autocomplete="username" value="estanteria" hidden>
          <input type="password" name="password" autocomplete="current-password" aria-label="Llave" placeholder="Llave" required>
          <button type="submit" class="add-photos">Abrir</button>
        </form>
        <p class="env-count llave-error" role="alert" hidden></p>
      </div>`;
    const form = $('.llave-form', letterArea);
    const input = $('input[type="password"]', form);
    const error = $('.llave-error', letterArea);
    requestAnimationFrame(() => input.focus({ preventScroll: true }));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      error.hidden = true;
      form.querySelector('button').disabled = true;
      let ok = false;
      try { ok = await DB.probarLlave(input.value.trim()); } catch (err) {
        console.error(err);
        error.textContent = 'No se ha podido conectar. Prueba otra vez.';
        error.hidden = false;
      }
      form.querySelector('button').disabled = false;
      if (ok) { if (current === v) renderLetterContent(v); return; }
      if (error.hidden) { error.textContent = 'Esa no es la llave.'; error.hidden = false; }
      input.select();
    });
  }

  async function renderLetterContent(v) {
    if (DB.necesitaLlave()) { askLlave(v); return; }
    letterArea.innerHTML = `
      <article class="letter">
        <span class="saved" aria-live="polite"></span>
        <p class="letter-date">${esc(v.titulo)}, ${esc(longDate(v))}</p>
        <p class="letter-to">Querida Ainhoa:</p>
        <textarea class="notes" rows="4" aria-label="Anotaciones del viaje" placeholder="Escribe aquí lo que no quieras olvidar de este viaje…"></textarea>
        <div class="photos" aria-label="Fotos del viaje"></div>
        <div class="letter-actions">
          <label class="add-photos"><span aria-hidden="true">＋</span> Añadir fotos<input type="file" accept="image/*" multiple></label>
          <button class="ghost" type="button" data-act="export">Guardar copia</button>
          <label class="ghost">Recuperar copia<input type="file" accept="application/json,.json" data-act="import"></label>
          <p class="store-note">${DB.nube ? 'Las fotos y las notas se guardan en la nube: las vemos los dos desde cualquier móvil u ordenador.' : 'Las fotos y las notas se guardan en este navegador. Haz una copia de vez en cuando para no perderlas.'}</p>
        </div>
      </article>`;
    const art = $('.letter', letterArea);
    const notes = $('.notes', art);
    // la nota crece con el texto: nada de scroll propio, las fotos empiezan donde acaba
    const growNotes = () => { notes.style.height = 'auto'; notes.style.height = `${notes.scrollHeight}px`; };
    new ResizeObserver(() => { if (notes.offsetWidth) growNotes(); }).observe(art);
    const saved = $('.saved', art);
    let savedT;
    const flash = (msg = 'Guardado') => {
      saved.textContent = msg;
      saved.classList.add('on');
      clearTimeout(savedT);
      savedT = setTimeout(() => saved.classList.remove('on'), 1600);
    };

    // La nota y las fotos se piden a la vez; si la nota no llega, se puede seguir escribiendo.
    // Hasta que llega no se puede escribir: así nunca se pisa la nota guardada con una vacía.
    notes.disabled = true;
    const placeholder = notes.placeholder;
    notes.placeholder = 'Cargando la nota…';
    DB.nota(v.id).then((t) => { notes.value = t; growNotes(); notes.disabled = false; notes.placeholder = placeholder; })
      .catch((err) => { console.error(err); notes.placeholder = 'No se ha podido cargar la nota. Cierra y vuelve a abrir el libro para reintentarlo.'; });
    let noteT;
    notes.addEventListener('input', () => {
      growNotes();
      clearTimeout(noteT);
      noteT = setTimeout(() => DB.guardarNota(v.id, notes.value).then(() => flash()).catch(() => flash('No se pudo guardar')), 500);
    });

    await drawPhotos(v, art, flash);

    // Si el otro ha subido algo mientras esta pestaña estaba en segundo plano, se ve al volver.
    // No se redibuja si se está escribiendo un pie, para no perder lo tecleado.
    if (DB.nube) {
      const onVisible = async () => {
        if (document.visibilityState !== 'visible') return;
        if (!art.isConnected) { document.removeEventListener('visibilitychange', onVisible); return; }
        if (art.contains(document.activeElement) && document.activeElement.tagName === 'TEXTAREA') return;
        await drawPhotos(v, art, flash);
        try {
          const t = await DB.nota(v.id);
          if (document.activeElement !== notes) { notes.value = t; growNotes(); notes.disabled = false; notes.placeholder = placeholder; }
        } catch { /* sin red: se queda como estaba */ }
      };
      document.addEventListener('visibilitychange', onVisible);
    }

    $('.add-photos input', art).addEventListener('change', async (e) => {
      const files = [...e.target.files];
      e.target.value = '';
      if (!files.length) return;
      if (!DB.nube) navigator.storage?.persist?.().catch(() => {});
      const box = $('.photos', art);
      const note = document.createElement('p');
      note.className = 'busy';
      note.textContent = files.length === 1 ? 'Guardando la foto…' : `Guardando ${files.length} fotos…`;
      box.after(note);
      let ok = 0;
      for (const [i, file] of files.entries()) {
        if (files.length > 1) note.textContent = `Guardando ${i + 1} de ${files.length}…`;
        try {
          await DB.anadirFoto(v.id, file, Date.now() + i);
          ok++;
        } catch (err) { console.error(err); }
      }
      note.remove();
      await drawPhotos(v, art, flash);
      flash(ok === files.length ? (ok === 1 ? 'Foto guardada' : `${ok} fotos guardadas`) : `Se guardaron ${ok} de ${files.length}. Revisa la conexión y prueba otra vez.`);
    });

    $('[data-act="export"]', art).addEventListener('click', async () => {
      flash('Preparando la copia…');
      const data = {
        app: 'nuestros-viajes', version: 1, creada: new Date().toISOString(),
        notas: await DB.todasNotas(),
        fotos: await DB.exportarFotos(),
      };
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([JSON.stringify(data)], { type: 'application/json' }));
      a.download = `nuestros-viajes-copia-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 4000);
      flash('Copia descargada');
    });

    $('[data-act="import"]', art).addEventListener('change', async (e) => {
      const file = e.target.files[0];
      e.target.value = '';
      if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        if (data.app !== 'nuestros-viajes') throw new Error('No es una copia de la estantería');
        let n = 0;
        for (const f of data.fotos || []) {
          if (await DB.importarFoto(f)) n++;
        }
        for (const nt of data.notas || []) {
          if (nt.texto && !(await DB.nota(nt.viaje))) await DB.guardarNota(nt.viaje, nt.texto);
        }
        notes.value = await DB.nota(v.id);
        growNotes();
        await drawPhotos(v, art, flash);
        flash(n === 1 ? 'Recuperada 1 foto' : `Recuperadas ${n} fotos`);
      } catch (err) {
        console.error(err);
        flash('Ese archivo no es una copia válida');
      }
    });
  }

  async function drawPhotos(v, art, flash) {
    const box = $('.photos', art);
    let stored = [];
    if (!box.children.length) box.innerHTML = '<p class="busy">Cargando fotos…</p>';
    try { stored = await DB.fotos(v.id); } catch (err) {
      console.error(err);
      // No se dice "aún no hay fotos": podría parecer que se han perdido.
      $('.empty', art)?.remove();
      box.innerHTML = '<p class="empty">No se han podido cargar las fotos. <button class="ghost" type="button">Reintentar</button></p>';
      $('button', box).addEventListener('click', () => { box.innerHTML = ''; drawPhotos(v, art, flash); });
      return;
    }
    const fixed = (v.fotos || []).map((f, i) => ({ fixed: true, uid: `fija-${i}`, src: f.src, pie: f.pie || '' }));
    const all = [...fixed, ...stored];
    $('.empty', art)?.remove();
    if (!all.length) {
      box.innerHTML = '';
      box.insertAdjacentHTML('afterend', '<p class="empty">Aún no hay fotos. Añade las del viaje y escríbeles su pie.</p>');
      return;
    }
    box.innerHTML = '';
    for (const f of all) {
      const r = rng(hash(f.uid));
      const { src } = f;
      const fig = document.createElement('figure');
      fig.className = 'polaroid';
      fig.style.setProperty('--r', `${((r() - 0.5) * 5).toFixed(2)}deg`);
      fig.style.setProperty('--tape', `${((r() - 0.5) * 10).toFixed(1)}deg`);
      fig.innerHTML = `
        <button class="ph" type="button" aria-label="Ampliar la foto"><img src="${src}" alt="" loading="lazy" decoding="async"></button>
        ${f.fixed ? `<p class="fixed-cap">${esc(f.pie)}</p>`
          : `<textarea rows="1" aria-label="Pie de foto" placeholder="Escribe un pie de foto…" maxlength="160">${esc(f.pie)}</textarea>
             <button class="edit" type="button" aria-label="Editar el pie de foto">✎ Editar</button>
             <button class="del" type="button" aria-label="Quitar la foto">✕</button>`}`;
      $('.ph', fig).addEventListener('click', () => openLightbox(src, f.fixed ? f.pie : $('textarea', fig).value));
      if (!f.fixed) {
        const ta = $('textarea', fig);
        const grow = () => { ta.style.height = 'auto'; ta.style.height = `${ta.scrollHeight}px`; };
        // la altura se mide cuando el pie ya está en pantalla y tiene su ancho real
        new ResizeObserver(() => { if (ta.offsetWidth) grow(); }).observe(ta);
        let t;
        ta.addEventListener('input', () => {
          grow();
          clearTimeout(t);
          t = setTimeout(() => { f.pie = ta.value; DB.guardarPie(f, f.pie).then(() => flash()).catch(() => flash('No se pudo guardar')); }, 500);
        });
        // el pie siempre se puede tocar, pero el botón deja claro que es editable
        const edit = $('.edit', fig);
        edit.addEventListener('pointerdown', (e) => e.preventDefault()); // que el clic no le quite el foco al pie
        edit.addEventListener('click', () => {
          if (document.activeElement === ta) { ta.blur(); return; }
          ta.focus();
          ta.setSelectionRange(ta.value.length, ta.value.length);
        });
        ta.addEventListener('focus', () => { edit.textContent = '✓ Listo'; edit.setAttribute('aria-label', 'Terminar de editar'); fig.classList.add('editing'); });
        ta.addEventListener('blur', () => { edit.textContent = '✎ Editar'; edit.setAttribute('aria-label', 'Editar el pie de foto'); fig.classList.remove('editing'); });
        ta.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ta.blur(); } });
        const del = $('.del', fig);
        let armed = false;
        del.addEventListener('click', async () => {
          if (!armed) {
            armed = true;
            del.classList.add('confirm');
            del.textContent = '¿Quitar?';
            setTimeout(() => { armed = false; del.classList.remove('confirm'); del.textContent = '✕'; }, 3000);
            return;
          }
          await DB.borrarFoto(f.uid);
          await drawPhotos(v, art, flash);
          flash('Foto quitada');
        });
      }
      box.appendChild(fig);
    }
  }

  // ---------- Foto ampliada ----------
  function openLightbox(src, cap) {
    $('#lbImg').src = src;
    $('#lbCap').textContent = cap || '';
    $('#lbCap').hidden = !cap;
    lightbox.hidden = false;
    $('#lbClose').focus();
  }
  function closeLightbox() { lightbox.hidden = true; $('#lbImg').removeAttribute('src'); }
  $('#lbClose').addEventListener('click', closeLightbox);
  lightbox.addEventListener('click', (e) => { if (e.target === lightbox) closeLightbox(); });

  // ---------- Entrada directa con #viaje ----------
  const start = location.hash.slice(1);
  if (start) {
    const go = () => openTrip(start, false);
    (document.fonts?.ready || Promise.resolve()).then(() => setTimeout(go, 400));
  }
})();
