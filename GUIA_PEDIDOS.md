# Pedidos delivery y retiro en local — guía

## Cómo funciona para el cliente

1. En el menú, cada plato tiene **Agregar**. Arriba aparece una bolsa con el contador y abajo la barra **Ver pedido**.
2. En **Entrega** elige **Delivery** o **Retiro en local**, y **Lo antes posible** o **Agendar** (día y hora, hasta 7 días).
3. El total se calcula solo: **productos + envío**.
   - Retiro en local: envío **gratis**.
   - Delivery: `tarifa base + (km − km incluidos) × precio por km`, con **recargo en hora punta** según la hora de entrega (también si está agendado). Se redondea a la decena.
4. Al pulsar **Continuar al pago** se abre la ventana **¿Le sumamos algo?** con hasta 4 productos recomendados:
   - primero lo que otros clientes pidieron junto a platos como los suyos (historial real de la hoja Pedidos);
   - si aún hay poco historial, complementos de la casa (entradas para compartir, postres, ensaladas);
   - nunca repite algo que ya está en el carro.
5. Paga con **tarjeta (Getnet)** o **transferencia** (esta solo aparece si hay cuenta bancaria configurada).
6. El pedido queda en la hoja **Pedidos** de la planilla y llega un correo al restaurante y otro al cliente, en su idioma.

Los precios, horarios y tarifas siempre los calcula el servidor con `content/site.json` y `content/menu.json`; nadie puede alterarlos desde el navegador. El Menú Ejecutivo no se puede pedir en línea (`"delivery": false`).

## Activar los pedidos reales (una vez)

### 1. Apps Script (planilla de reservas)
1. Abre la planilla → **Extensiones → Apps Script**.
2. Reemplaza todo el código por el de `reservas-apps-script/Codigo.gs`.
3. En `CONFIG`, revisa `CORREO_RESTAURANTE` y `WHATSAPP`, y pega la clave en `SECRETO_PEDIDOS`.
4. Guarda, elige la función **prepararPedidos** y presiona **Ejecutar** (crea la hoja Pedidos y pide permisos).
5. **Implementar → Gestionar implementaciones → ✏️ → Versión: Nueva versión → Implementar.** La URL no cambia.

### 2. Cloudflare
Workers & Pages → **lapasarela-web → Settings → Variables and Secrets → Add**:
- Tipo **Secret**, nombre `PEDIDOS_SECRET`, valor: **la misma clave** del paso 1.3.

Sin esta clave el sitio funciona igual, pero no acepta pedidos (muestra un aviso para escribir por WhatsApp).

## Ajustes (content/site.json → "pedidos" y "banco")

| Campo | Qué es |
|---|---|
| `activo`, `delivery`, `retiro` | encender o apagar pedidos y cada modalidad |
| `horario` | horario de cocina para pedidos por día (`lun`…`dom`), vacío = cerrado |
| `anticipacion_delivery_min` / `anticipacion_retiro_min` | minutos mínimos de preparación |
| `dias_agenda` | cuántos días hacia adelante se puede agendar |
| `pedido_minimo_delivery` | mínimo en pesos para delivery |
| `restaurante_lat`, `restaurante_lng` | ubicación exacta del local (Google Maps: clic derecho sobre el local) |
| `comunas`, `km_max` | zona de reparto |
| `tarifa_base`, `km_incluidos`, `precio_km`, `factor_ruta` | tarifa de envío (factor_ruta convierte línea recta en km por calle) |
| `horas_punta`, `recargo_punta_pct` | horario punta y su recargo |
| `pago_tarjeta`, `pago_transferencia` | medios de pago |
| `banco` | datos para transferencias (sin número de cuenta, la opción no aparece) |

## Pago con tarjeta: Getnet Web Checkout

El cobro con tarjeta usa **Getnet Web Checkout** (Santander). El cliente paga en la página segura de Getnet y vuelve al sitio; además Getnet avisa al servidor (notificación) por si el cliente cierra el navegador.

1. Pedir a Getnet la habilitación de **Web Checkout / comercio electrónico** (es distinto de las máquinas POS). Getnet entrega un **login** y una **secretKey** para pruebas y luego para producción.
2. En Cloudflare (lapasarela-web → Settings → Variables and Secrets) agregar dos **Secret**: `GETNET_LOGIN` y `GETNET_SECRET`.
3. En el formulario de validación de Getnet, indicar como URL de notificación: `https://www.lapasarela.cl/api/getnet/notificacion`
4. Probar en el ambiente de pruebas (`"GETNET_ENV": "test"` en `wrangler.jsonc`) con las tarjetas de prueba de Getnet: VISA `4111 1111 1111 1111` (aprobada) o MasterCard `5367 6800 0000 0013` (rechazada), CVV `123`, vencimiento futuro.
5. Con las credenciales productivas, cambiar a `"GETNET_ENV": "produccion"`.

Mientras falten las credenciales, la opción tarjeta muestra un aviso y el resto del sitio funciona normal. El código de Webpay Plus sigue disponible como alternativa (`"PASARELA": "webpay"`).

## Operación diaria (hoja Pedidos)

Cambia la columna **Estado** con la lista desplegable:
`pagado` / `pendiente_transferencia` → `transferencia_confirmada` → `en_preparacion` → `listo_para_retiro` o `en_camino` → `entregado` (o `cancelado`).
Los pedidos pagados en el ambiente de prueba dicen **Tarjeta (PRUEBA)** y el correo lleva **[PRUEBA]**.
Para devolver un pago con tarjeta se anula desde el portal de Getnet.

## Archivos

- `src/worker.js` — servidor de pedidos (Cloudflare Worker): cotización, recomendador, Getnet y Webpay
- `wrangler.jsonc`, `.assetsignore` — configuración de Cloudflare (qué se publica y qué no)
- `assets/js/cart.js` — carrito, entrega, recomendados y pago
- `reservas-apps-script/Codigo.gs` — planilla: reservas y pedidos
