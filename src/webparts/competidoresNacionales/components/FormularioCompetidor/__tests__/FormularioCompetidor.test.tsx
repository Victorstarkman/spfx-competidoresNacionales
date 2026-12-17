// Pruebas de conformidad: el formulario no guarda cuando el nombre ya existe
// en otro competidor, y sí guarda cuando no está duplicado.
//
// Nota: el rig compila src a lib-commonjs sin babel, por lo que jest.mock no se
// eleva automáticamente. Por eso va antes de los imports en el código fuente.

jest.mock('../../Servicios/ServicioCompetidores', () => ({
    consultarOpcionesCampo: jest.fn(),
    crearCompetidor: jest.fn(),
    existeCompetidor: jest.fn(),
    actualizarCompetidor: jest.fn()
}));

jest.mock('../../utilidades/fecha', () => ({
    obtenerFechaHoy: (): string => '2026-03-10'
}));

import * as React from 'react';
import * as ReactDOM from 'react-dom';
import { act } from 'react-dom/test-utils';
import type { SPHttpClient } from '@microsoft/sp-http';
import FormularioCompetidor from '../FormularioCompetidor';
import type { IFormularioCompetidorProps } from '../IFormularioCompetidorProps';
import type { ICompetidorSharepoint } from '../../models/ICompetidorSharepoint';
import * as servicio from '../../Servicios/ServicioCompetidores';

const MENSAJE_DUPLICADO = 'Ya existe otro competidor con ese nombre';
const MENSAJE_EXITO_CREAR = 'Competidor creado correctamente';
const MENSAJE_EXITO_ACTUALIZAR = 'Competidor actualizado correctamente';

const mockConsultarOpciones = servicio.consultarOpcionesCampo as unknown as jest.Mock;
const mockExisteCompetidor = servicio.existeCompetidor as unknown as jest.Mock;
const mockCrearCompetidor = servicio.crearCompetidor as unknown as jest.Mock;
const mockActualizarCompetidor = servicio.actualizarCompetidor as unknown as jest.Mock;

const opcionesPorCampo: Record<string, string[]> = {
    Perfil: ['Consultora'],
    Alcance: ['Nacional'],
    NivelEvidencia: ['Alto'],
    EstadoAnalisis: ['Completo'],
    Mercado: ['Energía'],
    TipoActor: ['Primario']
};

const competidorExistente: ICompetidorSharepoint = {
    Id: 7,
    Title: 'Mega S.R.L.',
    TipoActor: 'Primario',
    Perfil: ['Consultora'],
    Alcance: ['Nacional'],
    Mercado: 'Energía',
    Cobertura: '',
    FortaliezaPrincipal: '',
    ClientesComprobados: '',
    NivelEvidencia: 'Alto',
    EstadoAnalisis: 'Completo',
    Web: undefined,
    Logo: undefined
};

let contenedor: HTMLDivElement;
let mockOnCompetidorCreado: jest.Mock;
let mockOnCancelar: jest.Mock;
const spHttpClientFalso = {} as SPHttpClient;

const esperar = (): Promise<void> =>
    new Promise<void>(resolve => setTimeout(resolve, 0));

const vaciarPromesas = async (): Promise<void> => {
    await act(async () => {
        await esperar();
        await esperar();
    });
};

const renderizar = async (
    props: Partial<IFormularioCompetidorProps> = {}
): Promise<void> => {
    const propsCompletas: IFormularioCompetidorProps = {
        onCancelar: mockOnCancelar,
        spHttpClient: spHttpClientFalso,
        onCompetidorCreado: mockOnCompetidorCreado,
        ...props
    };
    await act(async () => {
        ReactDOM.render(
            React.createElement(FormularioCompetidor, propsCompletas),
            contenedor
        );
    });
    await vaciarPromesas();
};

const escribirTexto = (
    elemento: HTMLInputElement | HTMLTextAreaElement,
    valor: string
): void => {
    const proto = elemento instanceof HTMLTextAreaElement
        ? HTMLTextAreaElement.prototype
        : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (!setter) {
        throw new Error('No se encontró el setter de value');
    }
    act(() => {
        setter.call(elemento, valor);
        elemento.dispatchEvent(new Event('input', { bubbles: true }));
    });
};

