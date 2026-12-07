import { sb, fmt, precioFinal, esc, FRASCO_SVG } from './config.js';

const $ = (s) => document.querySelector(s);
const CLAVE_CARRITO = 'valquin-carrito';

let productos = [];
let config = { whatsapp: '', nombre_tienda: 'Valquin Perfumes' };
let filtro = 'todos';
let carrito = cargarCarrito();

/* ---------------- Carga de datos ---------------- */
async function iniciar() {
  const [{ data: cfg }, { data: prods, error }] = await Promise.all([
    sb.from('config').select('*').eq('id', 1).maybeSingle(),
    sb.from('productos').select('*').eq('activo', true)
      .order('destacado', { ascending: false }).order('orden').order('creado', { ascending: false }),
  ]);
  if (cfg) aplicarConfig(cfg);
  if (error) {
    $('#grilla').innerHTML = `<div class="vacio"><strong>No pudimos cargar los perfumes</strong>Revisá tu conexión y volvé a intentar.</div>`;
    return;
  }
  productos = prods || [];
  // Actualiza precios del carrito por si cambiaron en el admin
  carrito = carrito.filter((i) => productos.some((p) => p.id === i.id));
  guardarCarrito();
  pintarGrilla();
  pintarCarrito();
}

function aplicarConfig(cfg) {
  config = cfg;
  const nombre = cfg.nombre_tienda || 'Valquin Perfumes';
  document.title = nombre;
  $('#nombreTienda').textContent = nombre;
  $('#pieNombre').textContent = nombre;
  $('.logo-letra').textContent = nombre.trim().charAt(0).toUpperCase() || 'V';
  if (cfg.logo_url) $('#logo').innerHTML = `<img src="${esc(cfg.logo_url)}" alt="${esc(nombre)}">`;

  if (cfg.anuncio_activo && cfg.anuncio?.trim()) {
    const t = esc(cfg.anuncio.trim());
    $('#anuncioTrack').innerHTML = Array(8).fill(`<span>${t}</span>`).join('');
    $('#anuncio').hidden = false;
  }
  if (cfg.instagram?.trim()) {
    const ig = cfg.instagram.trim().replace(/^@/, '');
    const a = $('#pieInsta');
    a.href = ig.startsWith('http') ? ig : `https://instagram.com/${ig}`;
    a.textContent = '@' + ig.replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/\/$/, '');
    a.hidden = false;
  }
}

/* ---------------- Grilla ---------------- */
function fotoHTML(p) {
  return p.imagen_url
    ? `<img src="${esc(p.imagen_url)}" alt="${esc(p.nombre)}" loading="lazy">`
    : `<div class="sin-foto">${FRASCO_SVG}</div>`;
}

function preciosHTML(p) {
  return p.descuento > 0
    ? `<span class="precio">${fmt(precioFinal(p))}</span><span class="precio-viejo">${fmt(p.precio)}</span>`
    : `<span class="precio">${fmt(p.precio)}</span>`;
}

function pintarGrilla() {
  const lista = filtro === 'todos' ? productos : productos.filter((p) => p.genero === filtro);
  const g = $('#grilla');
  if (!lista.length) {
    g.innerHTML = `<div class="vacio"><strong>Muy pronto ✨</strong>${productos.length ? 'No hay perfumes en esta categoría por ahora.' : 'Estamos cargando nuestros perfumes.'}</div>`;
    return;
  }
  g.innerHTML = lista.map((p, i) => `
    <article class="card" style="animation-delay:${Math.min(i, 12) * 60}ms" data-id="${p.id}">
      <div class="card-foto" data-accion="ver">
        ${fotoHTML(p)}
        <span class="etiqueta">${esc(p.genero)}</span>
        ${p.descuento > 0 ? `<span class="dto">-${p.descuento}%</span>` : ''}
        ${p.destacado ? `<span class="destacado-tag">★ Destacado</span>` : ''}
      </div>
      <div class="card-info">
        ${p.marca ? `<span class="card-marca">${esc(p.marca)}</span>` : ''}
        <h3 class="card-nombre">${esc(p.nombre)}</h3>
        ${p.ml ? `<span class="card-ml">${esc(p.ml)}</span>` : ''}
        ${p.descripcion ? `<p class="card-desc" data-accion="ver">${esc(p.descripcion)}</p>` : ''}
        <div class="precios">${preciosHTML(p)}</div>
        <div class="card-botones">
          <button class="btn-agregar" data-accion="agregar">Agregar al carrito</button>
          <button class="btn-ya" data-accion="ya">Comprar ahora</button>
        </div>
      </div>
    </article>`).join('');
}

