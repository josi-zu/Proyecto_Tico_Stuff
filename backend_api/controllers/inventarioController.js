
const Inventario = require('../models/Inventario');

const ajustarStock = async (id, cantidad, sesionMongo) => {
    if (!Number.isSafeInteger(cantidad) || cantidad === 0) {
        throw new Error('La cantidad debe ser un entero distinto de cero');
    }

    const filtro = { _id: id };

    if (cantidad < 0) {
        filtro.cantidad_disponible = {
            $gte: Math.abs(cantidad)
        };
    }

    const actualizado = await Inventario.findOneAndUpdate(
        filtro,
        {
            $inc: {
                cantidad_disponible: cantidad
            },
            $set: {
                fecha_actualizacion: new Date()
            }
        },
        {
            returnDocument: 'after',
            runValidators: true,
            session: sesionMongo
        }
    );

    if (!actualizado) {
        const existe = await Inventario.exists({ _id: id })
            .session(sesionMongo);

        if (!existe) {
            const error = new Error('Registro de inventario no encontrado');
            error.status = 404;
            throw error;
        }

        const error = new Error('Stock insuficiente para realizar el ajuste');
        error.status = 409;
        throw error;
    }

    return actualizado;
};

const reservarStock = async (id, cantidad, sesionMongo) => {
    if (!Number.isSafeInteger(cantidad) || cantidad <= 0) {
        const error = new Error('La cantidad a reservar debe ser un entero positivo');
        error.status = 400;
        throw error;
    }

    if (!sesionMongo || !sesionMongo.inTransaction()) {
        const error = new Error('La reserva requiere una transacción activa');
        error.status = 500;
        throw error;
    }

    const actualizado = await Inventario.findOneAndUpdate(
        {
            _id: id,
            cantidad_disponible: { $gte: cantidad }
        },
        {
            $inc: {
                cantidad_disponible: -cantidad,
                cantidad_reservada: cantidad
            },
            $set: {
                fecha_actualizacion: new Date()
            }
        },
        {
            returnDocument: 'after',
            runValidators: true,
            session: sesionMongo
        }
    );

    if (!actualizado) {
        const existe = await Inventario.exists({ _id: id })
            .session(sesionMongo);

        const error = new Error(
            existe
                ? 'Stock insuficiente para realizar la reserva'
                : 'Registro de inventario no encontrado'
        );

        error.status = existe ? 409 : 404;
        throw error;
    }

    return actualizado;
};

const liberarReserva = async (id, cantidad, sesionMongo) => {
    if (!Number.isSafeInteger(cantidad) || cantidad <= 0) {
        const error = new Error('La cantidad a liberar debe ser un entero positivo');
        error.status = 400;
        throw error;
    }

    if (!sesionMongo || !sesionMongo.inTransaction()) {
        const error = new Error('La liberación requiere una transacción activa');
        error.status = 500;
        throw error;
    }

    const actualizado = await Inventario.findOneAndUpdate(
        {
            _id: id,
            cantidad_reservada: { $gte: cantidad }
        },
        {
            $inc: {
                cantidad_disponible: cantidad,
                cantidad_reservada: -cantidad
            },
            $set: {
                fecha_actualizacion: new Date()
            }
        },
        {
            returnDocument: 'after',
            runValidators: true,
            session: sesionMongo
        }
    );

    if (!actualizado) {
        const existe = await Inventario.exists({ _id: id })
            .session(sesionMongo);

        const error = new Error(
            existe
                ? 'No hay suficientes unidades reservadas para liberar'
                : 'Registro de inventario no encontrado'
        );

        error.status = existe ? 409 : 404;
        throw error;
    }

    return actualizado;
};

const confirmarVenta = async (id, cantidad, sesionMongo) => {
    if (!Number.isSafeInteger(cantidad) || cantidad <= 0) {
        const error = new Error('La cantidad vendida debe ser un entero positivo');
        error.status = 400;
        throw error;
    }

    if (!sesionMongo || !sesionMongo.inTransaction()) {
        const error = new Error('La confirmación requiere una transacción activa');
        error.status = 500;
        throw error;
    }

    const actualizado = await Inventario.findOneAndUpdate(
        {
            _id: id,
            cantidad_reservada: { $gte: cantidad }
        },
        {
            $inc: {
                cantidad_reservada: -cantidad
            },
            $set: {
                fecha_actualizacion: new Date()
            }
        },
        {
            returnDocument: 'after',
            runValidators: true,
            session: sesionMongo
        }
    );

    if (!actualizado) {
        const existe = await Inventario.exists({ _id: id })
            .session(sesionMongo);

        const error = new Error(
            existe
                ? 'No hay suficientes unidades reservadas para confirmar la venta'
                : 'Registro de inventario no encontrado'
        );

        error.status = existe ? 409 : 404;
        throw error;
    }

    return actualizado;
};

module.exports = {
    ajustarStock,
    reservarStock,
    liberarReserva,
    confirmarVenta
};
