const mongoose = require('mongoose');
const esquema = new mongoose.Schema({
    nombre: { type: String, required: true, trim: true, maxlength: 100 },
    tipo: { type: String, required: true, trim: true, maxlength: 50 },
    descripcion: { type: String, trim: true, maxlength: 500 },
    instrucciones: { type: String, required: true, trim: true, maxlength: 2000 },
    requiere_comprobante: { type: Boolean, required: true, default: false },
    estado: { type: String, enum: ['activo', 'inactivo'], default: 'activo' },
    fecha_creacion: { type: Date, default: Date.now },
    fecha_actualizacion: { type: Date, default: Date.now }
}, { collection: 'metodos_pago' });
module.exports = mongoose.model('MetodoPago', esquema);
