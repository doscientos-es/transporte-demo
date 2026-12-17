# Jornada, reparto y prueba de entrega

Investigación de producto del 17 de diciembre de 2026. Las decisiones de este documento guían el diseño y las pruebas. Las reglas operativas de cada empresa se validarán en el piloto.

## Las dos primeras preguntas del conductor

**¿Dónde paro y qué tengo que hacer allí?** La primera pantalla necesita destino legible, hora prevista, ventana acordada, acceso y mercancía. Una vez en el sitio, hace falta una acción principal para registrar la llegada y una salida clara si hay un problema. El mapa acompaña a la parada activa. La lista conserva el orden completo y lo que ya ha ocurrido.

**¿Qué me queda pendiente al volver?** La ruta puede terminar con mercancía a bordo, palés pendientes, varios justificantes firmados y una entrega que requiere otro intento. El resumen debe separar los resultados. El número de paradas visitadas por sí solo no mide las entregas completas.

En un tráiler importa la secuencia de carga y descarga, la cita de muelle, el remolque, los soportes retornables, las pausas y los gastos de viaje. En una furgoneta con veinte destinatarios importa leer el siguiente portal, encontrar el paquete, resolver una ausencia sin repetir datos y avanzar. El autónomo necesita poder acreditar después qué recibió, qué dejó y qué pagó.

## Qué aporta cada referencia

