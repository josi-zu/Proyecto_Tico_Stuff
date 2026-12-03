const express = require('express');
const Notificacion = require('../models/HistorialNotificacion');
const { autenticar } = require('../middleware/autenticacion');
const { permitirRoles, exigirPermiso } = require('../middleware/permisos');
const { error, id, pagina } = require('../services/validacionComercio');
const router = express.Router();
router.use(autenticar, permitirRoles('Administrador', 'Cliente'));
router.get('/', (req, res, next) => {
    if (req.usuario.rol_id.nombre_rol === 'Administrador') return exigirPermiso('consultar_notificaciones')(req, res, next);
    return exigirPermiso('consultar_pedidos')(req, res, next);
}, async (req, res, next) => {
    try {
        const numero = pagina(req);
        const filtro = req.usuario.rol_id.nombre_rol === 'Administrador' ? {} : { usuario_id: req.usuario._id };
        for (const campo of ['pedido_id', 'soporte_id']) if (req.query[campo]) { id(req.query[campo]); filtro[campo] = req.query[campo]; }
        if (req.query.tipo && typeof req.query.tipo !== 'string') throw error('Tipo de notificación inválido');
        if (req.query.tipo) filtro.tipo = req.query.tipo;
        res.json({ datos: await Notificacion.find(filtro).sort({ fecha_envio: -1, _id: -1 }).skip((numero - 1) * 30).limit(30),
            pagina: numero, total: await Notificacion.countDocuments(filtro), por_pagina: 30 });
    } catch (causa) { next(causa); }
});
module.exports = router;
