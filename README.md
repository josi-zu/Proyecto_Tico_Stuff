# Tico Stuff — Sistema web (SC-609 Base de Datos NoSQL)

Sistema web para Tico Stuff, tienda de reventa de ropa y accesorios (Nike, Supreme y Essentials).
Interfaz con HTML, jQuery y Bootstrap que consume una API RESTful hecha con Node.js, Express y
Mongoose sobre MongoDB.

**Integrantes:** Tommy Alfaro Miranda, Anthony Barrantes Lamugue, Luis Felipe Fernández Solano,
Danny Obando, Josimar Zuñiga.

## Módulos

| Módulo | Página | Funcionalidad |
|---|---|---|
| Catálogo público de productos | `catalogo.html` | Tarjetas con precio y disponibilidad |
| Búsqueda, filtros y detalle | `busqueda.html` | Búsqueda por texto, filtros y detalle en modal |
| Lanzamientos (Drops) | `drops.html` | CRUD completo |
| Categorías | `categorias.html` | CRUD completo |
| Inventario | `inventario.html` | CRUD completo |
| Productos (administración) | `productos.html` | CRUD completo |

## Estructura

```
Proyecto_Tico_Stuff/
├── backend_api/         API (Node.js + Express + Mongoose)
│   ├── models/          Categoria, Drop, Inventario, Producto
│   ├── routes/          categoriaRoutes, dropRoutes, inventarioRoutes, productoRoutes
│   ├── server.js
│   └── .env             (no se sube al repositorio)
├── frontend/            Interfaz web
│   ├── public/          HTML, css/, js/, img/, imagenes/
│   └── server.js        Publica la carpeta public
├── dump/                Respaldo de la base TicoStuff_BD
└── TicoStuff_BD_Completa.mongodb.js   Script que crea la base con datos
```

## Requisitos

- Node.js 20 o superior
- MongoDB Community Server (local, puerto 27017)
- Visual Studio Code con la extensión MongoDB (opcional, para cargar el script)

## Instrucciones de ejecución

### 1. Cargar la base de datos

Elige una opción:

- **Con VS Code:** conéctate a `mongodb://localhost:27017`, abre
  `TicoStuff_BD_Completa.mongodb.js` y presiona el botón ▶ (Play).
- **Con mongorestore:**
  ```bash
  mongorestore --db TicoStuff_BD dump/TicoStuff_BD
  ```

Se crea la base `TicoStuff_BD` con 12 colecciones.

### 2. Levantar el API (puerto 5001)

```bash
cd backend_api
npm install
```

Crea el archivo `.env` dentro de `backend_api` con:

```
PORT=5001
MONGO_URI=mongodb://localhost:27017/TicoStuff_BD
```

Luego:

```bash
npm run dev
```

Debe mostrar `bd nosql conectada` y `Server API http://localhost:5001`.

### 3. Levantar el front-end (puerto 5002)

En otra terminal:

```bash
cd frontend
npm install
npm run dev
```

Abre `http://localhost:5002`.

## Endpoints del API

Cada recurso (`productos`, `categorias`, `drops`, `inventario`) tiene las siguientes rutas. Las consultas GET son públicas; POST, PUT y DELETE requieren sesión de Administrador y el permiso correspondiente:

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/api/<recurso>` | Listar todos |
| GET | `/api/<recurso>/:id` | Obtener uno por id |
| POST | `/api/<recurso>` | Crear |
| PUT | `/api/<recurso>/:id` | Actualizar |
| DELETE | `/api/<recurso>/:id` | Eliminar |

Filtros de `GET /api/productos`: `q` (texto), `marca`, `categoria`, `drop`, `condicion`, `estado`.
Ejemplo: `/api/productos?q=nike&condicion=nuevo&estado=visible`.

## Tecnologías

Node.js, Express, Mongoose, MongoDB, cors, dotenv, HTML5, jQuery (AJAX), Bootstrap 5.

## Notas

- Las imágenes de los productos se guardan en `frontend/public/imagenes/` y se referencian
  desde el producto con rutas como `/imagenes/nike-frente.jpg`.
- Si el API o MongoDB no están corriendo, las páginas muestran un mensaje de error.


## Integrante 1 — Arquitectura, seguridad, auditoría e índices

La base del proyecto conserva Node.js, Express, Mongoose, jQuery y Bootstrap.
No se agregaron dependencias. El IEEE y los módulos de registro, recuperación,
perfiles, pedidos y soporte quedan fuera de este cambio.

### Configuración inicial

Después de instalar las dependencias y crear `backend_api/.env`, ejecuta:

```powershell
cd backend_api
npm run configurar-bd
```

Este comando crea las colecciones de roles y auditoría si hacen falta, agrega
los permisos base y crea índices en las doce colecciones. Conserva los roles,
permisos y documentos existentes. Puede repetirse sin duplicarlos. Si existen
correos, SKU, slugs, nombres de rol o números de pedido duplicados, el índice
único informa el conflicto; no borra los datos para resolverlo.

El `.env.example` contiene:

```dotenv
PORT=5001
MONGO_URI=mongodb://127.0.0.1:27017/TicoStuff_BD
FRONTEND_ORIGIN=http://localhost:5002
```

Usa `http://localhost:5002` para abrir la interfaz, de modo que coincida con
el origen permitido. La configuración de conexión está en `config/conexion.js`;
`app.js` reúne las rutas y middleware y `server.js` inicia el servidor.

