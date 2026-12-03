
import { API } from './confi.js';
import { esc } from './utilidades.js';

let inventarioActual = [];

$(document).ready(function () {
    cargarProductosEnListas();
    consultarDatos();

    $("#formInventarioCrear").on("submit", function (event) {
        event.preventDefault();
        crearInventario();
    });

    $("#formInventarioEditar").on("submit", function (event) {
        event.preventDefault();
        editarInventario();
    });

    $("#formAjustarStock").on("submit", function (event) {
        event.preventDefault();
        ajustarInventario();
    });

    $("#buscarInventario").on("input", function () {
        filtrarInventario();
    });

    $("#nombreTabla").on("click", ".btn-editar", function () {
        cargarDatosInventario($(this).attr("data-id"));
    });

    $("#nombreTabla").on("click", ".btn-ajustar", function () {
        cargarDatosAjuste($(this).attr("data-id"));
    });
});

function mostrarError(xhr) {
    const detalle = xhr.responseJSON?.mensaje || xhr.statusText;

    console.error("Error:", xhr.status, detalle);
    alert("Error " + xhr.status + ": " + detalle);
}

function idDe(campo) {
    return campo && campo._id ? campo._id : campo;
}

function nombreProducto(campo) {
    if (campo && campo.nombre) {
        return `${campo.marca || ''} · ${campo.nombre}`;
    }

    return "Producto no encontrado";
}

function cerrarModal(id) {
    const elemento = document.getElementById(id);

    const modal = bootstrap.Modal.getInstance(elemento);

    if (modal) {
        modal.hide();
    }
}

function cargarProductosEnListas() {
    $.ajax({
        type: "GET",
        url: API.Productos,
        dataType: "json",

        success: function (productos) {
            const crear = $("#producto_id");
            const editar = $("#producto_ideditar");

            crear.empty();
            editar.empty();

            crear.append(
                $('<option>').val('').text('Selecciona un producto...')
            );

            editar.append(
                $('<option>').val('').text('Selecciona un producto...')
            );

            productos.forEach(producto => {
                const texto = `${producto.marca} · ${producto.nombre}`;

                crear.append(
                    $('<option>').val(producto._id).text(texto)
                );

                editar.append(
                    $('<option>').val(producto._id).text(texto)
                );
            });
        },

        error: mostrarError
    });
}

export function consultarDatos() {
    $.ajax({
        type: "GET",
        url: API.Inventario,
        dataType: "json",

        success: function (response) {
            if (!Array.isArray(response)) {
                alert("La respuesta del inventario no es válida");
                return;
            }

            inventarioActual = response;

            actualizarIndicadores(response);
            filtrarInventario();
        },

        error: mostrarError
    });
}

function actualizarIndicadores(datos) {
    const disponibles = datos.reduce(
        (total, item) => total + Number(item.cantidad_disponible || 0),
        0
    );

    const reservadas = datos.reduce(
        (total, item) => total + Number(item.cantidad_reservada || 0),
        0
    );

    const agotados = datos.filter(
        item => Number(item.cantidad_disponible) === 0
    ).length;

    $("#totalDisponibles").text(disponibles);
    $("#totalReservadas").text(reservadas);
    $("#totalAgotados").text(agotados);
}

function filtrarInventario() {
    const busqueda = $("#buscarInventario")
        .val()
        .toLowerCase()
        .trim();

    const filtrados = inventarioActual.filter(item => {
        const texto = [
            item.sku,
            nombreProducto(item.producto_id),
            item.talla,
            item.color
        ]
            .join(" ")
            .toLowerCase();

        return texto.includes(busqueda);
    });

    mostrarDatosEnTabla(filtrados);
}

function mostrarDatosEnTabla(datos) {
    const tabla = $("#nombreTabla");

    tabla.empty();

    if (datos.length === 0) {
        tabla.append(`
            <tr>
                <td colspan="8" class="text-center py-4">
                    No se encontraron registros de inventario.
                </td>
            </tr>
        `);

        return;
    }

    datos.forEach(item => {
        const disponibles = Number(item.cantidad_disponible);
        const reservadas = Number(item.cantidad_reservada);
        const agotado = disponibles === 0;
        const id = esc(String(item._id));

        const estado = agotado
            ? '<span class="badge bg-danger">Agotado</span>'
            : '<span class="badge bg-success">Disponible</span>';

        const fila = `
            <tr>
                <td>
                    <code>${esc(item.sku)}</code>
                </td>

                <td class="fw-semibold">
                    ${esc(nombreProducto(item.producto_id))}
                </td>

                <td>
                    ${esc(item.talla)}
                </td>

                <td>
                    ${esc(item.color)}
                </td>

                <td>
                    ${disponibles}
                </td>

                <td>
                    ${reservadas}
                </td>

                <td>
                    ${estado}
                </td>

                <td class="text-nowrap">
                    <button
                        type="button"
                        class="btn btn-sm btn-outline-light btn-editar"
                        data-id="${id}"
                    >
                        Editar
                    </button>

                    <button
                        type="button"
                        class="btn btn-sm btn-primary btn-ajustar"
                        data-id="${id}"
                    >
                        Ajustar stock
                    </button>
                </td>
            </tr>
        `;

        tabla.append(fila);
    });
}

