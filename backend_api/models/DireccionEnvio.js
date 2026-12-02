const mongoose = require('mongoose');

const DireccionEnvioSchema = new mongoose.Schema({
    usuario_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario', required: true },
    nombre_receptor: { type: String, required: true, trim: true, maxlength: 100 },
    telefono: { type: String, required: true, maxlength: 25 },
    provincia: { type: String, required: true, trim: true, maxlength: 100 },
    canton: { type: String, required: true, trim: true, maxlength: 100 },
    distrito: { type: String, required: true, trim: true, maxlength: 100 },
    direccion_exacta: { type: String, required: true, trim: true, maxlength: 500 },
    referencia: { type: String, trim: true, maxlength: 300 },
    predeterminada: { type: Boolean, default: false },
    fecha_registro: { type: Date, default: Date.now },
    estado: { type: String, enum: ['activo', 'inactivo'], default: 'activo' }
}, { collection: 'direcciones_envio' });

module.exports = mongoose.model(
    'DireccionEnvio',
    DireccionEnvioSchema
);