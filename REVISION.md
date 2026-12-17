# Revisión de competidores-react

Fecha: 17/12/2026. Revisión hecha leyendo el código (~2.000 líneas de TypeScript). No se ejecutó la web part ni se compiló: lo que no se verificó está marcado.

Proyecto: web part SPFx 1.23.2 con React 17 que muestra y edita la lista "Competidores Nacionales" y consulta la lista "Cronología Pública 2018–2026".

## Qué pienso

La base es buena y está ordenada: servicios, modelos y transformación de datos separados de la interfaz, validación con `zod`, tipos estrictos, componentes por carpeta con estilos propios.

Tiene tres problemas de fondo:

- Hay bugs reales en el alta y la edición.
- Aprovecha poco los datos. La Cronología tiene unos 340 hitos limpios, con montos, adjudicatarios y resultados de Dienst, y casi no se usan.
- Quedan restos de la plantilla y poca robustez ante errores, permisos y accesibilidad.

## Bugs (lo primero a arreglar)

1. **La detección de duplicados no frena nada.** En `FormularioCompetidor.tsx:166-171` se marca el error "Ya existe otro competidor con ese nombre", pero falta un `return`: sigue y guarda igual.
2. **El chequeo de duplicados solo mira 100 registros.** `existeCompetidor` (`ServicioCompetidores.ts:147`) usa `$top=100` sin paginar y hoy hay 124 fichas. Con el punto 1, la protección contra duplicados es hoy prácticamente nula.
3. **Fecha fija en el encabezado.** "Última actualización: 22 de oct de 2026" está escrita a mano (`CompetidoresNacionales.tsx:204`). Debería calcularse con el máximo de `UltimaVerificacion`.
4. **Los hitos sin fecha rompen el orden de la cronología.** `new Date('')` da `NaN` y el `sort` queda inconsistente (`CompetidoresNacionales.tsx:76`). Hay unos 16 hitos sin fecha.
5. **La carga de datos falla en silencio.** Si SharePoint da error, el catálogo queda vacío, sin mensaje y sin indicador de carga (solo hay `console.error`). Además las dos listas se piden una detrás de otra, cuando podrían ir juntas con `Promise.all`.
6. **El borrado es permanente.** `eliminarCompetidor` usa `X-HTTP-Method: DELETE`. Conviene `recycle()` para mandarlo a la papelera. Además, la Cronología apunta a los competidores con columnas de búsqueda, así que borrar una ficha puede dejar hitos huérfanos.
7. **Paginación sin verificar.** `consultarLista` busca `@odata.nextLink`, pero según el formato de respuesta SharePoint a veces lo llama `odata.nextLink`. Si fallara, solo se verían 100 competidores y 100 hitos. Comprobar en el navegador.

## Mejoras de producto

- **Usar la Cronología en el análisis de mercado** (lo que más valor agregaría). Hoy el panel solo cuenta tipo, mercado y perfil. Se podría ver quién gana más licitaciones, montos adjudicados por año, cuántas veces compitió cada empresa contra Dienst y con qué resultado, y los organismos más activos.
- **Enriquecer la ficha.** `DetalleCompetidor` muestra fecha, organismo y objeto, pero ya se descargan y no se usan el número de proceso, la fuente y el monto. Falta indicar si la empresa fue adjudicataria o solo participante, un enlace a la fuente, el logo y el estado del análisis.
- **Filtros y búsqueda.** Hoy solo filtra por nombre y tipo de actor, con 8 tarjetas por página (16 páginas). Agregar filtros por perfil, alcance, mercado y evidencia, y orden elegible. La búsqueda no ignora tildes ("alfamedica" no encuentra "Alfamédica"); `normalizarNombres` ya existe y el panel de edición sí lo usa.
- **Permisos.** Cualquiera que vea la página ve el "Panel de Edición" con alta, modificación y borrado. SharePoint rechaza la escritura sin permiso, pero el botón no debería aparecer (`pageContext.web.permissions`).
- **Exportar a Excel o CSV** lo que se está filtrando.
- **Tema oscuro.** Se guarda `isDarkTheme` pero los estilos no lo usan.

