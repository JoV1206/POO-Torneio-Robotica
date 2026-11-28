import { describe, expect, it, vi } from 'vitest';
import {
  Arbitro,
  CentralTorneio,
  Disputa,
  Equipe,
  Participante,
  type Modalidade
} from '../src/legado';

// Função auxiliar para criar uma disputa encerrada
function disputaEncerrada(
  modalidade: Modalidade,
  rodadas: Array<[number, number]>,
  equipeCodigo = 'EQ-01',
): Disputa {
  const equipe = new Equipe(equipeCodigo, 'Órbita');
  equipe.adicionar(new Participante('MAT-01', 'Ana'));
  const disputa = new Disputa('D-01', equipe, new Arbitro('A-01', 'Bia'), modalidade);
  disputa.iniciar();
  for (const [acertos, faltas] of rodadas) disputa.registrarRodada(acertos, faltas);
  disputa.encerrar();
  return disputa;
}

describe('Caracterização inicial — comportamentos válidos do legado', () => {
  it('permite adicionar e localizar integrante de uma equipe', () => {
    const equipe = new Equipe('EQ-01', 'Órbita');
    const integrante = new Participante('MAT-01', 'Ana');

    equipe.adicionar(integrante);

    expect(equipe.contem('MAT-01')).toBe(true);
    expect(equipe.retirar('MAT-01')).toBe(integrante);
    expect(equipe.contem('MAT-01')).toBe(false);
  });

  it('preserva a instância ao transferir integrante entre equipes', () => {
    const origem = new Equipe('EQ-01', 'Órbita');
    const destino = new Equipe('EQ-02', 'Fóton');
    const integrante = new Participante('MAT-01', 'Ana');
    origem.adicionar(integrante);

    new CentralTorneio().transferirIntegrante(origem, destino, integrante.matricula);

    expect(origem.contem('MAT-01')).toBe(false);
    expect(destino.retirar('MAT-01')).toBe(integrante);
  });

  it('calcula pontuação ARENA para uma disputa encerrada', () => {
    const equipe = new Equipe('EQ-01', 'Órbita');
    equipe.adicionar(new Participante('MAT-01', 'Ana'));
    const disputa = new Disputa('D-01', equipe, new Arbitro('A-01', 'Bia'), 'ARENA');
    disputa.iniciar();
    disputa.registrarRodada(3, 1);
    disputa.encerrar();

    expect(new CentralTorneio().calcularPontos(disputa)).toBe(28);
  });

  it('retorna o placar correto na publicação válida', async () => {
    const equipe = new Equipe('EQ-01', 'Órbita');
    equipe.adicionar(new Participante('MAT-01', 'Ana'));
    const disputa = new Disputa('D-01', equipe, new Arbitro('A-01', 'Bia'), 'LABIRINTO');
    disputa.iniciar();
    disputa.registrarRodada(2, 1);
    disputa.encerrar();
    const central = new CentralTorneio();

    const placar = await central.publicarPlacar(disputa);

    expect(placar.pontos).toBe(13);
    expect(placar).toEqual({
      disputaId: 'D-01',
      equipeCodigo: 'EQ-01',
      arbitroCodigo: 'A-01',
      modalidade: 'LABIRINTO',
      pontos: 13,
    });
  });
});

//1° modificação: Adição de testes para a função disputaEncerrada

