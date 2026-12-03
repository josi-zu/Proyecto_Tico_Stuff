const express = require('express');
const router = express.Router();
const Inventario = require('../models/Inventario');
// Importamos la función que permite ajustar las existencias.
const { ajustarStock } = require('../controllers/inventarioController');
// Importamos la autenticación para verificar al usuario.
const { autenticar } = require('../middleware/autenticacion');
// Importamos la validación de roles y permisos administrativos.
const { permitirRoles, exigirPermiso } = require('../middleware/permisos');
// Importamos el servicio que registra los cambios en la bitácora.
const { registrarAuditoria } = require('../services/auditoria');
// Importamos Mongoose para manejar sesiones
// y transacciones con MongoDB.
const mongoose = require('mongoose');

// GET: listar (opcional ?producto=<id>)
router.get('/', async (req, res) => {
    try {
        const filtro = {};
        if (req.query.producto) filtro.producto_id = req.query.producto;
        const datos = await Inventario.find(filtro).populate('producto_id', 'nombre marca');
        res.json(datos);
    } catch (error) {
        res.status(400).json({ mensaje: error.message });
    }
});

// GET por ID
router.get('/:id', async (req, res) => {
    try {
        const dato = await Inventario.findById(req.params.id).populate('producto_id', 'nombre marca');
        if (!dato) return res.status(404).json({ mensaje: 'Registro de inventario no encontrado' });
        res.json(dato);
    } catch (error) {
        res.status(400).json({ mensaje: error.message });
    }
});


/*
 * RUTA: PATCH /:id/ajustar-stock
 *
 * Objetivo:
 * Permitir al administrador aumentar o disminuir
 * las existencias de inventario.
 * Utilizamos una transacción para que el ajuste
 * y su registro en la bitácora se guarden juntos.
 */
router.patch(
    '/:id/ajustar-stock',
    autenticar,
    permitirRoles('Administrador'),
    exigirPermiso('gestionar_inventario'),

    async (req, res, next) => {
        let sesionMongo;

        try {
            const { id } = req.params;
            const { cantidad } = req.body || {};
            if (
                !Number.isSafeInteger(cantidad) ||
                cantidad === 0
            ) {
                return res.status(400).json({
                    mensaje:
                        'La cantidad debe ser un entero distinto de cero'
                });
            }

            // Validamos el identificador de MongoDB.
            if (!mongoose.isObjectIdOrHexString(id)) {
                return res.status(400).json({
                    mensaje: 'Identificador inválido'
                });
            }
            sesionMongo = await mongoose.startSession();

            let actualizado;

            /*
             * withTransaction ejecuta las operaciones
             * dentro de una misma transacción.
             * Si ocurre un error, la transacción
             * se cancela y no confirma los cambios.
             */
            await sesionMongo.withTransaction(async () => {
                const anteriores = await Inventario.findById(id)
                    .session(sesionMongo)
                    .lean();

                if (!anteriores) {
                    const error = new Error(
                        'Registro de inventario no encontrado'
                    );

                    error.status = 404;
                    throw error;
                }
                actualizado = await ajustarStock(
                    id,
                    cantidad,
                    sesionMongo
                );

                /*
                 * REGISTRAMOS LA AUDITORÍA
                 */
                await registrarAuditoria(
                    req,
                    'ajustar_stock',
                    'inventario',
                    actualizado._id,
                    anteriores,
                    actualizado,
                    sesionMongo
                );
            });
            return res.status(200).json({
                mensaje:
                    'Stock actualizado y auditado correctamente',
                data: actualizado
            });

        } catch (error) {

            if ([404, 409, 503].includes(error.status)) {
                return res.status(error.status).json({
                    mensaje: error.message
                });
            }

            next(error);

        } finally {
            if (sesionMongo) {
                await sesionMongo.endSession();
            }
        }
    }
);


// Escrituras protegidas y auditadas. Las consultas anteriores siguen públicas.
require('./operacionesAdministrativas')(router, Inventario, 'gestionar_inventario');

module.exports = router;
