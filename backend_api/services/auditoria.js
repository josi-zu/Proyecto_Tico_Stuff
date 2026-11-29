const Bitacora = require('../models/BitacoraAuditoria');

function limpiarDatos(valor) {
    if (valor === null || valor === undefined) return null;
    // Serializar sin transformar Decimal128 permite conservar los valores originales.
    const datos = valor.toObject ? valor.toObject({ transform: false }) : valor;
    return JSON.parse(JSON.stringify(datos), (campo, contenido) =>
        /password|contrase[nñ]a|token|secreto/i.test(campo) ? undefined : contenido);
}


/*
 * Función: registrarAuditoria
 * Objetivo:
 * Guardar los cambios administrativos en la bitácora.
 */
async function registrarAuditoria(
    req,
    accion,
    coleccion,
    documentoId,
    anteriores,
    nuevos,
    sesionMongo = null
) {
    try {
        const registro = {
            usuario_id: req.usuario._id,
            accion,
            coleccion,
            documento_id: documentoId,
            descripcion: `${accion} documento en ${coleccion}`,
            datos_anteriores: limpiarDatos(anteriores),
            datos_nuevos: limpiarDatos(nuevos),
            direccion_ip: req.ip,
            fecha: new Date()
        };
        const opciones = sesionMongo
            ? { session: sesionMongo }
            : {};

        await Bitacora.create([registro], opciones);

    } catch (causa) {
        console.error(
            'No se pudo guardar la auditoría:',
            causa.message
        );
        if (sesionMongo) {
            const error = new Error(
                'No se pudo registrar la auditoría'
            );
            error.status = 503;
            throw error;
        }

        const error = new Error(
            'La operación se aplicó, pero no se pudo guardar la auditoría. Revisa la base antes de repetirla.'
        );

        error.status = 503;
        error.operacion_aplicada = true;
        throw error;
    }
}

module.exports = { registrarAuditoria };
