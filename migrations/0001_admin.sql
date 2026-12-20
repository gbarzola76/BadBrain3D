-- Datos privados del admin (no van al repositorio): pedidos, costos del taller y contraseña.
CREATE TABLE IF NOT EXISTS ajustes (
  clave TEXT PRIMARY KEY,
  valor TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS pedidos (
  id         TEXT PRIMARY KEY,
  numero     INTEGER NOT NULL,
  fecha      TEXT NOT NULL,              -- AAAA-MM-DD
  entrega    TEXT,                       -- fecha de entrega prometida (opcional)
  cliente    TEXT NOT NULL,
  contacto   TEXT NOT NULL DEFAULT '',
  canal      TEXT NOT NULL DEFAULT '',
  items      TEXT NOT NULL DEFAULT '[]', -- JSON: [{ productoId, nombre, cantidad, precio }]
  envio      REAL NOT NULL DEFAULT 0,
  descuento  REAL NOT NULL DEFAULT 0,
  total      REAL NOT NULL DEFAULT 0,
  cobrado    REAL NOT NULL DEFAULT 0,
  estado     TEXT NOT NULL DEFAULT 'pendiente',
  notas      TEXT NOT NULL DEFAULT '',
  creado     INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS pedidos_numero ON pedidos (numero);
