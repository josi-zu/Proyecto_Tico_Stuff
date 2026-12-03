
const mongoose = require('mongoose');
const { autenticar } = require('../middleware/autenticacion');
const { permitirRoles, exigirPermiso } = require('../middleware/permisos');
const { registrarAuditoria } = require('../services/auditoria');
const Producto = require('../models/Producto');
const Inventario = require('../models/Inventario');
const Categoria = require('../models/Categoria');
const Drop = require('../models/Drop');

function registrarRutasAdministrativas(router, Modelo, permiso) {
    const seguridad = [
        autenticar,
        permitirRoles('Administrador'),
        exigirPermiso(permiso)
    ];

    const coleccion = Modelo.collection.collectionName;

    function crearError(mensaje, status) {
        const error = new Error(mensaje);
        error.status = status;
        return error;
    }

    function camposPermitidos(cuerpo, esActualizacion = false) {
        if (
            !cuerpo ||
            typeof cuerpo !== 'object' ||
            Array.isArray(cuerpo)
        ) {
            throw crearError('Datos inválidos', 400);
        }

        const datos = {};

        for (const campo of Object.keys(cuerpo)) {
            if (
                !Object.hasOwn(Modelo.schema.paths, campo) ||
                ['_id', '__v'].includes(campo)
            ) {
                throw crearError('Campo no permitido: ' + campo, 400);
            }

            if (
                esActualizacion &&
                coleccion === 'inventario' &&
                [
                    'cantidad_disponible',
                    'cantidad_reservada'
                ].includes(campo)
            ) {
                throw crearError(
                    'Las cantidades deben modificarse mediante operaciones de inventario',
                    400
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
                throw crearError(
                    'El inventario nuevo debe iniciar con cantidades en cero',
                    400
                );
            }

            datos.cantidad_disponible = 0;
            datos.cantidad_reservada = 0;
        }

        return datos;
    }

    async function validarRelacionesProducto(datos, sesionMongo) {
        if (coleccion !== 'productos') {
            return;
        }

        if (datos.categoria_id !== undefined) {
            if (!mongoose.isObjectIdOrHexString(datos.categoria_id)) {
                throw crearError(
                    'Identificador de categoría inválido',
                    400
                );
            }

            const categoriaExiste = await Categoria.exists({
                _id: datos.categoria_id
            }).session(sesionMongo);

            if (!categoriaExiste) {
                throw crearError(
                    'La categoría indicada no existe',
                    400
                );
            }
        }

        if (datos.drop_id !== undefined) {
            if (!mongoose.isObjectIdOrHexString(datos.drop_id)) {
                throw crearError(
                    'Identificador de drop inválido',
                    400
                );
            }

            const dropExiste = await Drop.exists({
                _id: datos.drop_id
            }).session(sesionMongo);

            if (!dropExiste) {
                throw crearError(
                    'El drop indicado no existe',
                    400
                );
            }
        }
    }

    function filtroVersion(documento) {
        return {
            _id: documento._id,
            __v: documento.__v === undefined
                ? { $exists: false }
                : documento.__v
        };
    }

    async function protegerInventario(datos, anterior, sesionMongo) {
        if (coleccion !== 'inventario' || !anterior) return;
        const vinculado = anterior.cantidad_reservada > 0 || await require('../models/Pedido').exists({
            'productos.inventario_id': anterior._id,
            reserva_estado: { $in: ['reservado', 'vendido'] },
            estado: { $in: ['pendiente', 'confirmado'] }
        }).session(sesionMongo);
        if (vinculado && ['producto_id', 'sku', 'talla', 'color'].some(campo =>
            datos[campo] !== undefined && String(datos[campo]) !== String(anterior[campo]))) {
            throw crearError('Esta variante tiene pedidos activos; conserva su identidad y registro', 409);
        }
    }

    async function ejecutarTransaccion(operacion) {
        const sesionMongo = await mongoose.startSession();

        try {
            return await sesionMongo.withTransaction(async () => {
                return await operacion(sesionMongo);
            });
        } finally {
            await sesionMongo.endSession();
        }
    }

    router.post('/', ...seguridad, async (req, res, next) => {
        try {
            const datos = camposPermitidos(req.body);

            const guardado = await ejecutarTransaccion(
                async (sesionMongo) => {
                    await validarRelacionesProducto(datos, sesionMongo);

                    const documento = new Modelo(datos);

                    await documento.save({
                        session: sesionMongo
                    });

                    await registrarAuditoria(
                        req,
                        'crear',
                        coleccion,
                        documento._id,
                        null,
                        documento,
                        sesionMongo
                    );

                    return documento;
                }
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

            const actualizado = await ejecutarTransaccion(
                async (sesionMongo) => {
                    const anteriores = await Modelo.findById(
                        req.params.id
                    ).session(sesionMongo).lean();

                    if (!anteriores) {
                        throw crearError(
                            'Registro no encontrado',
                            404
                        );
                    }

                    await validarRelacionesProducto(datos, sesionMongo);
                    await protegerInventario(datos, anteriores, sesionMongo);

                    const documento = await Modelo.findOneAndUpdate(
                        filtroVersion(anteriores),
                        {
                            $set: datos,
                            $inc: { __v: 1 }
                        },
                        {
                            returnDocument: 'after',
                            runValidators: true,
                            session: sesionMongo
                        }
                    );

                    if (!documento) {
                        throw crearError(
                            'El registro cambió. Actualiza la página e intenta de nuevo',
                            409
                        );
                    }

                    await registrarAuditoria(
                        req,
                        'actualizar',
                        coleccion,
                        documento._id,
                        anteriores,
                        documento,
                        sesionMongo
                    );

                    return documento;
                }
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

            if (coleccion === 'inventario') {
                return res.status(409).json({
                    mensaje: 'No se permite eliminar inventario directamente. Utiliza las operaciones de inventario'
                });
            }

            await ejecutarTransaccion(async (sesionMongo) => {
                const anteriores = await Modelo.findById(
                    req.params.id
                ).session(sesionMongo).lean();

                if (!anteriores) {
                    throw crearError(
                        'Registro no encontrado',
                        404
                    );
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
                    }).session(sesionMongo);

                    if (productoRelacionado) {
                        throw crearError(
                            coleccion === 'categorias'
                                ? 'No se puede eliminar la categoría porque tiene productos asociados'
                                : 'No se puede eliminar el drop porque tiene productos asociados',
                            409
                        );
                    }
                }

                if (coleccion === 'productos') {
                    const inventarioRelacionado = await Inventario.exists({
                        producto_id: anteriores._id
                    }).session(sesionMongo);

                    if (inventarioRelacionado) {
                        throw crearError(
                            'No se puede eliminar el producto porque tiene inventario asociado',
                            409
                        );
                    }
                }

                const eliminado = await Modelo.findOneAndDelete(
                    filtroVersion(anteriores),
                    {
                        session: sesionMongo
                    }
                );

                if (!eliminado) {
                    throw crearError(
                        'El registro cambió. Actualiza la página e intenta de nuevo',
                        409
                    );
                }

                await registrarAuditoria(
                    req,
                    'eliminar',
                    coleccion,
                    eliminado._id,
                    anteriores,
                    null,
                    sesionMongo
                );
            });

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
