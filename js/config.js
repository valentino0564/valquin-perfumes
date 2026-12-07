// Conexión a Supabase (proyecto valquien-perfumes).
// La clave publicable es pública por diseño: la seguridad la dan las políticas RLS de la base.
import { createClient } from 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm';

export const SUPABASE_URL = 'https://kmejihjxueatnhhpjknv.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_rsxL8v8YPGWxOV_20vglkg_zoFkUUZ8';
export const BUCKET = 'imagenes';

export const sb = createClient(SUPABASE_URL, SUPABASE_KEY);

export const fmt = (n) => '$' + Math.round(n).toLocaleString('es-AR');

export const precioFinal = (p) =>
  p.descuento > 0 ? Math.round(p.precio * (1 - p.descuento / 100)) : p.precio;

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Ícono de frasco que se muestra cuando un perfume todavía no tiene foto
export const FRASCO_SVG = `<svg viewBox="0 0 64 64" aria-hidden="true"><rect x="26" y="6" width="12" height="8" rx="2" fill="currentColor" opacity=".55"/><rect x="29" y="14" width="6" height="6" fill="currentColor" opacity=".4"/><rect x="14" y="20" width="36" height="38" rx="9" fill="currentColor" opacity=".9"/><rect x="21" y="30" width="22" height="14" rx="3" fill="#fff" opacity=".55"/></svg>`;
