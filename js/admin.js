import { sb, BUCKET, fmt, precioFinal, esc, FRASCO_SVG } from './config.js';

const $ = (s) => document.querySelector(s);
let productos = [];
let config = null;
let editando = null;      // producto en edición (null = nuevo)
let fotoNueva = null;     // archivo elegido para el perfume
let fotoQuitada = false;
let modoCrear = false;

/* ================= Ingreso ================= */
async function arrancar() {
  const { data: { session } } = await sb.auth.getSession();
  if (session) return entrar();
  mostrarLogin();
}

async function mostrarLogin() {
  $('#vistaPanel').hidden = true;
  $('#vistaLogin').hidden = false;
  const { data: hay } = await sb.rpc('hay_admin');
  $('#btnModoCrear').hidden = hay !== false;
}

$('#btnModoCrear').onclick = () => {
  modoCrear = !modoCrear;
  $('#btnLogin').textContent = modoCrear ? 'Crear cuenta' : 'Ingresar';
  $('#loginSub').textContent = modoCrear
    ? 'Elegí el email y la contraseña con los que vas a administrar la tienda.'
    : 'Ingresá con tu cuenta de administrador.';
  $('#btnModoCrear').textContent = modoCrear ? 'Ya tengo cuenta: ingresar' : 'Es la primera vez: crear la cuenta de administrador';
  $('[name=password]').autocomplete = modoCrear ? 'new-password' : 'current-password';
};

$('#formLogin').onsubmit = async (e) => {
  e.preventDefault();
  const f = new FormData(e.target);
  const email = f.get('email').trim();
  const password = f.get('password');
  const btn = $('#btnLogin');
  btn.disabled = true;
  msgLogin('');
  try {
    if (modoCrear) {
      const { data, error } = await sb.auth.signUp({
        email, password, options: { emailRedirectTo: location.href.split('#')[0] },
      });
      if (error) throw error;
      if (!data.session) {
        msgLogin('Listo. Te enviamos un email: abrilo y confirmá tu cuenta. Después volvé acá e ingresá.', true);
        return;
      }
    } else {
      const { error } = await sb.auth.signInWithPassword({ email, password });
      if (error) throw error;
    }
    await entrar();
  } catch (err) {
    msgLogin(traducir(err.message));
  } finally {
    btn.disabled = false;
  }
};

function traducir(m = '') {
  if (/invalid login/i.test(m)) return 'Email o contraseña incorrectos.';
  if (/not confirmed/i.test(m)) return 'Todavía no confirmaste tu email. Revisá tu bandeja de entrada.';
  if (/already registered/i.test(m)) return 'Ese email ya tiene cuenta. Ingresá con tu contraseña.';
  if (/at least 6/i.test(m)) return 'La contraseña debe tener al menos 6 caracteres.';
  return m || 'Ocurrió un error. Probá de nuevo.';
}
function msgLogin(t, ok = false) {
  const m = $('#loginMsg');
  m.textContent = t;
  m.classList.toggle('ok', ok);
}

let entrando = false;
async function entrar() {
  if (entrando) return;
  entrando = true;
  // Si todavía no hay ningún admin, esta cuenta (con email confirmado) pasa a serlo.
  const { data: esAdmin, error } = await sb.rpc('reclamar_admin');
  entrando = false;
  if (error || !esAdmin) {
    await sb.auth.signOut();
    await mostrarLogin();
    msgLogin('Esta cuenta no tiene permiso de administrador.');
    return;
  }
  $('#vistaLogin').hidden = true;
  $('#vistaPanel').hidden = false;
  await cargarConfig();
  await cargarProductos();
}

$('#btnSalir').onclick = async () => {
  await sb.auth.signOut();
  location.reload();
};

/* ================= Pestañas ================= */
$('.pestanas').addEventListener('click', (e) => {
  const c = e.target.closest('.chip');
  if (!c) return;
  document.querySelectorAll('.pestanas .chip').forEach((x) => x.classList.toggle('activo', x === c));
  document.querySelectorAll('.tab').forEach((t) => { t.hidden = t.id !== 'tab-' + c.dataset.tab; });
});

