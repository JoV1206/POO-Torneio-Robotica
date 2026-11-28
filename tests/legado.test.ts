import { describe, expect, it, vi } from 'vitest';
import {
  Arbitro,
  CentralTorneio,
  CoordenadorTransferencias,
  Disputa,
  Equipe,
  Participante,
  PoliticaArena,
  PoliticaLabirinto,
  PoliticaPontuacao,
  type DadosRodada,
  type Modalidade,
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

describe('R01 — Arbitro e Equipe com identificação obrigatória e imutável (T01)', () => {
  it.each(['', '   ', '\t\n'])('rejeita código inválido %j com RangeError', (invalido) => {
    expect(() => new Arbitro(invalido, 'Bia')).toThrow(RangeError);
    expect(() => new Equipe(invalido, 'Órbita')).toThrow(RangeError);
  });

  it.each(['', '   '])('rejeita nome inválido %j com RangeError', (invalido) => {
    expect(() => new Arbitro('A-01', invalido)).toThrow(RangeError);
    expect(() => new Equipe('EQ-01', invalido)).toThrow(RangeError);
  });

  it('rejeita valor que não é string em tempo de execução', () => {
    expect(() => new Arbitro('A-01', 42 as unknown as string)).toThrow(RangeError);
    expect(() => new Equipe(undefined as unknown as string, 'Órbita')).toThrow(RangeError);
  });

  it('não permite alterar código nem nome depois de criados', () => {
    const bia = new Arbitro('A-01', 'Bia');
    const equipe = new Equipe('EQ-01', 'Órbita');

    expect(() => {
      (bia as { codigo: string }).codigo = 'A-99';
    }).toThrow(TypeError);
    expect(() => {
      (bia as { nome: string }).nome = 'Outra';
    }).toThrow(TypeError);
    expect(() => {
      (equipe as { codigo: string }).codigo = 'EQ-99';
    }).toThrow(TypeError);
    expect(() => {
      (equipe as { nome: string }).nome = 'Outra';
    }).toThrow(TypeError);
    expect([bia.codigo, bia.nome, equipe.codigo, equipe.nome]).toEqual(['A-01', 'Bia', 'EQ-01', 'Órbita']);
  });
});


// Matrículas da equipe, obtidas só por operações públicas.
function matriculas(equipe: Equipe): string[] {
  return equipe.listarIntegrantes().map((p) => p.matricula);
}

describe('R02 — associação entre equipe e participantes (T02, T03)', () => {
  it('T02: associa a mesma instância do participante existente', () => {
    const equipe = new Equipe('EQ-01', 'Órbita');
    const ana = new Participante('MAT-01', 'Ana');

    equipe.adicionar(ana);

    expect(equipe.contem('MAT-01')).toBe(true);
    expect(equipe.localizar('MAT-01')).toBe(ana);
    expect(equipe.localizar('MAT-99')).toBeUndefined();
    expect(equipe.quantidadeIntegrantes).toBe(1);
  });

  it('T03: rejeita matrícula duplicada sem duplicar o vínculo', () => {
    const equipe = new Equipe('EQ-01', 'Órbita');
    const ana = new Participante('MAT-01', 'Ana');
    equipe.adicionar(ana);

    expect(() => equipe.adicionar(new Participante('MAT-01', 'Outra Ana'))).toThrow(Error);
    expect(() => equipe.adicionar(ana)).toThrow(Error);

    expect(matriculas(equipe)).toEqual(['MAT-01']);
    expect(equipe.localizar('MAT-01')).toBe(ana);
  });

  it('retirar desfaz o vínculo sem destruir o participante', () => {
    const equipe = new Equipe('EQ-01', 'Órbita');
    const ana = new Participante('MAT-01', 'Ana');
    equipe.adicionar(ana);

    const removida = equipe.retirar('MAT-01');

    expect(removida).toBe(ana);
    expect(removida.nome).toBe('Ana');
    expect(equipe.quantidadeIntegrantes).toBe(0);
  });

  it('R18: alterar a lista devolvida não altera a equipe', () => {
    const equipe = new Equipe('EQ-01', 'Órbita');
    equipe.adicionar(new Participante('MAT-01', 'Ana'));

    const lista = equipe.listarIntegrantes();
    lista.push(new Participante('MAT-02', 'Intrusa'));
    lista.length = 0;

    expect(matriculas(equipe)).toEqual(['MAT-01']);
  });

  it('R18: a coleção interna não é acessível por fora', () => {
    const equipe = new Equipe('EQ-01', 'Órbita');

    expect(Object.keys(equipe)).not.toContain('integrantes');
  });
});

describe('R03 — transferência atômica entre equipes (T04, T05)', () => {
  function cenario() {
    const origem = new Equipe('EQ-01', 'Órbita');
    const destino = new Equipe('EQ-02', 'Fóton');
    const ana = new Participante('MAT-01', 'Ana');
    origem.adicionar(ana);
    return { origem, destino, ana, coordenador: new CoordenadorTransferencias() };
  }

  it('T04: move a mesma instância e a deixa somente no destino', () => {
    const { origem, destino, ana, coordenador } = cenario();

    coordenador.transferir(origem, destino, 'MAT-01');

    expect(matriculas(origem)).toEqual([]);
    expect(destino.localizar('MAT-01')).toBe(ana);
  });

  it('T05: origem sem a matrícula preserva as duas equipes', () => {
    const { origem, destino, ana, coordenador } = cenario();

    expect(() => coordenador.transferir(origem, destino, 'MAT-99')).toThrow(Error);

    expect(origem.localizar('MAT-01')).toBe(ana);
    expect(matriculas(destino)).toEqual([]);
  });

  it('T05: destino com matrícula idêntica preserva as duas equipes', () => {
    const { origem, destino, ana, coordenador } = cenario();
    const homonimo = new Participante('MAT-01', 'Ana (cadastro duplicado)');
    destino.adicionar(homonimo);

    expect(() => coordenador.transferir(origem, destino, 'MAT-01')).toThrow(Error);

    expect(origem.localizar('MAT-01')).toBe(ana);
    expect(destino.localizar('MAT-01')).toBe(homonimo);
    expect(matriculas(destino)).toEqual(['MAT-01']);
  });

  it('T05: origem e destino iguais são rejeitados sem alteração', () => {
    const { origem, ana, coordenador } = cenario();

    expect(() => coordenador.transferir(origem, origem, 'MAT-01')).toThrow(Error);

    expect(origem.localizar('MAT-01')).toBe(ana);
    expect(matriculas(origem)).toEqual(['MAT-01']);
  });
});

// Rodadas no formato aceito pelas políticas
function rodadas(...pares: Array<[number, number]>): DadosRodada[] {
  return pares.map(([acertos, faltas], i) => ({ numero: i + 1, acertos, faltas }));
}

describe('R09–R11 — políticas de pontuação ARENA e LABIRINTO (T13, T14)', () => {
  it.each([
    ['ARENA', 3, 1, 28],
    ['LABIRINTO', 2, 1, 13],
    ['ARENA', 0, 4, 0],
    ['LABIRINTO', 2, 20, 0],
    ['ARENA', 0, 0, 0],
    ['LABIRINTO', 100, 0, 700],
  ] as const)('%s: %i acertos e %i faltas → %i pontos', (modalidade, acertos, faltas, esperado) => {
    const politica = modalidade === 'ARENA' ? new PoliticaArena() : new PoliticaLabirinto();
    expect(politica.calcular(rodadas([acertos, faltas]))).toBe(esperado);
  });

  it('T13: soma os totais de todas as rodadas antes de aplicar os coeficientes', () => {
    expect(new PoliticaArena().calcular(rodadas([3, 1], [1, 0]))).toBe(38);
    expect(new PoliticaLabirinto().calcular(rodadas([2, 1], [1, 3]))).toBe(17);
  });

  it('T14: aplica o piso zero sobre o total final, não por rodada', () => {
    // Rodada 1 isolada daria -10; o total (3 acertos, 5 faltas) dá 30 - 10 = 20.
    expect(new PoliticaArena().calcular(rodadas([0, 5], [3, 0]))).toBe(20);
    expect(new PoliticaArena().calcular(rodadas([1, 100], [1, 100]))).toBe(0);
  });

  it('sem rodadas o resultado é zero', () => {
    expect(new PoliticaArena().calcular([])).toBe(0);
    expect(new PoliticaLabirinto().calcular([])).toBe(0);
  });

  it('cada política identifica a sua modalidade', () => {
    expect(new PoliticaArena().modalidade).toBe('ARENA');
    expect(new PoliticaLabirinto().modalidade).toBe('LABIRINTO');
  });

  it('o pior caso permitido (100 rodadas × 100 acertos) é inteiro seguro', () => {
    const maximo = Array.from({ length: 100 }, (): [number, number] => [100, 0]);
    const pontos = new PoliticaArena().calcular(rodadas(...maximo));

    expect(pontos).toBe(100_000);
    expect(Number.isSafeInteger(pontos)).toBe(true);
  });
});

describe('R12 — polimorfismo das políticas (LSP e OCP)', () => {
  // As instâncias são criadas DENTRO do teste

  it.each([
    ['ARENA', () => new PoliticaArena()],
    ['LABIRINTO', () => new PoliticaLabirinto()],
  ] as Array<[string, () => PoliticaPontuacao]>)(
    '%s cumpre o contrato comum: inteiro não negativo para qualquer entrada válida',
    (_m, criar) => {
      const politica = criar();
      for (const caso of [[], rodadas([0, 0]), rodadas([5, 100]), rodadas([100, 0], [0, 100])]) {
        const pontos = politica.calcular(caso);
        expect(Number.isInteger(pontos)).toBe(true);
        expect(pontos).toBeGreaterThanOrEqual(0);
      }
    },
  );

  it('uma nova modalidade entra por extensão, sem alterar código existente (OCP)', () => {
    class PoliticaDobro extends PoliticaPontuacao {
      constructor() {
        super('DOBRO', 2, 1);
      }
    }

    expect(new PoliticaDobro().calcular(rodadas([4, 2]))).toBe(6);
    expect(new PoliticaDobro().modalidade).toBe('DOBRO');
  });

  it('coeficientes inválidos são rejeitados na construção, protegendo o contrato (LSP)', () => {
    class Negativa extends PoliticaPontuacao {
      constructor() {
        super('NEGATIVA', -1, 0);
      }
    }
    class Fracionaria extends PoliticaPontuacao {
      constructor() {
        super('FRACAO', 1.5, 0);
      }
    }
    class SemNome extends PoliticaPontuacao {
      constructor() {
        super('  ', 1, 1);
      }
    }

    expect(() => new Negativa()).toThrow(RangeError);
    expect(() => new Fracionaria()).toThrow(RangeError);
    expect(() => new SemNome()).toThrow(RangeError);
  });
});