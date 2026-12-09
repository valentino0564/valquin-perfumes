// Página de políticas: toma nombre, logo y WhatsApp de la misma configuración que usa la tienda.
import { sb, esc } from './config.js';

const $ = (s) => document.querySelector(s);
let numero = '';

async function iniciar() {
  const { data: cfg } = await sb.from('config').select('nombre_tienda, logo_url, whatsapp').eq('id', 1).maybeSingle();
  if (!cfg) return;
  const nombre = cfg.nombre_tienda || 'Valquin Perfumes';
  $('#nombreTienda').textContent = nombre;
  $('#pieNombre').textContent = nombre;
  $('.logo-letra').textContent = nombre.trim().charAt(0).toUpperCase() || 'V';
  if (cfg.logo_url) $('#logo').innerHTML = `<img src="${esc(cfg.logo_url)}" alt="${esc(nombre)}">`;
  numero = (cfg.whatsapp || '').replace(/\D/g, '');
  if (numero) $('#polWsp').href = `https://wa.me/${numero}?text=${encodeURIComponent('Hola, tengo una consulta sobre las políticas de la tienda 😊')}`;
  else $('#polWsp').hidden = true;
}

// Botón de arrepentimiento: abre WhatsApp con el pedido de cancelación ya escrito
$('#btnArrepentimiento').addEventListener('click', () => {
  if (!numero) { aviso('No pudimos cargar el WhatsApp de la tienda. Probá de nuevo en un momento.'); return; }
  const texto = 'Hola, quiero ejercer mi derecho de arrepentimiento y cancelar mi compra.\n\n'
    + 'Nombre y apellido: \nPerfume(s) comprado(s): \nFecha de compra o retiro: \n\n'
    + 'Quedo a la espera del código de identificación de mi solicitud.';
  window.open(`https://wa.me/${numero}?text=${encodeURIComponent(texto)}`, '_blank', 'noopener');
});

// Las tarjetas aparecen al deslizar
const obs = new IntersectionObserver((entradas) => {
  entradas.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('visible'); obs.unobserve(e.target); } });
}, { threshold: 0.08 });
document.querySelectorAll('.pol-card, .pol-contacto').forEach((el) => obs.observe(el));

// Marca en el menú la sección que se está leyendo
const nav = $('.pol-nav');
const chips = [...nav.querySelectorAll('.chip')];
const obsNav = new IntersectionObserver((entradas) => {
  entradas.forEach((e) => {
    if (!e.isIntersecting) return;
    chips.forEach((c) => {
      const activo = c.getAttribute('href') === `#${e.target.id}`;
      c.classList.toggle('activo', activo);
      // Solo desliza el menú de costado (scrollIntoView movería también la página)
      if (activo) nav.scrollTo({ left: c.offsetLeft - nav.clientWidth / 2 + c.offsetWidth / 2, behavior: 'smooth' });
    });
  });
}, { rootMargin: '-40% 0px -55% 0px' });
document.querySelectorAll('.pol-card').forEach((el) => obsNav.observe(el));

// Al entrar con un link directo (#cambios, etc.) resalta esa sección
function resaltar() {
  const el = location.hash && document.querySelector(location.hash);
  if (!el || !el.classList.contains('pol-card')) return;
  el.scrollIntoView({ block: 'start' });
  el.classList.remove('resaltada'); void el.offsetWidth; el.classList.add('resaltada');
}
window.addEventListener('hashchange', resaltar);
// Espera a que carguen las tipografías para que la posición sea la correcta
(document.fonts?.ready ?? Promise.resolve()).then(resaltar);

let tAviso;
function aviso(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('visible');
  clearTimeout(tAviso);
  tAviso = setTimeout(() => t.classList.remove('visible'), 2600);
}

new ResizeObserver(([e]) => {
  document.documentElement.style.setProperty('--alto-cabecera', `${e.target.offsetHeight}px`);
}).observe(document.querySelector('.cabecera'));

iniciar();
