const Notificacion = require('../models/HistorialNotificacion');

// Registro interno: "generado" no significa que se envió un correo.
function registrarNotificacion({ usuario_id = null, pedido_id = null, soporte_id = null, tipo, destinatario, asunto, mensaje }) {
    return Notificacion.create({ usuario_id, pedido_id, soporte_id, tipo, destinatario,
        asunto, mensaje, canal: 'sistema', estado: 'generado', fecha_envio: new Date() });
}
module.exports = { registrarNotificacion };
