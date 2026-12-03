const express = require('express');
const Metodo = require('../models/MetodoPago');
const { autenticar } = require('../middleware/autenticacion');
const { permitirRoles, exigirPermiso } = require('../middleware/permisos');
const { registrarAuditoria } = require('../services/auditoria');
const { objeto, texto, id, error } = require('../services/validacionComercio');
const router = express.Router();
const administrador = [autenticar, permitirRoles('Administrador'), exigirPermiso('gestionar_metodos_pago')];

function datosMetodo(cuerpo) {
    const datos = objeto(cuerpo);
    if (typeof datos.requiere_comprobante !== 'boolean') throw error('Indica si requiere comprobante');
    if (!['activo', 'inactivo'].includes(datos.estado)) throw error('Estado de método inválido');
    return { nombre: texto(datos.nombre, 'nombre', 100), tipo: texto(datos.tipo, 'tipo', 50),
        descripcion: texto(datos.descripcion, 'descripción', 500, false), instrucciones: texto(datos.instrucciones, 'instrucciones', 2000),
        requiere_comprobante: datos.requiere_comprobante, estado: datos.estado, fecha_actualizacion: new Date() };
}
router.get('/', async (req, res, next) => {
    try { res.json(await Metodo.find({ estado: 'activo' }).sort({ nombre: 1 })); } catch (causa) { next(causa); }
});
router.get('/admin', ...administrador, async (req, res, next) => {
    try { res.json(await Metodo.find().sort({ nombre: 1 })); } catch (causa) { next(causa); }
});
router.post('/', ...administrador, async (req, res, next) => {
    try {
        const guardado = await Metodo.create(datosMetodo(req.body));
        await registrarAuditoria(req, 'crear', 'metodos_pago', guardado._id, null, guardado);
        res.status(201).json({ mensaje: 'Método de pago registrado', data: guardado });
    } catch (causa) { next(causa); }
});
router.put('/:id', ...administrador, async (req, res, next) => {
    try {
        id(req.params.id);
        const datos = datosMetodo(req.body);
        const anterior = await Metodo.findById(req.params.id).lean();
        if (!anterior) throw error('Método de pago no encontrado', 404);
        const actualizado = await Metodo.findOneAndUpdate({ _id: anterior._id, __v: anterior.__v === undefined ? { $exists: false } : anterior.__v },
            { $set: datos, $inc: { __v: 1 } }, { returnDocument: 'after', runValidators: true });
        if (!actualizado) throw error('El método cambió. Actualiza la página', 409);
        await registrarAuditoria(req, 'actualizar', 'metodos_pago', actualizado._id, anterior, actualizado);
        res.json({ mensaje: 'Método actualizado. Puedes desactivarlo sin borrar su historial', data: actualizado });
    } catch (causa) { next(causa); }
});
module.exports = router;