/* ================= Perfumes ================= */
async function cargarProductos() {
  const { data, error } = await sb.from('productos').select('*')
    .order('destacado', { ascending: false }).order('orden').order('creado', { ascending: false });
  if (error) return aviso('No se pudieron cargar los perfumes');
  productos = data;
  pintarLista();
}

function pintarLista() {
  const q = $('#buscar').value.trim().toLowerCase();
  const lista = productos.filter((p) => !q || `${p.nombre} ${p.marca}`.toLowerCase().includes(q));
  $('#listaAdmin').innerHTML = lista.length ? lista.map((p, i) => `
    <div class="fila ${p.activo ? '' : 'inactivo'}" data-id="${p.id}" style="animation-delay:${Math.min(i, 10) * 40}ms">
      <div class="fila-foto">${p.imagen_url ? `<img src="${esc(p.imagen_url)}" alt="" loading="lazy">` : `<div class="sin-foto">${FRASCO_SVG}</div>`}</div>
      <div class="fila-info">
        <div class="fila-nombre">${p.destacado ? '★ ' : ''}${esc(p.nombre)}</div>
        <div class="fila-meta">${esc([p.marca, p.genero, p.ml].filter(Boolean).join(' · '))}
          ${p.descuento > 0 ? `<span class="pill dto-p">-${p.descuento}%</span>` : ''}
          ${p.en_promo !== false && config?.promo_activa ? '<span class="pill promo-p">Promo</span>' : ''}
          ${p.activo ? '' : '<span class="pill off">Oculto</span>'}</div>
      </div>
      <div class="fila-precio">${fmt(precioFinal(p))}</div>
    </div>`).join('')
    : `<p class="vacio">${productos.length ? 'No hay resultados.' : 'Todavía no cargaste perfumes. Tocá “+ Nuevo perfume”.'}</p>`;
}
$('#buscar').oninput = pintarLista;
$('#listaAdmin').addEventListener('click', (e) => {
  const f = e.target.closest('.fila');
  if (f) abrirEditor(productos.find((p) => p.id === f.dataset.id));
});
$('#btnNuevo').onclick = () => abrirEditor(null);

function abrirEditor(p) {
  editando = p;
  fotoNueva = null;
  fotoQuitada = false;
  const f = $('#formPerfume');
  f.reset();
  $('#editorTitulo').textContent = p ? 'Editar perfume' : 'Nuevo perfume';
  f.nombre.value = p?.nombre ?? '';
  f.marca.value = p?.marca ?? '';
  f.ml.value = p?.ml ?? '';
  f.genero.value = p?.genero ?? 'femenino';
  f.descripcion.value = p?.descripcion ?? '';
  f.precio.value = p?.precio ?? '';
  f.descuento.value = p?.descuento ?? 0;
  f.orden.value = p?.orden ?? 0;
  f.activo.checked = p?.activo ?? true;
  f.destacado.checked = p?.destacado ?? false;
  f.en_promo.checked = p?.en_promo ?? true;
  $('#btnBorrar').hidden = !p;
  pintarFoto(p?.imagen_url);
  calcPrecio();
  $('#editor').classList.add('abierta');
  $('#editor').setAttribute('aria-hidden', 'false');
}
function cerrarEditor() {
  $('#editor').classList.remove('abierta');
  $('#editor').setAttribute('aria-hidden', 'true');
}
$('#cerrarEditor').onclick = cerrarEditor;
$('#editor').addEventListener('click', (e) => { if (e.target.id === 'editor') cerrarEditor(); });

