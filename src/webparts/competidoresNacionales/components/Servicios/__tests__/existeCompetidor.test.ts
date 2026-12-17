// Pruebas de existeCompetidor: la comprobación de duplicados debe recorrer
// TODAS las páginas de la lista y no solo los primeros 100 registros.
//
// Nota: el rig compila src a lib-commonjs sin babel, por lo que jest.mock no se
// eleva automáticamente. Por eso va antes de los imports.

jest.mock('@microsoft/sp-http', () => ({
    SPHttpClient: {
        configurations: { v1: { version: 1 } }
    }
}));

import type { SPHttpClient } from '@microsoft/sp-http';
import { existeCompetidor } from '../ServicioCompetidores';

const URL_PAGINA_2 = 'https://dienstar.sharepoint.com/_api/web/lists(guid\'74bfdf59-3ba2-420e-950d-d048a4d4b7a9\')/items?$select=Id,Title&$skiptoken=pagina2';
const URL_PAGINA_3 = 'https://dienstar.sharepoint.com/_api/web/lists(guid\'74bfdf59-3ba2-420e-950d-d048a4d4b7a9\')/items?$select=Id,Title&$skiptoken=pagina3';

interface IRespuestaSimulada {
    ok: boolean;
    status: number;
    json: () => Promise<unknown>;
    text: () => Promise<string>;
}

const respuestaOk = (datos: unknown): IRespuestaSimulada => ({
    ok: true,
    status: 200,
    json: async () => datos,
    text: async () => ''
});

const respuestaError = (status: number): IRespuestaSimulada => ({
    ok: false,
    status,
    json: async () => ({}),
    text: async () => 'error'
});

const crearClienteSimulado = (
    respuestas: IRespuestaSimulada[]
): { client: SPHttpClient; get: jest.Mock } => {
    const get = jest.fn();
    respuestas.forEach(respuesta => get.mockResolvedValueOnce(respuesta));
    const client = { get } as unknown as SPHttpClient;
    return { client, get };
};

const generarItems = (desde: number, cantidad: number): Array<{ Id: number; Title: string }> =>
    Array.from({ length: cantidad }, (_: unknown, i: number) => ({
        Id: desde + i,
        Title: `Competidor ${desde + i}`
    }));