$('#grilla').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-accion]');
  const card = e.target.closest('.card');
  if (!btn || !card) return;
  const p = productos.find((x) => x.id === card.dataset.id);
  if (!p) return;
  const accion = btn.dataset.accion;
  if (accion === 'ver') abrirHoja(p);
  if (accion === 'agregar') { agregar(p); volarAlCarrito(card.querySelector('.card-foto')); }
  if (accion === 'ya') comprarAhora([{ ...itemDe(p), cant: 1 }]);
});

$('#filtros').addEventListener('click', (e) => {
  const chip = e.target.closest('.chip');
  if (!chip) return;
  document.querySelectorAll('.chip').forEach((c) => c.classList.toggle('activo', c === chip));
  filtro = chip.dataset.f;
  pintarGrilla();
});

/* ---------------- Hoja de detalle ---------------- */
function abrirHoja(p) {
  $('#hojaContenido').innerHTML = `
    <div class="hoja-foto" style="position:relative">${fotoHTML(p)}
      ${p.descuento > 0 ? `<span class="dto">-${p.descuento}%</span>` : ''}</div>
    <div class="hoja-info">
      ${p.marca ? `<span class="card-marca">${esc(p.marca)}</span>` : ''}
      <h3 id="hojaTitulo">${esc(p.nombre)}</h3>
      <span class="card-ml">${esc([p.genero, p.ml].filter(Boolean).join(' · '))}</span>
      ${p.descripcion ? `<p class="card-desc">${esc(p.descripcion)}</p>` : ''}
      <div class="precios">${preciosHTML(p)}</div>
      <div class="hoja-botones">
        <button class="btn-agregar" id="hojaAgregar">Agregar al carrito</button>
        <button class="btn-ya" id="hojaYa">Comprar ahora</button>
      </div>
    </div>`;
  const hoja = $('#hoja');
  hoja.classList.add('abierta');
  hoja.setAttribute('aria-hidden', 'false');
  $('#hojaAgregar').onclick = () => {
    agregar(p);
    volarAlCarrito($('#hoja .hoja-foto'));
    setTimeout(cerrarHoja, 250);
  };
  $('#hojaYa').onclick = () => comprarAhora([{ ...itemDe(p), cant: 1 }]);
}
function cerrarHoja() {
  $('#hoja').classList.remove('abierta');
  $('#hoja').setAttribute('aria-hidden', 'true');
}
$('#cerrarHoja').onclick = cerrarHoja;
$('#hoja').addEventListener('click', (e) => { if (e.target.id === 'hoja') cerrarHoja(); });

/* ---------------- Animación: el producto vuela al carrito ---------------- */
function volarAlCarrito(origen) {
  const destino = $('#btnCarrito');
  if (!origen) return;
  const a = origen.getBoundingClientRect();
  const b = destino.getBoundingClientRect();
  const tam = Math.min(a.width, 150);
  const v = document.createElement('div');
  v.className = 'volador';
  const img = origen.querySelector('img');
  v.innerHTML = img ? `<img src="${img.src}" alt="">` : `<div class="sin-foto">${FRASCO_SVG}</div>`;
  Object.assign(v.style, {
    width: tam + 'px', height: tam + 'px',
    left: a.left + a.width / 2 - tam / 2 + 'px',
    top: a.top + a.height / 2 - tam / 2 + 'px',
  });
  document.body.appendChild(v);

  const dx = b.left + b.width / 2 - (a.left + a.width / 2);
  const dy = b.top + b.height / 2 - (a.top + a.height / 2);
  const anim = v.animate([
    { transform: 'translate(0,0) scale(1) rotate(0)', opacity: 1, borderRadius: '18px' },
    { transform: `translate(${dx * 0.35}px, ${dy * 0.55 - 90}px) scale(.7) rotate(-12deg)`, opacity: 1, offset: 0.45 },
    { transform: `translate(${dx}px, ${dy}px) scale(.12) rotate(20deg)`, opacity: .6, borderRadius: '50%' },
  ], { duration: 820, easing: 'cubic-bezier(.45,.05,.4,1)' });
  anim.onfinish = () => {
    v.remove();
    destino.classList.remove('salto');
    void destino.offsetWidth;
    destino.classList.add('salto');
  };
}

/* ---------------- Carrito ---------------- */
function cargarCarrito() {
  try { return JSON.parse(localStorage.getItem(CLAVE_CARRITO)) || []; } catch { return []; }
}
function guardarCarrito() { localStorage.setItem(CLAVE_CARRITO, JSON.stringify(carrito.map(({ id, cant }) => ({ id, cant })))); }

// Arma los datos de un item a partir del producto actual (precios siempre frescos)
function itemDe(p) {
  return { id: p.id, nombre: p.nombre, ml: p.ml, precio: p.precio, final: precioFinal(p), imagen_url: p.imagen_url };
}
function itemsCarrito() {
  return carrito.map((i) => {
    const p = productos.find((x) => x.id === i.id);
    return p ? { ...itemDe(p), cant: i.cant } : null;
  }).filter(Boolean);
}

