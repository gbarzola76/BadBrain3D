import { useState } from 'react';
import { pedir } from './api.js';

// Ajustes de la tienda (se guardan en contenido/sitio.json en GitHub) y cambio de contraseña del admin (D1).

const desdeSitio = (s) => ({
  marca: s.marca || '',
  eslogan: s.eslogan || '',
  whatsapp: s.contacto?.whatsapp || '',
  email: s.contacto?.email || '',
  instagram: s.contacto?.instagram || '',
  ciudad: s.contacto?.ciudad || '',
  heroTitulo: s.hero?.titulo || '',
  heroTexto: s.hero?.texto || '',
  muestrarioTitulo: s.muestrario?.titulo || '',
  muestrarioTexto: s.muestrario?.texto || '',
  seoTitulo: s.seo?.titulo || '',
  seoDescripcion: s.seo?.descripcion || ''
});

export default function Ajustes({ sitioDatos, alGuardar, avisar }) {
  const [f, setF] = useState(() => desdeSitio(sitioDatos.sitio));
  const [ocupado, setOcupado] = useState(false);
  const cambiar = (k, v) => setF((x) => ({ ...x, [k]: v }));

  async function guardar(e) {
    e.preventDefault();
    setOcupado(true);
    try {
      const d = await pedir('/ajustes', { method: 'POST', body: JSON.stringify({ campos: f, version: sitioDatos.versionSitio }) });
      setF(desdeSitio(d.sitio));
      alGuardar(d);
      avisar('Ajustes guardados ✓ La tienda se actualiza en 1 o 2 minutos.');
    } catch (err) { avisar(err.message, true); } finally { setOcupado(false); }
  }

  const campo = (k, t, props = {}, nota = '') => (
    <label className={props.ancho ? 'adm-ancho' : ''}>{t}{nota && <small> {nota}</small>}
      {props.largo
        ? <textarea rows={3} value={f[k]} onChange={(e) => cambiar(k, e.target.value)} maxLength={props.max} />
        : <input value={f[k]} onChange={(e) => cambiar(k, e.target.value)} maxLength={props.max} type={props.tipo || 'text'} inputMode={props.modo} placeholder={props.ph} required={props.req} />}
    </label>
  );

  return (
    <>
      <form className="adm-editor" onSubmit={guardar}>
        <section className="adm-bloque adm-campos">
          <h2 className="adm-ancho">Tienda</h2>
          {campo('marca', 'Nombre de la tienda *', { max: 60, req: true })}
          {campo('eslogan', 'Eslogan', { max: 120 })}
          {campo('heroTitulo', 'Título de portada', { max: 120, ancho: true })}
          {campo('heroTexto', 'Texto de portada', { max: 400, ancho: true, largo: true })}
          {campo('muestrarioTitulo', 'Título del muestrario', { max: 80 })}
          {campo('muestrarioTexto', 'Texto del muestrario', { max: 400, ancho: true, largo: true })}
        </section>
        <section className="adm-bloque adm-campos">
          <h2 className="adm-ancho">Contacto <small>Con WhatsApp cargado, el carrito y los botones de consulta mandan el pedido a ese número.</small></h2>
          {campo('whatsapp', 'WhatsApp', { max: 20, modo: 'numeric', ph: '5491122334455' }, 'con código de país, sin + ni espacios')}
          {campo('email', 'Email', { max: 120, tipo: 'email', ph: 'hola@ejemplo.com' })}
          {campo('instagram', 'Instagram', { max: 30, ph: 'badbrain3d' }, 'sin @')}
          {campo('ciudad', 'Ciudad', { max: 60 })}
        </section>
        <section className="adm-bloque adm-campos">
          <h2 className="adm-ancho">Google <small>Cómo aparece la tienda en los buscadores.</small></h2>
          {campo('seoTitulo', 'Título', { max: 120, ancho: true })}
          {campo('seoDescripcion', 'Descripción', { max: 300, ancho: true, largo: true })}
        </section>
        <div className="adm-pie">
          <button type="submit" className="adm-boton adm-boton--primario" disabled={ocupado}>{ocupado ? 'Guardando…' : 'Guardar ajustes'}</button>
          <button type="button" className="adm-boton" onClick={() => setF(desdeSitio(sitioDatos.sitio))} disabled={ocupado}>Deshacer</button>
        </div>
      </form>
      <CambiarClave avisar={avisar} />
    </>
  );
}

function CambiarClave({ avisar }) {
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [repetir, setRepetir] = useState('');
  const [ocupado, setOcupado] = useState(false);

  async function enviar(e) {
    e.preventDefault();
    if (nueva !== repetir) { avisar('La contraseña nueva y la repetida no coinciden.', true); return; }
    setOcupado(true);
    try {
      await pedir('/clave', { method: 'PUT', body: JSON.stringify({ actual, nueva }) });
      setActual(''); setNueva(''); setRepetir('');
      avisar('Contraseña cambiada ✓ Se cerraron las sesiones abiertas: volvé a entrar con la nueva.');
      setTimeout(() => window.location.reload(), 2500);
    } catch (err) { avisar(err.message, true); } finally { setOcupado(false); }
  }

  return (
    <form className="adm-bloque adm-campos adm-clave" onSubmit={enviar}>
      <h2 className="adm-ancho">Contraseña del admin <small>Al cambiarla se cierran las sesiones abiertas en otros dispositivos.</small></h2>
      <label className="adm-ancho">Contraseña actual<input type="password" autoComplete="current-password" value={actual} onChange={(e) => setActual(e.target.value)} required /></label>
      <label>Nueva <small>mínimo 8 caracteres</small><input type="password" autoComplete="new-password" minLength={8} value={nueva} onChange={(e) => setNueva(e.target.value)} required /></label>
      <label>Repetir la nueva<input type="password" autoComplete="new-password" minLength={8} value={repetir} onChange={(e) => setRepetir(e.target.value)} required /></label>
      <div className="adm-ancho"><button type="submit" className="adm-boton" disabled={ocupado}>{ocupado ? 'Cambiando…' : 'Cambiar contraseña'}</button></div>
    </form>
  );
}
