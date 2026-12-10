-- Migración aditiva v1.1-B: Moderación de reseñas (Cumplimiento UGC Google Play)
-- Idempotente y segura para ejecutar sobre una base de datos existente.

ALTER TABLE resenas
    ADD COLUMN IF NOT EXISTS estado estado_registro NOT NULL DEFAULT 'activo',
    ADD COLUMN IF NOT EXISTS motivo_moderacion TEXT;

CREATE INDEX IF NOT EXISTS idx_resenas_estado ON resenas (estado);