function agregar(p) {
  const ex = carrito.find((i) => i.id === p.id);
  if (ex) ex.cant++; else carrito.push({ id: p.id, cant: 1 });
  guardarCarrito();
  pintarCarrito();
  aviso(`${p.nombre} agregado 💖`);
}

function pintarCarrito() {
  const items = itemsCarrito();
  const unidades = items.reduce((s, i) => s + i.cant, 0);
  const badge = $('#badge');
  badge.textContent = unidades;
  badge.classList.toggle('visible', unidades > 0);

  const cont = $('#carritoItems');
  if (!items.length) {
    cont.innerHTML = `<div class="carrito-vacio">${FRASCO_SVG}<p>Tu carrito está vacío</p></div>`;
  } else {
    cont.innerHTML = items.map((i) => `
      <div class="item" data-id="${i.id}">
        <div class="item-foto">${i.imagen_url ? `<img src="${esc(i.imagen_url)}" alt="">` : `<div class="sin-foto">${FRASCO_SVG}</div>`}</div>
        <div class="item-info">
          <div class="item-nombre">${esc(i.nombre)}${i.ml ? ` · ${esc(i.ml)}` : ''}</div>
          <div class="item-precio">${fmt(i.final * i.cant)}${i.final < i.precio ? ` <span class="precio-viejo">${fmt(i.precio * i.cant)}</span>` : ''}</div>
          <div class="cantidad">
            <button data-op="menos" aria-label="Quitar uno">−</button><span>${i.cant}</span><button data-op="mas" aria-label="Sumar uno">+</button>
            <button class="quitar" data-op="quitar">Quitar</button>
          </div>
        </div>
      </div>`).join('');
  }
  const total = items.reduce((s, i) => s + i.final * i.cant, 0);
  const ahorro = items.reduce((s, i) => s + (i.precio - i.final) * i.cant, 0);
  $('#total').textContent = fmt(total);
  let el = document.querySelector('.ahorro');
  if (ahorro > 0) {
    if (!el) { el = document.createElement('p'); el.className = 'ahorro'; $('.total').after(el); }
    el.textContent = `Ahorrás ${fmt(ahorro)} 🎉`;
  } else if (el) el.remove();
  $('#comprarCarrito').disabled = !items.length;
}

$('#carritoItems').addEventListener('click', (e) => {
  const b = e.target.closest('[data-op]');
  if (!b) return;
  const id = b.closest('.item').dataset.id;
  const it = carrito.find((i) => i.id === id);
  if (!it) return;
  if (b.dataset.op === 'mas') it.cant++;
  if (b.dataset.op === 'menos') it.cant--;
  if (b.dataset.op === 'quitar' || it.cant <= 0) carrito = carrito.filter((i) => i.id !== id);
  guardarCarrito();
  pintarCarrito();
});

function abrirCarrito() {
  $('#velo').hidden = false;
  requestAnimationFrame(() => $('#velo').classList.add('visible'));
  $('#carrito').classList.add('abierto');
  $('#carrito').setAttribute('aria-hidden', 'false');
}
function cerrarCarrito() {
  $('#velo').classList.remove('visible');
  $('#carrito').classList.remove('abierto');
  $('#carrito').setAttribute('aria-hidden', 'true');
  setTimeout(() => { $('#velo').hidden = true; }, 300);
}
$('#btnCarrito').onclick = abrirCarrito;
$('#cerrarCarrito').onclick = cerrarCarrito;
$('#velo').onclick = cerrarCarrito;
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { cerrarCarrito(); cerrarHoja(); } });
$('#comprarCarrito').onclick = () => comprarAhora(itemsCarrito());

/* ---------------- WhatsApp ---------------- */
function comprarAhora(items) {
  if (!items.length) return;
  const numero = (config.whatsapp || '').replace(/\D/g, '');
  if (!numero) { aviso('La tienda todavía no cargó su número de WhatsApp'); return; }
  const lineas = items.map((i) => {
    const desc = i.final < i.precio ? ` (con descuento, antes ${fmt(i.precio * i.cant)})` : '';
    return `• ${i.cant} x ${i.nombre}${i.ml ? ` (${i.ml})` : ''} — ${fmt(i.final * i.cant)}${desc}`;
  });
  const total = items.reduce((s, i) => s + i.final * i.cant, 0);
  const texto = `Hola, quiero esto 😊\n\n${lineas.join('\n')}\n\nTotal: ${fmt(total)}\n\n¿Me confirmás disponibilidad y forma de pago?`;
  window.open(`https://wa.me/${numero}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
}

/* ---------------- Aviso ---------------- */
let tAviso;
function aviso(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('visible');
  clearTimeout(tAviso);
  tAviso = setTimeout(() => t.classList.remove('visible'), 2200);
}

pintarCarrito();
iniciar();
