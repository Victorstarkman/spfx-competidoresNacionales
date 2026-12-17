// Pruebas de consultarCompetidores: la carga principal debe seguir el nextLink
// de OData y devolver los registros de todas las páginas.
//
// Nota: el rig compila src a lib-commonjs sin babel, por lo que jest.mock no se
// eleva automáticamente. Por eso va antes de los imports.

jest.mock('@microsoft/sp-http', () => ({
    SPHttpClient: {
        configurations: { v1: { version: 1 } }
    }
}));

import type { SPHttpClient } from '@microsoft/sp-http';
import { consultarCompetidores } from '../ServicioCompetidores';

const URL_PAGINA_2 = 'https://dienstar.sharepoint.com/_api/web/lists(guid\'74bfdf59-3ba2-420e-950d-d048a4d4b7a9\')/items?$skiptoken=pagina2';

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

describe('consultarCompetidores', () => {

    it('incluye los registros de la segunda página cuando el enlace llega como odata.nextLink', async () => {
        const get = jest.fn();
        get
            .mockResolvedValueOnce(respuestaOk({
                value: [{ Id: 1, Title: 'Competidor Uno' }],
                'odata.nextLink': URL_PAGINA_2
            }))
            .mockResolvedValueOnce(respuestaOk({
                value: [{ Id: 2, Title: 'Competidor Dos' }]
            }));
        const client = { get } as unknown as SPHttpClient;

        const competidores = await consultarCompetidores(client);

        expect(get).toHaveBeenCalledTimes(2);
        expect(competidores.map(c => c.id)).toEqual([1, 2]);
        expect(competidores.map(c => c.nombre)).toEqual(['Competidor Uno', 'Competidor Dos']);
    });

    it('pide la lista de competidores con $top=100 en la primera página', async () => {
        const get = jest.fn();
        get.mockResolvedValueOnce(respuestaOk({ value: [] }));
        const client = { get } as unknown as SPHttpClient;

        await consultarCompetidores(client);

        const urlPedida: string = get.mock.calls[0][0];
        expect(urlPedida).toContain('/items?$top=100');
    });
});