### Sesión mínima para integrar el control de acceso

Las cuentas de ejemplo que tienen `HASH_PENDIENTE` no permiten iniciar sesión.
Para crear una cuenta local sin modificar esas cuentas:

```powershell
npm run crear-usuario -- mi.admin@ejemplo.com Administrador
npm run crear-usuario -- mi.cliente@ejemplo.com Cliente
```

El comando muestra una contraseña aleatoria una sola vez. Guarda esa contraseña.
Repetirlo con un correo existente produce un error y conserva la cuenta.
También acepta `NUEVO_USUARIO_PASSWORD` como variable de entorno para una
contraseña de entre 10 y 128 caracteres; no la escribas en archivos del repositorio.

Luego ejecuta `npm run dev` en `backend_api` y en `frontend` y abre
`http://localhost:5002/sesion.html`. El Administrador puede consultar la página
`seguridad.html`, con roles y bitácora paginada. Cliente y visitantes conservan
las consultas públicas y no ven botones de escritura. El servidor comprueba
los permisos aunque se intente llamar directamente a las rutas.

| Método | Ruta | Acceso |
|---|---|---|
| POST | `/api/sesion/login` | Correo y contraseña válidos |
| GET | `/api/sesion/actual` | Sesión activa |
| POST | `/api/sesion/logout` | Cierra la sesión |
| GET | `/api/seguridad/roles` | Administrador con `gestionar_roles` |
| GET | `/api/seguridad/bitacora` | Administrador con `consultar_bitacora` |

La bitácora acepta `coleccion`, `accion`, `usuario_id` y `pagina`; devuelve
hasta 50 registros por página, ordenados desde el más reciente.
La interfaz es de consulta: no se expone edición de roles ni borrado de auditoría.
Los roles base se configuran en `config/permisos.js` y se aplican con
`npm run configurar-bd`. Ese comando es de preparación local, no una ruta
administrativa de la aplicación, y vuelve a agregar los permisos base.

Las contraseñas se verifican mediante `scrypt`, incluido en `node:crypto`.
La sesión se mantiene en el servidor con una cookie `HttpOnly` y `SameSite=Strict`;
no se confía en roles o identificadores enviados por el navegador. Vence después
de 15 minutos sin solicitudes autenticadas. Las sesiones son locales a una
instancia del API y se pierden al reiniciarlo. El inicio de sesión limita los
intentos fallidos por IP. En producción, la cookie requiere HTTPS mediante
`NODE_ENV=production`.

Para integrar la autenticación del otro integrante, conserva el contrato de
`middleware/autenticacion.js`: verificar la identidad y cargar `req.usuario`
con su `_id` real y su `rol_id` poblado desde MongoDB. No se implementaron
registro público ni administración de perfiles.

### Permisos y auditoría de los CRUD existentes

| Recurso | Permiso exigido para POST, PUT y DELETE |
|---|---|
| Productos | `gestionar_productos` |
| Categorías | `gestionar_categorias` |
| Drops | `gestionar_drops` |
| Inventario | `gestionar_inventario` |

Las escrituras requieren el rol `Administrador` y el permiso de la tabla.
El middleware consulta el usuario y el rol en cada solicitud: quitar permisos
o desactivar una cuenta o un rol revoca el acceso sin esperar otro login.
Las rutas públicas no exponen datos de usuarios, roles o auditoría.

`routes/operacionesAdministrativas.js` reúne las escrituras protegidas para que
ninguna de las cuatro rutas omita la auditoría. Conserva los modelos y las
respuestas `mensaje` y `data` que usa el frontend. Solo acepta campos del modelo;
no acepta `_id`, `__v` ni operadores de actualización enviados por el cliente.
Usa la versión `__v` para rechazar con 409 una escritura que compita con otra.

