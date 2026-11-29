
require('dotenv').config();

const mongoose = require('mongoose');
const conectarBD = require('../config/conexion');
const Inventario = require('../models/Inventario');
const { reservarStock } = require('../controllers/inventarioController');

async function probarReserva() {
    await conectarBD();

    if (mongoose.connection.name !== 'TicoStuff_PruebaCompleta') {
        throw new Error('La prueba requiere TicoStuff_PruebaCompleta');
    }

    const id = '000000000000000000000601';
    const sesionMongo = await mongoose.startSession();

    try {
        sesionMongo.startTransaction();

        const antes = await Inventario.findById(id)
            .session(sesionMongo);

        if (!antes) {
            throw new Error('Inventario de prueba no encontrado');
        }

        console.log('Antes:', {
            disponibles: antes.cantidad_disponible,
            reservadas: antes.cantidad_reservada
        });

        const actualizado = await reservarStock(
            id,
            3,
            sesionMongo
        );

        console.log('Después de reservar:', {
            disponibles: actualizado.cantidad_disponible,
            reservadas: actualizado.cantidad_reservada
        });

        if (
            actualizado.cantidad_disponible !== antes.cantidad_disponible - 3 ||
            actualizado.cantidad_reservada !== antes.cantidad_reservada + 3
        ) {
            throw new Error('La reserva produjo cantidades incorrectas');
        }

        console.log('Prueba de reserva correcta');

    } finally {
        if (sesionMongo.inTransaction()) {
            await sesionMongo.abortTransaction();
            console.log('Transacción cancelada: inventario conservado');
        }

        await sesionMongo.endSession();
    }
}

probarReserva()
    .catch(error => {
        console.error('Error:', error.message);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
