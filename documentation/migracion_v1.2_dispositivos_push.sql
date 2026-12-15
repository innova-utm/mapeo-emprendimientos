-- Migración aditiva v1.2: Notificaciones push multi-dispositivo (FCM)
-- Idempotente y segura para ejecutar manualmente en PostgreSQL / Neon (synchronize: false).

CREATE TABLE IF NOT EXISTS dispositivos_push (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    token TEXT NOT NULL UNIQUE,
    plataforma VARCHAR(16) NOT NULL CHECK (plataforma IN ('android', 'ios', 'web')),
    activo BOOLEAN NOT NULL DEFAULT TRUE,
    fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    fecha_actualizacion TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_dispositivos_push_usuario
    ON dispositivos_push (usuario_id);

CREATE INDEX IF NOT EXISTS idx_dispositivos_push_usuario_activo
    ON dispositivos_push (usuario_id)
    WHERE activo = TRUE;

-- Garantiza que la función de auditoría exista si el script se ejecuta de forma aislada.
CREATE OR REPLACE FUNCTION fn_actualizar_fecha_modificacion()
RETURNS TRIGGER AS $$
BEGIN
    NEW.fecha_actualizacion = NOW();
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trg_dispositivos_push_actualizacion ON dispositivos_push;
CREATE TRIGGER trg_dispositivos_push_actualizacion
    BEFORE UPDATE ON dispositivos_push
    FOR EACH ROW EXECUTE FUNCTION fn_actualizar_fecha_modificacion();