`services/auditoria.js` guarda automáticamente:

- El `_id` del usuario autenticado, no el identificador de su rol.
- Acción, colección, documento, descripción y fecha.
- Datos anteriores y nuevos completos; crear usa `null` antes y eliminar usa `null` después.
- La IP de la conexión mediante `req.ip`, sin confiar en `X-Forwarded-For`.

Se excluyen contraseñas, hashes y tokens de los datos auditados. Las operaciones
rechazadas o inválidas no se registran como operaciones administrativas exitosas.
Los registros de ejemplo anteriores se conservan, incluso si sus referencias
a usuarios no coinciden con una cuenta; en ese caso la interfaz lo indica.

**Límite de la instancia local:** la escritura y la bitácora son dos operaciones
MongoDB. Si falla únicamente la auditoría después de aplicar el cambio, el API
devuelve 503 con `operacion_aplicada: true` y pide revisar el dato antes de
repetirlo. No afirma que hubo éxito completo ni revierte datos silenciosamente.
Garantizar que ambas operaciones sean atómicas requeriría transacciones sobre
un replica set, una configuración que no se agregó a este proyecto local.

### Índices y búsquedas

`config/indices.js` define índices simples, compuestos, únicos y uno de texto.
`indices.mongodb.js` contiene los comandos equivalentes para leerlos o ejecutarlos
directamente en mongosh. No es necesario ejecutar ambos métodos.

Los índices únicos protegen correo, nombre de rol, slug de categoría, SKU y
número de pedido. Los compuestos acompañan filtros y ordenamientos de catálogo,
drops, pedidos, direcciones, soporte, notificaciones y bitácora. También hay
índices para las referencias de inventario, categoría y drop.

Se conserva `?q=nike` para búsqueda parcial. Para utilizar el índice de texto
por palabras completas, la API acepta `?texto=Nike`:

```text
http://localhost:5001/api/productos?texto=Nike
```

Un índice normal no acelera por sí solo todas las búsquedas parciales con regex.
Puedes comprobar el plan en mongosh con los comandos de la guía de clase:

```javascript
use TicoStuff_BD
db.usuarios.getIndexes()
db.usuarios.find({correo: "admin.local@ticostuff.example"}).explain("executionStats")
db.productos.find({$text: {$search: "Nike"}}).explain("executionStats")
```

### Verificación

```powershell
cd backend_api
npm test
```

Las pruebas requieren MongoDB en `127.0.0.1:27017`. Crean una base con nombre
`TicoStuff_Pruebas_` y un identificador aleatorio, y la eliminan al terminar;
no usan `TicoStuff_BD`. Comprueban las consultas públicas, los rechazos 401/403,
los cuatro CRUD auditados, valores anteriores y nuevos, IP, índices únicos y
búsqueda de texto, revocación de permisos, expiración, cierre de sesión y el
aviso explícito cuando falla la auditoría. No hay que instalar otro framework.


## Integrante 5 — Pedidos, pagos, soporte y notificaciones

Se agregan los modelos `Pedido`, `MetodoPago`, `ContactoSoporte` e
`HistorialNotificacion`, respetando las colecciones y los campos existentes.
Los datos de ejemplo anteriores se conservan. El frontend usa las mismas
tecnologías, paleta y configuración local/túnel del resto del proyecto.
No se agregaron paquetes: se instaló el `nodemailer` que ya estaba declarado
por el módulo de recuperación de contraseña.

### Preparación y ejecución

Desde `backend_api`, después de configurar el `.env`, ejecuta:

```powershell
npm ci
npm run configurar-bd
npm run dev
```

En otra terminal, desde `frontend`:

```powershell
npm ci
npm run dev
```

`configurar-bd` crea las cuatro colecciones si faltan, agrega los permisos
administrativos y los índices necesarios sin reiniciar ni vaciar la base.
La configuración opcional es:

```dotenv
COSTO_ENVIO=2500
RESERVA_MINUTOS=30
```

El costo es un importe en colones con hasta dos decimales. La duración de la
reserva admite de 1 a 1440 minutos y por defecto es de 30 minutos.
El vencimiento se revisa al iniciar el API, cada minuto y al consultar o crear
pedidos. Las reservas vencidas durante un apagado se procesan al volver a iniciar.
No se usa un índice TTL, porque los pedidos y su historial deben conservarse.

### Pantallas