function pintarFoto(url) {
  $('#fotoPrev').innerHTML = url ? `<img src="${esc(url)}" alt="">` : `<div class="sin-foto">${FRASCO_SVG}</div>`;
  $('#quitarFoto').hidden = !url;
}
$('#fotoArchivo').onchange = (e) => {
  const file = e.target.files[0];
  if (!file) return;
  fotoNueva = file;
  fotoQuitada = false;
  pintarFoto(URL.createObjectURL(file));
  e.target.value = '';
};
$('#quitarFoto').onclick = () => { fotoNueva = null; fotoQuitada = true; pintarFoto(''); };

function calcPrecio() {
  const f = $('#formPerfume');
  const precio = +f.precio.value || 0;
  const d = +f.descuento.value || 0;
  $('#precioCalc').textContent = d > 0 && precio > 0 ? `Precio con descuento: ${fmt(precioFinal({ precio, descuento: d }))}` : '';
}
$('#formPerfume').precio.oninput = calcPrecio;
$('#formPerfume').descuento.oninput = calcPrecio;

$('#formPerfume').onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target;
  const btn = $('#btnGuardarPerfume');
  btn.disabled = true;
  btn.textContent = 'Guardando…';
  try {
    const datos = {
      nombre: f.nombre.value.trim(),
      marca: f.marca.value.trim(),
      ml: f.ml.value.trim(),
      genero: f.genero.value,
      descripcion: f.descripcion.value.trim(),
      precio: Math.max(0, Math.round(+f.precio.value || 0)),
      descuento: Math.min(90, Math.max(0, Math.round(+f.descuento.value || 0))),
      orden: Math.round(+f.orden.value || 0),
      activo: f.activo.checked,
      destacado: f.destacado.checked,
      en_promo: f.en_promo.checked,
    };
    const urlVieja = editando?.imagen_url || '';
    if (fotoNueva) datos.imagen_url = await subirImagen(fotoNueva, 'productos', 1200);
    else if (fotoQuitada) datos.imagen_url = '';

    const { error } = editando
      ? await sb.from('productos').update(datos).eq('id', editando.id)
      : await sb.from('productos').insert(datos);
    if (error) throw error;
    if ((fotoNueva || fotoQuitada) && urlVieja) borrarImagen(urlVieja);

    cerrarEditor();
    aviso('Perfume guardado ✔');
    await cargarProductos();
  } catch (err) {
    aviso('No se pudo guardar: ' + err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = 'Guardar perfume';
  }
};

$('#btnBorrar').onclick = async () => {
  if (!editando || !confirm(`¿Eliminar "${editando.nombre}"? No se puede deshacer.`)) return;
  const { error } = await sb.from('productos').delete().eq('id', editando.id);
  if (error) return aviso('No se pudo eliminar: ' + error.message);
  if (editando.imagen_url) borrarImagen(editando.imagen_url);
  cerrarEditor();
  aviso('Perfume eliminado');
  cargarProductos();
};

/* ================= Configuración de la tienda ================= */
let logoNuevo = null;
let logoQuitado = false;

async function cargarConfig() {
  const { data } = await sb.from('config').select('*').eq('id', 1).maybeSingle();
  config = data || {};
  const f = $('#formConfig');
  f.nombre_tienda.value = config.nombre_tienda || 'Valquin Perfumes';
  f.whatsapp.value = config.whatsapp || '';
  f.instagram.value = config.instagram || '';
  f.anuncio.value = config.anuncio || '';
  f.anuncio_activo.checked = !!config.anuncio_activo;
  f.promo_activa.checked = !!config.promo_activa;
  f.promo_cantidad.value = config.promo_cantidad ?? 2;
  f.promo_precio.value = config.promo_precio ?? 40000;
  logoNuevo = null;
  logoQuitado = false;
  pintarLogo(config.logo_url);
}

