// Asesor "¿No sabés qué perfume elegir?": cuestionario + resultados.
// Usa los productos que ya cargó la tienda (no consulta ni guarda un catálogo aparte).
import { esc, fmt, precioFinal, FRASCO_SVG } from './config.js';
import { recomendar, nivel } from './recomendador.js';

const PREGUNTAS = [
  { id: 'genero', titulo: '¿Para quién buscás un perfume?', opciones: [
    ['masculino', 'Hombre', '🧔'], ['femenino', 'Mujer', '👩'], ['unisex', 'Unisex', '✨'],
  ] },
  { id: 'familia', titulo: '¿Qué familias olfativas preferís?', opciones: [
    ['dulce', 'Dulces y avainilladas', '🍯'], ['fresca', 'Frescas y cítricas', '🍋'], ['amaderada', 'Amaderadas e intensas', '🌲'],
    ['floral', 'Florales', '🌸'], ['frutal', 'Frutales', '🍑'], ['especiada', 'Especiadas', '🌶️'],
  ] },
  { id: 'ocasion', titulo: '¿Para qué ocasión lo necesitás?', opciones: [
    ['diario', 'Uso diario', '☕'], ['trabajo', 'Trabajo o estudio', '💼'], ['citas', 'Salidas y citas', '🥂'],
    ['eventos', 'Fiestas y eventos', '🎉'], ['todas', 'Todas las ocasiones', '🌟'],
  ] },
  { id: 'intensidad', titulo: '¿Qué intensidad preferís?', opciones: [
    ['suave', 'Suave y discreta', '🍃'], ['equilibrada', 'Equilibrada', '⚖️'], ['intensa', 'Intensa y llamativa', '🔥'],
  ] },
  { id: 'momento', titulo: '¿Cuándo lo usarías principalmente?', opciones: [
    ['dia', 'Día', '☀️'], ['noche', 'Noche', '🌙'], ['ambos', 'Ambos', '🌗'],
  ] },
  { id: 'estilo', titulo: '¿Qué estilo te representa?', opciones: [
    ['elegante', 'Elegante y sofisticado', '🎩'], ['juvenil', 'Juvenil y moderno', '🎧'],
    ['sensual', 'Sensual y seductor', '💋'], ['fresco', 'Fresco y relajado', '🌿'],
  ] },
];

