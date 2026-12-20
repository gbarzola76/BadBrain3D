// Utilidades compartidas por las pantallas del admin.

export const API = '/api/admin';

export async function pedir(ruta, opciones = {}) {
  const r = await fetch(API + ruta, {
    credentials: 'same-origin',
    ...opciones,
    headers: { 'content-type': 'application/json', 'x-admin': '1', ...opciones.headers }
  });
  const datos = await r.json().catch(() => ({}));
  if (!r.ok) {
    const err = new Error(datos.error || `Error ${r.status}`);
    err.status = r.status;
    throw err;
  }
  return datos;
}

export const pesos = (n) =>
  `$ ${Number(n || 0).toLocaleString('es-AR', { maximumFractionDigits: 2 })}`;

export const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);

export const hoy = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const fechaCorta = (iso) => (iso ? iso.split('-').reverse().join('/') : '');
