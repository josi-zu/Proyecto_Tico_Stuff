const { randomUUID } = require('node:crypto');
const Pedido = require('../models/Pedido');
const Inventario = require('../models/Inventario');
const Producto = require('../models/Producto');
const Direccion = require('../models/DireccionEnvio');
const Metodo = require('../models/MetodoPago');
const Notificacion = require('../models/HistorialNotificacion');
const Usuario = require('../models/Usuario');
const { registrarNotificacion } = require('./notificaciones');
const { error, objeto, texto, id, centavos, decimal } = require('./validacionComercio');

// El proyecto ejecuta una sola instancia de Node. Serializar las operaciones evita
// que confirmar, cancelar y vencer un pedido a la vez dupliquen movimientos.
let cola = Promise.resolve();
function exclusivo(tarea) {
    const resultado = cola.then(tarea);
    cola = resultado.catch(() => {});
    return resultado;
}
const transiciones = {
    pendiente: ['confirmado', 'cancelado'], confirmado: ['enviado', 'cancelado'],
    enviado: ['entregado'], entregado: [], cancelado: [], expirado: []
};

async function moverStock(linea, disponible, reservada) {
    const filtro = { _id: linea.inventario_id };
    if (disponible < 0) filtro.cantidad_disponible = { $gte: -disponible };
    if (reservada < 0) filtro.cantidad_reservada = { $gte: -reservada };
    const cambio = await Inventario.updateOne(filtro, { $inc: { cantidad_disponible: disponible, cantidad_reservada: reservada, __v: 1 }, $set: { fecha_actualizacion: new Date() } });
    if (cambio.modifiedCount !== 1) throw error('El inventario cambió o no alcanza. Actualiza tu compra', 409);
}

async function deshacer(movimientos) {
    for (const movimiento of [...movimientos].reverse()) {
        await moverStock(movimiento.linea, -movimiento.disponible, -movimiento.reservada);
    }
}

async function compensar(movimientos, causa, notificacion) {
    try { await deshacer(movimientos); }
    catch (fallo) {
        console.error('Revisar inventario tras fallo de compensación:', fallo.message);
        const aviso = error('No se pudo completar la operación. Un administrador debe revisar el inventario antes de repetirla', 503);
        aviso.operacion_aplicada = true;
        throw aviso;
    }
    if (notificacion) {
        try { await Notificacion.deleteOne({ _id: notificacion._id }); }
        catch (fallo) { throw error('Se revirtió el inventario, pero debe revisarse el aviso de la operación fallida antes de repetirla', 503); }
    }
    throw causa;
}

function datosCompra(cuerpo) {
    const datos = objeto(cuerpo);
    id(datos.direccion_envio_id); id(datos.metodo_pago_id);
    const clave = texto(datos.clave_compra, 'clave de compra', 80);
    if (!/^[a-zA-Z0-9_-]{16,80}$/.test(clave)) throw error('Clave de compra inválida');
    if (!Array.isArray(datos.productos) || !datos.productos.length || datos.productos.length > 20) throw error('Selecciona entre 1 y 20 variantes');
    const vistos = new Set();
    const lineas = datos.productos.map(item => {
        objeto(item); id(item.inventario_id);
        if (!Number.isInteger(item.cantidad) || item.cantidad < 1 || item.cantidad > 99) throw error('Cantidad inválida');
        if (vistos.has(item.inventario_id)) throw error('No repitas la misma variante');
        vistos.add(item.inventario_id);
        return { inventario_id: item.inventario_id, cantidad: item.cantidad };
    });
    return { direccion: datos.direccion_envio_id, metodo: datos.metodo_pago_id, clave, lineas,
        comprobante: texto(datos.comprobante, 'comprobante', 300, false) };
}

