
const mongoose = require('mongoose');
const { autenticar } = require('../middleware/autenticacion');
const { permitirRoles, exigirPermiso } = require('../middleware/permisos');
const { registrarAuditoria } = require('../services/auditoria');
const Producto = require('../models/Producto');
const Inventario = require('../models/Inventario');

function registrarRutasAdministrativas(router, Modelo, permiso) {
    const seguridad = [
        autenticar,
        permitirRoles('Administrador'),
        exigirPermiso(permiso)
    ];

    const coleccion = Modelo.collection.collectionName;

    function camposPermitidos(cuerpo, esActualizacion = false) {
        if (
            !cuerpo ||
            typeof cuerpo !== 'object' ||
            Array.isArray(cuerpo)
        ) {
            throw new Error('Datos inválidos');
        }

        const datos = {};

        for (const campo of Object.keys(cuerpo)) {
            if (
                !Object.hasOwn(Modelo.schema.paths, campo) ||
                ['_id', '__v'].includes(campo)
            ) {
                throw new Error('Campo no permitido: ' + campo);
            }

            if (
                esActualizacion &&
                coleccion === 'inventario' &&
                [
                    'cantidad_disponible',
                    'cantidad_reservada'
                ].includes(campo)
            ) {
                throw new Error(
                    'Las cantidades deben modificarse mediante operaciones de inventario'
                );
            }

            datos[campo] = cuerpo[campo];
        }

        if (!esActualizacion && coleccion === 'inventario') {
            if (
                (datos.cantidad_disponible !== undefined &&
                    datos.cantidad_disponible !== 0) ||
                (datos.cantidad_reservada !== undefined &&
                    datos.cantidad_reservada !== 0)
            ) {
                const error = new Error(
                    'El inventario nuevo debe iniciar con cantidades en cero'
                );
                error.status = 400;
                throw error;
            }

            datos.cantidad_disponible = 0;
            datos.cantidad_reservada = 0;
        }

        return datos;
    }

    function filtroVersion(documento) {
        return {
            _id: documento._id,
            __v: documento.__v === undefined
                ? { $exists: false }
                : documento.__v
        };
    }

    router.post('/', ...seguridad, async (req, res, next) => {
        try {
            const guardado = await new Modelo(
                camposPermitidos(req.body)
            ).save();

            await registrarAuditoria(
                req,
                'crear',
                coleccion,
                guardado._id,
                null,
                guardado
            );

            res.status(201).json({
                mensaje: 'Registro creado correctamente',
                data: guardado
            });

        } catch (error) {
            next(error);
        }
    });

    router.put('/:id', ...seguridad, async (req, res, next) => {
        try {
            if (!mongoose.isObjectIdOrHexString(req.params.id)) {
                return res.status(400).json({
                    mensaje: 'Identificador inválido'
                });
            }

            const datos = camposPermitidos(req.body, true);

            if (Modelo.schema.paths.fecha_actualizacion) {
                datos.fecha_actualizacion = new Date();
            }

            const anteriores = await Modelo.findById(
                req.params.id
            ).lean();

            if (!anteriores) {
                return res.status(404).json({
                    mensaje: 'Registro no encontrado'
                });
            }

            const actualizado = await Modelo.findOneAndUpdate(
                filtroVersion(anteriores),
                {
                    $set: datos,
                    $inc: { __v: 1 }
                },
                {
                    returnDocument: 'after',
                    runValidators: true
                }
            );

            if (!actualizado) {
                return res.status(409).json({
                    mensaje: 'El registro cambió. Actualiza la página e intenta de nuevo'
                });
            }

            await registrarAuditoria(
                req,
                'actualizar',
                coleccion,
                actualizado._id,
                anteriores,
                actualizado
            );

            res.json({
                mensaje: 'Registro actualizado correctamente',
                data: actualizado
            });

        } catch (error) {
            next(error);
        }
    });

    router.delete('/:id', ...seguridad, async (req, res, next) => {
        try {
            if (!mongoose.isObjectIdOrHexString(req.params.id)) {
                return res.status(400).json({
                    mensaje: 'Identificador inválido'
                });
            }

            const anteriores = await Modelo.findById(
                req.params.id
            ).lean();

            if (!anteriores) {
                return res.status(404).json({
                    mensaje: 'Registro no encontrado'
                });
            }

            if (
                coleccion === 'categorias' ||
                coleccion === 'drops'
            ) {
                const campoRelacion = coleccion === 'categorias'
                    ? 'categoria_id'
                    : 'drop_id';

                const productoRelacionado = await Producto.exists({
                    [campoRelacion]: anteriores._id
                });

                if (productoRelacionado) {
                    return res.status(409).json({
                        mensaje: coleccion === 'categorias'
                            ? 'No se puede eliminar la categoría porque tiene productos asociados'
                            : 'No se puede eliminar el drop porque tiene productos asociados'
                    });
                }
            }

            if (coleccion === 'productos') {
                const inventarioRelacionado = await Inventario.exists({
                    producto_id: anteriores._id
                });

                if (inventarioRelacionado) {
                    return res.status(409).json({
                        mensaje: 'No se puede eliminar el producto porque tiene inventario asociado'
                    });
                }
            }

            if (coleccion === 'inventario') {
                return res.status(409).json({
                    mensaje: 'No se permite eliminar inventario directamente. Utiliza las operaciones de inventario'
                });
            }

            const eliminado = await Modelo.findOneAndDelete(
                filtroVersion(anteriores)
            );

            if (!eliminado) {
                return res.status(409).json({
                    mensaje: 'El registro cambió. Actualiza la página e intenta de nuevo'
                });
            }

            await registrarAuditoria(
                req,
                'eliminar',
                coleccion,
                eliminado._id,
                anteriores,
                null
            );

            res.json({
                mensaje: 'Registro eliminado correctamente',
                data: req.params.id
            });

        } catch (error) {
            next(error);
        }
    });
}

module.exports = registrarRutasAdministrativas;
