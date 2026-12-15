-- Migración aditiva v1.4: Agregar tipo 'nuevo_favorito' al CHECK constraint de notificaciones.tipo
-- Idempotente y segura para ejecutar manualmente en PostgreSQL / Neon (synchronize: false).


ALTER TABLE notificaciones DROP CONSTRAINT IF EXISTS notificaciones_tipo_check;

ALTER TABLE notificaciones
ADD CONSTRAINT notificaciones_tipo_check CHECK (
    tipo IN (
        'pedido_nuevo',
        'pedido_estado',
        'pedido_confirmado',
        'emprendimiento_moderado',
        'nueva_resena',
        'reporte_actualizado',
        'nuevo_producto',
        'nuevo_favorito'
    )
);