| Evidencia | Decisión de producto |
| --- | --- |
| [TransGest, aplicación española de conductor](https://gauna.es/app-conductores-transporte/) y [Aseguis, carga completa y paquetería](https://www.aseguis.es/) relacionan la jornada, los portes y los justificantes con la oficina. | Abrir el gasto desde la ruta activa, precargar vehículo y conductor, y mantener la misma referencia al consultar la operación en oficina. |
| [Samsara, rutas asignadas](https://kb.samsara.com/hc/es/articles/360041258291-Ver-iniciar-y-finalizar-rutas) permite revisar la jornada próxima y adjuntar documentos a una parada. | Distinguir la publicación, la salida, la llegada y la entrega. Conservar acceso a instrucciones y documentos durante la parada. |
| [OptimoRoute, recorrido y capturas](https://help.optimoroute.com/hc/en-us/articles/27706123857940-Get-started-with-the-OptimoRoute-Driver-app) separa las acciones en destino y mide la duración del servicio. [Dashdoc Flow](https://help.dashdoc.com/es/articles/9250642-dashdoc-flow-gestiona-la-programacion-de-citas-en-tus-sitios-logisticos) gestiona citas y registra entradas y salidas. | Guardar llegada y finalización para detectar demoras. Diferenciar el tiempo en muelle del tiempo de conducción. |
| [Routific, móvil y reintentos](https://help.routific.com/en/articles/16-using-the-routific-mobile-app) distingue un intento fallido de volver a pasar más tarde. | Ofrecer un segundo intento al final del reparto y conservar la prueba del primero. Si hace falta cambiar la fecha, trasladar el servicio a planificación. |
| [Onfleet, vídeo de inicio](https://support.onfleet.com/hc/en-us/articles/23389034624276-Driver-App-Getting-Started-Video), [pruebas](https://support.onfleet.com/hc/en-us/articles/10348848090644-Proof-of-Delivery) y [motivos de cierre](https://support.onfleet.com/hc/en-us/articles/9382652814228-Custom-Task-Completion-Reasons) separan el estado que ve el receptor del motivo operativo. | El destinatario necesita una previsión y el siguiente paso. Reservar notas internas, costes e instrucciones de trabajo para quien las gestiona. |
| [Bringg](https://help.bringg.com/docs/about-the-bringg-driver-app-1) contempla rechazos y control de mercancía. [Tookan](https://help.jungleworks.com/knowledge-base/proof-of-delivery-tookan-jungleworks/) permite preparar las evidencias antes de cerrar. | Precargar cantidades previstas. Si hay una diferencia, solicitar el motivo, mostrar el saldo y conservar las evidencias junto al intento. |
| [OptimoRoute, verificación de códigos](https://help.optimoroute.com/hc/en-us/articles/27517079051668-Scan-barcodes-for-proof-of-delivery) compara la lectura con el pedido esperado. La [API de detección de códigos](https://developer.mozilla.org/en-US/docs/Web/API/BarcodeDetector) tiene soporte desigual entre navegadores. | Mostrar el identificador comprobado. Un código ajeno requiere corrección. Ofrecer una alternativa local sin depender de permisos de cámara. |
| [Dashdoc, formación en vídeo para conductores](https://help.dashdoc.com/es/articles/1058356-formacion-para-conductores-video-y-documentacion-para-imprimir) y [gestión de palés](https://help.dashdoc.com/fr/articles/15041484-secteur-transport-de-palettes-optimisez-votre-gestion-et-tracabilite) tratan la firma y los intercambios de soportes. | Registrar cuántos palés se recuperan y hacer visible el saldo al cerrar la entrega. Conservar la firma junto a las cantidades finales. |

## Dónde falla el trabajo real

Las reseñas públicas son indicios individuales y no permiten estimar frecuencias. En [OptimoRoute Driver](https://play.google.com/store/apps/details?id=com.optimoroute.optimoroute) se describen discrepancias al reconocer la proximidad al destino. En [Samsara Driver](https://play.google.com/store/apps/details?hl=es&id=com.samsara.driver) aparece el caso de un vehículo próximo que no se puede seleccionar. En [Onfleet Driver](https://play.google.com/store/apps/details?id=com.onfleet.driver.app) se mencionan el consumo de datos y la dificultad de seguir paradas que dejan de aparecer.

En un polígono, la dirección postal puede llevar a la fachada mientras el muelle está en otra calle. La acción de llegada será manual y la dirección incluirá referencias de acceso. El conductor podrá consultar el historial y distinguir un trabajo completado de una reasignación. La demostración utiliza posiciones de las paradas y datos locales. Una sesión en otro dispositivo necesitaría sincronización antes de operar sobre los mismos registros.

## Límites y seguridad en España

- **Uso del teléfono.** La [Ley de Tráfico, artículo 13](https://www.boe.es/buscar/act.php?id=BOE-A-2015-11722#a13) limita el uso de dispositivos durante la conducción. Diseñar la interacción con el vehículo estacionado. Abrir la navegación externa solo por voluntad del conductor, sin compartir el nombre, las notas o el teléfono del destinatario.
- **Carga en el muelle.** La [LOTT, disposición adicional decimotercera](https://www.boe.es/buscar/act.php?id=BOE-A-1987-17803#da) restringe la participación del conductor en carga y descarga en España para vehículos de más de 7,5 t de masa máxima autorizada, con excepciones. En larga distancia, pedir que confirme lo que el muelle ha cargado o descargado. Evitar instrucciones de manipulación física.
- **Paralizaciones y reservas.** Los artículos 22 y 60 de la [Ley 15/2009](https://www.boe.es/buscar/act.php?id=BOE-A-2009-18004) justifican documentar la puesta a disposición, el fin de las operaciones y las diferencias o daños. Una demora merece revisión, sin generar automáticamente un derecho de cobro. La conformidad con una recepción parcial debe indicar la cantidad y la reserva en el propio justificante.
- **Pausas.** Según el [Reglamento 561/2006, artículos 2, 3 y 7](https://eur-lex.europa.eu/legal-content/ES/ALL/?uri=CELEX%3A02006R0561-20241231) y la [Autoridad Laboral Europea](https://www.ela.europa.eu/assets/lcv2026/index.html), en el ámbito general de mercancías se consideran conjuntos de más de 3,5 t y, desde el 1 de julio de 2026, de más de 2,5 t para transporte internacional o cabotaje, con excepciones. La referencia habitual tras 4 h 30 min de conducción es una pausa de 45 minutos, fraccionable en al menos 15 y después al menos 30. Una espera en muelle no se convierte automáticamente en una pausa. Evitar un contador universal de tacógrafo para el reparto ligero nacional. Las previsiones de esta aplicación carecen de valor de certificación.

## Aplicación al diseño y a las pruebas

[Apple](https://developer.apple.com/design/human-interface-guidelines/buttons) recomienda áreas táctiles amplias y [pestañas con etiquetas estables](https://developer.apple.com/design/human-interface-guidelines/tab-bars). [Uber](https://www.uber.com/cz/en/blog/building-a-scalable-and-reliable-map-interface-for-drivers/) expone cómo separar el mapa de sus controles para evitar conflictos. En móvil se propone una barra inferior breve, botones de al menos 44 píxeles de área táctil y una única acción principal por etapa. Un detalle largo debe poder desplazarse sin tapar la firma con el teclado.

Del flujo de la aplicación de autocares se conserva el filtro de servicios publicados y la asociación directa del ticket al viaje. Su agenda decide qué servicios han pasado usando la hora prevista. En mercancías, el reloj por sí solo nunca prueba una entrega. De la plataforma de recogidas interesa el paso de revisar las cantidades antes de firmar. De la aplicación de gestión y el panel interno, los accesos inferiores por perfil y el respeto de las áreas seguras.

Pruebas que deben guiar la revisión comercial:

1. Asignar al conductor correcto, comprobar que el borrador queda oculto y publicar. Cambiar de perfil y recargar tras la llegada.
2. Intentar escanear un bulto ajeno. Resolver una falta de unidades con una reserva antes de entregar el teléfono a quien firma.
3. Registrar una ausencia con evidencia y volver al final de la ruta. Verificar que se conserva el primer intento y que la entrega posterior no duplica el importe.
4. Registrar palés recibidos y devueltos, una pausa y un ticket. Revisar el saldo, los tiempos y la repercusión del gasto desde oficina.
5. Hacer la prueba en móvil estrecho, en apaisado y con ratón. Comprobar el foco al cerrar una hoja, los errores de fichas incompletas, la firma y la vuelta a la lista.
