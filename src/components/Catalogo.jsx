import { useMemo, useState } from 'react';
import FotosProducto from './FotosProducto.jsx';
import Icono from './Icono.jsx';
import { formatoPrecio, fotosDe } from '../util.js';

export default function Catalogo({ productos, ordenCategorias = [], moneda, carrito, agregar }) {
  const [categoria, setCategoria] = useState('Todo');
  const [busqueda, setBusqueda] = useState('');

  // Las categorías siguen el orden elegido en el admin; las que no están en la lista van al final.
  const categorias = useMemo(() => {
    const usadas = [...new Set(productos.map((p) => p.categoria))];
    const pos = (c) => { const i = ordenCategorias.indexOf(c); return i === -1 ? 999 : i; };
    return ['Todo', ...usadas.sort((a, b) => pos(a) - pos(b))];
  }, [productos, ordenCategorias]);
  const visibles = productos.filter((p) =>
    (categoria === 'Todo' || p.categoria === categoria) &&
    `${p.nombre} ${p.descripcion} ${p.material}`.toLowerCase().includes(busqueda.toLowerCase())
  ).sort((a, b) => (b.destacado === true) - (a.destacado === true)); // destacados primero

  return (
    <section id="catalogo" className="seccion contenedor">
      <div className="seccion__cabecera">
        <div>
          <h2>Catálogo</h2>
          <p className="bajada">Piezas listas para imprimir. Elegí el color al confirmar el pedido.</p>
        </div>
        <label className="buscador">
          <Icono nombre="lupa" tam={18} />
          <span className="sr-only">Buscar productos</span>
          <input type="search" placeholder="Buscar…" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
        </label>
      </div>

      <div className="filtros" role="group" aria-label="Filtrar por categoría">
        {categorias.map((c) => (
          <button key={c} className={`chip ${categoria === c ? 'chip--activo' : ''}`}
            aria-pressed={categoria === c} onClick={() => setCategoria(c)}>{c}</button>
        ))}
      </div>

      <div className="grilla-productos">
        {visibles.map((p) => (
          <article key={p.id} className={p.destacado ? 'producto producto--destacado' : 'producto'}>
            <div className="producto__foto">
              <FotosProducto fotos={fotosDe(p)} nombre={p.nombre} clave={p.id} />
              <span className="producto__cat">{p.destacado ? '★ Destacado' : p.categoria}</span>
              {p.precioLista && <span className="producto__oferta">-{p.descuento}%</span>}
            </div>
            <div className="producto__info">
              <h3>{p.nombre}</h3>
              <p className="producto__desc">{p.descripcion}</p>
              <p className="producto__spec">{p.material} · {p.medida}</p>
              {p.minimo > 1 && <p className="producto__minimo">Pedido mínimo: {p.minimo} unidades</p>}
              <div className="producto__pie">
                <span className="precio">
                  {p.precioLista && <s className="precio__antes">{formatoPrecio(p.precioLista, moneda)}</s>}
                  {formatoPrecio(p.precio, moneda)}{p.minimo > 1 && p.precio ? <small className="precio__cu"> c/u</small> : null}
                </span>
                <button className="boton boton--acento boton--chico" onClick={() => agregar(p.id)}>
                  {carrito[p.id] ? <><Icono nombre="check" tam={16} /> {carrito[p.id]} en pedido</> : 'Agregar'}
                </button>
              </div>
            </div>
          </article>
        ))}
        {visibles.length === 0 && <p className="vacio">No hay productos que coincidan.</p>}
      </div>
    </section>
  );
}
