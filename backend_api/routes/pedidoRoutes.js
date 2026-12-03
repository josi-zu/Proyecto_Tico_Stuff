const express = require('express');
const Pedido = require('../models/Pedido');
const { autenticar } = require('../middleware/autenticacion');
const { permitirRoles, exigirPermiso } = require('../middleware/permisos');
const { registrarAuditoria } = require('../services/auditoria');
const servicio = require('../services/pedidos');
const { error, objeto, texto, id, pagina, centavos, decimal } = require('../services/validacionComercio');
const router = express.Router();
router.use(autenticar, permitirRoles('Administrador', 'Cliente'));

function accesoLectura(req, res, next) {
    return exigirPermiso(req.usuario.rol_id.nombre_rol === 'Administrador' ? 'gestionar_pedidos' : 'consultar_pedidos')(req, res, next);
}
function filtroUsuario(req) { return req.usuario.rol_id.nombre_rol === 'Administrador' ? {} : { usuario_id: req.usuario._id }; }

router.get('/configuracion', permitirRoles('Cliente'), exigirPermiso('crear_pedidos'), (req, res, next) => {
    try { res.json({ costo_envio: decimal(centavos(process.env.COSTO_ENVIO || '2500')), reserva_minutos: Number(process.env.RESERVA_MINUTOS || 30) }); }
    catch (causa) { next(causa); }
});
router.get('/', accesoLectura, async (req, res, next) => {
    try {
        await servicio.vencerReservas();
        const filtro = filtroUsuario(req);
        if (req.query.estado) {
            if (!Object.hasOwn(servicio.transiciones, req.query.estado)) throw error('Estado de pedido inválido');
            filtro.estado = req.query.estado;
        }
        const numero = pagina(req);
        const datos = await Pedido.find(filtro).sort({ fecha_pedido: -1, _id: -1 }).skip((numero - 1) * 20).limit(20);
        res.json({ datos, pagina: numero, total: await Pedido.countDocuments(filtro), por_pagina: 20 });
    } catch (causa) { next(causa); }
});
router.get('/:id', accesoLectura, async (req, res, next) => {
    try {
        id(req.params.id); await servicio.vencerReservas();
        const pedido = await Pedido.findOne({ ...filtroUsuario(req), _id: req.params.id });
        if (!pedido) throw error('Pedido no encontrado', 404);
        res.json(pedido);
    } catch (causa) { next(causa); }
});
router.post('/', permitirRoles('Cliente'), exigirPermiso('crear_pedidos'), async (req, res, next) => {
    try {
        await servicio.vencerReservas();
        const resultado = await servicio.crearPedido(req.usuario, req.body);
        res.status(resultado.repetido ? 200 : 201).json({ mensaje: resultado.repetido ? 'Este pedido ya estaba registrado' : 'Pedido registrado. Revisa las instrucciones de pago antes de que venza la reserva', data: resultado.pedido });
    } catch (causa) { next(causa); }
});
router.patch('/:id/comprobante', permitirRoles('Cliente'), exigirPermiso('crear_pedidos'), async (req, res, next) => {
    try {
        id(req.params.id); objeto(req.body);
        const pedido = await servicio.adjuntarComprobante(req.usuario, req.params.id, req.body.comprobante);
        res.json({ mensaje: 'Referencia del comprobante registrada para revisión', data: pedido });
    } catch (causa) { next(causa); }
});
router.patch('/:id/estado', permitirRoles('Administrador'), exigirPermiso('gestionar_pedidos'), async (req, res, next) => {
    try {
        id(req.params.id); objeto(req.body);
        const estado = texto(req.body.estado, 'estado', 30);
        const esperado = texto(req.body.estado_esperado, 'estado actual', 30);
        const comentario = texto(req.body.comentario, 'comentario', 1000, false);
        const resultado = await servicio.cambiarEstado(req.params.id, estado, esperado, req.usuario._id, comentario);
        await registrarAuditoria(req, 'actualizar', 'pedidos', resultado.pedido._id, resultado.antes, resultado.pedido);
        res.json({ mensaje: 'Estado del pedido actualizado', data: resultado.pedido });
    } catch (causa) { next(causa); }
});
module.exports = router;
