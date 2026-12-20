import { useMemo, useState } from 'react';
import { pedir, pesos, num, hoy, fechaCorta } from './api.js';
import { makeXlsx } from './xlsx.js';
import { precioFinal } from '../util.js';

// Pedidos que llegan por otros medios (Instagram, WhatsApp, en persona…). Se guardan en la base D1.

export const ESTADOS = {
  pendiente: 'Pendiente',
  produccion: 'En producción',
  listo: 'Listo para entregar',
  entregado: 'Entregado',
  cancelado: 'Cancelado'
};
const ABIERTOS = ['pendiente', 'produccion', 'listo'];
const CANALES = ['Instagram', 'WhatsApp', 'Mercado Libre', 'Web', 'En persona'];

const saldo = (p) => (p.estado === 'cancelado' ? 0 : Math.max(0, p.total - p.cobrado));
const isoDia = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function rangoPeriodo(periodo) {
  const a = new Date();
  const y = a.getFullYear(); const m = a.getMonth();
  const haceDias = (n) => isoDia(new Date(y, m, a.getDate() - n));
  switch (periodo) {
    case 'hoy': return [hoy(), hoy()];
    case '7d': return [haceDias(6), hoy()];
    case '30d': return [haceDias(29), hoy()];
    case 'mes': return [isoDia(new Date(y, m, 1)), isoDia(new Date(y, m + 1, 0))];
    case 'mesPasado': return [isoDia(new Date(y, m - 1, 1)), isoDia(new Date(y, m, 0))];
    case 'anio': return [`${y}-01-01`, `${y}-12-31`];
    default: return ['', ''];
  }
}

// Contacto → número de WhatsApp argentino (549 + área + número). Vacío si no parece un teléfono.
function telefonoWa(contacto) {
  if (!contacto || /@|[a-z]/i.test(contacto.replace(/\b(cel|tel|wsp|whatsapp)\b/gi, ''))) return '';
  let d = contacto.replace(/\D/g, '');
  if (d.length < 8) return '';
  if (d.startsWith('00')) d = d.slice(2);
  if (d.startsWith('54')) return d.startsWith('549') ? d : `549${d.slice(2)}`;
  if (d.startsWith('0')) d = d.slice(1);
  if (d.length === 10) return `549${d}`;
  return d.length > 10 ? d : '';
}

