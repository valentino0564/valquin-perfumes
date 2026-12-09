// Motor del asesor de perfumes.
// No guarda ningún catálogo propio: recibe los productos que ya cargó la tienda desde Supabase
// y extrae sus características de la descripción (Aroma, Notas, Personalidad, Duración, Ocasiones).

/* ---------- Utilidades de texto ---------- */
// Minúsculas y sin tildes, conservando la misma longitud (así los índices coinciden con el texto original)
// (se recorre por unidades UTF-16 para que los emojis no corran las posiciones)
const sinTildes = (s) => String(s ?? '').toLowerCase().split('').map((c) => c.normalize('NFD')[0]).join('');
const limpio = (s) => String(s ?? '').replace(/\*\*/g, '');
const normal = (s) => sinTildes(limpio(s));

const contar = (texto, claves) => claves.reduce((n, c) => n + (c.test(texto) ? 1 : 0), 0);
const rx = (...pal) => pal.map((p) => new RegExp(p));

// Separa la descripción en secciones según sus títulos ("Aroma:", "Ocasiones de uso:", etc.)
function secciones(desc) {
  const t = normal(desc);
  const marcas = [
    ['aroma', /aroma\s*:/],
    ['notas', /notas olfativas\s*:?/],
    ['personalidad', /personalidad\s*:/],
    ['duracion', /duracion\s*:/],
    ['ocasiones', /ocasiones( de uso)?\s*:/],
  ];
  const pos = marcas
    .map(([k, r]) => { const m = r.exec(t); return m ? { k, i: m.index, fin: m.index + m[0].length } : null; })
    .filter(Boolean)
    .sort((a, b) => a.i - b.i);
  const out = { todo: t, original: limpio(desc).toLowerCase(), intro: pos.length ? t.slice(0, pos[0].i) : t, inicio: {} };
  pos.forEach((p, j) => { out[p.k] = t.slice(p.fin, pos[j + 1]?.i ?? t.length); out.inicio[p.k] = p.fin; });
  return out;
}

/* ---------- Diccionarios ---------- */
// Familias: palabras que describen la familia + notas que la componen
export const FAMILIAS = {
  dulce: {
    nombre: 'dulce y avainillado',
    aroma: rx('dulce', 'avainillad', 'ambarad', 'gourmand', 'oriental'),
    notas: rx('vainilla', 'tonka', 'caramelo', 'azucar', 'benjui', 'coco', 'praline', 'miel', 'ambar', 'chocolate', 'cana de azucar'),
  },
  fresca: {
    nombre: 'fresco y cítrico',
    aroma: rx('fresc', 'citric', 'acuatic', 'marin', 'mineral'),
    notas: rx('limon', 'bergamota', 'pomelo', 'mandarina', 'naranja', 'yuzu', 'menta', 'notas marinas', 'notas acuaticas', 'sal\\b', 'acorde helado', 'bambu'),
  },
  amaderada: {
    nombre: 'amaderado e intenso',
    aroma: rx('amaderad', 'cuero', 'ahumad'),
    notas: rx('madera', 'cedro', 'vetiver', 'pachuli', '\\boud', 'sandalo', 'musgo', 'cuero', 'gaiac', 'incienso', 'caoba', 'cipres', 'papiro', 'whisky'),
  },
  floral: {
    nombre: 'floral',
    aroma: rx('floral', 'atalcad'),
    notas: rx('jazmin', 'rosa blanca', 'corazon: rosa', '\\brosa y', 'iris', 'peonia', 'magnolia', 'flor de', 'violeta', 'geranio', 'campanilla', 'nardo', 'azahar', 'gardenia', 'lirio'),
  },
  frutal: {
    nombre: 'frutal',
    aroma: rx('frutal'),
    notas: rx('frutas?( mediterraneas| rojas| tropicales)?','manzana', 'pera\\b', 'granada', 'higuera', 'higo', 'frambuesa', 'durazno', 'melocoton', 'frutos rojos', 'cereza', 'pina', 'mango', 'grosella'),
  },
  especiada: {
    nombre: 'especiado',
    aroma: rx('especiad'),
    notas: rx('pimienta', 'azafran', 'canela', 'cardamomo', 'jengibre', 'clavo', 'elemi', 'nuez moscada', 'anis'),
  },
};

const OCASIONES = {
  diario: rx('dia a dia', 'diario', 'paseo', 'casual', 'aire libre', 'cualquier momento'),
  trabajo: rx('trabajo', 'oficina', 'estudio', 'reunion'),
  citas: rx('cita', 'salida', 'cena'),
  eventos: rx('evento', 'fiesta', 'nocturn', 'ocasiones importantes', 'ocasiones especiales', 'destacar'),
};
const NOMBRE_OCASION = { diario: 'el uso diario', trabajo: 'el trabajo o estudio', citas: 'salidas y citas', eventos: 'fiestas y eventos', todas: 'todas las ocasiones' };