const elegirOpcion = (select: HTMLSelectElement, valor: string): void => {
    const setter = Object.getOwnPropertyDescriptor(
        HTMLSelectElement.prototype,
        'value'
    )?.set;
    if (!setter) {
        throw new Error('No se encontró el setter de value del select');
    }
    act(() => {
        setter.call(select, valor);
        select.dispatchEvent(new Event('change', { bubbles: true }));
    });
};

const marcarOpcion = (texto: string): void => {
    const etiquetas = Array.from(contenedor.querySelectorAll('label'));
    const etiqueta = etiquetas.find(l => l.textContent === texto);
    const checkbox = etiqueta?.querySelector('input[type="checkbox"]');
    if (!(checkbox instanceof HTMLInputElement)) {
        throw new Error(`No se encontró el checkbox "${texto}"`);
    }
    act(() => {
        checkbox.click();
    });
};

const campo = <T extends Element>(selector: string): T => {
    const elemento = contenedor.querySelector(selector);
    if (!elemento) {
        throw new Error(`No se encontró ${selector}`);
    }
    return elemento as T;
};

const rellenarFormulario = (nombre: string): void => {
    escribirTexto(campo<HTMLInputElement>('#nombreCompetidor'), nombre);
    elegirOpcion(campo<HTMLSelectElement>('#tipoActor'), 'Primario');
    elegirOpcion(campo<HTMLSelectElement>('#mercado'), 'Energía');
    marcarOpcion('Consultora');
    marcarOpcion('Nacional');
    elegirOpcion(campo<HTMLSelectElement>('#nivelEvidencia'), 'Alto');
    elegirOpcion(campo<HTMLSelectElement>('#estadoAnalisis'), 'Completo');
};

const botonGuardar = (): HTMLButtonElement => {
    const botones = Array.from(contenedor.querySelectorAll('button'));
    const boton = botones.find(b =>
        /Crear Competidor|Guardar Cambios|Guardando/.test(b.textContent ?? '')
    );
    if (!boton) {
        throw new Error('No se encontró el botón de guardar');
    }
    return boton;
};

const pulsarGuardar = async (): Promise<void> => {
    await act(async () => {
        botonGuardar().click();
        await esperar();
        await esperar();
    });
};

const textoVisible = (): string => contenedor.textContent ?? '';

beforeEach(() => {
    contenedor = document.createElement('div');
    document.body.appendChild(contenedor);
    mockOnCompetidorCreado = jest.fn();
    mockOnCancelar = jest.fn();

    mockConsultarOpciones.mockImplementation(
        async (_cliente: unknown, nombreCampo: string) =>
            opcionesPorCampo[nombreCampo] ?? []
    );
    mockExisteCompetidor.mockResolvedValue(false);
    mockCrearCompetidor.mockResolvedValue(42);
    mockActualizarCompetidor.mockResolvedValue(undefined);
});

afterEach(() => {
    ReactDOM.unmountComponentAtNode(contenedor);
    contenedor.remove();
});

