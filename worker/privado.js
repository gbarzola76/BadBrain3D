// Datos privados del admin, guardados en la base D1 "badbrain3d" (nunca en GitHub):
// pedidos cargados a mano, costos del taller para la calculadora y la contraseña cambiada desde Ajustes.

export class ErrorAdmin extends Error {
  constructor(mensaje, status = 400) { super(mensaje); this.status = status; }
}

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
const desdeHex = (h) => new Uint8Array((h.match(/../g) || []).map((x) => parseInt(x, 16)));
const azarHex = (n) => hex(crypto.getRandomValues(new Uint8Array(n)));

function base(env) {
  if (!env.DB) throw new ErrorAdmin('Falta conectar la base de datos (D1 "badbrain3d") en Cloudflare.', 503);
  return env.DB;
}

// ---------- Ajustes guardados en la base ----------

async function leerAjuste(db, clave) {
  const fila = await db.prepare('SELECT valor FROM ajustes WHERE clave = ?').bind(clave).first();
  if (!fila) return null;
  try { return JSON.parse(fila.valor); } catch { return null; }
}

async function guardarAjuste(db, clave, valor) {
  await db.prepare('INSERT INTO ajustes (clave, valor) VALUES (?, ?) ON CONFLICT(clave) DO UPDATE SET valor = excluded.valor')
    .bind(clave, JSON.stringify(valor)).run();
}

// ---------- Contraseña ----------
// Mientras no se cambie desde Ajustes, vale el secreto ADMIN_PASSWORD de Cloudflare.

const ITERACIONES = 100000;

async function hashClave(clave, salHex = azarHex(16)) {
  const llave = await crypto.subtle.importKey('raw', new TextEncoder().encode(clave), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: desdeHex(salHex), iterations: ITERACIONES }, llave, 256);
  return { sal: salHex, hash: hex(bits) };
}

async function iguales(a, b) {
  const x = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(a))));
  const y = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(b))));
  return crypto.subtle.timingSafeEqual(x, y);
}

export async function leerAuth(env) {
  if (!env.DB) return null;
  try { return await leerAjuste(env.DB, 'auth'); } catch { return null; }
}

export async function claveCorrecta(env, clave, auth) {
  if (auth?.hash) return iguales((await hashClave(String(clave ?? ''), auth.sal)).hash, auth.hash);
  return iguales(String(clave ?? ''), env.ADMIN_PASSWORD);
}

async function cambiarClave(request, env) {
  const db = base(env);
  const { actual, nueva } = await request.json().catch(() => ({}));
  const auth = await leerAuth(env);
  if (!(await claveCorrecta(env, actual, auth))) {
    await new Promise((r) => setTimeout(r, 1000));
    throw new ErrorAdmin('La contraseña actual no es correcta.', 400);
  }
  const n = String(nueva ?? '');
  if (n.length < 8) throw new ErrorAdmin('La contraseña nueva tiene que tener al menos 8 caracteres.');
  if (n.length > 200) throw new ErrorAdmin('La contraseña nueva es demasiado larga.');
  await guardarAjuste(db, 'auth', await hashClave(n));
  return { ok: true };
}

// ---------- Calculadora de precios ----------

const CALC_INICIAL = {
  materiales: [
    { nombre: 'PLA', precio: 20000 },
    { nombre: 'PETG', precio: 23000 },
    { nombre: 'TPU', precio: 35000 }
  ],
  // Consumo promedio real al imprimir (no la potencia máxima de la fuente)
  impresoras: [
    { nombre: 'FlashForge AD5X', watts: 115, costo: 0, horas: 5000 }
  ],
  kwh: 150,          // precio del kWh
  horaTrabajo: 6000, // valor de tu hora de trabajo
  fallas: 10,        // % de margen por fallas
  ganancia: 100,     // % de ganancia sobre el costo
  comision: 0,       // % de comisión de la plataforma de venta
  redondeo: 100      // redondeo del precio final
};

