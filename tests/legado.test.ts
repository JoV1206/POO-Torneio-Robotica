import { describe, expect, it, vi } from 'vitest';
import {
  Arbitro,
  CoordenadorTransferencias,
  Disputa,
  ElegibilidadePorSuspensao,
  Equipe,
  NotificadorArbitrosEmMemoria,
  Participante,
  PoliticaArena,
  PoliticaLabirinto,
  PoliticaPontuacao,
  PublicadorPlacares,
  RepositorioPlacaresEmMemoria,
  type DadosRodada,
  type NotificadorArbitros,
  type RepositorioPlacares,
  type VerificadorElegibilidade,
} from '../src/legado';

type Modalidade = 'ARENA' | 'LABIRINTO';

/** Publicador com os serviços locais (sem mocks), como o legado fazia com a CentralTorneio. */
function publicadorLocal() {
  const elegibilidade = new ElegibilidadePorSuspensao();
  const repositorio = new RepositorioPlacaresEmMemoria();
  const notificador = new NotificadorArbitrosEmMemoria();
  return { publicador: new PublicadorPlacares(elegibilidade, repositorio, notificador), repositorio, notificador };
}

/** Disputa encerrada montada só com operações públicas. */
function disputaEncerrada(
  modalidade: Modalidade,
  rodadas: Array<[number, number]>,
  equipeCodigo = 'EQ-01',
): Disputa {
  const equipe = new Equipe(equipeCodigo, 'Órbita');
  equipe.adicionar(new Participante('MAT-01', 'Ana'));
  const politica = modalidade === 'ARENA' ? new PoliticaArena() : new PoliticaLabirinto();
  const disputa = new Disputa('D-01', equipe, new Arbitro('A-01', 'Bia'), politica);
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

    new CoordenadorTransferencias().transferir(origem, destino, integrante.matricula);

    expect(origem.contem('MAT-01')).toBe(false);
    expect(destino.retirar('MAT-01')).toBe(integrante);
  });

  it('calcula pontuação ARENA para uma disputa encerrada', () => {
    const equipe = new Equipe('EQ-01', 'Órbita');
    equipe.adicionar(new Participante('MAT-01', 'Ana'));
    const disputa = new Disputa('D-01', equipe, new Arbitro('A-01', 'Bia'), new PoliticaArena());
    disputa.iniciar();
    disputa.registrarRodada(3, 1);
    disputa.encerrar();

    expect(disputa.calcularPontos()).toBe(28);
  });

  it('retorna o placar correto na publicação válida', async () => {
    const equipe = new Equipe('EQ-01', 'Órbita');
    equipe.adicionar(new Participante('MAT-01', 'Ana'));
    const disputa = new Disputa('D-01', equipe, new Arbitro('A-01', 'Bia'), new PoliticaLabirinto());
    disputa.iniciar();
    disputa.registrarRodada(2, 1);
    disputa.encerrar();
    const { publicador } = publicadorLocal();

    const placar = await publicador.publicar(disputa);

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
    const disputa = new Disputa('D-01', equipe, new Arbitro('A-01', 'Bia'), new PoliticaArena());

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
      expect(disputaEncerrada(modalidade, rodadas).calcularPontos()).toBe(esperado);
    },
  );

  it('publicação registra o placar antes de notificar o árbitro, com a mensagem padrão', async () => {
    const { publicador, repositorio, notificador } = publicadorLocal();
    const salvar = vi.spyOn(repositorio, 'salvar');
    const enviar = vi.spyOn(notificador, 'enviar');

    const placar = await publicador.publicar(disputaEncerrada('LABIRINTO', [[2, 1]]));

    expect(salvar).toHaveBeenCalledExactlyOnceWith(placar);
    expect(enviar).toHaveBeenCalledExactlyOnceWith('A-01', 'Placar D-01: 13 ponto(s)');
    expect(salvar.mock.invocationCallOrder[0]).toBeLessThan(enviar.mock.invocationCallOrder[0]!);
  });

  it('equipe inelegível não tem placar registrado nem árbitro notificado', async () => {
    const { publicador, repositorio, notificador } = publicadorLocal();
    const salvar = vi.spyOn(repositorio, 'salvar');
    const enviar = vi.spyOn(notificador, 'enviar');

    await expect(publicador.publicar(disputaEncerrada('ARENA', [[1, 0]], 'SUSPENSA'))).rejects.toThrow(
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

// Disputa nova (AGENDADA)
function novaDisputa(politica: PoliticaPontuacao = new PoliticaArena(), comIntegrante = true): Disputa {
  const equipe = new Equipe('EQ-01', 'Órbita');
  if (comIntegrante) equipe.adicionar(new Participante('MAT-01', 'Ana'));
  return new Disputa('D-01', equipe, new Arbitro('A-01', 'Bia'), politica);
}

function emAndamento(politica?: PoliticaPontuacao): Disputa {
  const disputa = novaDisputa(politica);
  disputa.iniciar();
  return disputa;
}

describe('R04 — criação da disputa (T06)', () => {
  it('T06: nasce AGENDADA, sem rodadas, com equipe, árbitro e modalidade', () => {
    const disputa = novaDisputa();

    expect(disputa.estado).toBe('AGENDADA');
    expect(disputa.listarRodadas()).toEqual([]);
    expect(disputa.quantidadeRodadas).toBe(0);
    expect(disputa.id).toBe('D-01');
    expect(disputa.modalidade).toBe('ARENA');
    expect(disputa.equipe.codigo).toBe('EQ-01');
    expect(disputa.arbitro.codigo).toBe('A-01');
  });

  it('exige identificador, equipe, árbitro e política definidos', () => {
    const equipe = new Equipe('EQ-01', 'Órbita');
    const arbitro = new Arbitro('A-01', 'Bia');
    const arena = new PoliticaArena();

    expect(() => new Disputa('  ', equipe, arbitro, arena)).toThrow(RangeError);
    expect(() => new Disputa('D-01', undefined as unknown as Equipe, arbitro, arena)).toThrow(TypeError);
    expect(() => new Disputa('D-01', equipe, null as unknown as Arbitro, arena)).toThrow(TypeError);
    expect(() => new Disputa('D-01', equipe, arbitro, undefined as unknown as PoliticaArena)).toThrow(TypeError);
  });

  it('equipe e árbitro são associados (mesma instância), e o id não muda', () => {
    const equipe = new Equipe('EQ-01', 'Órbita');
    const arbitro = new Arbitro('A-01', 'Bia');
    const disputa = new Disputa('D-01', equipe, arbitro, new PoliticaArena());

    expect(disputa.equipe).toBe(equipe);
    expect(disputa.arbitro).toBe(arbitro);
    expect(() => {
      (disputa as { id: string }).id = 'OUTRO';
    }).toThrow(TypeError);
  });

  it('o estado não pode ser alterado por fora', () => {
    const disputa = novaDisputa();

    expect(() => {
      (disputa as { estado: string }).estado = 'ENCERRADA';
    }).toThrow(TypeError);
    expect(disputa.estado).toBe('AGENDADA');
  });
});

describe('R05 — início (T07)', () => {
  it('T07: não inicia com equipe vazia e preserva o estado', () => {
    const disputa = novaDisputa(new PoliticaArena(), false);

    expect(() => disputa.iniciar()).toThrow(Error);
    expect(disputa.estado).toBe('AGENDADA');
  });

  it('não inicia duas vezes nem depois de encerrada', () => {
    const disputa = emAndamento();
    expect(() => disputa.iniciar()).toThrow(Error);
    expect(disputa.estado).toBe('EM_ANDAMENTO');

    disputa.registrarRodada(1, 0);
    disputa.encerrar();
    expect(() => disputa.iniciar()).toThrow(Error);
    expect(disputa.estado).toBe('ENCERRADA');
  });
});

describe('R06 — registro de rodadas (T08, T09)', () => {
  it('T08: em andamento, numera as rodadas a partir de 1', () => {
    const disputa = emAndamento();

    const r1 = disputa.registrarRodada(3, 1);
    const r2 = disputa.registrarRodada(0, 0);
    const r3 = disputa.registrarRodada(100, 100);

    expect([r1.numero, r2.numero, r3.numero]).toEqual([1, 2, 3]);
    expect(disputa.listarRodadas()).toEqual([
      { numero: 1, acertos: 3, faltas: 1 },
      { numero: 2, acertos: 0, faltas: 0 },
      { numero: 3, acertos: 100, faltas: 100 },
    ]);
  });

  it('não registra rodada fora de EM_ANDAMENTO', () => {
    const agendada = novaDisputa();
    expect(() => agendada.registrarRodada(1, 0)).toThrow(Error);
    expect(agendada.quantidadeRodadas).toBe(0);

    const encerrada = emAndamento();
    encerrada.registrarRodada(1, 0);
    encerrada.encerrar();
    expect(() => encerrada.registrarRodada(1, 0)).toThrow(Error);
    expect(encerrada.quantidadeRodadas).toBe(1);
  });

  it.each([
    [-1, 0],
    [0, -1],
    [101, 0],
    [0, 101],
    [1.5, 0],
    [0, 0.1],
    [Number.NaN, 0],
    [0, Number.POSITIVE_INFINITY],
  ])('T09: rejeita (%s acertos, %s faltas) com RangeError e preserva as rodadas', (acertos, faltas) => {
    const disputa = emAndamento();
    disputa.registrarRodada(2, 1);

    expect(() => disputa.registrarRodada(acertos, faltas)).toThrow(RangeError);

    expect(disputa.listarRodadas()).toEqual([{ numero: 1, acertos: 2, faltas: 1 }]);
    expect(disputa.estado).toBe('EM_ANDAMENTO');
  });

  it('T09: aceita até 100 rodadas e rejeita a 101ª preservando as anteriores', () => {
    const disputa = emAndamento();
    for (let i = 0; i < 100; i++) disputa.registrarRodada(1, 0);

    expect(() => disputa.registrarRodada(1, 0)).toThrow(RangeError);

    expect(disputa.quantidadeRodadas).toBe(100);
    expect(disputa.listarRodadas().at(-1)?.numero).toBe(100);
  });
});

describe('R07 — composição das rodadas (T10)', () => {
  it('T10: alterar a lista devolvida não altera a disputa', () => {
    const disputa = emAndamento();
    disputa.registrarRodada(3, 1);

    const lista = disputa.listarRodadas();
    lista.push({ numero: 99, acertos: 100, faltas: 0 });
    lista.splice(0, 1);

    expect(disputa.listarRodadas()).toEqual([{ numero: 1, acertos: 3, faltas: 1 }]);
    expect(disputa.calcularPontos()).toBe(28);
  });

  it('T10: alterar os dados de uma rodada devolvida não altera a disputa', () => {
    const disputa = emAndamento();
    const devolvida = disputa.registrarRodada(3, 1) as { acertos: number };
    const consultada = disputa.listarRodadas()[0] as { faltas: number };

    try {
      devolvida.acertos = 100;
      consultada.faltas = 0;
    } catch {
      // Uma cópia congelada também atende ao contrato; o que importa é o estado interno.
    }

    expect(disputa.listarRodadas()).toEqual([{ numero: 1, acertos: 3, faltas: 1 }]);
    expect(disputa.calcularPontos()).toBe(28);
  });

  it('T10: a coleção interna de rodadas não é acessível por fora', () => {
    const disputa = emAndamento();

    expect(Object.keys(disputa)).not.toContain('rodadas');
  });
});

describe('R08 — encerramento (T11, T12)', () => {
  it('T11: não encerra sem rodadas e preserva o estado', () => {
    const disputa = emAndamento();

    expect(() => disputa.encerrar()).toThrow(Error);
    expect(disputa.estado).toBe('EM_ANDAMENTO');
  });

  it('T11: não encerra fora da sequência (AGENDADA ou já ENCERRADA)', () => {
    const agendada = novaDisputa();
    expect(() => agendada.encerrar()).toThrow(Error);
    expect(agendada.estado).toBe('AGENDADA');

    const encerrada = emAndamento();
    encerrada.registrarRodada(1, 0);
    encerrada.encerrar();
    expect(() => encerrada.encerrar()).toThrow(Error);
    expect(encerrada.estado).toBe('ENCERRADA');
  });

  it.each([
    ['ARENA', () => new PoliticaArena()],
    ['LABIRINTO', () => new PoliticaLabirinto()],
  ] as Array<[string, () => PoliticaPontuacao]>)(
    'T12: %s encerra com uma única rodada válida, sem exigência extra',
    (_m, criar) => {
      const disputa = emAndamento(criar());
      disputa.registrarRodada(0, 0);

      disputa.encerrar();

      expect(disputa.estado).toBe('ENCERRADA');
    },
  );
});

describe('R12 — a disputa delega o cálculo à política (polimorfismo)', () => {
  it('calcula pelos coeficientes da política recebida, sem decidir por modalidade', () => {
    const arena = emAndamento(new PoliticaArena());
    arena.registrarRodada(3, 1);
    const labirinto = emAndamento(new PoliticaLabirinto());
    labirinto.registrarRodada(2, 1);

    expect(arena.calcularPontos()).toBe(28);
    expect(labirinto.calcularPontos()).toBe(13);
  });

  it('uma modalidade nova funciona na disputa sem alterar a classe Disputa (OCP)', () => {
    class PoliticaDobro extends PoliticaPontuacao {
      constructor() {
        super('DOBRO',2,1);
      }
    }
    const disputa = emAndamento(new PoliticaDobro());
    disputa.registrarRodada(4, 2);

    expect(disputa.modalidade).toBe('DOBRO');
    expect(disputa.calcularPontos()).toBe(6);
  });
});

//Publicação com Mock Objects (R13–R17)

function criarMocks(elegivel = true) {
  const elegibilidade = { verificar: vi.fn((_codigo: string) => elegivel) } satisfies VerificadorElegibilidade;
  const repositorio = { salvar: vi.fn().mockResolvedValue(undefined) } satisfies RepositorioPlacares;
  const notificador ={ enviar: vi.fn().mockResolvedValue(undefined) } satisfies NotificadorArbitros;
  const publicador = new PublicadorPlacares(elegibilidade, repositorio, notificador);
  return { elegibilidade, repositorio, notificador, publicador };
}

//Disputa na etapa pedida
function disputaNaEtapa(
  etapa: 'AGENDADA' | 'EM_ANDAMENTO' | 'ENCERRADA',
  politica: PoliticaPontuacao = new PoliticaArena(),
): Disputa {
  const disputa =novaDisputa(politica);
  if (etapa === 'AGENDADA') return disputa;
  disputa.iniciar();
  disputa.registrarRodada(3, 1);
  if (etapa === 'ENCERRADA') disputa.encerrar();
  return disputa;
}

// Promise controlada manualmente: permite observar o sistema com a operação pendente
function adiada<T = void>() {
  let resolver!:(valor: T) => void;
  let rejeitar!: (erro: unknown)=> void;
  const promessa = new Promise<T>((res, rej) => {
    resolver = res;
    rejeitar = rej;
  });
  return { promessa,resolver, rejeitar };
}

describe('R13 — pré-condições da publicação (T15, T16)', () => {
  it.each(['AGENDADA', 'EM_ANDAMENTO'] as const)(
    'T15: disputa %s é rejeitada sem acionar nenhum colaborador',
    async (etapa) => {
      const { publicador, elegibilidade,repositorio, notificador } = criarMocks();

      await expect(publicador.publicar(disputaNaEtapa(etapa))).rejects.toThrow(Error);

      expect(elegibilidade.verificar).not.toHaveBeenCalled();
      expect(repositorio.salvar).not.toHaveBeenCalled();
      expect(notificador.enviar).not.toHaveBeenCalled();
    },
  );

  it('T16: equipe não elegível lança "Equipe não elegível" sem registro nem notificação', async () => {
    const { publicador, elegibilidade, repositorio, notificador } =criarMocks(false);

    await expect(publicador.publicar(disputaNaEtapa('ENCERRADA'))).rejects.toThrow(new Error('Equipe não elegível'));

    expect(elegibilidade.verificar).toHaveBeenCalledExactlyOnceWith('EQ-01');
    expect(repositorio.salvar).not.toHaveBeenCalled();
    expect(notificador.enviar).not.toHaveBeenCalled();
  });

  it('falha do verificador de elegibilidade é propagada sem efeitos externos', async () => {
    const { publicador, elegibilidade, repositorio, notificador } = criarMocks();
    elegibilidade.verificar.mockImplementation(() => {
      throw new Error('serviço de elegibilidade indisponível');
    });

    await expect(publicador.publicar(disputaNaEtapa('ENCERRADA'))).rejects.toThrow('indisponível');
    expect(repositorio.salvar).not.toHaveBeenCalled();
    expect(notificador.enviar).not.toHaveBeenCalled();
  });
});

describe('R14–R15 — publicação bem-sucedida (T17)', () => {
  it.each([
    ['ARENA', () => new PoliticaArena(), 28],
    ['LABIRINTO', () => new PoliticaLabirinto(), 20],
  ] as Array<[string, () => PoliticaPontuacao, number]>)(
    'T17: %s registra o resumo uma vez e notifica uma vez',
    async (modalidade, criar, pontos) => {
      const { publicador, elegibilidade, repositorio, notificador } = criarMocks();
      const esperado = { disputaId: 'D-01', equipeCodigo: 'EQ-01', arbitroCodigo: 'A-01', modalidade, pontos };

      const placar = await publicador.publicar(disputaNaEtapa('ENCERRADA', criar()));

      expect(placar).toEqual(esperado);
      expect(elegibilidade.verificar).toHaveBeenCalledExactlyOnceWith('EQ-01');
      expect(repositorio.salvar).toHaveBeenCalledExactlyOnceWith(esperado);
      expect(notificador.enviar).toHaveBeenCalledExactlyOnceWith('A-01', `Placar D-01: ${pontos} ponto(s)`);
    },
  );

  it('o resumo devolvido é imutável e igual ao registrado', async () => {
    const { publicador, repositorio }= criarMocks();

    const placar = await publicador.publicar(disputaNaEtapa('ENCERRADA'));

    expect(Object.isFrozen(placar)).toBe(true);
    expect(repositorio.salvar.mock.calls[0]?.[0]).toEqual(placar);
  });
});

describe('R16 — falhas dos colaboradores assíncronos (T18, T19)', () => {
  it('T18: rejeição do registro é propagada e impede a notificação', async () => {
    const { publicador, repositorio, notificador }= criarMocks();
    const falha = new Error('repositório indisponível');
    repositorio.salvar.mockRejectedValueOnce(falha);


    await expect(publicador.publicar(disputaNaEtapa('ENCERRADA'))).rejects.toBe(falha);

    expect(repositorio.salvar).toHaveBeenCalledTimes(1);
    expect(notificador.enviar).not.toHaveBeenCalled();
  });

  it('T19: rejeição da notificação é propagada e o registro permanece efetuado', async () => {
    const { publicador, repositorio, notificador } = criarMocks();
    const falha = new Error('notificador indisponível');
    notificador.enviar.mockRejectedValueOnce(falha);

    await expect(publicador.publicar(disputaNaEtapa('ENCERRADA'))).rejects.toBe(falha);

    expect(repositorio.salvar).toHaveBeenCalledTimes(1);
    expect(notificador.enviar).toHaveBeenCalledTimes(1);
    //O contrato do repositório não tem operação de desfazer
    expect(Object.keys(repositorio)).toEqual(['salvar']);
  });
});

describe('R15 — notificação só após a conclusão do registro (T20)', () => {
  it('T20: enviar() não começa enquanto a Promise de salvar() está pendente', async () => {
    const { publicador, repositorio, notificador } = criarMocks();
    const registro = adiada();
    repositorio.salvar.mockReturnValueOnce(registro.promessa);

    const publicacao = publicador.publicar(disputaNaEtapa('ENCERRADA'));

    // Esvazia a fila de microtarefas
    await new Promise((r) => setTimeout(r, 0));
    expect(repositorio.salvar).toHaveBeenCalledTimes(1);
    expect(notificador.enviar).not.toHaveBeenCalled();

    registro.resolver();
    await publicacao;

    expect(notificador.enviar).toHaveBeenCalledTimes(1);
  });

  it('T20: a ordem de CONCLUSÃO é registro → notificação', async () => {
    const eventos: string[] =[];
    const { publicador, repositorio, notificador } = criarMocks();
    repositorio.salvar.mockImplementationOnce(async () => {
      eventos.push('salvar:inicio');
      await new Promise((r) => setTimeout(r, 5));
      eventos.push('salvar:fim');
    });
    notificador.enviar.mockImplementationOnce(async() =>{
      eventos.push('enviar:inicio');
      eventos.push('enviar:fim');
    });

    await publicador.publicar(disputaNaEtapa('ENCERRADA'));

    expect(eventos).toEqual(['salvar:inicio', 'salvar:fim', 'enviar:inicio', 'enviar:fim']);
  });

  it('T20: se o registro pendente for rejeitado, a notificação nunca começa', async () => {
    const { publicador, repositorio, notificador }=criarMocks();
    const registro =adiada();
    repositorio.salvar.mockReturnValueOnce(registro.promessa);

    const publicacao = publicador.publicar(disputaNaEtapa('ENCERRADA'));
    await new Promise((r)=> setTimeout(r, 0));
    registro.rejeitar(new Error('timeout'));

    await expect(publicacao).rejects.toThrow('timeout');
    expect(notificador.enviar).not.toHaveBeenCalled();
  });
});