describe('FormularioCompetidor: nombre duplicado en alta', () => {
    it('no crea el competidor ni notifica cuando el nombre ya existe', async () => {
        mockExisteCompetidor.mockResolvedValue(true);
        await renderizar();
        rellenarFormulario('Mega S.R.L.');

        await pulsarGuardar();

        expect(mockCrearCompetidor).not.toHaveBeenCalled();
        expect(mockOnCompetidorCreado).not.toHaveBeenCalled();
    });

    it('muestra el mensaje de nombre duplicado', async () => {
        mockExisteCompetidor.mockResolvedValue(true);
        await renderizar();
        rellenarFormulario('Mega S.R.L.');

        await pulsarGuardar();

        expect(textoVisible()).toContain(MENSAJE_DUPLICADO);
    });

    it('no muestra el mensaje de éxito cuando el nombre está duplicado', async () => {
        mockExisteCompetidor.mockResolvedValue(true);
        await renderizar();
        rellenarFormulario('Mega S.R.L.');

        await pulsarGuardar();

        expect(textoVisible()).not.toContain(MENSAJE_EXITO_CREAR);
        expect(contenedor.querySelector('[role="status"]')).toBeNull();
    });

    it('conserva los datos escritos en el formulario tras el duplicado', async () => {
        mockExisteCompetidor.mockResolvedValue(true);
        await renderizar();
        rellenarFormulario('Mega S.R.L.');

        await pulsarGuardar();

        expect(campo<HTMLInputElement>('#nombreCompetidor').value).toBe('Mega S.R.L.');
        expect(campo<HTMLSelectElement>('#tipoActor').value).toBe('Primario');
        expect(campo<HTMLSelectElement>('#mercado').value).toBe('Energía');
    });

    it('deja el botón de guardar fuera del estado "Guardando..." tras el duplicado', async () => {
        mockExisteCompetidor.mockResolvedValue(true);
        await renderizar();
        rellenarFormulario('Mega S.R.L.');

        await pulsarGuardar();

        expect(botonGuardar().disabled).toBe(false);
        expect(botonGuardar().textContent).toContain('Crear Competidor');
        expect(textoVisible()).not.toContain('Guardando...');
    });

    it('consulta duplicados con el nombre escrito y sin ID a excluir', async () => {
        mockExisteCompetidor.mockResolvedValue(true);
        await renderizar();
        rellenarFormulario('Mega S.R.L.');

        await pulsarGuardar();

        expect(mockExisteCompetidor).toHaveBeenCalledTimes(1);
        expect(mockExisteCompetidor).toHaveBeenCalledWith(
            spHttpClientFalso,
            'Mega S.R.L.',
            undefined
        );
    });

    it('guarda y notifica el ID cuando el nombre no está duplicado (control positivo)', async () => {
        mockExisteCompetidor.mockResolvedValue(false);
        await renderizar();
        rellenarFormulario('Competidor Nuevo S.A.');

        await pulsarGuardar();

        expect(mockExisteCompetidor).toHaveBeenCalledTimes(1);
        expect(mockCrearCompetidor).toHaveBeenCalledTimes(1);
        expect(mockOnCompetidorCreado).toHaveBeenCalledWith(42);
        expect(textoVisible()).toContain(`${MENSAJE_EXITO_CREAR}. ID: 42`);
        expect(textoVisible()).not.toContain(MENSAJE_DUPLICADO);
    });

    it('no consulta duplicados ni guarda si falta el nombre (formulario inválido)', async () => {
        await renderizar();
        rellenarFormulario('   ');

        await pulsarGuardar();

        expect(mockExisteCompetidor).not.toHaveBeenCalled();
        expect(mockCrearCompetidor).not.toHaveBeenCalled();
        expect(mockOnCompetidorCreado).not.toHaveBeenCalled();
        expect(textoVisible()).toContain('El nombre del Competidor es obligatorio');
    });
});

describe('FormularioCompetidor: nombre duplicado en edición', () => {
    it('no actualiza ni notifica cuando el nombre coincide con otro competidor', async () => {
        mockExisteCompetidor.mockResolvedValue(true);
        await renderizar({ competidorParaEditar: competidorExistente });

        await pulsarGuardar();

        expect(mockActualizarCompetidor).not.toHaveBeenCalled();
        expect(mockOnCompetidorCreado).not.toHaveBeenCalled();
        expect(textoVisible()).toContain(MENSAJE_DUPLICADO);
        expect(textoVisible()).not.toContain(MENSAJE_EXITO_ACTUALIZAR);
    });

    it('consulta duplicados excluyendo el ID del competidor que se edita', async () => {
        mockExisteCompetidor.mockResolvedValue(true);
        await renderizar({ competidorParaEditar: competidorExistente });

        await pulsarGuardar();

        expect(mockExisteCompetidor).toHaveBeenCalledWith(
            spHttpClientFalso,
            'Mega S.R.L.',
            7
        );
    });

    it('actualiza y notifica el ID cuando no hay duplicado (control positivo)', async () => {
        mockExisteCompetidor.mockResolvedValue(false);
        await renderizar({ competidorParaEditar: competidorExistente });

        await pulsarGuardar();

        expect(mockActualizarCompetidor).toHaveBeenCalledTimes(1);
        expect(mockOnCompetidorCreado).toHaveBeenCalledWith(7);
        expect(textoVisible()).toContain(`${MENSAJE_EXITO_ACTUALIZAR}. ID: 7`);
    });
});
