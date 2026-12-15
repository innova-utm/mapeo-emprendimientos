export enum EstadoUsuario {
  ACTIVO = 'activo',
  INACTIVO = 'inactivo',
  SUSPENDIDO = 'suspendido',
}

export enum CanalVerificacion {
  WHATSAPP = 'whatsapp',
  CORREO = 'correo',
}

export enum PropositoVerificacion {
  REGISTRO = 'registro',
  LOGIN = 'login',
  CAMBIO_TELEFONO = 'cambio_telefono',
  RECUPERACION = 'recuperacion',
}

export enum EstadoRegistro {
  ACTIVO = 'activo',
  INACTIVO = 'inactivo',
}

export enum EstadoEmprendimiento {
  ACTIVO = 'activo',
  INACTIVO = 'inactivo',
  SUSPENDIDO = 'suspendido',
}

export enum EstadoPedido {
  NUEVO = 'nuevo',
  CONFIRMADO = 'confirmado',
  PREPARANDO = 'preparando',
  ENTREGADO = 'entregado',
  CANCELADO = 'cancelado',
}

export enum MotivoReporte {
  POSIBLE_ESTAFA = 'posible_estafa',
  PRODUCTO_ENGANOSO = 'producto_enganoso',
  INCUMPLIMIENTO_PEDIDO = 'incumplimiento_pedido',
  UBICACION_FALSA = 'ubicacion_falsa',
  CONTENIDO_INAPROPIADO = 'contenido_inapropiado',
  OTRO = 'otro',
}

export enum EstadoReporte {
  PENDIENTE = 'pendiente',
  EN_REVISION = 'en_revision',
  RESUELTO = 'resuelto',
  DESCARTADO = 'descartado',
}

export enum AccionModeracion {
  ADVERTENCIA = 'advertencia',
  SUSPENSION = 'suspension',
  REACTIVACION = 'reactivacion',
}

export enum PlataformaPush {
  ANDROID = 'android',
  IOS = 'ios',
  WEB = 'web',
}

export enum TipoNotificacion {
  PEDIDO_NUEVO = 'pedido_nuevo',
  PEDIDO_ESTADO = 'pedido_estado',
  PEDIDO_CONFIRMADO = 'pedido_confirmado',
  EMPRENDIMIENTO_MODERADO = 'emprendimiento_moderado',
  NUEVA_RESENA = 'nueva_resena',
  REPORTE_ACTUALIZADO = 'reporte_actualizado',
  NUEVO_PRODUCTO = 'nuevo_producto',
  NUEVO_FAVORITO = 'nuevo_favorito',
}

export enum SeccionNotificacion {
  PEDIDOS_RECIBIDOS = 'pedidosRecibidos',
  MIS_PEDIDOS = 'misPedidos',
  FAVORITOS = 'favoritos',
  MIS_REPORTES = 'misReportes',
  MI_TIENDA = 'miTienda',
}
