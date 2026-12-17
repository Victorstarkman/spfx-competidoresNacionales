# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Proyecto

Web part SPFx 1.23.2 (React 17, TypeScript ~5.8, Fluent UI 8, `zod`) que muestra y edita la lista de SharePoint "Competidores Nacionales" y consulta la lista "Cronología Pública 2018–2026". El código, la interfaz y los comentarios están en español. Requiere Node `>=22.14 <23`. El README es la plantilla de Yeoman sin completar.

## Comandos

- `npm start` — `heft start --clean`: servidor local (https, puerto 4321). `config/serve.json` abre el workbench de `https://dienstar.sharepoint.com/_layouts/workbench.aspx`.
- `npm run build` — `heft test --clean --production && heft package-solution --production` (genera el `.sppkg` en `sharepoint/solution`).
- `npm run clean` — `heft clean`.
- Lint: ESLint 9 con `eslint.config.js` (config de SPFx); no hay script de npm, usar `npx eslint src`.
- No hay tests escritos; `heft test` solo compila y corre lo que exista.

## Arquitectura

Una única web part (`src/webparts/competidoresNacionales`). `CompetidoresNacionalesWebPart.ts` solo monta `components/CompetidoresNacionales.tsx` pasándole `spHttpClient` por props.

`CompetidoresNacionales.tsx` es el contenedor: guarda todo el estado (competidores, antecedentes, búsqueda, filtro por tipo de actor, paginación de 8 por página, qué paneles están abiertos) y hace el filtrado, ordenado y paginado en el cliente. Los demás componentes (`TarjetaCompetidor`, `DetalleCompetidor`, `PanelEdicion`, `FormularioCompetidor`, `ConfirmarEliminacion`, `PanelEstadistica`) reciben datos y callbacks por props; cada uno vive en su carpeta con su `I…Props.ts` y su `.module.scss`. Detalle y estadística se muestran con `createPortal`.

Flujo de datos, que atraviesa varios archivos:

- `Servicios/ServicioCompetidores.ts` es la única capa que habla con SharePoint (REST con `SPHttpClient`). `consultarLista` pagina siguiendo `@odata.nextLink`. Ahí están el sitio y los GUID de las dos listas, fijos en el código.
- Respuesta cruda de SharePoint (`models/ICompetidorSharepoint`, `IAntecedentesSharepoint`) → `Servicios/transformarCompetidor.ts` / `transformarAntecedentes.ts` → modelos de la UI (`ICompetidor`, `IAntecedente`).
- Escritura: el formulario valida con `validaciones/esquemaCompetidor.ts` (zod) y produce `ICompetidorParaCrear` / `ICompetidorParaGuardar`, que el servicio envía a SharePoint.
- La Cronología enlaza con los competidores por ID (`adjudicatariosIds`, `empresasParticipantesIds`); `DetalleCompetidor` cruza ambos conjuntos en memoria.
- `utilidades/normalizarNombres.ts` normaliza nombres (usado para detectar duplicados); `utilidades/fecha.ts` formatea fechas.

## Notas

- `REVISION.md` (sin versionar) es una revisión del código con bugs conocidos y mejoras pendientes; léela antes de tocar el formulario, el servicio o el contenedor.
- Los módulos SCSS (`*.module.scss`) se tipan y compilan con el rig de SPFx; los directorios `lib`, `lib-commonjs`, `dist`, `temp` y `release` son salida de compilación.