| Página | Acceso y función |
|---|---|
| `catalogo.html` | Detalle de variante con enlace Comprar |
| `compra.html` | Cliente: productos, cantidades, dirección y forma de pago |
| `pedidos.html` | Cliente: sus pedidos y comprobantes; Administrador: seguimiento y estados |
| `metodos-pago.html` | Administrador: agregar, editar o desactivar métodos |
| `soporte.html` | Formulario público; Cliente autenticado también ve sus solicitudes recientes |
| `gestion-soporte.html` | Administrador: comentarios y resolución de solicitudes |
| `notificaciones.html` | Cliente: avisos propios; Administrador: historial general |

Para probar la compra usa una cuenta Cliente y registra antes una dirección en
`direcciones.html`. El catálogo permite elegir una talla/color y lleva esa variante
a Mi compra. Desde allí se pueden agregar varias variantes, quitar líneas,
seleccionar entrega y pago y revisar el total antes de generar el pedido.
El carrito conserva únicamente identificadores y cantidades en la sesión del navegador.

El pedido se genera como Pendiente y muestra instrucciones de pago y vencimiento.
El comprobante es una **referencia o número de operación** de hasta 300 caracteres,
que se puede registrar al comprar o después en Mis pedidos. No se suben archivos
ni se procesan tarjetas o transferencias reales. Si el método requiere comprobante,
no se permite confirmar el pedido sin referencia; el Administrador revisa el pago
manualmente antes de cambiar el estado.

Los métodos se desactivan mediante el formulario de edición. No se borran:
los pedidos mantienen una copia de las instrucciones, requisito de comprobante
y dirección de entrega que tenían al comprarse, aunque esos registros cambien.

### Contrato de la API

Los cuerpos de escritura usan JSON. Se conserva la cookie de sesión del proyecto.
Los listados de pedidos/soporte usan `pagina`, devuelven `datos`, `pagina`, `total`
y `por_pagina`, y admiten el filtro `estado`. Las consultas privadas usan
`Cache-Control: no-store`.

| Método | Ruta | Acceso |
|---|---|---|
| GET | `/api/metodos-pago` | Público: métodos activos |
| GET | `/api/metodos-pago/admin` | Administrador con `gestionar_metodos_pago`: todos |
| POST / PUT | `/api/metodos-pago` / `/api/metodos-pago/:id` | Administrador con `gestionar_metodos_pago` |
| GET | `/api/pedidos/configuracion` | Cliente con `crear_pedidos` |
| POST | `/api/pedidos` | Cliente con `crear_pedidos` |
| GET | `/api/pedidos` / `/api/pedidos/:id` | Cliente con `consultar_pedidos`: propios; Administrador con `gestionar_pedidos`: todos |
| PATCH | `/api/pedidos/:id/comprobante` | Cliente con `crear_pedidos`: pedido propio pendiente |
| PATCH | `/api/pedidos/:id/estado` | Administrador con `gestionar_pedidos` |
| POST | `/api/soporte` | Público: crear solicitud Pendiente |
| GET | `/api/soporte/mios` | Cliente: sus solicitudes |
| GET | `/api/soporte` | Administrador con `gestionar_soporte` |
| PATCH | `/api/soporte/:id/seguimiento` | Administrador con `gestionar_soporte` |
| GET | `/api/notificaciones` | Cliente con `consultar_pedidos`: propias; Administrador con `consultar_notificaciones`: todas |

Las notificaciones admiten `pagina`, `pedido_id`, `soporte_id` y `tipo` y devuelven
30 registros por página. Los pedidos y solicitudes devuelven 20 por página.
Las solicitudes de visitantes no exponen su historial públicamente por correo o
identificador; su seguimiento privado se consulta desde administración.

Ejemplo de compra (sustituye los identificadores por los de tu cuenta e inventario):

```json
{
  "clave_compra": "una-clave-unica-de-al-menos-16-caracteres",
  "direccion_envio_id": "000000000000000000000801",
  "metodo_pago_id": "000000000000000000001101",
  "productos": [
    { "inventario_id": "000000000000000000000601", "cantidad": 1 }
  ],
  "comprobante": "referencia-opcional"
}
```

El servidor toma el usuario de la sesión, verifica que la dirección sea propia
y esté activa, que el método esté activo y que los productos sean visibles.
Solo recibe identificadores de variante y cantidades: nombres, precios y totales
se obtienen de MongoDB. Los cálculos usan centavos enteros y se guardan como
Decimal128. Los importes de las respuestas conservan el formato
`{ "$numberDecimal": "27500.00" }`, que la interfaz convierte para mostrarlos.
Se aceptan hasta 20 variantes diferentes y de 1 a 99 unidades enteras por variante.