function pintarLogo(url) {
  const letra = ($('#formConfig').nombre_tienda.value.trim()[0] || 'V').toUpperCase();
  const html = url ? `<img src="${esc(url)}" alt="">` : `<span class="logo-letra">${esc(letra)}</span>`;
  $('#logoPrev').innerHTML = html;
  if (!logoNuevo) $('#logoPanel').innerHTML = html;
  $('#quitarLogo').hidden = !url;
}
$('#logoArchivo').onchange = (e) => {
  const file = e.target.files[0];
  if (!file) return;
  logoNuevo = file;
  logoQuitado = false;
  pintarLogo(URL.createObjectURL(file));
  e.target.value = '';
};
$('#quitarLogo').onclick = () => { logoNuevo = null; logoQuitado = true; pintarLogo(''); };

$('#formConfig').onsubmit = async (e) => {
  e.preventDefault();
  const f = e.target;
  const btn = f.querySelector('[type=submit]');
  btn.disabled = true;
  try {
    const datos = {
      nombre_tienda: f.nombre_tienda.value.trim() || 'Valquin Perfumes',
      whatsapp: f.whatsapp.value.replace(/\D/g, ''),
      instagram: f.instagram.value.trim(),
      anuncio: f.anuncio.value.trim(),
      anuncio_activo: f.anuncio_activo.checked,
      promo_activa: f.promo_activa.checked,
      promo_cantidad: Math.min(10, Math.max(2, Math.round(+f.promo_cantidad.value || 2))),
      promo_precio: Math.max(1, Math.round(+f.promo_precio.value || 0)),
    };
    const logoViejo = config.logo_url || '';
    if (logoNuevo) datos.logo_url = await subirImagen(logoNuevo, 'logo', 512);
    else if (logoQuitado) datos.logo_url = '';
    const { error } = await sb.from('config').update(datos).eq('id', 1);
    if (error) throw error;
    if ((logoNuevo || logoQuitado) && logoViejo) borrarImagen(logoViejo);
    aviso('Cambios guardados ✔');
    await cargarConfig();
    pintarLista();
  } catch (err) {
    aviso('No se pudo guardar: ' + err.message);
  } finally {
    btn.disabled = false;
  }
};

/* ================= Imágenes (Supabase Storage) ================= */
// Achica la foto antes de subirla para que la tienda cargue rápido en el celular.
async function achicar(file, max) {
  try {
    const bmp = await createImageBitmap(file);
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height));
    const c = document.createElement('canvas');
    c.width = Math.round(bmp.width * k);
    c.height = Math.round(bmp.height * k);
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
    const tipo = file.type === 'image/png' ? 'image/png' : 'image/webp';
    const blob = await new Promise((r) => c.toBlob(r, tipo, 0.85));
    return blob ? { blob, ext: tipo === 'image/png' ? 'png' : 'webp', tipo } : null;
  } catch {
    return null;
  }
}

async function subirImagen(file, carpeta, max) {
  const chica = await achicar(file, max);
  const ext = chica?.ext || (file.name.split('.').pop() || 'jpg').toLowerCase();
  const ruta = `${carpeta}/${crypto.randomUUID()}.${ext}`;
  const { error } = await sb.storage.from(BUCKET).upload(ruta, chica?.blob || file, {
    contentType: chica?.tipo || file.type, cacheControl: '31536000', upsert: false,
  });
  if (error) throw error;
  return sb.storage.from(BUCKET).getPublicUrl(ruta).data.publicUrl;
}

function borrarImagen(url) {
  const marca = `/object/public/${BUCKET}/`;
  const i = url.indexOf(marca);
  if (i === -1) return;
  sb.storage.from(BUCKET).remove([decodeURIComponent(url.slice(i + marca.length))]);
}

/* ================= Aviso ================= */
let tAviso;
function aviso(msg) {
  const t = $('#toast');
  t.textContent = msg;
  t.classList.add('visible');
  clearTimeout(tAviso);
  tAviso = setTimeout(() => t.classList.remove('visible'), 2600);
}

sb.auth.onAuthStateChange((evento) => {
  // Al volver desde el link de confirmación del email, entra directo.
  if (evento === 'SIGNED_IN' && $('#vistaPanel').hidden && !$('#vistaLogin').hidden) entrar();
});

arrancar();
