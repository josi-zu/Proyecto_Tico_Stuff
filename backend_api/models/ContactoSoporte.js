const mongoose = require('mongoose');
const esquema = new mongoose.Schema({
    usuario_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario', default: null },
    nombre_contacto: { type: String, trim: true, maxlength: 100 },
    tipo_solicitud: { type: String, enum: ['pedido', 'pago', 'producto', 'envio', 'entrega', 'otro'], required: true },
    asunto: { type: String, required: true, trim: true, maxlength: 150 },
    mensaje: { type: String, required: true, trim: true, maxlength: 3000 },
    correo_contacto: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    estado: { type: String, enum: ['pendiente', 'en_proceso', 'resuelta'], default: 'pendiente' },
    seguimiento: [{
        _id: false, fecha: { type: Date, default: Date.now },
        usuario_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario' },
        comentario: { type: String, required: true, maxlength: 1000 }, estado: String
    }],
    fecha_solicitud: { type: Date, default: Date.now },
    fecha_actualizacion: { type: Date, default: Date.now }
}, { collection: 'contactos_soporte' });
module.exports = mongoose.model('ContactoSoporte', esquema);
