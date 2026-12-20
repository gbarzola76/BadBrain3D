import { useState } from 'react';
import { pedir } from './api.js';

// Categorías: cada una es un filtro del catálogo. El orden de acá es el orden de los botones en la tienda.
// Se guardan en contenido/categorias.json (GitHub); renombrar una cambia también sus productos.

export default function Categorias({ sitioDatos, productos, alGuardar, avisar }) {
  const [lista, setLista] = useState(sitioDatos.categorias);
  const [renombres, setRenombres] = useState({}); // nombre original → nombre actual
  const [nueva, setNueva] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const originales = sitioDatos.categorias;
  const original = (i) => Object.keys(renombres).find((k) => renombres[k] === lista[i]) || lista[i];
  const cuantos = (nombre) => productos.filter((p) => p.categoria === nombre).length;
  const cambio = JSON.stringify(lista) !== JSON.stringify(originales);

  function mover(i, d) {
    const l = [...lista]; const j = i + d;
    [l[i], l[j]] = [l[j], l[i]];
    setLista(l);
  }

  function renombrar(i, valor) {
    const orig = original(i);
    setLista((l) => l.map((c, j) => (j === i ? valor : c)));
    if (originales.includes(orig)) setRenombres((r) => ({ ...r, [orig]: valor }));
  }

  function agregar(e) {
    e.preventDefault();
    const t = nueva.trim();
    if (!t) return;
    if (lista.some((c) => c.toLowerCase() === t.toLowerCase())) { avisar(`Ya existe la categoría "${t}".`, true); return; }
    setLista((l) => [...l, t]); setNueva('');
  }

  async function guardar() {
    const limpia = lista.map((c) => c.trim());
    if (limpia.some((c) => !c)) { avisar('Hay una categoría sin nombre.', true); return; }
    setOcupado(true);
    try {
      const d = await pedir('/categorias', {
        method: 'POST',
        body: JSON.stringify({ categorias: limpia, renombres: Object.fromEntries(Object.entries(renombres).map(([a, b]) => [a, b.trim()]).filter(([a, b]) => a !== b)), versionProductos: sitioDatos.versionProductos })
      });
      setRenombres({});
      setLista(d.categorias);
      alGuardar(d);
      avisar('Categorías guardadas ✓ La tienda se actualiza en 1 o 2 minutos.');
    } catch (err) { avisar(err.message, true); } finally { setOcupado(false); }
  }

  return (
    <>
      <p className="adm-nota">Cada categoría es un botón de filtro del catálogo, en este orden. Para borrar una, primero cambiales la categoría a sus productos.</p>
      <ul className="adm-lista">
        {lista.map((c, i) => {
          const cant = cuantos(original(i));
          return (
            <li key={i} className="adm-fila adm-cat">
              <div className="adm-orden">
                <button type="button" className="adm-boton" onClick={() => mover(i, -1)} disabled={i === 0} aria-label="Subir">↑</button>
                <button type="button" className="adm-boton" onClick={() => mover(i, 1)} disabled={i === lista.length - 1} aria-label="Bajar">↓</button>
              </div>
              <input value={c} onChange={(e) => renombrar(i, e.target.value)} maxLength={40} aria-label="Nombre de la categoría" />
              <span className="adm-cat__cuenta">{cant} producto{cant === 1 ? '' : 's'}</span>
              <button type="button" className="adm-boton adm-boton--peligro" disabled={cant > 0}
                title={cant > 0 ? 'Tiene productos: primero cambiales la categoría' : 'Eliminar'}
                onClick={() => setLista((l) => l.filter((_, j) => j !== i))}>Eliminar</button>
            </li>
          );
        })}
      </ul>
      <form className="adm-herramientas adm-nueva-cat" onSubmit={agregar}>
        <input value={nueva} onChange={(e) => setNueva(e.target.value)} maxLength={40} placeholder="Nueva categoría, ej.: Llaveros" />
        <button type="submit" className="adm-boton">+ Agregar</button>
      </form>
      <div className="adm-pie">
        <button type="button" className="adm-boton adm-boton--primario" onClick={guardar} disabled={ocupado || !cambio}>{ocupado ? 'Guardando…' : 'Guardar cambios'}</button>
        {cambio && <button type="button" className="adm-boton" onClick={() => { setLista(originales); setRenombres({}); }} disabled={ocupado}>Deshacer</button>}
      </div>
    </>
  );
}