export function iniciarAsesor({ obtenerProductos, catalogoListo, verProducto }) {
  const $ = (s) => document.querySelector(s);
  const modal = $('#asesor');
  const cuerpo = $('#asesorCuerpo');
  let paso = 0;
  let respuestas = {};
  let ultimoFoco = null;
  let usandoTeclado = false;
  document.addEventListener('keydown', (e) => { if (e.key === 'Tab' || e.key === 'Enter' || e.key === ' ') usandoTeclado = true; });
  document.addEventListener('pointerdown', () => { usandoTeclado = false; });

  /* ---------- Abrir / cerrar ---------- */
  function abrir() {
    ultimoFoco = document.activeElement;
    paso = 0; respuestas = {};
    modal.hidden = false;
    document.body.classList.add('sin-scroll');
    requestAnimationFrame(() => modal.classList.add('abierto'));
    pintarPregunta('entra');
  }
  function cerrar() {
    modal.classList.remove('abierto');
    document.body.classList.remove('sin-scroll');
    setTimeout(() => { modal.hidden = true; }, 350);
    ultimoFoco?.focus?.();
  }

  document.querySelectorAll('[data-abrir-asesor]').forEach((b) => b.addEventListener('click', abrir));
  $('#asesorCerrar').addEventListener('click', cerrar);
  modal.addEventListener('click', (e) => { if (e.target === modal) cerrar(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !modal.hidden) cerrar(); });

  /* ---------- Progreso ---------- */
  function progreso(n) {
    $('#asesorBarra').style.width = `${(n / PREGUNTAS.length) * 100}%`;
    $('#asesorPaso').textContent = n < PREGUNTAS.length ? `Pregunta ${n + 1} de ${PREGUNTAS.length}` : '¡Listo!';
    $('#asesorPuntos').innerHTML = PREGUNTAS.map((_, i) =>
      `<span class="${i < n ? 'hecho' : i === n ? 'actual' : ''}"></span>`).join('');
  }

  /* ---------- Transición entre pantallas ---------- */
  function cambiar(html, dir) {
    cuerpo.classList.remove('entra', 'avanza', 'retrocede');
    void cuerpo.offsetWidth;
    cuerpo.innerHTML = html;
    cuerpo.classList.add(dir);
    cuerpo.scrollTop = 0;
  }

  /* ---------- Pregunta ---------- */
  function pintarPregunta(dir = 'avanza') {
    const q = PREGUNTAS[paso];
    const ultima = paso === PREGUNTAS.length - 1;
    progreso(paso);
    cambiar(`
      <h3 class="asesor-pregunta" id="asesorTitulo">${q.titulo}</h3>
      <div class="asesor-opciones ${q.opciones.length > 4 ? 'dos-col' : ''}" role="radiogroup" aria-labelledby="asesorTitulo">
        ${q.opciones.map(([v, txt, ico], i) => `
          <button class="asesor-op ${respuestas[q.id] === v ? 'elegida' : ''}" role="radio"
            aria-checked="${respuestas[q.id] === v}" data-v="${v}" style="animation-delay:${80 + i * 55}ms">
            <span class="op-ico" aria-hidden="true">${ico}</span>
            <span class="op-txt">${txt}</span>
            <span class="op-check" aria-hidden="true"></span>
          </button>`).join('')}
      </div>
      <div class="asesor-nav">
        <button class="asesor-volver" data-nav="volver" ${paso === 0 ? 'hidden' : ''}>← Anterior</button>
        ${ultima
          ? `<button class="btn-principal asesor-finalizar" data-nav="finalizar" ${respuestas[q.id] ? '' : 'disabled'}>Ver mis recomendaciones</button>`
          : respuestas[q.id] ? `<button class="asesor-siguiente" data-nav="siguiente">Siguiente →</button>` : ''}
      </div>`, dir);
    // El foco solo se mueve si se está usando el teclado (en celular no marca nada de más)
    if (usandoTeclado) setTimeout(() => cuerpo.querySelector('.asesor-op.elegida, .asesor-op')?.focus({ preventScroll: true }), 60);
  }

  cuerpo.addEventListener('click', (e) => {
    const op = e.target.closest('.asesor-op');
    if (op) return elegir(op);
    const nav = e.target.closest('[data-nav]')?.dataset.nav;
    if (nav === 'volver' && paso > 0) { paso--; pintarPregunta('retrocede'); }
    if (nav === 'siguiente') { paso++; pintarPregunta('avanza'); }
    if (nav === 'finalizar') mostrarResultados();
    if (nav === 'repetir') { paso = 0; respuestas = {}; pintarPregunta('retrocede'); }
    const ver = e.target.closest('[data-ver]');
    if (ver) {
      const p = obtenerProductos().find((x) => x.id === ver.dataset.ver);
      if (p) { cerrar(); setTimeout(() => verProducto(p), 200); }
    }
  });

  function elegir(op) {
    const q = PREGUNTAS[paso];
    respuestas[q.id] = op.dataset.v;
    cuerpo.querySelectorAll('.asesor-op').forEach((b) => {
      const sel = b === op;
      b.classList.toggle('elegida', sel);
      b.setAttribute('aria-checked', sel);
    });
    if (paso < PREGUNTAS.length - 1) {
      // Avanza solo, dejando ver la selección un instante
      const actual = paso;
      setTimeout(() => { if (paso === actual && !modal.hidden) { paso++; pintarPregunta('avanza'); } }, 380);
    } else {
      cuerpo.querySelector('.asesor-finalizar').disabled = false;
    }
  }

  /* ---------- Resultados ---------- */
  async function mostrarResultados() {
    progreso(PREGUNTAS.length);
    cambiar(`
      <div class="asesor-analizando">
        <div class="frasco-anim">${FRASCO_SVG}</div>
        <p>Analizando tu perfil olfativo…</p>
      </div>`, 'avanza');
    const [productos] = await Promise.all([catalogoListo().then(obtenerProductos), new Promise((r) => setTimeout(r, 1100))]);
    if (modal.hidden) return;

    if (!productos.length) {
      cambiar(`<div class="asesor-vacio"><strong>Todavía no hay perfumes disponibles</strong>
        <p>Volvé a intentarlo en un rato.</p>
        <button class="asesor-siguiente" data-nav="repetir">Volver a empezar</button></div>`, 'avanza');
      return;
    }

    const { top, alternativa } = recomendar(productos, respuestas);
    const mejor = top[0]?.porcentaje ?? 0;
    const saludo = mejor >= 62
      ? '¡Encontramos tu match! 💛'
      : 'Estas son las opciones que más se acercan a lo que buscás';
    const sub = mejor >= 62
      ? 'Según tus respuestas, estos perfumes de nuestra tienda son ideales para vos.'
      : 'No tenemos un perfume que cumpla todo al 100%, pero estos son los más compatibles de nuestro catálogo actual.';

    cambiar(`
      <div class="res-cab">
        <span class="res-pre">Tu resultado</span>
        <h3>${saludo}</h3>
        <p>${sub}</p>
      </div>
      <div class="res-lista">
        ${top.map((e, i) => tarjeta(e, i)).join('')}
      </div>
      ${alternativa ? `
        <div class="res-alt">
          <h4><span>✨</span> También te puede gustar</h4>
          <p class="res-alt-sub">Una alternativa ${alternativa.familiaPrincipal ? `con un perfil más ${esc(alternativa.familiaPrincipal)}` : 'diferente'} por si querés probar algo distinto.</p>
          ${tarjeta(alternativa, top.length, true)}
        </div>` : ''}
      <div class="asesor-nav res-nav">
        <button class="asesor-volver" data-nav="repetir">↺ Volver a hacer el cuestionario</button>
      </div>`, 'avanza');

    // Anima los porcentajes
    cuerpo.querySelectorAll('.res-anillo').forEach((el) => {
      const meta = +el.dataset.pct;
      const t0 = performance.now();
      const dur = 1100 + (+el.dataset.i) * 150;
      const paso = (t) => {
        const k = Math.min(1, (t - t0) / dur);
        const v = Math.round(meta * (1 - Math.pow(1 - k, 3)));
        el.style.setProperty('--pct', v);
        el.querySelector('b').textContent = v + '%';
        if (k < 1) requestAnimationFrame(paso);
      };
      requestAnimationFrame(paso);
    });
  }

  function tarjeta(e, i, esAlt = false) {
    const p = e.producto;
    const foto = p.imagen_url ? `<img src="${esc(p.imagen_url)}" alt="${esc(p.nombre)}" loading="lazy">` : `<div class="sin-foto">${FRASCO_SVG}</div>`;
    const precio = p.descuento > 0
      ? `<span class="precio">${fmt(precioFinal(p))}</span> <span class="precio-viejo">${fmt(p.precio)}</span>`
      : `<span class="precio">${fmt(p.precio)}</span>`;
    const motivos = e.motivos.length ? e.motivos.slice(0, 3) : ['Es la opción disponible más cercana a tus respuestas.'];
    return `
      <article class="res-card ${esAlt ? 'alt' : ''} ${i === 0 && !esAlt ? 'primero' : ''}" style="animation-delay:${150 + i * 140}ms">
        ${i === 0 && !esAlt ? '<span class="res-corona">★ Tu mejor match</span>' : ''}
        <div class="res-foto">${foto}</div>
        <div class="res-info">
          <div class="res-top">
            <div>
              ${p.marca ? `<span class="card-marca">${esc(p.marca)}</span>` : ''}
              <h4 class="res-nombre">${esc(p.nombre)}</h4>
              <span class="card-ml">${esc([p.genero, p.ml].filter(Boolean).join(' · '))}</span>
            </div>
            <div class="res-anillo" data-pct="${e.porcentaje}" data-i="${i}" style="--pct:0" role="img" aria-label="${e.porcentaje}% de coincidencia">
              <b>0%</b>
            </div>
          </div>
          <span class="res-nivel">${nivel(e.porcentaje)}</span>
          <ul class="res-motivos">${motivos.map((m) => `<li>${esc(m)}</li>`).join('')}</ul>
          <div class="res-pie">
            <div class="precios">${precio}</div>
            <button class="btn-principal res-ver" data-ver="${p.id}">Ver perfume</button>
          </div>
        </div>
      </article>`;
  }
}