describe('existeCompetidor sobre toda la lista', () => {

    it('detecta un duplicado que está en la última página de más de 100 registros', async () => {
        const pagina1 = { value: generarItems(1, 100), '@odata.nextLink': URL_PAGINA_2 };
        const pagina2 = { value: [...generarItems(101, 23), { Id: 124, Title: 'Mega S.R.L.' }] };
        const { client } = crearClienteSimulado([respuestaOk(pagina1), respuestaOk(pagina2)]);

        const existe = await existeCompetidor(client, 'Mega S.R.L.');

        expect(existe).toBe(true);
    });

    it('pide una página por cada enlace siguiente y no más', async () => {
        const pagina1 = { value: generarItems(1, 100), '@odata.nextLink': URL_PAGINA_2 };
        const pagina2 = { value: generarItems(101, 24) };
        const { client, get } = crearClienteSimulado([respuestaOk(pagina1), respuestaOk(pagina2)]);

        await existeCompetidor(client, 'Nombre que no existe');

        expect(get).toHaveBeenCalledTimes(2);
        expect(get.mock.calls[1][0]).toBe(URL_PAGINA_2);
    });

    it('sigue la paginación cuando el enlace llega como odata.nextLink (sin arroba)', async () => {
        const pagina1 = { value: generarItems(1, 100), 'odata.nextLink': URL_PAGINA_2 };
        const pagina2 = { value: [{ Id: 150, Title: 'Mega S.R.L.' }] };
        const { client, get } = crearClienteSimulado([respuestaOk(pagina1), respuestaOk(pagina2)]);

        const existe = await existeCompetidor(client, 'Mega S.R.L.');

        expect(existe).toBe(true);
        expect(get).toHaveBeenCalledTimes(2);
    });

    it('sigue la paginación cuando el enlace llega como @odata.nextLink', async () => {
        const pagina1 = { value: generarItems(1, 100), '@odata.nextLink': URL_PAGINA_2 };
        const pagina2 = { value: [{ Id: 150, Title: 'Mega S.R.L.' }] };
        const { client, get } = crearClienteSimulado([respuestaOk(pagina1), respuestaOk(pagina2)]);

        const existe = await existeCompetidor(client, 'Mega S.R.L.');

        expect(existe).toBe(true);
        expect(get).toHaveBeenCalledTimes(2);
    });

    it('no considera duplicado el único registro con el Id excluido', async () => {
        const { client } = crearClienteSimulado([
            respuestaOk({ value: [{ Id: 7, Title: 'Mega S.R.L.' }] })
        ]);

        const existe = await existeCompetidor(client, 'Mega S.R.L.', 7);

        expect(existe).toBe(false);
    });

    it('considera duplicado otro registro con el mismo nombre y distinto Id que el excluido', async () => {
        const { client } = crearClienteSimulado([
            respuestaOk({
                value: [
                    { Id: 7, Title: 'Mega S.R.L.' },
                    { Id: 9, Title: 'Mega S.R.L.' }
                ]
            })
        ]);

        const existe = await existeCompetidor(client, 'Mega S.R.L.', 7);

        expect(existe).toBe(true);
    });

    it('ignora mayúsculas, espacios sobrantes y la forma de puntear S.R.L.', async () => {
        const { client } = crearClienteSimulado([
            respuestaOk({ value: [{ Id: 3, Title: '  MEGA   S.R.L. ' }] })
        ]);

        const existe = await existeCompetidor(client, 'Mega SRL');

        expect(existe).toBe(true);
    });

    it('ignora tildes y puntos en las siglas S.A.', async () => {
        const { client } = crearClienteSimulado([
            respuestaOk({ value: [{ Id: 4, Title: 'Energía Total S.A.' }] })
        ]);

        const existe = await existeCompetidor(client, 'Energia Total SA');

        expect(existe).toBe(true);
    });

    it('devuelve false cuando ninguna de las tres páginas contiene el nombre', async () => {
        const pagina1 = { value: generarItems(1, 100), '@odata.nextLink': URL_PAGINA_2 };
        const pagina2 = { value: generarItems(101, 100), '@odata.nextLink': URL_PAGINA_3 };
        const pagina3 = { value: generarItems(201, 20) };
        const { client, get } = crearClienteSimulado([
            respuestaOk(pagina1),
            respuestaOk(pagina2),
            respuestaOk(pagina3)
        ]);

        const existe = await existeCompetidor(client, 'Empresa Inexistente');

        expect(existe).toBe(false);
        expect(get).toHaveBeenCalledTimes(3);
    });

    it('rechaza con el mensaje de duplicados si falla una página posterior a la primera', async () => {
        const pagina1 = { value: generarItems(1, 100), '@odata.nextLink': URL_PAGINA_2 };
        const { client } = crearClienteSimulado([respuestaOk(pagina1), respuestaError(500)]);

        await expect(existeCompetidor(client, 'Mega S.R.L.'))
            .rejects.toThrow('Error al verificar duplicados: 500');
    });

    it('termina sin bucle infinito cuando el enlace siguiente apunta a una URL ya visitada', async () => {
        const get = jest.fn();
        get.mockImplementation(async (url: string) => {
            if (get.mock.calls.length > 150) {
                throw new Error('Bucle: el código no se detuvo con una URL repetida');
            }
            return respuestaOk({ value: [], '@odata.nextLink': url });
        });
        const client = { get } as unknown as SPHttpClient;

        const existe = await existeCompetidor(client, 'Mega S.R.L.');

        expect(existe).toBe(false);
        expect(get).toHaveBeenCalledTimes(1);
    });

    it('la primera petición pide solo Id y Title de la lista de competidores', async () => {
        const { client, get } = crearClienteSimulado([respuestaOk({ value: [] })]);

        await existeCompetidor(client, 'Mega S.R.L.');

        const urlPedida: string = get.mock.calls[0][0];
        expect(urlPedida).toContain('/items?$select=Id,Title');
        expect(urlPedida).toContain('$top=5000');
    });

    it('la primera petición lleva la cabecera Accept nometadata', async () => {
        const { client, get } = crearClienteSimulado([respuestaOk({ value: [] })]);

        await existeCompetidor(client, 'Mega S.R.L.');

        const opciones = get.mock.calls[0][2];
        expect(opciones.headers.Accept).toBe('application/json;odata=nometadata');
    });
});