const ESTILOS = {
  elegante: { nombre: 'elegante y sofisticado', claves: rx('elegan', 'sofistic', 'refinad', 'distingu', 'lujo', 'madurez') },
  juvenil: { nombre: 'juvenil y moderno', claves: rx('juvenil', 'modern', 'energ', 'alegr', 'deportiv', 'vibrante', 'llamativ') },
  sensual: { nombre: 'sensual y seductor', claves: rx('sensual', 'seduct', 'magnet', 'misterios', 'atractiv', 'adictiv', 'envolvente') },
  fresco: { nombre: 'fresco y relajado', claves: rx('fresc', 'natural', 'relajad', 'libertad', 'delicad', 'luminos', 'version', 'casual') },
};

/* ---------- Perfil de cada perfume (a partir de sus datos reales) ---------- */
export function perfilDe(p) {
  const s = secciones(p.descripcion);
  const aroma = s.aroma || s.intro;
  const notas = s.notas || '';
  const personalidad = s.personalidad || '';
  const ocasionesTxt = s.ocasiones || '';
  const generales = [s.intro, aroma, personalidad, s.duracion || ''].join(' ');

  // Familias: lo que dice "Aroma" pesa más que una nota suelta
  const familias = {};
  const notasEncontradas = {};
  for (const [k, f] of Object.entries(FAMILIAS)) {
    const enAroma = contar(aroma, f.aroma) > 0 ? 0.75 : 0;
    const zona = notas || s.todo;
    const desde = notas ? s.inicio.notas : 0;
    const hall = f.notas.filter((r) => r.test(zona));
    // Devuelve la nota tal como está escrita en la ficha (con sus tildes)
    notasEncontradas[k] = hall.map((r) => {
      const m = r.exec(zona);
      return m ? s.original.slice(desde + m.index, desde + m.index + m[0].length).trim() : null;
    }).filter(Boolean);
    familias[k] = Math.min(1, enAroma + Math.min(hall.length, 3) * 0.17);
  }

  // Intensidad: 0 = suave, 1 = equilibrada, 2 = intensa
  const fuerte = contar(generales, rx('intens', 'poderos', 'gran presencia', 'excelente fijacion', 'alta intensidad', 'muy buena fijacion', 'caracter'));
  const suave = contar(generales, rx('delicad', 'suave', 'luminos', 'ligera', 'discret', 'agradable presencia', 'buena presencia y frescura', 'natural'));
  const intensidad = Math.max(0, Math.min(2, 1 + (fuerte - suave) * 0.45));

  // Ocasiones
  const ocasiones = {};
  for (const [k, claves] of Object.entries(OCASIONES)) ocasiones[k] = contar(ocasionesTxt || s.todo, claves) > 0;
  const versatil = /versatil|cualquier epoca|todo el ano|cualquier ocasion/.test(s.todo);

  // Día / noche
  let dia = contar(ocasionesTxt, rx('dia a dia', 'durante el dia', 'primavera', 'verano', 'aire libre', 'trabajo', 'paseo'));
  let noche = contar(ocasionesTxt, rx('nocturn', 'noche', 'otono', 'invierno', 'cena'));
  if (versatil) { dia++; noche++; }
  const momento = dia && noche ? (Math.abs(dia - noche) <= 1 ? 'ambos' : dia > noche ? 'dia' : 'noche')
    : dia ? 'dia' : noche ? 'noche' : 'ambos';

  // Estilo (sobre todo desde "Personalidad")
  const estilos = {};
  for (const [k, e] of Object.entries(ESTILOS)) {
    const enPers = contar(personalidad, e.claves);
    const enResto = contar(s.intro, e.claves);
    estilos[k] = Math.min(1, enPers * 0.55 + enResto * 0.25);
  }

  // Texto corto de personalidad para mostrar (respetando mayúsculas originales)
  const persOriginal = (String(p.descripcion || '').replace(/\*\*/g, '').match(/Personalidad:\s*([^\n]+)/i) || [])[1]?.trim();

  return { familias, notasEncontradas, intensidad, ocasiones, versatil, momento, estilos, personalidad: persOriginal };
}

/* ---------- Puntuación ---------- */
const PESOS = { genero: 25, familia: 25, ocasion: 15, estilo: 13, intensidad: 12, momento: 10 };

function puntajeGenero(quiere, genero) {
  const g = normal(genero);
  if (quiere === 'unisex') return g === 'unisex' ? 1 : 0.45;
  if (g === quiere) return 1;
  if (g === 'unisex') return 0.75;
  return 0; // género opuesto: solo aparecerá si no hay nada mejor
}

function puntajeOcasion(quiere, pf) {
  const activas = Object.values(pf.ocasiones).filter(Boolean).length;
  if (quiere === 'todas') return pf.versatil ? 1 : Math.min(1, activas / 4 + 0.1);
  if (pf.ocasiones[quiere]) return 1;
  if (pf.versatil) return 0.6;
  // Afinidades razonables entre ocasiones
  const vecina = { diario: 'trabajo', trabajo: 'diario', citas: 'eventos', eventos: 'citas' }[quiere];
  return pf.ocasiones[vecina] ? 0.45 : 0;
}

