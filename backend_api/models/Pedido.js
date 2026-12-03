const mongoose = require('mongoose');
const detalle = new mongoose.Schema({
    producto_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Producto', required: true },
    inventario_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Inventario', required: true },
    nombre: { type: String, required: true }, talla: String, color: String,
    cantidad: { type: Number, required: true, min: 1, max: 99, validate: Number.isInteger },
    precio_unitario: { type: mongoose.Schema.Types.Decimal128, required: true }
}, { _id: false });
const seguimiento = new mongoose.Schema({
    fecha: { type: Date, default: Date.now },
    usuario_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario', default: null },
    estado: String, comentario: { type: String, maxlength: 1000 }
}, { _id: false });
const esquema = new mongoose.Schema({
    usuario_id: { type: mongoose.Schema.Types.ObjectId, ref: 'Usuario', required: true },
    numero_pedido: { type: String, required: true },
    clave_compra: String,
    productos: { type: [detalle], required: true },
    direccion_envio_id: { type: mongoose.Schema.Types.ObjectId, ref: 'DireccionEnvio', required: true },
    metodo_pago_id: { type: mongoose.Schema.Types.ObjectId, ref: 'MetodoPago', required: true },
    // Copias del momento de compra: cambiar una dirección o método no altera el pedido.
    direccion_envio: mongoose.Schema.Types.Mixed,
    metodo_pago: mongoose.Schema.Types.Mixed,
    subtotal: { type: mongoose.Schema.Types.Decimal128, required: true },
    costo_envio: { type: mongoose.Schema.Types.Decimal128, required: true },
    total: { type: mongoose.Schema.Types.Decimal128, required: true },
    comprobante: { type: String, trim: true, maxlength: 300, default: '' },
    estado: { type: String, enum: ['pendiente', 'confirmado', 'enviado', 'entregado', 'cancelado', 'expirado'], default: 'pendiente' },
    reserva_estado: { type: String, enum: ['reservado', 'vendido', 'liberado', 'sin_control'], default: 'sin_control' },
    reserva_hasta: Date,
    seguimiento: [seguimiento],
    fecha_pedido: { type: Date, default: Date.now },
    fecha_actualizacion: { type: Date, default: Date.now }
}, { collection: 'pedidos' });
module.exports = mongoose.model('Pedido', esquema);
