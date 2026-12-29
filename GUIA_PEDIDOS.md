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
5. Paga con **tarjeta (Webpay Plus)** o **transferencia** (esta solo aparece si hay cuenta bancaria configurada).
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

## Webpay: de prueba a pagos reales

Hoy está en **modo prueba** (`TBK_ENV: "integracion"` en `wrangler.jsonc`): no cobra dinero real y el sitio lo avisa.
Tarjeta de prueba: VISA `4051 8856 0044 6623`, CVV `123`, cualquier fecha futura; si pide RUT y clave: `11.111.111-1` / `123`.

Para cobrar de verdad:
1. Contratar **Webpay Plus** con Transbank (código de comercio) y completar la validación de integración en transbankdevelopers.cl para recibir la **API Key** de producción.
2. En Cloudflare agregar los secretos `TBK_COMMERCE_CODE` y `TBK_API_KEY`.
3. Cambiar `"TBK_ENV": "integracion"` por `"produccion"` en `wrangler.jsonc`.

## Operación diaria (hoja Pedidos)

Cambia la columna **Estado** con la lista desplegable:
`pagado` / `pendiente_transferencia` → `transferencia_confirmada` → `en_preparacion` → `listo_para_retiro` o `en_camino` → `entregado` (o `cancelado`).
Los pedidos con tarjeta de prueba dicen **Tarjeta (PRUEBA)** y el correo lleva **[PRUEBA]**.
Para devolver un pago con tarjeta se anula desde el portal de Transbank.

## Archivos

- `src/worker.js` — servidor de pedidos (Cloudflare Worker)
- `wrangler.jsonc`, `.assetsignore` — configuración de Cloudflare (qué se publica y qué no)
- `assets/js/cart.js` — carrito, entrega, recomendados y pago
- `reservas-apps-script/Codigo.gs` — planilla: reservas y pedidos
