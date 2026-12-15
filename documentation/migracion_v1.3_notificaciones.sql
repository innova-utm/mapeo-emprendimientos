-- Migración aditiva v1.3: Historial de notificaciones por usuario y contadores de no leídas
-- Idempotente y segura para ejecutar manualmente en PostgreSQL / Neon (synchronize: false).

CREATE TABLE IF NOT EXISTS notificaciones (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    usuario_id UUID NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
    tipo VARCHAR(50) NOT NULL CHECK (
        tipo IN (
            'pedido_nuevo',
            'pedido_estado',
            'pedido_confirmado',
            'emprendimiento_moderado',
            'nueva_resena',
            'reporte_actualizado',
            'nuevo_producto'
        )
    ),
    titulo VARCHAR(255) NOT NULL,
    cuerpo TEXT NOT NULL,
    data JSONB,
    leida BOOLEAN NOT NULL DEFAULT FALSE,
    fecha_creacion TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notificaciones_usuario_leida_fecha
    ON notificaciones (usuario_id, leida, fecha_creacion DESC);
