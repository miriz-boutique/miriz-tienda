# Automatizaciones de MIRIZ (Make)

Cinco escenarios hechos en Make (no-code) para la tienda MIRIZ. Cada archivo `.blueprint.json` se puede importar en Make (Crear escenario → ⋮ → Import blueprint) para ver el flujo completo.

| # | Escenario | Qué hace | Estado en Make |
|---|-----------|----------|----------------|
| 1 | `miriz-pedido-confirmado` | Webhook recibe el pedido desde la tienda. Un router separa por estado (Confirmado, Enviado, Entregado): registra el pedido en Google Sheets y envía el correo de cada estado a la clienta. Un segundo router envía el aviso interno al equipo (total ≥ S/ 200 o ≥ 3 prendas). | **Activo** |
| 2 | `miriz-bienvenida-clientas` | Webhook recibe el registro de una clienta nueva, agrega una fila en Google Sheets y envía el correo de bienvenida. | **Activo** |
| 3 | `miriz-alertas` | Webhook recibe un aviso y un router envía el correo correspondiente al equipo: stock bajo, problema o aviso. | Diseñado, apagado |
| 4 | `miriz-resumen-ventas` | Cada 15 minutos busca filas en Google Sheets, las junta con un agregador de texto y envía un resumen de ventas por correo. | Diseñado, apagado |
| 5 | `integration-google-sheets` | Cada día a las 10:00 busca filas en Google Sheets, las agrega en un texto y envía el resumen por correo. | Diseñado, apagado |

**Por qué solo dos están activos:** el plan gratuito de Make permite como máximo 2 escenarios activos a la vez. Los otros tres están construidos y guardados, pero apagados.

## Datos que se quitaron para publicar

Para que el repositorio sea público, en los blueprints se reemplazó el correo del equipo por `correo-del-equipo@ejemplo.com` y el ID de la hoja de Google Sheets por `ID_DE_LA_HOJA_MIRIZ_PEDIDOS`. Los blueprints no incluyen el enlace del webhook ni claves de acceso. Para usarlos hay que conectar una cuenta de Google propia y poner el correo y la hoja que correspondan.

## Uso de IA

Los escenarios se diseñaron y probaron con apoyo de Claude (Anthropic). Los pedidos de prueba quedaron registrados en la hoja "MIRIZ · Pedidos".
