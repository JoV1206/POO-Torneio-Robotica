import { describe, expect, it } from 'vitest';
import {
  Arbitro,
  CentralTorneio,
  Disputa,
  Equipe,
  Participante,
} from '../src/legado';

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
