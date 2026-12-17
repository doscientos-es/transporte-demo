# Cartografía de Tramo

## Qué puede enseñar tráfico

Tramo sitúa las paradas en un catálogo local de zonas logísticas. Los nombres de los municipios son reales. Una zona identifica un punto de acceso aproximado, sin geocodificar los nombres de las empresas, domicilios ni teléfonos. El itinerario de Barcelona recorre veinte puntos distintos. Barcelona, Madrid y el corredor hacia Perpiñán y Montpellier permiten mostrar reparto urbano, líneas nacionales y transporte transfronterizo.

La capa de vías, la posición, el recorrido y los controles se procesan en el navegador. El estado operativo controla el progreso de cada vehículo. La reproducción del mapa permite recorrer la geometría sin reescribir el historial de entregas. La aplicación no solicita permiso de ubicación. Cualquier apertura del navegador externo depende de una acción de la persona que conduce.

Las distancias y las posiciones son estimaciones para planificación comercial. La red simplifica la geometría y los tiempos, emplea velocidades de referencia por tipo de vía y carece de información de circulación en tiempo real. Antes de usarla para conducción real se necesitarían cartografía homologada para mercancías, restricciones de altura, masa y gálibo, giros, zonas de bajas emisiones, cierres y validación de accesos.

## Decisiones de diseño

- El [sistema de mapas de Uber](https://base.uber.com/6d2425e9f/p/65f6bf) distingue la cartografía, los elementos operativos y los controles. En Tramo la flota está por encima de las etiquetas y el vehículo seleccionado tiene prioridad. Las posiciones próximas se agrupan para evitar que un vehículo tape a otro.
- [Uber describe cómo adapta el encuadre a los paneles](https://www.uber.com/be/en/blog/building-a-scalable-and-reliable-map-interface-for-drivers/). El mapa reserva espacio para controles y avisos al ajustar la ruta. Se puede volver a encuadrar después de explorar.
- [Google Maps adapta el detalle al nivel de zoom](https://mapsplatform.google.com/resources/blog/next-generation-of-cloud-based-maps-styling-now-generally-available-with-new/). En una línea nacional destacan las ciudades y carreteras principales. Al entrar en el reparto se ven barrios, calles, parques y números de parada.
- La aplicación de autocares carga teselas externas y consulta itinerarios cuando hay red. Para Tramo se generan recursos estáticos propios a partir de datos abiertos. La [política del servidor de teselas de OpenStreetMap](https://operations.osmfoundation.org/policies/tiles/) excluye la descarga masiva para trabajar sin conexión.

## Fuentes y licencias

- La base vectorial de costas, fronteras, áreas urbanas, localidades, ríos, lagos y carreteras de contexto procede de [Natural Earth a escala 1:10 millones](https://www.naturalearthdata.com/downloads/10m-cultural-vectors/). Sus datos se publican en [dominio público](https://www.naturalearthdata.com/about/terms-of-use/).
- Las vías y geometrías de los recorridos proceden de © [colaboradores de OpenStreetMap](https://www.openstreetmap.org/copyright), disponibles bajo la [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). Se utilizan los extractos públicos de [España](https://download.geofabrik.de/europe/spain/index.html) y [Languedoc-Roussillon](https://download.geofabrik.de/europe/france/languedoc-roussillon.html) distribuidos por Geofabrik. La base viaria derivada conserva la misma licencia y se distribuye junto a la aplicación. La licencia se aplica a estos datos cartográficos.
- El relieve se deriva del modelo de elevación [ETOPO 2022 de NOAA/NCEI](https://doi.org/10.25921/fd45-gt74) con celdas de 15 segundos de arco. Tramo agrega celdas y calcula la sombra del terreno para ayudar a leer los corredores.
