-- Modelo de docs/backend/03-modelo-datos.md. Una migración aplicada no se edita: se agrega otra.

CREATE TABLE usuario (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre    varchar(150) NOT NULL,
  correo    varchar(254) NOT NULL UNIQUE,
  rol       varchar(10)  NOT NULL CHECK (rol IN ('EJECUTIVO', 'INGENIERO', 'GERENCIA')),
  activo    boolean      NOT NULL DEFAULT true,
  creado_en timestamptz  NOT NULL DEFAULT now()
);

CREATE TABLE sector (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre    varchar(50) NOT NULL UNIQUE,
  creado_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE tipo_oportunidad (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  codigo    varchar(30) NOT NULL UNIQUE,
  nombre    varchar(50) NOT NULL,
  creado_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE marca (
  id        bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  nombre    varchar(50) NOT NULL UNIQUE,
  creado_en timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE marca_tipo (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  marca            varchar(50) NOT NULL REFERENCES marca (nombre),
  tipo_oportunidad varchar(30) NOT NULL REFERENCES tipo_oportunidad (codigo),
  creado_en        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (marca, tipo_oportunidad)
);

CREATE TABLE cliente (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  numero_documento varchar(11)  NOT NULL UNIQUE CHECK (numero_documento ~ '^([0-9]{8}|[0-9]{11})$'),
  nombre           varchar(200) NOT NULL,
  sector           varchar(50)  REFERENCES sector (nombre),
  correo           varchar(254),
  telefono         varchar(30),
  origen           varchar(5)   NOT NULL CHECK (origen IN ('ERP', 'NUEVO')),
  creado_en        timestamptz  NOT NULL DEFAULT now()
);

CREATE SEQUENCE solicitud_numero_seq AS integer;

CREATE TABLE solicitud (
  id                  bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  numero              integer,
  numero_revision     integer     NOT NULL DEFAULT 1 CHECK (numero_revision >= 1),
  -- lpad solo recortaría los números de 5 cifras.
  codigo              varchar(30) GENERATED ALWAYS AS (
    'SOL-' || CASE WHEN numero < 10000 THEN lpad(numero::text, 4, '0') ELSE numero::text END
           || CASE WHEN numero_revision > 1 THEN '-R' || numero_revision::text ELSE '' END
  ) STORED,
  solicitud_origen_id bigint      REFERENCES solicitud (id),
  estado              varchar(12) NOT NULL CHECK (estado IN ('BORRADOR', 'OPORTUNIDAD', 'OBSERVADO', 'TRABAJANDO',
                        'ATENDIDO', 'ENVIADO', 'ADJUDICADO', 'PERDIDO', 'REVISION', 'DESCARTADO')),
  cliente_id          bigint      NOT NULL REFERENCES cliente (id),
  ejecutivo_id        bigint      NOT NULL REFERENCES usuario (id),
  ingeniero_id        bigint      REFERENCES usuario (id),
  proyecto            varchar(150),
  asunto              varchar(150),
  descripcion         varchar(4000),
  observaciones       varchar(2000),
  tipo_proyecto       varchar(30) CHECK (tipo_proyecto IN ('SUMINISTRO', 'SUMINISTRO_E_INSTALACION')),
  prioridad           varchar(5)  CHECK (prioridad IN ('ALTA', 'MEDIA', 'BAJA')),
  fecha_requerida     date,
  motivo_observacion  varchar(1000),
  creado_en           timestamptz NOT NULL DEFAULT now(),
  UNIQUE (numero, numero_revision),
  CONSTRAINT solicitud_numero_check CHECK ((estado = 'BORRADOR') = (numero IS NULL)),
  CONSTRAINT solicitud_completa_check CHECK (estado IN ('BORRADOR', 'DESCARTADO')
    OR num_nulls(ingeniero_id, proyecto, asunto, descripcion, tipo_proyecto, prioridad, fecha_requerida) = 0),
  CONSTRAINT solicitud_observada_check CHECK (estado <> 'OBSERVADO' OR motivo_observacion IS NOT NULL)
);
CREATE INDEX ON solicitud (ejecutivo_id);
CREATE INDEX ON solicitud (ingeniero_id);
CREATE INDEX ON solicitud (cliente_id);

CREATE TABLE solicitud_tipo (
  id               bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  solicitud_id     bigint      NOT NULL REFERENCES solicitud (id) ON DELETE CASCADE,
  tipo_oportunidad varchar(30) NOT NULL REFERENCES tipo_oportunidad (codigo),
  creado_en        timestamptz NOT NULL DEFAULT now(),
  UNIQUE (solicitud_id, tipo_oportunidad)
);

CREATE TABLE solicitud_marca (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  solicitud_id bigint      NOT NULL REFERENCES solicitud (id) ON DELETE CASCADE,
  marca        varchar(50) NOT NULL REFERENCES marca (nombre),
  creado_en    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (solicitud_id, marca)
);

CREATE TABLE seleccion (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  solicitud_id bigint        NOT NULL UNIQUE REFERENCES solicitud (id),
  asunto       varchar(150)  NOT NULL,
  descripcion  varchar(4000) NOT NULL,
  creado_en    timestamptz   NOT NULL DEFAULT now()
);

CREATE TABLE cotizacion (
  id             bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  solicitud_id   bigint      NOT NULL UNIQUE REFERENCES solicitud (id),
  codigo         varchar(30) NOT NULL UNIQUE,
  correo_destino varchar(254),
  asunto         varchar(150),
  descripcion    varchar(4000),
  -- El máximo es el mayor entero exacto en JavaScript.
  monto_centimos bigint      CHECK (monto_centimos BETWEEN 1 AND 9007199254740991),
  moneda         varchar(3)  CHECK (moneda IN ('PEN', 'USD')),
  fecha_envio    timestamptz,
  creado_en      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT cotizacion_enviada_check CHECK (fecha_envio IS NULL
    OR num_nulls(correo_destino, asunto, descripcion, monto_centimos, moneda) = 0)
);

CREATE TABLE documento (
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  solicitud_id bigint       NOT NULL REFERENCES solicitud (id) ON DELETE CASCADE,
  nombre       varchar(255) NOT NULL,
  ruta         varchar(100) NOT NULL UNIQUE,
  origen       varchar(10)  NOT NULL CHECK (origen IN ('COMERCIAL', 'INGENIERIA', 'COTIZACION')),
  creado_en    timestamptz  NOT NULL DEFAULT now()
);
CREATE INDEX ON documento (solicitud_id);

CREATE TABLE historial_estado (
  id              bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  solicitud_id    bigint      NOT NULL REFERENCES solicitud (id),
  estado          varchar(12) NOT NULL CHECK (estado IN ('OPORTUNIDAD', 'OBSERVADO', 'TRABAJANDO',
                    'ATENDIDO', 'ENVIADO', 'ADJUDICADO', 'PERDIDO', 'REVISION', 'DESCARTADO')),
  estado_anterior varchar(12) CHECK (estado_anterior IN ('BORRADOR', 'OPORTUNIDAD', 'OBSERVADO', 'TRABAJANDO',
                    'ATENDIDO', 'ENVIADO', 'ADJUDICADO', 'PERDIDO', 'REVISION', 'DESCARTADO')),
  usuario_id      bigint      NOT NULL REFERENCES usuario (id),
  fecha_hora      timestamptz NOT NULL DEFAULT now(),
  motivo          varchar(1000),
  comentario      varchar(1000),
  -- Sin el IS NOT NULL, un motivo vacío daría NULL y el CHECK lo aceptaría.
  CONSTRAINT historial_perdida_check CHECK (estado <> 'PERDIDO'
    OR (motivo IS NOT NULL AND motivo IN ('PRECIO', 'PLAZO', 'COMPETENCIA', 'SIN_RESPUESTA', 'OTRO')))
);
CREATE INDEX ON historial_estado (solicitud_id);
