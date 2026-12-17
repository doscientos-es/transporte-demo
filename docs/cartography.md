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

El pie del mapa enlaza a [los créditos y descargas](../public/maps/licencias.html). Las bases derivadas de OSM están disponibles allí en formato JSON. Se conserva el aviso de licencia al redistribuirlas. El relieve procede de los mosaicos N45W015 y N45E000 de la edición de superficie, con licencia CC0 1.0.

## Alcance del mapa

El catálogo contiene 96 centros o accesos logísticos y 20 destinos de reparto de Barcelona. Cada punto se sitúa en una vía con conexión en ambos sentidos con el resto de la red. Un acceso puede estar en una calle de sentido único. La ida y la vuelta se calculan por separado. El acceso de cada centro es representativo de su zona. La dirección que se escribe en la solicitud identifica la parada para el transportista. No se envía al proveedor cartográfico.

La extracción de España y Languedoc-Roussillon del 16 de diciembre de 2026 contiene, después del filtrado, 4.903.530 nodos y 7.451.026 arcos dirigidos. Se calculan los caminos de menor tiempo estimado entre todos los accesos, se conserva su unión y se agrupan los tramos sin bifurcaciones. La aplicación recibe 4.856 nodos y 8.523 tramos. El código de cálculo respeta los sentidos únicos y los accesos privados indicados en las vías. Las distancias proceden de las longitudes de los tramos antes de simplificar sus formas. El tiempo de coste sirve para elegir el itinerario. La ETA de la expedición procede de la planificación y de los eventos registrados.

En `src/geo/roadbook.json` se incluye una geometría ligera y en `public/maps/red.json` una versión más detallada. Cada fila contiene `[origen, destino, metros, milisegundos, geometría]`. La primera parte del índice corresponde, en orden, a `places` y `barcelonaRound`. Las polilíneas usan diferencias de longitud y latitud en ese orden, con cinco decimales. La versión ligera y los contornos de `src/geo/land.json` permiten mantener la vista si falla una capa de detalle. Se descargan del propio sitio las capas vectoriales de contexto, el relieve, las carreteras y, al acercar el mapa, el detalle urbano de Barcelona o Madrid. Para un punto fuera del catálogo la distancia se estima y se omite la línea si falta un enlace viario.

## Uso y comprobación

El componente `RouteMap` se adapta a la altura y anchura de su contenedor. `selectedId` destaca una ruta y `focusId` la encuadra. `selectedStop` y `onStop` emplean el índice de base cero de la parada. En una ruta larga el modo compacto centra la vista en la parada elegida y sus vecinas. El botón de pantalla completa enseña el itinerario entero. El modo flota permite seleccionar líneas o vehículos y desglosar grupos de marcadores.

Si una capa vectorial falla, se vuelve a trazar el fondo con las vías del propio grafo ligero. El mapa conserva las posiciones, los recorridos y los nombres aunque no se puedan cargar los recursos de `/maps/`. El detalle de calles, las curvas más pequeñas y el relieve requieren sus capas correspondientes.

El cliente ve su origen y su destino. En una ruta de reparto, el vehículo se proyecta en el punto más cercano de la carretera correspondiente a ese envío. Así se explica su avance sin enseñar otros domicilios. El enlace del destinatario usa las localidades como etiquetas y desactiva la reproducción. Se muestra la hora de llegada prevista mientras se puede calcular, la hora real al llegar y la hora del justificante al entregar. Una inmovilización suspende la previsión. Esta distinción entre llegada, franja acordada y entrega sigue el [uso de la ETA en Onfleet](https://support.onfleet.com/hc/en-us/articles/360041257971-Estimated-Time-of-Arrival-ETA).

La aplicación comparte los cambios en el mismo navegador y origen. El enlace público abre la referencia disponible en ese navegador. No hay sincronización de envíos entre dispositivos ni una comprobación de identidad en un servidor. Para publicar expediciones reales haría falta proteger el acceso a los datos en origen y emitir enlaces revocables específicos por entrega.

Se puede arrastrar, ampliar con dos dedos en la vista completa o usar los botones. Con foco en el mapa, las flechas desplazan, las teclas más y menos cambian el zoom y el cero recupera el encuadre. En el mapa integrado, la rueda desplaza la página. Ctrl o Cmd con rueda amplía el mapa. La reproducción está acotada al trayecto ya recorrido y no cambia la jornada.

`pnpm exec vitest run src/geo src/portal` comprueba las 13.340 parejas ordenadas de accesos distintos, el corredor de Zaragoza, el paso a Francia, las rutas activas, la inmovilización y el relevo, el retorno, el reparto de veinte paradas, el encuadre en tres tamaños y la información visible por perfil. `pnpm exec playwright test tests/geo tests/portal` verifica los controles, el fallo de las capas, los enlaces del destinatario, la recarga del portal, la repetición de envíos y la descarga de justificantes. Para una revisión visual conviene abrir el mapa de flota, el reparto de furgoneta y un envío del portal, activar el modo sin conexión después de la primera carga completa y comprobar de nuevo el cambio de vista y el zoom.

## Regeneración opcional

Los recursos preparados están en Git. La aplicación, sus pruebas y el despliegue no dependen de Python ni de una descarga de los proveedores. Para revisar o sustituir las fuentes se pueden reproducir los recursos desde la raíz del proyecto con Node 22.18 o posterior, Python 3.12 y varios GB libres en disco para los originales y los índices temporales. En PowerShell se puede ejecutar esta secuencia.

```powershell
py -3.12 -m venv .tmp/geo-env
$python = ".tmp/geo-env/Scripts/python.exe"
$datos = ".tmp/geo-input"
& $python -m pip install -r scripts/geo/requirements.txt
& $python -B scripts/geo/sources.py $datos
& $python -B scripts/geo/extract.py "$datos/spain.osm.pbf" "$datos/languedoc.osm.pbf"
& $python -B scripts/geo/network.py $datos
& $python -B scripts/geo/roads.py $datos
& $python -B scripts/geo/urban.py $datos
& $python -B scripts/geo/basemap.py $datos
& $python -B scripts/geo/relief.py $datos
pnpm exec vitest run src/geo
```

`sources.py` comprueba los 12 originales por SHA-256 y reutiliza los que ya existen. Las direcciones de los archivos históricos pueden caducar. Si el proveedor sustituye o retira un original, se debe conservar la edición anterior o revisar y documentar la nueva edición y su huella antes de regenerar los datos.

`extract.py` genera dos ficheros NDJSON de trabajo. `network.py` escribe además `entrances.json` con los accesos utilizados y la distancia al punto de partida del catálogo. Al añadir, quitar o mover un centro se debe revisar esa distancia, actualizar las coordenadas del catálogo con el acceso viario, repetir la extracción y la generación, y adaptar las pruebas al nuevo número de parejas. Los originales, los entornos Python y los archivos temporales se quedan fuera del repositorio.