function limpiarCalc(datos) {
  const src = datos && typeof datos === 'object' ? datos : {};
  const num = (v, def, max) => {
    const n = Number(v);
    return v !== '' && v != null && Number.isFinite(n) && n >= 0 ? Math.min(n, max) : def;
  };
  const d = CALC_INICIAL;
  const materiales = (Array.isArray(src.materiales) ? src.materiales : d.materiales).slice(0, 30)
    .map((m) => ({ nombre: String(m?.nombre ?? '').trim().slice(0, 40), precio: num(m?.precio, 0, 1e9) }))
    .filter((m) => m.nombre);
  const impresoras = (Array.isArray(src.impresoras) ? src.impresoras : d.impresoras).slice(0, 20)
    .map((p) => ({
      nombre: String(p?.nombre ?? '').trim().slice(0, 60),
      watts: num(p?.watts, 0, 10000),
      costo: num(p?.costo, 0, 1e10),
      horas: Math.max(1, num(p?.horas, 5000, 1e6))
    }))
    .filter((p) => p.nombre);
  return {
    materiales: materiales.length ? materiales : d.materiales,
    impresoras: impresoras.length ? impresoras : d.impresoras,
    kwh: num(src.kwh, d.kwh, 1e7),
    horaTrabajo: num(src.horaTrabajo, d.horaTrabajo, 1e8),
    fallas: num(src.fallas, d.fallas, 100),
    ganancia: num(src.ganancia, d.ganancia, 1000),
    comision: num(src.comision, d.comision, 90),
    redondeo: num(src.redondeo, d.redondeo, 100000)
  };
}

// ---------- Pedidos ----------

const ESTADOS = ['pendiente', 'produccion', 'listo', 'entregado', 'cancelado'];
const FECHA = /^\d{4}-\d{2}-\d{2}$/;

const aPedido = (r) => ({
  id: r.id,
  numero: r.numero,
  fecha: r.fecha,
  entrega: r.entrega,
  cliente: r.cliente,
  contacto: r.contacto,
  canal: r.canal,
  items: JSON.parse(r.items || '[]'),
  envio: r.envio,
  descuento: r.descuento,
  total: r.total,
  cobrado: r.cobrado,
  estado: r.estado,
  notas: r.notas,
  creado: r.creado
});

async function leerPedido(db, id) {
  const fila = await db.prepare('SELECT * FROM pedidos WHERE id = ?').bind(id).first();
  return fila ? aPedido(fila) : null;
}

// Valida un pedido; lo que no viene se toma del pedido existente (para cambiar solo el estado).
function limpiarPedido(datos, existente = {}) {
  const errores = [];
  const tomar = (k) => (datos[k] !== undefined ? datos[k] : existente[k]);
  const monto = (k, etiqueta) => {
    const v = tomar(k);
    const n = v === null || v === '' || v === undefined ? 0 : Number(v);
    if (!Number.isFinite(n) || n < 0) errores.push(`${etiqueta} no es válido.`);
    return Number.isFinite(n) ? Math.round(n * 100) / 100 : 0;
  };
  const cliente = String(tomar('cliente') ?? '').trim();
  const fecha = String(tomar('fecha') ?? '');
  const entrega = tomar('entrega') ? String(tomar('entrega')) : null;
  const estado = String(tomar('estado') ?? 'pendiente');
  const crudos = Array.isArray(datos.items) ? datos.items : existente.items || [];
  const items = crudos.slice(0, 100).map((it) => ({
    productoId: it?.productoId ? String(it.productoId).slice(0, 60) : null,
    nombre: String(it?.nombre ?? '').trim().slice(0, 160),
    cantidad: Number(it?.cantidad),
    precio: Number(it?.precio)
  }));

  if (!cliente) errores.push('El nombre del cliente es obligatorio.');
  if (!FECHA.test(fecha)) errores.push('La fecha del pedido no es válida.');
  if (entrega && !FECHA.test(entrega)) errores.push('La fecha de entrega no es válida.');
  if (!ESTADOS.includes(estado)) errores.push('El estado no es válido.');
  if (!items.length) errores.push('Agregá al menos un producto al pedido.');
  if (items.some((it) => !it.nombre)) errores.push('Cada renglón del pedido necesita una descripción.');
  if (items.some((it) => !Number.isInteger(it.cantidad) || it.cantidad < 1 || it.cantidad > 10000)) errores.push('Las cantidades deben ser números enteros mayores a 0.');
  if (items.some((it) => !Number.isFinite(it.precio) || it.precio < 0)) errores.push('Los precios deben ser números mayores o iguales a 0.');

  const envio = monto('envio', 'El costo de envío');
  const descuento = monto('descuento', 'El descuento');
  const cobrado = monto('cobrado', 'El monto cobrado');
  const subtotal = items.reduce((s, it) => s + (Number.isFinite(it.precio) ? it.precio : 0) * (Number.isInteger(it.cantidad) ? it.cantidad : 0), 0);
  const total = Math.max(0, Math.round((subtotal + envio - descuento) * 100) / 100);

  if (errores.length) throw new ErrorAdmin(errores.join(' '));
  return {
    fecha, entrega, cliente: cliente.slice(0, 120),
    contacto: String(tomar('contacto') ?? '').trim().slice(0, 200),
    canal: String(tomar('canal') ?? '').trim().slice(0, 60),
    items, envio, descuento, total, cobrado, estado,
    notas: String(tomar('notas') ?? '').slice(0, 5000)
  };
}