describe('Caracterização ampliada — comportamentos válidos a preservar', () => {
  it('retirar matrícula ausente lança erro sem alterar a equipe', () => {
    const equipe = new Equipe('EQ-01', 'Órbita');
    equipe.adicionar(new Participante('MAT-01', 'Ana'));

    expect(() => equipe.retirar('MAT-99')).toThrow('Participante não encontrado');
    expect(equipe.contem('MAT-01')).toBe(true);
  });

  it('segue o fluxo de estados AGENDADA → EM_ANDAMENTO → ENCERRADA', () => {
    const equipe = new Equipe('EQ-01', 'Órbita');
    equipe.adicionar(new Participante('MAT-01', 'Ana'));
    const disputa = new Disputa('D-01', equipe, new Arbitro('A-01', 'Bia'), 'ARENA');

    expect(disputa.estado).toBe('AGENDADA');
    disputa.iniciar();
    expect(disputa.estado).toBe('EM_ANDAMENTO');
    disputa.registrarRodada(1, 0);
    disputa.encerrar();
    expect(disputa.estado).toBe('ENCERRADA');
  });

  it('numera as rodadas sequencialmente a partir de 1', () => {
    const disputa = disputaEncerrada('ARENA', [
      [1, 0],
      [2, 0],
      [3, 0],
    ]);

     expect(disputa.listarRodadas().map((r) => r.numero)).toEqual([1, 2, 3]);
  });

  it.each([
    ['ARENA', [[3, 1]], 28],
    ['LABIRINTO', [[2, 1]], 13],
    ['ARENA', [[3, 1], [1, 0]], 38],
    ['LABIRINTO', [[2, 1], [1, 3]], 17],
    ['ARENA', [[0, 5], [3, 0]], 20],
    ['ARENA', [[0, 4]], 0],
    ['LABIRINTO', [[2, 20]], 0],
  ] as Array<[Modalidade, Array<[number, number]>, number]>)(
    '%s com rodadas %j soma totais, aplica coeficientes e piso zero → %i',
    (modalidade, rodadas, esperado) => {
      expect(new CentralTorneio().calcularPontos(disputaEncerrada(modalidade, rodadas))).toBe(esperado);
    },
  );

  it('publicação registra o placar antes de notificar o árbitro, com a mensagem padrão', async () => {
    const central = new CentralTorneio();
    const salvar = vi.spyOn(central.repositorio, 'salvar');
    const enviar = vi.spyOn(central.notificador, 'enviar');

    const placar = await central.publicarPlacar(disputaEncerrada('LABIRINTO', [[2, 1]]));

    expect(salvar).toHaveBeenCalledExactlyOnceWith(placar);
    expect(enviar).toHaveBeenCalledExactlyOnceWith('A-01', 'Placar D-01: 13 ponto(s)');
    expect(salvar.mock.invocationCallOrder[0]).toBeLessThan(enviar.mock.invocationCallOrder[0]!);
  });

  it('equipe inelegível não tem placar registrado nem árbitro notificado', async () => {
    const central = new CentralTorneio();
    const salvar = vi.spyOn(central.repositorio, 'salvar');
    const enviar = vi.spyOn(central.notificador, 'enviar');

    await expect(central.publicarPlacar(disputaEncerrada('ARENA', [[1, 0]], 'SUSPENSA'))).rejects.toThrow(
      'Equipe não elegível',
    );

    expect(salvar).not.toHaveBeenCalled();
    expect(enviar).not.toHaveBeenCalled();
    });
  });


  // 2° modificação: R01 - T01
  describe('R01 — Participante com identificação obrigatória e imutável (T01)', () => {
  it.each(['', '   ', '\t\n'])('rejeita matrícula inválida %j com RangeError', (invalida) => {
    expect(() => new Participante(invalida, 'Ana')).toThrow(RangeError);
  });

  it.each(['', '   '])('rejeita nome inválido %j com RangeError', (invalido) => {
    expect(() => new Participante('MAT-01', invalido)).toThrow(RangeError);
  });

  it('rejeita valor que não é string em tempo de execução', () => {
    expect(() => new Participante(undefined as unknown as string, 'Ana')).toThrow(RangeError);
  });

  it('não permite alterar matrícula nem nome depois de criado', () => {
    const ana = new Participante('MAT-01', 'Ana');

    expect(() => {
      (ana as { matricula: string }).matricula = 'MAT-99';
    }).toThrow(TypeError);
    expect(() => {
      (ana as { nome: string }).nome = 'Outra';
    }).toThrow(TypeError);
    expect(ana.matricula).toBe('MAT-01');
    expect(ana.nome).toBe('Ana');
  });
});