function textoPedido(p, sitio) {
  const l = [`*${sitio?.marca || 'Bad Brain 3D'}* — Pedido${p.numero ? ` #${p.numero}` : ''}`, ''];
  l.push(`Cliente: ${p.cliente}`);
  if (p.fecha) l.push(`Fecha: ${fechaCorta(p.fecha)}`);
  if (p.entrega && p.estado !== 'entregado') l.push(`Entrega estimada: ${fechaCorta(p.entrega)}`);
  l.push(`Estado: ${ESTADOS[p.estado]}`, '', '*Detalle*');
  p.items.forEach((it) => l.push(`• ${it.cantidad} × ${it.nombre} — ${pesos(it.cantidad * it.precio)}`));
  l.push('');
  const sub = p.items.reduce((s, it) => s + it.cantidad * it.precio, 0);
  if (p.envio || p.descuento) l.push(`Subtotal: ${pesos(sub)}`);
  if (p.envio) l.push(`Envío: ${pesos(p.envio)}`);
  if (p.descuento) l.push(`Descuento: -${pesos(p.descuento)}`);
  l.push(`*Total: ${pesos(p.total)}*`);
  if (p.estado !== 'cancelado') {
    if (p.cobrado) l.push(`Pagado: ${pesos(p.cobrado)}`);
    const debe = Math.max(0, p.total - p.cobrado);
    l.push(debe > 0 ? `*Saldo a pagar: ${pesos(debe)}*` : '✅ Pago completo');
  }
  l.push('', '¡Gracias por tu compra!');
  return l.join('\n');
}

function enviarWhatsapp(p, sitio, avisar) {
  if (!p.cliente || !p.items.length) { avisar('Completá el cliente y al menos un producto.', true); return; }
  const tel = telefonoWa(p.contacto);
  window.open(`https://wa.me/${tel}?text=${encodeURIComponent(textoPedido(p, sitio))}`, '_blank', 'noopener');
  if (!tel) avisar('El contacto no tiene un teléfono válido: elegí el chat en WhatsApp.');
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function imprimir(p, sitio, avisar) {
  if (!p.cliente || !p.items.length) { avisar('Completá el cliente y al menos un producto.', true); return; }
  const c = sitio?.contacto || {};
  const sub = p.items.reduce((s, it) => s + it.cantidad * it.precio, 0);
  const debe = Math.max(0, p.total - p.cobrado);
  const contacto = [c.whatsapp && `WhatsApp: +${esc(c.whatsapp)}`, c.instagram && `Instagram: @${esc(c.instagram)}`, c.email && esc(c.email)].filter(Boolean).join(' · ');
  const fila = (a, b, cl = '') => `<tr class="${cl}"><td>${a}</td><td>${b}</td></tr>`;
  const html = `<!doctype html><html lang="es"><head><meta charset="utf-8">
    <title>Pedido ${p.numero ? `#${p.numero}` : ''} · ${esc(p.cliente)}</title>
    <style>
      *{box-sizing:border-box} body{font-family:'Segoe UI',Roboto,Arial,sans-serif;color:#15171a;margin:0;padding:32px;font-size:14px}
      .hoja{max-width:760px;margin:0 auto}
      header{display:flex;align-items:center;gap:18px;border-bottom:3px solid #ff6a2b;padding-bottom:16px}
      header img{width:72px;height:72px}
      header h1{margin:0;font-size:22px;letter-spacing:.04em}
      header .tienda{color:#6b6e72;font-size:12.5px;margin-top:4px}
      header .num{margin-left:auto;text-align:right}
      header .num strong{display:block;font-size:24px}
      header .num span{color:#6b6e72;font-size:12.5px}
      .info{display:grid;grid-template-columns:1fr 1fr;gap:6px 24px;margin:20px 0}
      .info span{display:block;color:#6b6e72;font-size:11.5px;text-transform:uppercase;letter-spacing:.06em}
      table.items{width:100%;border-collapse:collapse;margin-top:8px}
      table.items th{background:#15171a;color:#fff;text-align:left;padding:8px 10px;font-size:12px;text-transform:uppercase;letter-spacing:.05em}
      table.items td{padding:9px 10px;border-bottom:1px solid #e2e2e7}
      .d{text-align:right;white-space:nowrap}
      table.totales{margin:14px 0 0 auto;min-width:280px;border-collapse:collapse}
      table.totales td{padding:5px 10px} table.totales td:last-child{text-align:right;white-space:nowrap}
      table.totales .total td{font-size:18px;font-weight:700;border-top:2px solid #15171a;padding-top:9px}
      table.totales .debe td{color:#c42626;font-weight:700} table.totales .ok td{color:#1f7a3e;font-weight:700}
      .notas{margin-top:22px;padding:12px 14px;border:1px solid #e2e2e7;border-radius:8px;white-space:pre-wrap}
      .notas span{display:block;color:#6b6e72;font-size:11.5px;text-transform:uppercase;letter-spacing:.06em;margin-bottom:4px}
      footer{margin-top:32px;text-align:center;color:#6b6e72;font-size:12.5px}
      .barra{text-align:center;margin-bottom:20px}
      .barra button{font:inherit;padding:9px 18px;border-radius:8px;border:0;background:#ff6a2b;color:#15171a;font-weight:700;cursor:pointer}
      @media print{body{padding:0}.barra{display:none}@page{margin:14mm}}
    </style></head><body><div class="hoja">
    <div class="barra"><button onclick="print()">Imprimir / Guardar PDF</button></div>
    <header>
      <img src="${location.origin}/favicon.svg" alt="">
      <div><h1>${esc((sitio?.marca || 'Bad Brain 3D').toUpperCase())}</h1><div class="tienda">${contacto}</div></div>
      <div class="num"><strong>Pedido${p.numero ? ` #${p.numero}` : ''}</strong><span>${fechaCorta(p.fecha)}</span></div>
    </header>
    <div class="info">
      <div><span>Cliente</span><strong>${esc(p.cliente)}</strong></div>
      <div><span>Estado</span><strong>${ESTADOS[p.estado]}</strong></div>
      ${p.contacto ? `<div><span>Contacto</span><strong>${esc(p.contacto)}</strong></div>` : ''}
      ${p.entrega ? `<div><span>Entrega</span><strong>${fechaCorta(p.entrega)}</strong></div>` : ''}
    </div>
    <table class="items">
      <thead><tr><th>Producto</th><th class="d">Cant.</th><th class="d">Precio unit.</th><th class="d">Subtotal</th></tr></thead>
      <tbody>${p.items.map((it) => `<tr><td>${esc(it.nombre)}</td><td class="d">${it.cantidad}</td><td class="d">${pesos(it.precio)}</td><td class="d">${pesos(it.cantidad * it.precio)}</td></tr>`).join('')}</tbody>
    </table>
    <table class="totales">
      ${p.envio || p.descuento ? fila('Subtotal', pesos(sub)) : ''}
      ${p.envio ? fila('Envío', pesos(p.envio)) : ''}
      ${p.descuento ? fila('Descuento', `− ${pesos(p.descuento)}`) : ''}
      ${fila('Total', pesos(p.total), 'total')}
      ${p.estado !== 'cancelado' && p.cobrado ? fila('Pagado', pesos(p.cobrado)) : ''}
      ${p.estado !== 'cancelado' ? (debe > 0 ? fila('Saldo a pagar', pesos(debe), 'debe') : fila('Pago completo', '✓', 'ok')) : ''}
    </table>
    ${p.notas ? `<div class="notas"><span>Observaciones</span>${esc(p.notas)}</div>` : ''}
    <footer>¡Gracias por tu compra!</footer>
    </div>
    <script>window.addEventListener('load', () => setTimeout(() => print(), 300));<\/script>
    </body></html>`;
  const ventana = window.open('', '_blank');
  if (!ventana) { avisar('El navegador bloqueó la ventana. Permití las ventanas emergentes para este sitio.', true); return; }
  ventana.document.open(); ventana.document.write(html); ventana.document.close();
}

export default function Pedidos({ pedidos, setPedidos, productos, sitio, avisar }) {
  const [texto, setTexto] = useState('');
  const [estado, setEstado] = useState('');
  const [canal, setCanal] = useState('');
  const [periodo, setPeriodo] = useState('');
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [editando, setEditando] = useState(null); // pedido | 'nuevo' | null

  const canales = useMemo(() => [...new Set(pedidos.map((p) => p.canal).filter(Boolean))].sort(), [pedidos]);
  const lista = pedidos.filter((p) => {
    if (estado === 'abiertos' ? !ABIERTOS.includes(p.estado) : estado && p.estado !== estado) return false;
    if (canal && p.canal !== canal) return false;
    if (desde && p.fecha < desde) return false;
    if (hasta && p.fecha > hasta) return false;
    if (!texto.trim()) return true;
    return [`#${p.numero}`, p.cliente, p.contacto, p.notas, ...p.items.map((it) => it.nombre)].join(' ').toLowerCase().includes(texto.trim().toLowerCase());
  });
  const filtrando = lista.length !== pedidos.length || desde || hasta;
  const cuenta = (s) => pedidos.filter((p) => p.estado === s).length;
  const porCobrar = pedidos.reduce((s, p) => s + saldo(p), 0);
  const ahora = hoy();

  function elegirPeriodo(v) {
    setPeriodo(v);
    if (v === 'elegir') return;
    const [d, h] = rangoPeriodo(v);
    setDesde(d); setHasta(h);
  }

  async function cambiarEstado(p, nuevo) {
    try {
      const act = await pedir(`/pedidos/${p.id}`, { method: 'PUT', body: JSON.stringify({ estado: nuevo }) });
      setPedidos((l) => l.map((x) => (x.id === p.id ? act : x)));
      avisar(`Pedido #${p.numero}: ${ESTADOS[nuevo]}`);
    } catch (err) { avisar(err.message, true); }
  }

  async function eliminar(p) {
    if (!window.confirm(`¿Eliminar el pedido #${p.numero} de ${p.cliente}? No se puede deshacer.`)) return false;
    try {
      await pedir(`/pedidos/${p.id}`, { method: 'DELETE' });
      setPedidos((l) => l.filter((x) => x.id !== p.id));
      avisar('Pedido eliminado');
      return true;
    } catch (err) { avisar(err.message, true); return false; }
  }

  function exportar() {
    if (!lista.length) { avisar('No hay pedidos para exportar con estos filtros.', true); return; }
    const sub = (p) => p.items.reduce((s, it) => s + it.cantidad * it.precio, 0);
    const delCatalogo = (it) => (it.productoId && productos.some((x) => x.id === it.productoId) ? 'Sí' : 'No');
    const T = (title, type = 'text', width = 14) => ({ title, type, width });
    const blob = makeXlsx([
      {
        name: 'Pedidos',
        columns: [T('N°', 'number', 7), T('Fecha', 'date', 12), T('Entrega', 'date', 12), T('Cliente', 'text', 24), T('Contacto', 'text', 22),
          T('Canal', 'text', 15), T('Estado', 'text', 18), T('Productos', 'text', 50), T('Unidades', 'number', 10), T('Subtotal', 'money'),
          T('Envío', 'money', 12), T('Descuento', 'money', 12), T('Total', 'money'), T('Cobrado', 'money'), T('Saldo', 'money'), T('Notas', 'text', 40)],
        rows: lista.map((p) => [p.numero, p.fecha, p.entrega, p.cliente, p.contacto, p.canal, ESTADOS[p.estado],
          p.items.map((it) => `${it.cantidad} × ${it.nombre}`).join(', '), p.items.reduce((s, it) => s + it.cantidad, 0), sub(p),
          p.envio, p.descuento, p.total, p.cobrado, saldo(p), p.notas])
      },
      {
        name: 'Detalle',
        columns: [T('N° pedido', 'number', 10), T('Fecha', 'date', 12), T('Cliente', 'text', 24), T('Canal', 'text', 15), T('Estado', 'text', 18),
          T('Producto', 'text', 36), T('Del catálogo', 'text', 12), T('Cantidad', 'number', 10), T('Precio unit.', 'money'), T('Subtotal', 'money')],
        rows: lista.flatMap((p) => p.items.map((it) => [p.numero, p.fecha, p.cliente, p.canal, ESTADOS[p.estado],
          it.nombre, delCatalogo(it), it.cantidad, it.precio, it.cantidad * it.precio]))
      }
    ]);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `pedidos-badbrain3d-${hoy()}.xlsx`;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    avisar(`${lista.length} pedido${lista.length === 1 ? '' : 's'} exportado${lista.length === 1 ? '' : 's'}`);
  }

  if (editando) {
    return (
      <EditorPedido
        pedido={editando === 'nuevo' ? null : editando}
        productos={productos}
        canales={[...new Set([...CANALES, ...canales])]}
        sitio={sitio}
        avisar={avisar}
        alCerrar={() => setEditando(null)}
        alGuardar={(p, nuevo) => {
          setPedidos((l) => (nuevo ? [p, ...l] : l.map((x) => (x.id === p.id ? p : x))));
          setEditando(null);
          avisar(nuevo ? `Pedido #${p.numero} creado` : 'Pedido actualizado');
        }}
        alEliminar={async (p) => { if (await eliminar(p)) setEditando(null); }}
      />
    );
  }

  return (
    <>
      <div className="adm-stats">
        {[['pendiente', 'Pendientes'], ['produccion', 'En producción'], ['listo', 'Listos para entregar']].map(([k, t]) => (
          <button key={k} type="button" className={`adm-stat ${estado === k ? 'adm-stat--activo' : ''}`} onClick={() => setEstado(estado === k ? '' : k)}>
            <span>{t}</span><strong>{cuenta(k)}</strong>
          </button>
        ))}
        <div className="adm-stat"><span>Por cobrar</span><strong>{pesos(porCobrar)}</strong></div>
      </div>

      <div className="adm-herramientas">
        <input type="search" placeholder="Buscar cliente, producto, N°…" value={texto} onChange={(e) => setTexto(e.target.value)} />
        <button type="button" className="adm-boton adm-boton--primario" onClick={() => setEditando('nuevo')}>+ Nuevo pedido</button>
      </div>
      <div className="adm-herramientas">
        <select value={estado} onChange={(e) => setEstado(e.target.value)} aria-label="Estado">
          <option value="">Todos los estados</option>
          <option value="abiertos">Abiertos (sin entregar)</option>
          {Object.entries(ESTADOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
        <select value={canal} onChange={(e) => setCanal(e.target.value)} aria-label="Canal">
          <option value="">Todos los canales</option>
          {canales.map((c) => <option key={c}>{c}</option>)}
        </select>
        <select value={periodo} onChange={(e) => elegirPeriodo(e.target.value)} aria-label="Fecha del pedido">
          <option value="">Cualquier fecha</option>
          <option value="hoy">Hoy</option>
          <option value="7d">Últimos 7 días</option>
          <option value="30d">Últimos 30 días</option>
          <option value="mes">Este mes</option>
          <option value="mesPasado">Mes pasado</option>
          <option value="anio">Este año</option>
          <option value="elegir">Elegir fechas…</option>
        </select>
        {periodo === 'elegir' && <>
          <label className="adm-fecha">Desde <input type="date" value={desde} onChange={(e) => setDesde(e.target.value)} /></label>
          <label className="adm-fecha">Hasta <input type="date" value={hasta} onChange={(e) => setHasta(e.target.value)} /></label>
        </>}
        <button type="button" className="adm-boton" onClick={exportar}>Exportar a Excel</button>
      </div>

      <p className="adm-resumen">
        {pedidos.length} en total · {pedidos.filter((p) => ABIERTOS.includes(p.estado)).length} sin entregar
        {filtrando && ` · ${lista.length} en la lista · ${pesos(lista.filter((p) => p.estado !== 'cancelado').reduce((s, p) => s + p.total, 0))} vendido (sin cancelados)`}
      </p>

      <ul className="adm-lista">
        {lista.map((p) => {
          const unidades = p.items.reduce((s, it) => s + it.cantidad, 0);
          const atrasado = p.entrega && p.entrega < ahora && ABIERTOS.includes(p.estado);
          const debe = saldo(p);
          return (
            <li key={p.id} className={`adm-fila adm-pedido adm-pedido--${p.estado}`}>
              <div className="adm-datos">
                <strong>#{p.numero} · {p.cliente}</strong>
                <span>{fechaCorta(p.fecha)}{p.canal ? ` · ${p.canal}` : ''}{p.contacto ? ` · ${p.contacto}` : ''}</span>
                <span className="adm-pedido__items" title={p.items.map((it) => `${it.cantidad} × ${it.nombre}`).join(', ')}>
                  {p.items.map((it) => `${it.cantidad} × ${it.nombre}`).join(', ')}
                </span>
                <span>
                  {unidades} unidad{unidades === 1 ? '' : 'es'}
                  {p.entrega && <> · <span className={atrasado ? 'adm-atrasado' : ''}>entregar el {fechaCorta(p.entrega)}{atrasado ? ' (atrasado)' : ''}</span></>}
                </span>
              </div>
              <div className="adm-pedido__plata">
                <strong>{pesos(p.total)}</strong>
                <span className={debe > 0 ? 'adm-debe' : 'adm-pagado'}>{p.estado === 'cancelado' ? '—' : debe > 0 ? `Debe ${pesos(debe)}` : 'Pagado'}</span>
              </div>
              <div className="adm-acciones">
                <select value={p.estado} onChange={(e) => cambiarEstado(p, e.target.value)} aria-label={`Estado del pedido #${p.numero}`}>
                  {Object.entries(ESTADOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <button type="button" className="adm-boton" onClick={() => setEditando(p)}>Ver / editar</button>
                <button type="button" className="adm-boton" onClick={() => imprimir(p, sitio, avisar)} title="Imprimir o guardar PDF">🖨</button>
                <button type="button" className="adm-boton adm-boton--wa" onClick={() => enviarWhatsapp(p, sitio, avisar)} title="Enviar por WhatsApp">WhatsApp</button>
              </div>
            </li>
          );
        })}
        {lista.length === 0 && <li className="adm-vacio">{pedidos.length ? 'Ningún pedido coincide con el filtro.' : 'Todavía no cargaste pedidos. Tocá “+ Nuevo pedido”.'}</li>}
      </ul>
    </>
  );
}

function EditorPedido({ pedido, productos, canales, sitio, avisar, alCerrar, alGuardar, alEliminar }) {
  const base = pedido || { fecha: hoy(), estado: 'pendiente', items: [] };
  const [f, setF] = useState({
    cliente: base.cliente || '', contacto: base.contacto || '', canal: base.canal || '',
    fecha: base.fecha || hoy(), entrega: base.entrega || '', estado: base.estado || 'pendiente',
    envio: base.envio || '', descuento: base.descuento || '', cobrado: base.cobrado || '', notas: base.notas || ''
  });
  const [items, setItems] = useState(base.items?.length ? base.items.map((it) => ({ ...it })) : [{ productoId: null, nombre: '', cantidad: 1, precio: '' }]);
  const [ocupado, setOcupado] = useState(false);
  const cambiar = (k, v) => setF((x) => ({ ...x, [k]: v }));

  const subtotal = items.reduce((s, it) => s + num(it.cantidad) * num(it.precio), 0);
  const total = Math.max(0, subtotal + num(f.envio) - num(f.descuento));
  const debe = Math.max(0, total - num(f.cobrado));

  function cambiarItem(i, campo, valor) {
    setItems((l) => l.map((it, j) => {
      if (j !== i) return it;
      const nuevo = { ...it, [campo]: valor };
      if (campo === 'nombre') {
        // Si coincide con un producto del catálogo, se vincula y se completa el precio
        const prod = productos.find((p) => p.nombre.toLowerCase() === valor.trim().toLowerCase());
        nuevo.productoId = prod ? prod.id : null;
        if (prod && (it.precio === '' || it.precio == null) && prod.precio != null) nuevo.precio = precioFinal(prod);
        if (prod?.minimo > 1 && num(it.cantidad) < prod.minimo) nuevo.cantidad = prod.minimo;
      }
      return nuevo;
    }));
  }

  // Datos actuales (para imprimir o mandar sin guardar antes)
  const actual = () => ({
    ...f,
    numero: pedido?.numero,
    items: items.filter((it) => String(it.nombre).trim()).map((it) => ({ nombre: String(it.nombre).trim(), cantidad: num(it.cantidad) || 1, precio: num(it.precio) })),
    envio: num(f.envio), descuento: num(f.descuento), cobrado: num(f.cobrado), total
  });

  async function enviar(e) {
    e.preventDefault();
    setOcupado(true);
    const cuerpo = {
      ...f,
      entrega: f.entrega || null,
      items: items.filter((it) => String(it.nombre).trim() || it.precio !== '')
        .map((it) => ({ productoId: it.productoId || null, nombre: String(it.nombre).trim(), cantidad: Number(it.cantidad), precio: it.precio === '' ? 0 : Number(it.precio) })),
      envio: f.envio || 0, descuento: f.descuento || 0, cobrado: f.cobrado || 0
    };
    try {
      const p = pedido
        ? await pedir(`/pedidos/${pedido.id}`, { method: 'PUT', body: JSON.stringify(cuerpo) })
        : await pedir('/pedidos', { method: 'POST', body: JSON.stringify(cuerpo) });
      alGuardar(p, !pedido);
    } catch (err) { avisar(err.message, true); } finally { setOcupado(false); }
  }

  return (
    <form className="adm-editor" onSubmit={enviar}>
      <div className="adm-editor__titulo">
        <h1>{pedido ? `Pedido #${pedido.numero}` : 'Nuevo pedido'}</h1>
      </div>

      <section className="adm-bloque adm-campos">
        <label>Cliente *<input value={f.cliente} onChange={(e) => cambiar('cliente', e.target.value)} maxLength={120} required autoFocus /></label>
        <label>Contacto <small>teléfono, @usuario o email</small><input value={f.contacto} onChange={(e) => cambiar('contacto', e.target.value)} maxLength={200} placeholder="Ej: 11 2233 4455" /></label>
        <label>Canal
          <input value={f.canal} onChange={(e) => cambiar('canal', e.target.value)} list="adm-canales" maxLength={60} placeholder="Instagram, WhatsApp…" />
          <datalist id="adm-canales">{canales.map((c) => <option key={c} value={c} />)}</datalist>
        </label>
        <label>Estado
          <select value={f.estado} onChange={(e) => cambiar('estado', e.target.value)}>
            {Object.entries(ESTADOS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </label>
        <label>Fecha del pedido *<input type="date" value={f.fecha} onChange={(e) => cambiar('fecha', e.target.value)} required /></label>
        <label>Fecha de entrega<input type="date" value={f.entrega} onChange={(e) => cambiar('entrega', e.target.value)} /></label>
      </section>

      <section className="adm-bloque">
        <h2>Productos <small>Del catálogo (el precio se completa solo) o cualquier trabajo a medida.</small></h2>
        <datalist id="adm-productos">{productos.map((p) => <option key={p.id} value={p.nombre} />)}</datalist>
        <div className="adm-items">
          <div className="adm-item adm-item--cabecera"><span>Producto o descripción</span><span>Cant.</span><span>Precio unit.</span><span>Subtotal</span><span /></div>
          {items.map((it, i) => (
            <div className="adm-item" key={i}>
              <input value={it.nombre} onChange={(e) => cambiarItem(i, 'nombre', e.target.value)} list="adm-productos" placeholder="Ej: Llaveros a medida" aria-label="Producto" />
              <input type="number" min="1" step="1" value={it.cantidad} onChange={(e) => cambiarItem(i, 'cantidad', e.target.value)} aria-label="Cantidad" />
              <input type="number" min="0" step="0.01" value={it.precio} onChange={(e) => cambiarItem(i, 'precio', e.target.value)} aria-label="Precio unitario" />
              <span className="adm-item__total">{pesos(num(it.cantidad) * num(it.precio))}</span>
              <button type="button" className="adm-boton" onClick={() => setItems((l) => l.filter((_, j) => j !== i))} disabled={items.length === 1} aria-label="Quitar renglón">✕</button>
            </div>
          ))}
        </div>
        <button type="button" className="adm-boton" onClick={() => setItems((l) => [...l, { productoId: null, nombre: '', cantidad: 1, precio: '' }])}>+ Agregar renglón</button>
      </section>

      <section className="adm-bloque">
        <div className="adm-campos adm-campos--3">
          <label>Envío ($)<input type="number" min="0" step="0.01" value={f.envio} onChange={(e) => cambiar('envio', e.target.value)} /></label>
          <label>Descuento ($)<input type="number" min="0" step="0.01" value={f.descuento} onChange={(e) => cambiar('descuento', e.target.value)} /></label>
          <label>Cobrado / seña ($)<input type="number" min="0" step="0.01" value={f.cobrado} onChange={(e) => cambiar('cobrado', e.target.value)} /></label>
        </div>
        <div className="adm-totales">
          <div><span>Subtotal</span><span>{pesos(subtotal)}</span></div>
          {num(f.envio) > 0 && <div><span>Envío</span><span>+ {pesos(num(f.envio))}</span></div>}
          {num(f.descuento) > 0 && <div><span>Descuento</span><span>− {pesos(num(f.descuento))}</span></div>}
          <div className="adm-totales__total"><span>Total</span><span>{pesos(total)}</span></div>
          {num(f.cobrado) > 0 && <div><span>Cobrado</span><span>{pesos(num(f.cobrado))}</span></div>}
          <div className={debe > 0 ? 'adm-debe' : 'adm-pagado'}><span>{debe > 0 ? 'Saldo a cobrar' : 'Pagado'}</span><span>{debe > 0 ? pesos(debe) : '✓'}</span></div>
        </div>
        <label className="adm-campo-solo">Notas internas <small>salen en el comprobante impreso, no en el WhatsApp</small>
          <textarea rows={3} value={f.notas} onChange={(e) => cambiar('notas', e.target.value)} maxLength={5000} />
        </label>
      </section>

      <div className="adm-pie">
        <button type="submit" className="adm-boton adm-boton--primario" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar'}</button>
        <button type="button" className="adm-boton" onClick={() => imprimir(actual(), sitio, avisar)}>🖨 Imprimir</button>
        <button type="button" className="adm-boton adm-boton--wa" onClick={() => enviarWhatsapp(actual(), sitio, avisar)}>WhatsApp</button>
        <button type="button" className="adm-boton" onClick={alCerrar} disabled={ocupado}>Cancelar</button>
        {pedido && <button type="button" className="adm-boton adm-boton--peligro" onClick={() => alEliminar(pedido)} disabled={ocupado}>Eliminar</button>}
      </div>
    </form>
  );
}
