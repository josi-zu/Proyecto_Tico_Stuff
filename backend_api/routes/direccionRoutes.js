
const express = require('express'); const DireccionEnvio = require('../models/DireccionEnvio'); const { autenticar } = require('../middleware/autenticacion'); const { permitirRoles, exigirPermiso } = require('../middleware/permisos');
const router = express.Router();

router.use(autenticar); router.use(permitirRoles('Cliente')); router.use(exigirPermiso('gestionar_perfil'));

function filtroUsuario(req) {
    return { usuario_id: req.usuario._id, estado: 'activo' };
}

function obtenerDatos(body) {
    const campos = { nombre_receptor: 100, telefono: 25, provincia: 100, canton: 100, distrito: 100, direccion_exacta: 500 };

    const datos = {};

    for (const [campo, limite] of Object.entries(campos)) {
        const valor = body[campo];
        if (typeof valor !== 'string' || !valor.trim() || valor.length > limite) return null;
        datos[campo] = valor.trim();
    }

    if (body.referencia !== undefined && (typeof body.referencia !== 'string' || body.referencia.length > 300)) return null;

    datos.referencia = body.referencia?.trim() || '';
    return datos;
}


router.get('/', async (req, res, next) => {
    try { const direcciones = await DireccionEnvio.find(filtroUsuario(req)).sort({ predeterminada: -1, fecha_registro: -1 }); res.json(direcciones); } catch (error) { next(error); }
});


router.post('/', async (req, res, next) => {
    try {
        const datos = obtenerDatos(req.body || {}); if (!datos) return res.status(400).json({ mensaje: 'Los datos de la dirección no son válidos' });
        const existePredeterminada = await DireccionEnvio.exists({ ...filtroUsuario(req), predeterminada: true }); const direccion = await DireccionEnvio.create({ ...datos, usuario_id: req.usuario._id, predeterminada: !existePredeterminada, estado: 'activo' });
        res.status(201).json({ mensaje: 'Dirección registrada correctamente', data: direccion });
    } catch (error) { next(error); }
});


router.put('/:id', async (req, res, next) => {
    try {
        const datos = obtenerDatos(req.body || {}); if (!datos) return res.status(400).json({ mensaje: 'Los datos de la dirección no son válidos' });
        const direccion = await DireccionEnvio.findOneAndUpdate({ ...filtroUsuario(req), _id: req.params.id }, { $set: datos }, { new: true, runValidators: true }); if (!direccion) return res.status(404).json({ mensaje: 'Dirección no encontrada' });
        res.json({ mensaje: 'Dirección actualizada correctamente', data: direccion });
    } catch (error) { next(error); }
});


router.put('/:id/predeterminada', async (req, res, next) => {
    try {
        const direccion = await DireccionEnvio.findOne({ ...filtroUsuario(req), _id: req.params.id }); if (!direccion) return res.status(404).json({ mensaje: 'Dirección no encontrada' });
        await DireccionEnvio.updateMany({ ...filtroUsuario(req), _id: { $ne: direccion._id } }, { $set: { predeterminada: false } });
        const actualizada = await DireccionEnvio.findOneAndUpdate({ ...filtroUsuario(req), _id: direccion._id }, { $set: { predeterminada: true } }, { new: true }); if (!actualizada) return res.status(404).json({ mensaje: 'Dirección no encontrada' });
        res.json({ mensaje: 'Dirección predeterminada actualizada', data: actualizada });
    } catch (error) { next(error); }
});


router.delete('/:id', async (req, res, next) => {
    try {
        const direccion = await DireccionEnvio.findOneAndUpdate({ ...filtroUsuario(req), _id: req.params.id }, { $set: { estado: 'inactivo', predeterminada: false } }); if (!direccion) return res.status(404).json({ mensaje: 'Dirección no encontrada' });
        if (direccion.predeterminada) {
            const existePredeterminada = await DireccionEnvio.exists({ ...filtroUsuario(req), predeterminada: true }); if (!existePredeterminada) await DireccionEnvio.findOneAndUpdate(filtroUsuario(req), { $set: { predeterminada: true } }, { sort: { fecha_registro: 1 } });
        }
        res.json({ mensaje: 'Dirección eliminada correctamente' });
    } catch (error) { next(error); }
});

module.exports = router;
