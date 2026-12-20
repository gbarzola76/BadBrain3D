import { useState } from 'react';
import { pedir, pesos } from './api.js';

// Calculadora de precios: costo de una impresión y precio sugerido. Los costos del taller se guardan en D1.

const n = (v) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : 0);

export default function Calculadora({ calc, setCalc, avisar, alCrearProducto }) {
  const [f, setF] = useState({ nombre: '', impresora: calc.impresoras[0]?.nombre || '', horas: '', minutos: '', cantidad: 1, trabajo: '', extras: '', ganancia: calc.ganancia, comision: calc.comision });
  const [mats, setMats] = useState([{ material: calc.materiales[0]?.nombre || '', gramos: '' }]);
  const [verCostos, setVerCostos] = useState(false);
  const cambiar = (k, v) => setF((x) => ({ ...x, [k]: v }));

  function reiniciar() {
    setF({ nombre: '', impresora: calc.impresoras[0]?.nombre || '', horas: '', minutos: '', cantidad: 1, trabajo: '', extras: '', ganancia: calc.ganancia, comision: calc.comision });
    setMats([{ material: calc.materiales[0]?.nombre || '', gramos: '' }]);
  }

  // ---- Cálculo ----
  const precioDe = (nombre) => calc.materiales.find((m) => m.nombre === nombre)?.precio || 0;
  const imp = calc.impresoras.find((p) => p.nombre === f.impresora) || calc.impresoras[0];
  const horas = n(f.horas) + n(f.minutos) / 60;
  const cantidad = Math.max(1, Math.round(n(f.cantidad)) || 1);
  const gramos = mats.reduce((s, m) => s + n(m.gramos), 0);
  const material = mats.reduce((s, m) => s + (n(m.gramos) / 1000) * precioDe(m.material), 0);
  const luz = (imp.watts / 1000) * horas * calc.kwh;
  const desgaste = (imp.costo / imp.horas) * horas;
  const fallas = (material + luz + desgaste) * (calc.fallas / 100);
  const trabajo = (n(f.trabajo) / 60) * calc.horaTrabajo;
  const extras = n(f.extras);
  const costo = material + luz + desgaste + fallas + trabajo + extras;
  const ganancia = f.ganancia === '' ? calc.ganancia : n(f.ganancia);
  const comision = Math.min(90, f.comision === '' ? calc.comision : n(f.comision));
  const redondear = (v) => (calc.redondeo > 0 ? Math.ceil(v / calc.redondeo - 1e-9) * calc.redondeo : Math.round(v * 100) / 100);
  const precioCon = (pct) => redondear((costo / cantidad) * (1 + pct / 100) / (1 - comision / 100));
  const precio = precioCon(ganancia);
  const costoUnidad = costo / cantidad;
  const montoComision = precio * (comision / 100);
  const neta = precio - montoComision - costoUnidad;
  const vacio = !costo;
  const pct = (v) => `${Number(v.toFixed(1)).toLocaleString('es-AR')}%`;
  const h = Math.floor(horas); const mi = Math.round((horas - h) * 60);

  async function copiar() {
    const texto = [
      f.nombre.trim() || 'Cálculo de precio',
      `Material: ${mats.filter((m) => n(m.gramos)).map((m) => `${m.gramos} g ${m.material}`).join(' + ') || '—'}`,
      `Impresora: ${imp.nombre}`,
      `Tiempo: ${f.horas || 0} h ${f.minutos || 0} min${cantidad > 1 ? ` · ${cantidad} piezas` : ''}`,
      `Costo: ${pesos(costo)}${cantidad > 1 ? ` (${pesos(costoUnidad)} por pieza)` : ''}`,
      `Precio sugerido${cantidad > 1 ? ' por pieza' : ''}: ${pesos(precio)} (ganancia ${ganancia}%${comision ? `, comisión ${comision}%` : ''})`
    ].join('\n');
    try { await navigator.clipboard.writeText(texto); avisar('Detalle copiado'); } catch { avisar('No se pudo copiar.', true); }
  }

  const fila = (t, v, nota = '') => <tr><td>{t}{nota && <small> {nota}</small>}</td><td>{pesos(v)}</td></tr>;

  return (
    <>
      <div className="adm-calc">
        <form className="adm-bloque adm-campos" onSubmit={(e) => e.preventDefault()}>
          <label className="adm-ancho">Nombre de la pieza <small>opcional</small>
            <input value={f.nombre} onChange={(e) => cambiar('nombre', e.target.value)} placeholder="Ej: Maceta espiral" />
          </label>
          <div className="adm-ancho adm-sub">
            <strong>Material</strong>
            {mats.map((m, i) => (
              <div className="adm-fila-mat" key={i}>
                <select value={m.material} onChange={(e) => setMats((l) => l.map((x, j) => (j === i ? { ...x, material: e.target.value } : x)))} aria-label="Material">
                  {calc.materiales.map((x) => <option key={x.nombre}>{x.nombre}</option>)}
                  {m.material && !calc.materiales.some((x) => x.nombre === m.material) && <option>{m.material}</option>}
                </select>
                <input type="number" min="0" step="0.1" value={m.gramos} onChange={(e) => setMats((l) => l.map((x, j) => (j === i ? { ...x, gramos: e.target.value } : x)))} placeholder="Gramos" aria-label="Gramos" />
                <button type="button" className="adm-boton" onClick={() => setMats((l) => l.filter((_, j) => j !== i))} disabled={mats.length === 1} aria-label="Quitar material">✕</button>
              </div>
            ))}
            <button type="button" className="adm-boton" onClick={() => setMats((l) => [...l, { material: calc.materiales[0]?.nombre || '', gramos: '' }])}>+ Otro material o color</button>
          </div>
          <label className="adm-ancho">Impresora
            <select value={f.impresora} onChange={(e) => cambiar('impresora', e.target.value)}>
              {calc.impresoras.map((p) => <option key={p.nombre}>{p.nombre}</option>)}
            </select>
          </label>
          <label>Tiempo de impresión (horas)<input type="number" min="0" step="1" value={f.horas} onChange={(e) => cambiar('horas', e.target.value)} /></label>
          <label>Minutos<input type="number" min="0" max="59" step="1" value={f.minutos} onChange={(e) => cambiar('minutos', e.target.value)} /></label>
          <label>Piezas en esta impresión<input type="number" min="1" step="1" value={f.cantidad} onChange={(e) => cambiar('cantidad', e.target.value)} /></label>
          <label>Tu trabajo (minutos) <small>armado, pintura, empaque</small><input type="number" min="0" step="1" value={f.trabajo} onChange={(e) => cambiar('trabajo', e.target.value)} /></label>
          <label>Extras ($) <small>argollas, imanes, caja…</small><input type="number" min="0" step="1" value={f.extras} onChange={(e) => cambiar('extras', e.target.value)} /></label>
          <label>Ganancia (%)<input type="number" min="0" step="1" value={f.ganancia} onChange={(e) => cambiar('ganancia', e.target.value)} /></label>
          <label>Comisión de la plataforma (%) <small>ej.: Mercado Pago</small><input type="number" min="0" max="90" step="0.1" value={f.comision} onChange={(e) => cambiar('comision', e.target.value)} /></label>
          <div className="adm-ancho"><button type="button" className="adm-boton" onClick={reiniciar}>Empezar de nuevo</button></div>
        </form>

        <div className="adm-bloque adm-resultado">
          <h2>Resultado</h2>
          <div className="adm-precio">
            <span>Precio sugerido{cantidad > 1 ? ' por pieza' : ''}</span>
            <strong>{vacio ? '—' : pesos(precio)}</strong>
            <small>{vacio ? 'Completá los gramos y el tiempo de impresión' : `Ganancia neta ${pesos(neta)}${cantidad > 1 ? ' por pieza' : ''}${comision ? ` · comisión ${pesos(montoComision)}` : ''}`}</small>
          </div>
          <table className="adm-desglose">
            <tbody>
              {fila('Material', material, `${Number(gramos.toFixed(1)).toLocaleString('es-AR')} g`)}
              {fila('Electricidad', luz, `${h} h ${mi} min · ${imp.watts} W`)}
              {fila('Desgaste de la impresora', desgaste, imp.nombre)}
              {fila('Margen por fallas', fallas, pct(calc.fallas))}
              {fila('Tu trabajo', trabajo, `${n(f.trabajo)} min`)}
              {extras > 0 && fila('Extras', extras)}
              <tr className="adm-desglose__total"><td>Costo total{cantidad > 1 ? ` (${cantidad} piezas)` : ''}</td><td>{pesos(costo)}</td></tr>
              {cantidad > 1 && <tr><td>Costo por pieza</td><td>{pesos(costoUnidad)}</td></tr>}
            </tbody>
          </table>
          {!vacio && (
            <p className="adm-alternativas">Con otra ganancia:{' '}
              {[50, 100, 150, 200].filter((p) => p !== ganancia).slice(0, 3).map((p) => <span key={p}>{p}% → {pesos(precioCon(p))}</span>)}
            </p>
          )}
          {!imp.costo && <p className="adm-advertencia">Falta cargar cuánto costó la <strong>{imp.nombre}</strong> en “Costos del taller”: sin ese dato no se cuenta el desgaste.</p>}
          <div className="adm-acciones adm-acciones--izq">
            <button type="button" className="adm-boton adm-boton--primario" disabled={vacio} onClick={() => alCrearProducto({ nombre: f.nombre.trim(), precio })}>Crear producto con este precio</button>
            <button type="button" className="adm-boton" disabled={vacio} onClick={copiar}>Copiar detalle</button>
          </div>
        </div>
      </div>

      <button type="button" className="adm-boton adm-desplegar" onClick={() => setVerCostos((v) => !v)} aria-expanded={verCostos}>
        {verCostos ? '▾' : '▸'} Costos del taller <small>(materiales, impresoras, luz, tu hora)</small>
      </button>
      {verCostos && <CostosTaller calc={calc} avisar={avisar} alGuardar={(nuevo) => {
        // Si el cálculo usaba los valores por defecto anteriores, se actualizan
        setF((x) => ({
          ...x,
          ganancia: Number(x.ganancia) === calc.ganancia ? nuevo.ganancia : x.ganancia,
          comision: Number(x.comision) === calc.comision ? nuevo.comision : x.comision,
          impresora: nuevo.impresoras.some((p) => p.nombre === x.impresora) ? x.impresora : nuevo.impresoras[0].nombre
        }));
        setCalc(nuevo);
      }} />}
    </>
  );
}

