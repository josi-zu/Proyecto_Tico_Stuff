const mongoose = require('mongoose');
const esquema = new mongoose.Schema({
    usuario_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario', default: null },
    pedido_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Pedido', default: null },
    soporte_id: { type: mongoose.Schema.Types.ObjectId, ref: 'ContactoSoporte', default: null },
    tipo: { type: String, required: true }, canal: { type: String, default: 'sistema' },
    destinatario: { type: String, required: true }, asunto: { type: String, required: true },
    mensaje: { type: String, required: true }, estado: { type: String, default: 'generado' },
    fecha_envio: { type: Date, default: Date.now }
}, { collection: 'historial_notificaciones' });
module.exports = mongoose.model('HistorialNotificacion', esquema);