`clave_compra` identifica un intento. Reintentar el mismo cuerpo con esa clave
recupera el pedido anterior sin descontar más stock ni duplicar su aviso; usar
la clave para otra compra devuelve 409. El navegador conserva la clave del
intento hasta recibir la confirmación. Si se pierde la conexión, consulta
Mis pedidos antes de generar una compra distinta.

Para actualizar el estado de un pedido:

```json
{
  "estado": "confirmado",
  "estado_esperado": "pendiente",
  "comentario": "Pago revisado por administración"
}
```

### Inventario y estados de pedido

| Operación | Disponible | Reservado |
|---|---|---|
| Generar pedido Pendiente | Resta las unidades | Suma las unidades |
| Confirmar el pago | Sin cambio | Resta las unidades, que pasan a vendidas |
| Cancelar Pendiente o vencer la reserva | Devuelve las unidades | Resta las unidades |
| Cancelar Confirmado | Devuelve las unidades vendidas | Sin cambio |
| Enviar / entregar | Sin cambio | Sin cambio |

Estados permitidos:

- Pendiente → Confirmado, Cancelado o Expirado automáticamente.
- Confirmado → Enviado o Cancelado.
- Enviado → Entregado.
- Entregado, Cancelado y Expirado son finales.

Las operaciones se serializan dentro de una instancia Node y cada movimiento
usa una actualización condicional de MongoDB para impedir cantidades negativas.
Si falla una línea, el guardado del pedido o el registro de notificación, se
intenta revertir los movimientos ya realizados. Si esa compensación también
falla se informa 503 y se pide revisión administrativa, sin afirmar éxito.

El mantenimiento de inventario no permite modificar manualmente las reservas,
borrar una variante con pedidos activos ni cambiar su producto, SKU, talla/color.
Los movimientos actualizan `__v` para que una edición administrativa simultánea
no sobrescriba los datos con una versión anterior.

Los pedidos antiguos sin `reserva_estado` se tratan como `sin_control`: actualizar
su estado no reconstruye ni altera inventario histórico. Los pedidos nuevos sí
usan el flujo completo. No se migraron ni borraron los datos de ejemplo.

**Alcance de consistencia:** este flujo es para el servidor local de una sola
instancia que usa el proyecto. La compensación permite recuperarse de errores
normales mientras el proceso está activo, pero no constituye una transacción
multi-documento ante un cierre abrupto o una pérdida de conectividad ambigua.
No ejecutes varias instancias del API contra esta base. Una garantía atómica para
producción requeriría un replica set con transacciones y un mecanismo persistente
de procesamiento. Se conserva el aviso de fallo de auditoría del Integrante 1.

### Soporte y notificaciones

El formulario público recoge nombre, correo, tipo, asunto y mensaje y fuerza
`pendiente` aunque se envíe otro estado. Asigna un ObjectId como número de
solicitud. Una sesión válida asocia el ticket a esa cuenta; nunca se confía en
un `usuario_id` recibido en el cuerpo. Se limita a 10 envíos por IP en 15 minutos.

El seguimiento administrativo exige comentario y permite Pendiente → En proceso
→ Resuelta o resolver directamente. Se pueden añadir aclaraciones a una solicitud
resuelta manteniendo ese estado. Cada comentario conserva fecha y usuario.
No existe DELETE de pedidos, solicitudes o notificaciones.

Crear un pedido, registrar su comprobante, cambiar su estado, crear soporte o
agregar seguimiento registra automáticamente un aviso en
`historial_notificaciones`, con las referencias correspondientes. Los avisos nuevos
usan `canal: "sistema"` y `estado: "generado"`. Son avisos internos, **no correos
marcados como enviados**; no se requiere SMTP para este módulo. Los avisos antiguos
con canal correo se conservan sin cambiar su estado. La creación/edición de pagos
y las acciones administrativas sobre pedidos/soporte se agregan a la bitácora.

### Pruebas del módulo

```powershell
cd backend_api
npm test
```

El conjunto completo incluye las pruebas anteriores y `test/comercio.test.js`.
Este último crea una base `TicoStuff_Comercio_Pruebas_` con identificador aleatorio
y la elimina al terminar, sin usar la base del proyecto. Comprueba permisos,
propiedad de direcciones/pedidos, precios calculados por el servidor, centavos,
reintentos y compras concurrentes, reserva, comprobante, confirmación, envío,
entrega, cancelación, vencimiento, compensación ante fallos, protección del
inventario, solicitudes públicas, resolución e historial de notificaciones.
