-- Contenido de docs/SPEC.md §6. El orden de los id es el que devuelve la API.

INSERT INTO sector (nombre) VALUES
  ('Administrador'), ('Alimentos'), ('Arquitectura'), ('Automotriz'), ('Banco'), ('Cliente Final'), ('Constructora'),
  ('Educación'), ('Horeca'), ('Industria'), ('Ingeniería'), ('Inmobiliaria'), ('Instalador'), ('Mina'), ('Retail'),
  ('Salud'), ('Transporte');

INSERT INTO tipo_oportunidad (codigo, nombre) VALUES
  ('VRF_VRV', 'VRF / VRV'),
  ('VENTILACION_MECANICA', 'Ventilación Mecánica'),
  ('REFRIGERACION', 'Refrigeración'),
  ('HVAC_R', 'HVAC-R');

INSERT INTO marca (nombre) VALUES ('LG'), ('Midea'), ('Daikin'), ('S&P'), ('Elgin'), ('Copeland');

INSERT INTO marca_tipo (marca, tipo_oportunidad) VALUES
  ('LG', 'VRF_VRV'), ('LG', 'HVAC_R'),
  ('Midea', 'VRF_VRV'), ('Midea', 'HVAC_R'),
  ('Daikin', 'VRF_VRV'), ('Daikin', 'HVAC_R'),
  ('S&P', 'VENTILACION_MECANICA'), ('S&P', 'HVAC_R'),
  ('Elgin', 'REFRIGERACION'), ('Elgin', 'HVAC_R'),
  ('Copeland', 'REFRIGERACION'), ('Copeland', 'HVAC_R');