async function crearPedido(usuario, cuerpo) {
    const entrada = datosCompra(cuerpo);
    return exclusivo(async () => {
        const existente = await Pedido.findOne({ usuario_id: usuario._id, clave_compra: entrada.clave });
        if (existente) {
            const mismasLineas = existente.productos.length === entrada.lineas.length && entrada.lineas.every(item =>
                existente.productos.some(linea => String(linea.inventario_id) === item.inventario_id && linea.cantidad === item.cantidad));
            if (!mismasLineas || String(existente.direccion_envio_id) !== entrada.direccion || String(existente.metodo_pago_id) !== entrada.metodo) {
                throw error('Esta clave corresponde a otra compra. Revisa tus pedidos antes de intentar de nuevo', 409);
            }
            return { pedido: existente, repetido: true };
        }
        const direccion = await Direccion.findOne({ _id: entrada.direccion, usuario_id: usuario._id, estado: 'activo' }).lean();
        if (!direccion) throw error('Selecciona una dirección activa de tu cuenta');
        const metodo = await Metodo.findOne({ _id: entrada.metodo, estado: 'activo' }).lean();
        if (!metodo) throw error('El método de pago ya no está disponible');
        const productos = [];
        let subtotal = 0;
        for (const item of entrada.lineas) {
            const variante = await Inventario.findById(item.inventario_id).lean();
            if (!variante || variante.cantidad_disponible < item.cantidad) throw error('Una variante no tiene suficiente inventario', 409);
            const producto = await Producto.findOne({ _id: variante.producto_id, estado_publicacion: 'visible' }).lean();
            if (!producto) throw error('Un producto ya no está disponible', 409);
            const precio = centavos(producto.precio.toString());
            subtotal += precio * item.cantidad;
            productos.push({ producto_id: producto._id, inventario_id: variante._id, nombre: producto.nombre,
                talla: variante.talla, color: variante.color, cantidad: item.cantidad, precio_unitario: decimal(precio) });
        }
        const costo = centavos(process.env.COSTO_ENVIO || '2500');
        const minutos = Number(process.env.RESERVA_MINUTOS || 30);
        if (!Number.isFinite(minutos) || minutos < 1 || minutos > 1440) throw error('La duración de reserva no está configurada correctamente', 503);
        const pedido = new Pedido({
            usuario_id: usuario._id, numero_pedido: 'PED-' + new Date().getFullYear() + '-' + randomUUID(),
            clave_compra: entrada.clave, productos, direccion_envio_id: direccion._id, metodo_pago_id: metodo._id,
            direccion_envio: direccion,
            metodo_pago: { nombre: metodo.nombre, instrucciones: metodo.instrucciones, tipo: metodo.tipo, requiere_comprobante: metodo.requiere_comprobante },
            subtotal: decimal(subtotal), costo_envio: decimal(costo), total: decimal(subtotal + costo),
            comprobante: entrada.comprobante, estado: 'pendiente', reserva_estado: 'reservado',
            reserva_hasta: new Date(Date.now() + minutos * 60000),
            seguimiento: [{ usuario_id: usuario._id, estado: 'pendiente', comentario: 'Pedido creado; inventario reservado provisionalmente' }]
        });
        await pedido.validate();
        const movimientos = [];
        let notificacion;
        try {
            for (const linea of productos) {
                await moverStock(linea, -linea.cantidad, linea.cantidad);
                movimientos.push({ linea, disponible: -linea.cantidad, reservada: linea.cantidad });
            }
            notificacion = await registrarNotificacion({ usuario_id: usuario._id, pedido_id: pedido._id, tipo: 'confirmacion_pedido',
                destinatario: usuario.correo, asunto: 'Pedido recibido ' + pedido.numero_pedido,
                mensaje: 'Tu pedido está pendiente. La reserva vence el ' + pedido.reserva_hasta.toLocaleString('es-CR', { timeZone: 'America/Costa_Rica' }) });
            await pedido.save();
            return { pedido, repetido: false };
        } catch (causa) {
            return compensar(movimientos, causa, notificacion);
        }
    });
}

