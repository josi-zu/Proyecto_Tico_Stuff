
require('dotenv').config();

const mongoose = require('mongoose');
const Categoria = require('../models/Categoria');
const { registrarAuditoria } = require('../services/auditoria');

async function main() {
    const uri = process.env.MONGO_URI;

    if (!uri) {
        throw new Error('No se encontró MONGO_URI en .env');
    }

    await mongoose.connect(uri);

    if (mongoose.connection.name !== 'TicoStuff_PruebaCompleta') {
        await mongoose.disconnect();
        throw new Error('Base de datos de prueba incorrecta');
    }

    const categoriaId = '6b10eab0e9b252eeafd11a70';

    const sesionMongo = await mongoose.startSession();

    try {
        const original = await Categoria.findById(categoriaId).lean();

        if (!original) {
            throw new Error('No se encontró la categoría de prueba');
        }

        console.log('Nombre original:', original.nombre);
        console.log('Estado original:', original.estado);

        let falloAuditoria = false;

        try {
            await sesionMongo.withTransaction(async () => {
                const actualizado = await Categoria.findByIdAndUpdate(
                    categoriaId,
                    {
                        $set: {
                            nombre: 'Categoria Modificada Rollback',
                            estado: 'inactivo'
                        },
                        $inc: {
                            __v: 1
                        }
                    },
                    {
                        new: true,
                        runValidators: true,
                        session: sesionMongo
                    }
                );

                if (!actualizado) {
                    throw new Error('No se pudo actualizar la categoría');
                }

                await registrarAuditoria(
                    { usuario: {}, ip: '127.0.0.1' },
                    'actualizar',
                    'categorias',
                    actualizado._id,
                    original,
                    actualizado,
                    sesionMongo
                );
            });
        } catch (error) {
            if (error.message !== 'No se pudo registrar la auditoría') {
                throw error;
            }

            falloAuditoria = true;
            console.log('Error de auditoría provocado correctamente.');
        }

        if (!falloAuditoria) {
            throw new Error('La auditoría no falló como se esperaba');
        }

        const despues = await Categoria.findById(categoriaId).lean();

        if (!despues) {
            throw new Error('La categoría desapareció inesperadamente');
        }

        if (
            despues.nombre !== original.nombre ||
            despues.estado !== original.estado ||
            despues.__v !== original.__v
        ) {
            throw new Error('ERROR: La modificación no fue revertida');
        }

        console.log('Nombre después:', despues.nombre);
        console.log('Estado después:', despues.estado);
        console.log('PRUEBA EXITOSA: Los datos originales se conservaron.');
        console.log('ROLLBACK DE MODIFICACION CONFIRMADO.');

    } finally {
        await sesionMongo.endSession();
        await mongoose.disconnect();
    }
}

main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
});
