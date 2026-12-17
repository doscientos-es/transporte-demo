# Registro de desarrollo · DEV-226

Proyecto independiente en clients/transporte-demo. Alcance completo de aplicación local en español, seis perfiles y un seguimiento reducido para destinatario, datos sintéticos, seis recorridos, verificación y publicación estática. Se preserva el repositorio de la aplicación de autocares.

| Fase | Estado |
| --- | --- |
| 1. Investigación | Fuentes, referentes de producto y documentación oficial revisados. Ver [investigación](research.md) y anexos. |
| 2–3. Producto y diseño | Tramo Logística. La referencia viaja de la solicitud a la factura. Las rutas pueden agrupar expediciones. Se distingue cada intento de entrega. Perfil, navegación y acciones según el trabajo. |
| 4. Base | React, TypeScript, Vite, pnpm, TanStack Router, componentes Doscientos, datos de prueba relativos a Madrid, IndexedDB y sincronización local. |
| 5. Ciclo | Implementados bandeja, formulario, presupuestos, asignación en el dominio, conducción y entrega con pruebas, documentos y facturación. En integración la planificación visual y el portal. |
| 6–7. Módulos | Panel de control, mapas con red viaria local, gastos, administración, informes, control de presentación y motor de simulación. En desarrollo fichas de recursos, clientes, portal, tráfico e incidencias. |
| 8–11. Revisión | Verificados con navegador el acceso, el panel, generación de documentos y la jornada móvil. Pendientes las tres pasadas de conjunto y la matriz completa en 360, 390, 430, 768, 1024, 1366, 1440 y 1920 px. |
| 12. Publicación | Repositorio privado creado, tarea DEV-226 en curso, rama propia y primeras entregas subidas. Verificar restricciones del plan de Vercel, PR, producción pública y restauración en limpio. |

## Decisiones y comprobaciones durante el desarrollo

- Los importes se expresan en céntimos. La hora está controlada por la sesión de operaciones. Cada pestaña conserva su propio perfil para alternar entre oficina, conductor y cliente.
- No se piden permisos de geolocalización ni se contacta con destinatarios. Las capas locales y el grafo de carreteras permiten recorrer la red sin consultar un proveedor durante la presentación.
- Pruebas iniciales positivas de agrupación de cargas, separación de rutas, selección de relevo, retorno compatible, evolución de paradas y justificantes. En móvil se cubren la recogida publicada, los veinte destinos de reparto, el reintento, la firma, las fotos, la lectura de tickets y la recarga.
- Próximas verificaciones de conjunto. Acceso por enlace, cambios de perfil, filtros, selección de recursos, continuidad hasta el cobro, coherencia entre indicadores y fichas, instalación y recuperación sin red. Registrar resultados reproducibles, inventario, capturas y guion antes del cierre.