async function cambiarEstadoInterno(pedido, estado, usuarioId, comentario) {
    const antes = pedido.toObject({ transform: false });
    const movimientos = [];
    let notificacion;
    const reserva = pedido.reserva_estado;
    try {
        for (const linea of pedido.productos) {
            let disponible = 0; let reservada = 0;
            if (reserva === 'reservado' && estado === 'confirmado') reservada = -linea.cantidad;
            if (reserva === 'reservado' && ['cancelado', 'expirado'].includes(estado)) { disponible = linea.cantidad; reservada = -linea.cantidad; }
            if (reserva === 'vendido' && estado === 'cancelado') disponible = linea.cantidad;
            if (disponible || reservada) {
                await moverStock(linea, disponible, reservada);
                movimientos.push({ linea, disponible, reservada });
            }
        }
        const usuario = await Usuario.findById(pedido.usuario_id).select('correo');
        notificacion = await registrarNotificacion({ usuario_id: pedido.usuario_id, pedido_id: pedido._id, tipo: 'actualizacion_pedido',
            destinatario: usuario?.correo || 'Cuenta no disponible', asunto: 'Pedido ' + pedido.numero_pedido + ': ' + estado,
            mensaje: comentario || ('Tu pedido cambió a ' + estado) });
        const nuevaReserva = reserva === 'sin_control' || !reserva ? 'sin_control' :
            (['cancelado', 'expirado'].includes(estado) ? 'liberado' : estado === 'confirmado' ? 'vendido' : reserva);
        const actualizado = await Pedido.findOneAndUpdate({ _id: pedido._id, estado: pedido.estado,
            __v: pedido.__v === undefined ? { $exists: false } : pedido.__v }, {
            $set: { estado, reserva_estado: nuevaReserva, fecha_actualizacion: new Date() }, $inc: { __v: 1 },
            $push: { seguimiento: { fecha: new Date(), usuario_id: usuarioId, estado, comentario } }
        }, { returnDocument: 'after', runValidators: true });
        if (!actualizado) throw error('El pedido cambió. Actualiza la página antes de continuar', 409);
        return { antes, pedido: actualizado };
    } catch (causa) {
        return compensar(movimientos, causa, notificacion);
    }
}

function cambiarEstado(pedidoId, estado, estadoEsperado, usuarioId, comentario) {
    return exclusivo(async () => {
        const pedido = await Pedido.findById(pedidoId);
        if (!pedido) throw error('Pedido no encontrado', 404);
        if (pedido.estado !== estadoEsperado) throw error('El pedido cambió. Actualiza la página', 409);
        if (!transiciones[pedido.estado]?.includes(estado)) throw error('Cambio de estado no permitido', 409);
        if (pedido.estado === 'pendiente' && pedido.reserva_estado === 'reservado' && pedido.reserva_hasta <= new Date()) {
            await cambiarEstadoInterno(pedido, 'expirado', null, 'Reserva vencida; inventario liberado');
            throw error('La reserva ya venció', 409);
        }
        if (estado === 'confirmado' && pedido.metodo_pago?.requiere_comprobante && !pedido.comprobante?.trim()) {
            throw error('Falta la referencia del comprobante de pago');
        }
        return cambiarEstadoInterno(pedido, estado, usuarioId, comentario || ('Estado actualizado a ' + estado));
    });
}

function adjuntarComprobante(usuario, pedidoId, comprobante) {
    return exclusivo(async () => {
        const pedido = await Pedido.findOne({ _id: pedidoId, usuario_id: usuario._id });
        if (!pedido) throw error('Pedido no encontrado', 404);
        if (pedido.estado !== 'pendiente' || (pedido.reserva_hasta && pedido.reserva_hasta <= new Date())) throw error('El pedido ya no admite comprobantes', 409);
        const referencia = texto(comprobante, 'referencia del comprobante', 300);
        const notificacion = await registrarNotificacion({ usuario_id: usuario._id, pedido_id: pedido._id,
            tipo: 'comprobante_recibido', destinatario: usuario.correo, asunto: 'Comprobante recibido', mensaje: 'Se registró la referencia para revisión administrativa' });
        try {
            pedido.comprobante = referencia; pedido.fecha_actualizacion = new Date();
            pedido.seguimiento.push({ usuario_id: usuario._id, estado: pedido.estado, comentario: 'Referencia del comprobante registrada' });
            await pedido.save();
            return pedido;
        } catch (causa) { await Notificacion.deleteOne({ _id: notificacion._id }); throw causa; }
    });
}

function vencerReservas() {
    return exclusivo(async () => {
        const pedidos = await Pedido.find({ estado: 'pendiente', reserva_estado: 'reservado', reserva_hasta: { $lte: new Date() } }).limit(100);
        for (const pedido of pedidos) await cambiarEstadoInterno(pedido, 'expirado', null, 'Reserva vencida; inventario liberado');
        return pedidos.length;
    });
}
function iniciarVencimientos() {
    const ejecutar = () => vencerReservas().catch(causa => console.error('Revisar vencimiento de reservas:', causa.message));
    ejecutar();
    const temporizador = setInterval(ejecutar, 60000);
    temporizador.unref();
    return temporizador;
}
module.exports = { crearPedido, cambiarEstado, adjuntarComprobante, vencerReservas, iniciarVencimientos, transiciones };
