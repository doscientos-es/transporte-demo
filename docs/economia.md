# Cómo se calcula el margen en Tramo

Las tarifas, facturas, gastos y previsiones se guardan en la misma sesión local que las expediciones. Los importes se expresan en céntimos de euro, las distancias en kilómetros y las duraciones en minutos, salvo el campo de horas del presupuesto. La aplicación redondea cada importe monetario al céntimo. La presentación utiliza el formato español.

## Precio de una expedición

El presupuesto toma la tarifa por kilómetro del cliente y los parámetros del tipo de vehículo solicitado. Calcula un coste de vehículo por distancia, carburante por litros y precio por litro, trabajo por horas y tarifa del conductor, espera prevista y peajes. El kilometraje incluye la vuelta en vacío. Si se ajustan las distancias se vuelven a estimar las horas, a menos que el comercial las haya fijado manualmente.

La estimación horaria redondea a cuartos de hora. Usa 35 km/h en furgoneta para trayectos de menos de 80 km y 72 km/h en el resto, más un tiempo de servicio de 21 o 60 minutos respectivamente según el vehículo. En camiones añade una provisión de 45 minutos por cada tramo adicional de 4,5 horas de conducción. Sirve para calcular un presupuesto. La planificación del conductor y la comprobación de sus tiempos son operaciones distintas.

| Magnitud | Cálculo |
| --- | --- |
| Transporte | Unidades pactadas por precio unitario. Las opciones son km en carga, importe fijo, paradas, palés, toneladas o m³. |
| Venta antes de IVA | Transporte más recargo de urgencia sobre el transporte, peajes, espera prevista y otros suplementos. |
| Beneficio | Venta menos coste. |
| Margen | Beneficio dividido entre venta. Si no hay venta se muestra un guion. |
| Precio objetivo | Coste dividido entre uno menos el margen deseado. Se redondea hacia arriba para alcanzar el objetivo. |

El editor permite revisar las alternativas y guardar un borrador con pérdidas. Para compartir la oferta exige una venta que cubra el coste estimado. Aplicar el precio objetivo convierte la oferta a importe fijo y deja los suplementos separados. El cliente recibe el presupuesto con su referencia original, sin ver la estructura interna de costes.

## Qué cambia después de la entrega

En cada expedición se conserva el coste previsto. El cálculo de ejecución descuenta del presupuesto las previsiones de combustible y peaje, añade los tickets de esas categorías o repone su previsión si faltan, y agrega los demás gastos y la espera extraordinaria. Los gastos en revisión ya computan como previsión. Aprobarlos o reembolsarlos mantiene el coste y rechazarlos retira su imputación. La venta de un intento fallido o una devolución es cero y sus costes se mantienen.

Un gasto con expedición se imputa a esa referencia. Un ticket de ruta se reparte entre las expediciones vinculadas, según los importes previstos de combustible, peajes o coste total según la categoría. Cuando no existe base, el reparto es a partes iguales. El cálculo usa diferencias entre cuotas acumuladas redondeadas, de forma que cada céntimo del ticket se asigna una sola vez. Un reembolso liquida el anticipo del conductor y no vuelve a sumar el gasto.

El consumo por vehículo utiliza repostajes aprobados o reembolsados. Entre dos llenados completos con kilometrajes crecientes se suman los litros y el coste de las compras posteriores al primero, incluidas las parciales y el último llenado. Sin una distancia comprobable se omite el indicador. El coste de carburante por km se distingue del coste total por km de la ruta.

La espera extraordinaria se valora a la tarifa horaria del conductor asignado. Una espera de más de una hora pendiente de revisión retiene la expedición antes de facturar. La sugerencia comercial es de 40 € por hora o fracción tras la primera hora, con un máximo de diez tramos. Administración puede asumir el coste o introducir un importe distinto y confirmar que hay acuerdo con el cliente. El suplemento aparece como una línea propia en la factura. Es una propuesta comercial editable y no determina una indemnización legal. Las referencias normativas se recogen en [Operativa española y europea](./operativa.md).

## Facturar y cobrar

Una entrega es facturable si la cantidad justificada coincide con la pedida, existe firma o fotografía, hay precio y no quedan incidencias bloqueantes, esperas por revisar ni otra factura o borrador. El justificante de furgoneta puede acreditar la entrega mediante foto. Los requisitos del formulario de reparto se aplican antes del registro de esa prueba.

Administración puede preparar una expedición o seleccionar varias. Cada combinación de cliente y mes de entrega origina un borrador. El borrador reserva las expediciones. Descartarlo las libera. La emisión vuelve a comprobar referencias e importes, asigna el número definitivo de la serie anual, conserva los datos de facturación y calcula el vencimiento según el plazo del cliente.

Se aplica un IVA del 21 % sobre la base total de cada documento. El abono íntegro invierte la base y la cuota con el mismo redondeo en valor absoluto. Si la factura estaba sin cobrar, ambos saldos quedan compensados. Si se había cobrado, se registra por separado la devolución del importe al cliente. La expedición conserva el vínculo con la factura inicial para impedir una segunda emisión.

Los PDF y la impresión A4 son documentos locales sin validez fiscal. El cálculo usa un único tipo de IVA y cobros completos por transferencia. No gestiona particularidades tributarias de cada operación internacional, cobros parciales, conciliación bancaria ni registro fiscal.

## Interpretar los informes

Rentabilidad selecciona entregas, intentos fallidos y devoluciones por fecha del último justificante disponible o fecha del servicio. Compara con el mismo número de días inmediatamente anteriores. En una ruta en curso el resultado es una previsión. En una ruta terminada utiliza los gastos imputados y las estimaciones que sigan pendientes de justificar.

* **Venta sin IVA** incluye el precio acordado y el suplemento de espera, menos abonos.
* **Facturación** reúne las líneas de documentos emitidos que corresponden a esas expediciones. Los borradores quedan fuera. El periodo se refiere a los servicios, no al día del cobro.
* **Por cobrar y saldo vencido** incluyen IVA. Las devoluciones al cliente se consultan en abonos.
* **Puntualidad** compara la llegada al destino con el fin de la franja. Si no existe hora de llegada, utiliza la hora del último justificante.
* **Simulación de tarifa** aplica la diferencia por km a la distancia en carga de las entregas con ingresos. Conserva los costes, suplementos y servicios fallidos. Busca el menor precio en céntimos que cubra el coste de la selección y, si hay pérdidas, propone una tarifa que permita alcanzar al menos el 5 % de margen cuando esté dentro del intervalo admitido. Es un análisis de sensibilidad que presupone el mismo volumen de actividad.

Al confirmar la revisión se cambia la tarifa base para solicitudes sin presupuesto guardado. Las ofertas ya guardadas, facturas y precios históricos se conservan.

## Comprobaciones

Las pruebas de `src/finance` cubren las cuentas, los permisos documentales y las reglas de negocio. Los recorridos de `tests/finance` verifican la operación en navegador, incluidos los cambios de perfil, recarga, PDF de entrega, ajustes de tarifa y la secuencia completa de cobro y devolución.
