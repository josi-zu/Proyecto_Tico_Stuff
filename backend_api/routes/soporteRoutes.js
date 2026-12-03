const express = require('express');
const Soporte = require('../models/ContactoSoporte');
const Notificacion = require('../models/HistorialNotificacion');
const { autenticar } = require('../middleware/autenticacion');
const { permitirRoles, exigirPermiso } = require('../middleware/permisos');
const { registrarAuditoria } = require('../services/auditoria');
const { registrarNotificacion } = require('../services/notificaciones');
const { error, objeto, texto, id, pagina } = require('../services/validacionComercio');
const router = express.Router();
const administrador = [autenticar, permitirRoles('Administrador'), exigirPermiso('gestionar_soporte')];
const solicitudes = new Map();

function limitePublico(req, res, next) {
    for (const [ip, valor] of solicitudes) if (valor.vence <= Date.now()) solicitudes.delete(ip);
    const control = solicitudes.get(req.ip) || { cantidad: 0, vence: Date.now() + 15 * 60000 };
    if (control.cantidad >= 10 || solicitudes.size >= 10000) return res.status(429).json({ mensaje: 'Has enviado varias solicitudes. Intenta de nuevo en 15 minutos' });
    control.cantidad++; solicitudes.set(req.ip, control); next();
}
function identidadOpcional(req, res, next) {
    if (/(^|;\s*)tico_sesion=/.test(req.headers.cookie || '')) return autenticar(req, res, next);
    next();
}
router.post('/', limitePublico, identidadOpcional, async (req, res, next) => {
    try {
        const cuerpo = objeto(req.body);
        const correo = texto(cuerpo.correo_contacto, 'correo', 254).toLowerCase();
        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(correo)) throw error('Correo de contacto inválido');
        const ticket = new Soporte({ usuario_id: req.usuario?._id || null,
            nombre_contacto: texto(cuerpo.nombre_contacto, 'nombre', 100),
            tipo_solicitud: texto(cuerpo.tipo_solicitud, 'tipo de solicitud', 30),
            asunto: texto(cuerpo.asunto, 'asunto', 150), mensaje: texto(cuerpo.mensaje, 'mensaje', 3000),
            correo_contacto: correo, estado: 'pendiente', seguimiento: [] });
        await ticket.validate();
        const notificacion = await registrarNotificacion({ usuario_id: ticket.usuario_id, soporte_id: ticket._id, tipo: 'confirmacion_solicitud',
            destinatario: correo, asunto: 'Solicitud de soporte recibida', mensaje: 'Solicitud ' + ticket._id + ' registrada en estado Pendiente' });
        try { await ticket.save(); }
        catch (causa) { await Notificacion.deleteOne({ _id: notificacion._id }); throw causa; }
        res.status(201).json({ mensaje: 'Tu solicitud quedó registrada en estado Pendiente', data: { _id: ticket._id, estado: ticket.estado } });
    } catch (causa) { next(causa); }
});
router.get('/mios', autenticar, permitirRoles('Cliente'), async (req, res, next) => {
    try {
        const numero = pagina(req); const filtro = { usuario_id: req.usuario._id };
        res.json({ datos: await Soporte.find(filtro).sort({ fecha_solicitud: -1 }).skip((numero - 1) * 20).limit(20),
            pagina: numero, total: await Soporte.countDocuments(filtro), por_pagina: 20 });
    } catch (causa) { next(causa); }
});
router.get('/', ...administrador, async (req, res, next) => {
    try {
        const numero = pagina(req); const filtro = {};
        if (req.query.estado) {
            if (!['pendiente', 'en_proceso', 'resuelta'].includes(req.query.estado)) throw error('Estado de soporte inválido');
            filtro.estado = req.query.estado;
        }
        res.json({ datos: await Soporte.find(filtro).sort({ fecha_solicitud: -1, _id: -1 }).skip((numero - 1) * 20).limit(20),
            pagina: numero, total: await Soporte.countDocuments(filtro), por_pagina: 20 });
    } catch (causa) { next(causa); }
});
router.patch('/:id/seguimiento', ...administrador, async (req, res, next) => {
    try {
        id(req.params.id); objeto(req.body);
        const comentario = texto(req.body.comentario, 'comentario', 1000);
        const estado = texto(req.body.estado, 'estado', 30);
        if (!['pendiente', 'en_proceso', 'resuelta'].includes(estado)) throw error('Estado de soporte inválido');
        const anterior = await Soporte.findById(req.params.id).lean();
        if (!anterior) throw error('Solicitud no encontrada', 404);
        const transiciones = { pendiente: ['pendiente', 'en_proceso', 'resuelta'], en_proceso: ['en_proceso', 'resuelta'], resuelta: ['resuelta'] };
        if (!transiciones[anterior.estado]?.includes(estado)) throw error('No se puede regresar una solicitud a un estado anterior', 409);
        const notificacion = await registrarNotificacion({ usuario_id: anterior.usuario_id, soporte_id: anterior._id, tipo: 'actualizacion_soporte',
            destinatario: anterior.correo_contacto, asunto: 'Seguimiento de solicitud: ' + estado, mensaje: comentario });
        let actualizado;
        try {
            actualizado = await Soporte.findOneAndUpdate({ _id: anterior._id, __v: anterior.__v === undefined ? { $exists: false } : anterior.__v }, {
                $set: { estado, fecha_actualizacion: new Date() }, $inc: { __v: 1 },
                $push: { seguimiento: { fecha: new Date(), usuario_id: req.usuario._id, comentario, estado } }
            }, { returnDocument: 'after', runValidators: true });
            if (!actualizado) throw error('La solicitud cambió. Actualiza la página', 409);
        } catch (causa) { await Notificacion.deleteOne({ _id: notificacion._id }); throw causa; }
        await registrarAuditoria(req, 'actualizar', 'contactos_soporte', actualizado._id, anterior, actualizado);
        res.json({ mensaje: 'Seguimiento registrado sin borrar el historial', data: actualizado });
    } catch (causa) { next(causa); }
});
// No se expone DELETE: las solicitudes resueltas conservan su historial.
module.exports = router;
