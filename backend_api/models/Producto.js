
const mongoose = require('mongoose');

const ProductoSchema = new mongoose.Schema(
    {
        nombre: {
            type: String,
            required: true,
            trim: true
        },

        descripcion: {
            type: String,
            trim: true
        },

        marca: {
            type: String,
            required: true,
            trim: true
        },

        categoria_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Categoria',
            required: true
        },

        drop_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Drop',
            required: true
        },

        precio: {
            type: mongoose.Schema.Types.Decimal128,
            required: true,
            validate: {
                validator: function (valor) {
                    if (valor == null) return false;

                    const precio = Number(valor.toString());

                    return Number.isFinite(precio) && precio > 0;
                },
                message: 'El precio debe ser mayor que cero'
            }
        },

        condicion: {
            type: String,
            enum: ['nuevo', 'usado'],
            trim: true,
            default: 'nuevo',
            required: true
        },

        imagenes: [{
            type: String,
            trim: true
        }],

        fecha_registro: {
            type: Date,
            default: Date.now
        },

        estado_publicacion: {
            type: String,
            enum: ['visible', 'oculto'],
            default: 'visible',
            required: true
        }
    },
    {
        collection: 'productos',
        toJSON: {
            transform: (doc, ret) => {
                if (ret.precio) {
                    ret.precio = parseFloat(ret.precio.toString());
                }

                return ret;
            }
        }
    }
);

module.exports = mongoose.model('Producto', ProductoSchema);
