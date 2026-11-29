
require('dotenv').config();

const mongoose = require('mongoose');
const conectarBD = require('../config/conexion');
const Inventario = require('../models/Inventario');

const {
    reservarStock,
    liberarReserva,
    confirmarVenta
} = require('../controllers/inventarioController');

async function probarOperaciones() {
    await conectarBD();

    if (mongoose.connection.name !== 'TicoStuff_PruebaCompleta') {
        throw new Error('La prueba requiere TicoStuff_PruebaCompleta');
    }

    const id = '000000000000000000000601';
    const sesionMongo = await mongoose.startSession();

    try {
        const inicial = await Inventario.findById(id);

        if (!inicial) {
            throw new Error('Inventario de prueba no encontrado');
        }

        if (
            inicial.cantidad_disponible < 3 ||
            inicial.cantidad_reservada !== 0
        ) {
            throw new Error(
                'La prueba requiere al menos 3 disponibles y 0 reservadas'
            );
        }

        sesionMongo.startTransaction();

        let resultado = await reservarStock(id, 3, sesionMongo);

        console.log('Reserva:', {
            disponibles: resultado.cantidad_disponible,
            reservadas: resultado.cantidad_reservada
        });

        resultado = await liberarReserva(id, 3, sesionMongo);

        console.log('Liberación:', {
            disponibles: resultado.cantidad_disponible,
            reservadas: resultado.cantidad_reservada
        });

        if (
            resultado.cantidad_disponible !== inicial.cantidad_disponible ||
            resultado.cantidad_reservada !== 0
        ) {
            throw new Error('La liberación produjo cantidades incorrectas');
        }

        await sesionMongo.abortTransaction();

        sesionMongo.startTransaction();

        resultado = await reservarStock(id, 3, sesionMongo);

        resultado = await confirmarVenta(id, 3, sesionMongo);

        console.log('Venta confirmada:', {
            disponibles: resultado.cantidad_disponible,
            reservadas: resultado.cantidad_reservada
        });

        if (
            resultado.cantidad_disponible !== inicial.cantidad_disponible - 3 ||
            resultado.cantidad_reservada !== 0
        ) {
            throw new Error('La venta produjo cantidades incorrectas');
        }

        console.log('Todas las pruebas fueron correctas');

    } finally {
        if (sesionMongo.inTransaction()) {
            await sesionMongo.abortTransaction();
        }

        await sesionMongo.endSession();
        console.log('Inventario sin cambios permanentes');
    }
}

probarOperaciones()
    .catch(error => {
        console.error('Error:', error.message);
        process.exitCode = 1;
    })
    .finally(() => mongoose.disconnect());