function CostosTaller({ calc, avisar, alGuardar }) {
  const [c, setC] = useState(() => structuredClone(calc));
  const [ocupado, setOcupado] = useState(false);
  const cambiar = (k, v) => setC((x) => ({ ...x, [k]: v }));
  const cambiarLista = (lista, i, k, v) => setC((x) => ({ ...x, [lista]: x[lista].map((it, j) => (j === i ? { ...it, [k]: v } : it)) }));
  const quitar = (lista, i) => setC((x) => ({ ...x, [lista]: x[lista].filter((_, j) => j !== i) }));

  async function guardar(e) {
    e.preventDefault();
    const cuerpo = { ...c, materiales: c.materiales.filter((m) => String(m.nombre).trim()), impresoras: c.impresoras.filter((p) => String(p.nombre).trim()) };
    if (!cuerpo.materiales.length) { avisar('Cargá al menos un material.', true); return; }
    if (!cuerpo.impresoras.length) { avisar('Cargá al menos una impresora.', true); return; }
    setOcupado(true);
    try {
      const nuevo = await pedir('/calc', { method: 'PUT', body: JSON.stringify(cuerpo) });
      setC(structuredClone(nuevo));
      alGuardar(nuevo);
      avisar('Costos guardados');
    } catch (err) { avisar(err.message, true); } finally { setOcupado(false); }
  }

  return (
    <form className="adm-bloque adm-costos" onSubmit={guardar}>
      <p className="adm-nota">Solo los ves vos: no se muestran en la tienda.</p>
      <h2>Materiales <small>precio por kg</small></h2>
      {c.materiales.map((m, i) => (
        <div className="adm-fila-mat" key={i}>
          <input value={m.nombre} onChange={(e) => cambiarLista('materiales', i, 'nombre', e.target.value)} maxLength={40} placeholder="Ej: PLA Silk" aria-label="Nombre del material" />
          <input type="number" min="0" step="1" value={m.precio} onChange={(e) => cambiarLista('materiales', i, 'precio', e.target.value)} aria-label="Precio por kg" />
          <button type="button" className="adm-boton" onClick={() => quitar('materiales', i)} disabled={c.materiales.length === 1} aria-label="Quitar material">✕</button>
        </div>
      ))}
      <button type="button" className="adm-boton" onClick={() => setC((x) => ({ ...x, materiales: [...x.materiales, { nombre: '', precio: '' }] }))}>+ Material</button>

      <h2>Impresoras <small>consumo promedio imprimiendo (W), lo que costó ($) y vida útil (horas)</small></h2>
      {c.impresoras.map((p, i) => (
        <div className="adm-fila-imp" key={i}>
          <input value={p.nombre} onChange={(e) => cambiarLista('impresoras', i, 'nombre', e.target.value)} maxLength={60} placeholder="Ej: Bambu Lab A1" aria-label="Nombre de la impresora" />
          <input type="number" min="0" step="1" value={p.watts} onChange={(e) => cambiarLista('impresoras', i, 'watts', e.target.value)} placeholder="W" aria-label="Consumo en watts" />
          <input type="number" min="0" step="1" value={p.costo || ''} onChange={(e) => cambiarLista('impresoras', i, 'costo', e.target.value)} placeholder="Costo $" aria-label="Costo de la impresora" className={Number(p.costo) ? '' : 'adm-falta'} />
          <input type="number" min="1" step="1" value={p.horas} onChange={(e) => cambiarLista('impresoras', i, 'horas', e.target.value)} placeholder="Horas" aria-label="Vida útil en horas" />
          <button type="button" className="adm-boton" onClick={() => quitar('impresoras', i)} disabled={c.impresoras.length === 1} aria-label="Quitar impresora">✕</button>
        </div>
      ))}
      <button type="button" className="adm-boton" onClick={() => setC((x) => ({ ...x, impresoras: [...x.impresoras, { nombre: '', watts: '', costo: '', horas: 5000 }] }))}>+ Impresora</button>

      <h2>Otros valores</h2>
      <div className="adm-campos adm-campos--3">
        <label>Precio del kWh ($)<input type="number" min="0" step="0.01" value={c.kwh} onChange={(e) => cambiar('kwh', e.target.value)} /></label>
        <label>Tu hora de trabajo ($)<input type="number" min="0" step="1" value={c.horaTrabajo} onChange={(e) => cambiar('horaTrabajo', e.target.value)} /></label>
        <label>Margen por fallas (%)<input type="number" min="0" max="100" step="1" value={c.fallas} onChange={(e) => cambiar('fallas', e.target.value)} /></label>
        <label>Ganancia por defecto (%)<input type="number" min="0" step="1" value={c.ganancia} onChange={(e) => cambiar('ganancia', e.target.value)} /></label>
        <label>Comisión por defecto (%)<input type="number" min="0" max="90" step="0.1" value={c.comision} onChange={(e) => cambiar('comision', e.target.value)} /></label>
        <label>Redondear el precio a ($)<input type="number" min="0" step="1" value={c.redondeo} onChange={(e) => cambiar('redondeo', e.target.value)} /></label>
      </div>
      <div className="adm-pie"><button type="submit" className="adm-boton adm-boton--primario" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar costos'}</button></div>
    </form>
  );
}