## Calidad del código

- **Sitio y listas fijos en el código.** `sitio = 'https://dienstar.sharepoint.com'` y los GUID de las listas (`ServicioCompetidores.ts:15-19`). Tomar el sitio de `this.context.pageContext.web.absoluteUrl` y poner las listas en el panel de propiedades.
- **Formulario de 615 líneas muy repetidas.** Cada campo repite el bloque de `dispatch`. Un helper `cambiar(campo, valor)` y un componente `Campo` lo reducirían a menos de la mitad.
- **Las opciones de los desplegables se piden una por una** (seis consultas seguidas cada vez que se abre el formulario). Pedirlas juntas y guardarlas en memoria.
- **El perfil se guarda como texto unido con " · " y luego se vuelve a separar** en el panel de estadísticas. Es frágil: mantener un arreglo.
- **`actualizarCompetidores(id)` ignora el parámetro** y siempre vuelve a la página 1.
- **36 `console.log/error`.** Uno imprime en consola el JSON completo enviado a SharePoint (`ServicioCompetidores.ts:115`). Quitarlos o dejar un solo registrador.
- **Código comentado** en `existeCompetidor`.
- **Typo en un encabezado:** `'application/json;odata.metada=none'` en `actualizarCompetidor`. Hoy no rompe nada.
- **El panel de edición no usa `createPortal`** como los otros dos, y ninguno de los tres cierra con Escape ni maneja el foco.
- **Accesibilidad.** Los grupos de casillas de perfil y alcance usan `<label>` sin asociar (mejor `fieldset` y `legend`). Los botones de filtro no indican cuál está activo. Los errores del formulario no están vinculados a su campo.
- **`@microsoft/sp-http` no figura en `package.json`.** Se importa y compila por una dependencia indirecta; declararlo.
- **`<   strong>` en `DetalleCompetidor.tsx:146`.** Funciona, pero es un descuido de formato.

## Restos de la plantilla y mantenimiento

- **Sin pruebas.** El script de compilación corre `heft test` pero no hay ningún archivo de prueba. Las funciones puras son ideales para empezar: `normalizarNombres`, los `transformar*` y los conteos del panel de estadísticas.
- **Restos de plantilla.** `README.md` vacío. Metadato del paquete "competidores-react description" y desarrollador vacío. La web part tiene propiedades sin uso (`description`, `environmentMessage`, `userDisplayName`) y las imágenes `welcome-*.png`.
- **Dos versiones.** `package.json` dice `0.0.1` y la solución `1.0.1.3`.

## Orden recomendado

1. Corregir los bugs 1 a 5 (cambios chicos y de bajo riesgo).
2. Agregar estado de carga y de error, y ocultar la edición a quien no tiene permiso.
3. Usar la Cronología: ficha enriquecida y un panel nuevo de rendimiento frente a Dienst.
4. Filtros, búsqueda sin tildes y exportación.
5. Limpieza: configuración, formulario, consola, pruebas y README.

## Contexto útil para quien retome esto

- Las dos listas son de SharePoint, sitio `dienstar.sharepoint.com`. Competidores Nacionales: `74bfdf59-3ba2-420e-950d-d048a4d4b7a9`. Cronología: `b06863ce-2dc8-4388-992a-f9daa27b006e`.
- Hoy Competidores tiene 124 fichas (Ids hasta 126) y la Cronología 343 hitos.
- Nombres internos de columnas que conviene respetar: `FortaliezaPrincipal` (con "i"), `NivelEvidencia` en Competidores y `NivellEvidencia` (con typo) en Cronología, `A_x00f1_o` para Año.
- Los competidores tienen `Web` y `Logo` como campos URL; los logos están en la biblioteca `Assets Competencia/Logos` del mismo sitio.
- Regla de trabajo del dueño: antes de escribir datos en SharePoint se muestra el cambio y se espera autorización. Para cambios en el código del proyecto, mostrar el cambio antes de compilar.