function crearInventario() {
    const objetoInventario = {
        producto_id: $("#producto_id").val(),
        sku: $("#sku").val().trim(),
        talla: $("#talla").val().trim(),
        color: $("#color").val().trim(),
        cantidad_disponible: 0,
        cantidad_reservada: 0
    };

    const boton = $("#formInventarioCrear button[type='submit']");

    boton.prop("disabled", true);

    $.ajax({
        type: "POST",
        url: API.Inventario,
        data: JSON.stringify(objetoInventario),
        dataType: "json",
        contentType: "application/json",

        success: function () {
            alert("Registro de inventario creado correctamente");

            $("#formInventarioCrear")[0].reset();

            cerrarModal("modalCrear");
            consultarDatos();
        },

        error: mostrarError,

        complete: function () {
            boton.prop("disabled", false);
        }
    });
}

function cargarDatosInventario(id) {
    $.ajax({
        type: "GET",
        url: `${API.Inventario}/${id}`,
        dataType: "json",

        success: function (response) {
            $("#ideditar").val(response._id);
            $("#producto_ideditar").val(idDe(response.producto_id));
            $("#skueditar").val(response.sku);
            $("#tallaeditar").val(response.talla);
            $("#coloreditar").val(response.color);

            bootstrap.Modal.getOrCreateInstance(
                document.getElementById("modalEditar")
            ).show();
        },

        error: mostrarError
    });
}

function editarInventario() {
    const id = $("#ideditar").val();

    const objetoInventario = {
        producto_id: $("#producto_ideditar").val(),
        sku: $("#skueditar").val().trim(),
        talla: $("#tallaeditar").val().trim(),
        color: $("#coloreditar").val().trim()
    };

    const boton = $("#formInventarioEditar button[type='submit']");

    boton.prop("disabled", true);

    $.ajax({
        type: "PUT",
        url: `${API.Inventario}/${id}`,
        data: JSON.stringify(objetoInventario),
        dataType: "json",
        contentType: "application/json",

        success: function () {
            alert("Registro de inventario actualizado correctamente");

            $("#formInventarioEditar")[0].reset();

            cerrarModal("modalEditar");
            consultarDatos();
        },

        error: mostrarError,

        complete: function () {
            boton.prop("disabled", false);
        }
    });
}

function cargarDatosAjuste(id) {
    $.ajax({
        type: "GET",
        url: `${API.Inventario}/${id}`,
        dataType: "json",

        success: function (response) {
            $("#inventarioIdAjuste").val(response._id);
            $("#productoAjuste").val(
                nombreProducto(response.producto_id)
            );
            $("#skuAjuste").val(response.sku);

            $("#disponiblesActuales").val(
                response.cantidad_disponible
            );

            $("#reservadasActuales").val(
                response.cantidad_reservada
            );

            $("#cantidadAjuste").val("");

            bootstrap.Modal.getOrCreateInstance(
                document.getElementById("modalAjustarStock")
            ).show();
        },

        error: mostrarError
    });
}

function ajustarInventario() {
    const id = $("#inventarioIdAjuste").val();

    const cantidadTexto = $("#cantidadAjuste").val().trim();
    const cantidad = Number(cantidadTexto);

    if (
        cantidadTexto === "" ||
        !Number.isSafeInteger(cantidad) ||
        cantidad === 0
    ) {
        alert("Ingresa una cantidad entera distinta de cero");
        return;
    }

    const disponibles = Number($("#disponiblesActuales").val());

    if (cantidad < 0 && Math.abs(cantidad) > disponibles) {
        alert("No hay suficientes unidades disponibles");
        return;
    }

    const boton = $("#formAjustarStock button[type='submit']");

    boton.prop("disabled", true);

    $.ajax({
        type: "PATCH",
        url: `${API.Inventario}/${id}/ajustar-stock`,
        data: JSON.stringify({ cantidad }),
        dataType: "json",
        contentType: "application/json",

        success: function () {
            alert("Existencias ajustadas correctamente");

            $("#formAjustarStock")[0].reset();

            cerrarModal("modalAjustarStock");
            consultarDatos();
        },

        error: mostrarError,

        complete: function () {
            boton.prop("disabled", false);
        }
    });
}