function puntajeMomento(quiere, m) {
  if (quiere === m) return 1;
  if (m === 'ambos' || quiere === 'ambos') return 0.6;
  return 0;
}

export function puntuar(p, r) {
  const pf = perfilDe(p);
  const parciales = {
    genero: puntajeGenero(r.genero, p.genero),
    familia: pf.familias[r.familia] || 0,
    ocasion: puntajeOcasion(r.ocasion, pf),
    estilo: pf.estilos[r.estilo] || 0,
    intensidad: Math.max(0, 1 - Math.abs(pf.intensidad - { suave: 0, equilibrada: 1, intensa: 2 }[r.intensidad]) / 1.5),
    momento: puntajeMomento(r.momento, pf.momento),
  };
  const total = Object.entries(PESOS).reduce((s, [k, w]) => s + w * parciales[k], 0);
  return { producto: p, perfil: pf, parciales, porcentaje: Math.round(total), motivos: motivos(p, pf, parciales, r) };
}

/* ---------- Motivos (solo los que se cumplen de verdad) ---------- */
const lista = (arr) => arr.length <= 1 ? arr.join('') : `${arr.slice(0, -1).join(', ')} y ${arr.at(-1)}`;

function motivos(p, pf, par, r) {
  const m = [];
  const fam = FAMILIAS[r.familia];
  if (par.familia >= 0.5) {
    const notas = [...new Set(pf.notasEncontradas[r.familia])].slice(0, 3);
    m.push(`Tiene el aroma ${fam.nombre} que buscás${notas.length ? ` (notas de ${lista(notas)})` : ''}.`);
  } else if (par.familia > 0) {
    m.push(`Tiene un toque ${fam.nombre}, aunque no es su nota principal.`);
  }
  const ocasionesDe = Object.keys(pf.ocasiones).filter((k) => pf.ocasiones[k]).map((k) => NOMBRE_OCASION[k].replace(/^el /, ''));
  if (r.ocasion === 'todas' && pf.versatil) m.push('Es muy versátil: sirve para cualquier ocasión.');
  else if (r.ocasion === 'todas' && par.ocasion >= 0.6) m.push(`Sirve para muchas ocasiones: ${lista(ocasionesDe)}.`);
  else if (par.ocasion >= 1) m.push(`Recomendado para ${NOMBRE_OCASION[r.ocasion]}.`);
  else if (par.ocasion >= 0.6) m.push('Es versátil y se adapta a distintas ocasiones.');
  if (par.estilo >= 0.5) m.push(`Va con tu estilo ${ESTILOS[r.estilo].nombre}${pf.personalidad ? `: ${pf.personalidad.replace(/\.$/, '').toLowerCase()}` : ''}.`);
  if (par.intensidad >= 0.7) m.push(['Es suave y discreto.', 'Tiene una intensidad equilibrada.', 'Es intenso y con gran presencia.'][Math.round(pf.intensidad)]);
  if (par.momento >= 1) m.push(r.momento === 'ambos' ? 'Funciona tanto de día como de noche.' : `Ideal para usar de ${r.momento === 'dia' ? 'día' : 'noche'}.`);
  if (par.genero === 0) m.push(`Es un perfume ${p.genero}, pero coincide en otros gustos tuyos.`);
  else if (r.genero !== 'unisex' && normal(p.genero) === 'unisex') m.push('Es unisex, así que también va con vos.');
  return m;
}

/* ---------- Recomendación final ---------- */
export function recomendar(productos, respuestas, cantidad = 3) {
  const evaluados = productos
    .map((p) => puntuar(p, respuestas))
    // Desempate: mejor familia, luego destacados
    .sort((a, b) => b.porcentaje - a.porcentaje || b.parciales.familia - a.parciales.familia || (b.producto.destacado ? 1 : 0) - (a.producto.destacado ? 1 : 0));

  // Si hay perfumes del género pedido, los del género opuesto no ocupan el podio
  const compatibles = evaluados.filter((e) => e.parciales.genero > 0);
  const base = compatibles.length >= cantidad ? compatibles : evaluados;
  const top = base.slice(0, cantidad);

  // Alternativa: el mejor de los que siguen, priorizando otra familia para dar variedad
  const resto = base.slice(cantidad);
  const famPrincipal = (e) => Object.entries(e.perfil.familias).sort((a, b) => b[1] - a[1])[0]?.[0];
  const usadas = new Set(top.map(famPrincipal));
  const alternativa = resto.find((e) => !usadas.has(famPrincipal(e)) && e.porcentaje >= (resto[0]?.porcentaje ?? 0) - 15) || resto[0] || null;
  if (alternativa) alternativa.familiaPrincipal = FAMILIAS[famPrincipal(alternativa)]?.nombre;

  return { top, alternativa };
}

export function nivel(pct) {
  if (pct >= 80) return 'Coincidencia excelente';
  if (pct >= 62) return 'Muy buena coincidencia';
  if (pct >= 45) return 'Buena coincidencia';
  return 'Alternativa cercana';
}