// ---------- Rutas (devuelven datos o null si la ruta no es de acá) ----------

export async function rutaPrivada(request, env, ruta) {
  const metodo = request.method;
  let m;

  if (ruta === '/privado' && metodo === 'GET') {
    const db = base(env);
    const [{ results }, calc] = await Promise.all([
      db.prepare('SELECT * FROM pedidos ORDER BY numero DESC').all(),
      leerAjuste(db, 'calc')
    ]);
    return { pedidos: results.map(aPedido), calc: limpiarCalc(calc || {}) };
  }

  if (ruta === '/calc' && metodo === 'PUT') {
    const calc = limpiarCalc(await request.json().catch(() => ({})));
    await guardarAjuste(base(env), 'calc', calc);
    return calc;
  }

  if (ruta === '/clave' && metodo === 'PUT') return cambiarClave(request, env);

  if (ruta === '/pedidos' && metodo === 'POST') {
    const db = base(env);
    const p = limpiarPedido(await request.json().catch(() => ({})));
    const id = azarHex(6);
    const { siguiente } = await db.prepare('SELECT COALESCE(MAX(numero), 0) + 1 AS siguiente FROM pedidos').first();
    await db.prepare(`INSERT INTO pedidos (id, numero, fecha, entrega, cliente, contacto, canal, items, envio, descuento, total, cobrado, estado, notas, creado)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
      .bind(id, siguiente, p.fecha, p.entrega, p.cliente, p.contacto, p.canal, JSON.stringify(p.items), p.envio, p.descuento, p.total, p.cobrado, p.estado, p.notas, Date.now())
      .run();
    return leerPedido(db, id);
  }

  if ((m = ruta.match(/^\/pedidos\/([a-f0-9]{12})$/))) {
    const db = base(env);
    const actual = await leerPedido(db, m[1]);
    if (!actual) throw new ErrorAdmin('Pedido no encontrado.', 404);
    if (metodo === 'PUT') {
      const p = limpiarPedido(await request.json().catch(() => ({})), actual);
      await db.prepare(`UPDATE pedidos SET fecha = ?, entrega = ?, cliente = ?, contacto = ?, canal = ?, items = ?, envio = ?, descuento = ?,
        total = ?, cobrado = ?, estado = ?, notas = ? WHERE id = ?`)
        .bind(p.fecha, p.entrega, p.cliente, p.contacto, p.canal, JSON.stringify(p.items), p.envio, p.descuento, p.total, p.cobrado, p.estado, p.notas, actual.id)
        .run();
      return leerPedido(db, actual.id);
    }
    if (metodo === 'DELETE') {
      await db.prepare('DELETE FROM pedidos WHERE id = ?').bind(actual.id).run();
      return { ok: true };
    }
  }

  return null;
}
