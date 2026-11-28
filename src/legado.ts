/**
 * Torneio de robótica — versão legada.
 * Ponto de partida da avaliação prática individual.
 */

export type Modalidade = 'ARENA' | 'LABIRINTO';
export type EstadoDisputa = 'AGENDADA' | 'EM_ANDAMENTO' | 'ENCERRADA';

export type PlacarPublicado = {
  disputaId: string;
  equipeCodigo: string;
  arbitroCodigo: string;
  modalidade: Modalidade;
  pontos: number;
};

// R01: Lança RangeError e devolve o valor normalizado.
export function exigirTexto(valor: string, campo: string): string {
  if (typeof valor !== 'string' || valor.trim().length === 0) {
    throw new RangeError(`${campo} é obrigatório e não pode ser vazio`);
  }
  return valor.trim();
}

export class Participante {
  readonly matricula: string;
  readonly nome: string;

  constructor(matricula: string, nome: string) {
    this.matricula = exigirTexto(matricula, 'Matrícula');
    this.nome = exigirTexto(nome, 'Nome do participante');
    Object.freeze(this);
  }
}

export class Equipe {
  public integrantes: Participante[] = [];

  constructor(
    public readonly codigo: string,
    public nome: string,
  ) {}

  adicionar(participante: Participante): void {
    this.integrantes.push(participante);
  }

  contem(matricula: string): boolean {
    return this.integrantes.some((p) => p.matricula === matricula);
  }

  retirar(matricula: string): Participante {
    const indice = this.integrantes.findIndex((p) => p.matricula === matricula);
    if (indice < 0) {
      throw new Error('Participante não encontrado');
    }
    return this.integrantes.splice(indice, 1)[0]!;
  }
}

export class Arbitro {
  constructor(
    public readonly codigo: string,
    public nome: string,
  ) {}
}

export class Rodada {
  constructor(
    public numero: number,
    public acertos: number,
    public faltas: number,
  ) {}
}

export class Disputa {
  public estado: EstadoDisputa = 'AGENDADA';
  public rodadas: Rodada[] = [];

  constructor(
    public readonly id: string,
    public readonly equipe: Equipe,
    public readonly arbitro: Arbitro,
    public readonly modalidade: Modalidade,
  ) {}

  iniciar(): void {
    this.estado = 'EM_ANDAMENTO';
  }

  registrarRodada(acertos: number, faltas: number): Rodada {
    const rodada = new Rodada(this.rodadas.length + 1, acertos, faltas);
    this.rodadas.push(rodada);
    return rodada;
  }

  listarRodadas(): Rodada[] {
    return this.rodadas;
  }

  encerrar(): void {
    this.estado = 'ENCERRADA';
  }
}

/**
 * Especialização legada utilizada em disputas da modalidade LABIRINTO.
 * O contrato geral da disputa encontra-se no enunciado da avaliação.
 */
export class DisputaLabirinto extends Disputa {
  constructor(id: string, equipe: Equipe, arbitro: Arbitro) {
    super(id, equipe, arbitro, 'LABIRINTO');
  }

  override encerrar(): void {
    if (this.rodadas.length < 2) {
      throw new Error('Uma disputa de labirinto exige duas rodadas');
    }
    super.encerrar();
  }
}

/** Interface de integração definida na versão legada. */
export interface OperacoesIntegracao {
  verificar(equipeCodigo: string): boolean;
  salvar(placar: PlacarPublicado): Promise<void>;
  enviar(arbitroCodigo: string, texto: string): Promise<void>;
}

export class ServicoElegibilidade implements OperacoesIntegracao {
  verificar(equipeCodigo: string): boolean {
    return equipeCodigo !== 'SUSPENSA';
  }

  async salvar(_placar: PlacarPublicado): Promise<void> {
    throw new Error('Salvar não é suportado por este serviço');
  }

  async enviar(_arbitroCodigo: string, _texto: string): Promise<void> {
    throw new Error('Enviar não é suportado por este serviço');
  }
}

export class RepositorioPlacares implements OperacoesIntegracao {
  public placares: PlacarPublicado[] = [];

  async salvar(placar: PlacarPublicado): Promise<void> {
    this.placares.push(placar);
  }

  verificar(_equipeCodigo: string): boolean {
    throw new Error('Verificar não é suportado pelo repositório');
  }

  async enviar(_arbitroCodigo: string, _texto: string): Promise<void> {
    throw new Error('Enviar não é suportado pelo repositório');
  }
}

export class NotificadorArbitros implements OperacoesIntegracao {
  public mensagens: Array<{ arbitroCodigo: string; texto: string }> = [];

  async enviar(arbitroCodigo: string, texto: string): Promise<void> {
    this.mensagens.push({ arbitroCodigo, texto });
  }

  verificar(_equipeCodigo: string): boolean {
    throw new Error('Verificar não é suportado pelo notificador');
  }

  async salvar(_placar: PlacarPublicado): Promise<void> {
    throw new Error('Salvar não é suportado pelo notificador');
  }
}

export class CentralTorneio {
  public disputas: Disputa[] = [];
  public elegibilidade = new ServicoElegibilidade();
  public repositorio = new RepositorioPlacares();
  public notificador = new NotificadorArbitros();

  transferirIntegrante(origem: Equipe, destino: Equipe, matricula: string): void {
    const integrante = origem.retirar(matricula);
    destino.adicionar(integrante);
  }

  calcularPontos(disputa: Disputa): number {
    let pontosPorAcerto = 0;
    let descontoPorFalta = 0;
    if (disputa.modalidade === 'ARENA') {
      pontosPorAcerto = 10;
      descontoPorFalta = 2;
    } else if (disputa.modalidade === 'LABIRINTO') {
      pontosPorAcerto = 7;
      descontoPorFalta = 1;
    }

    const acertos = disputa.rodadas.reduce((soma, r) => soma + r.acertos, 0);
    const faltas = disputa.rodadas.reduce((soma, r) => soma + r.faltas, 0);
    return Math.max(0, acertos * pontosPorAcerto - faltas * descontoPorFalta);
  }

  async publicarPlacar(disputa: Disputa): Promise<PlacarPublicado> {
    if (!this.elegibilidade.verificar(disputa.equipe.codigo)) {
      throw new Error('Equipe não elegível');
    }

    const placar: PlacarPublicado = {
      disputaId: disputa.id,
      equipeCodigo: disputa.equipe.codigo,
      arbitroCodigo: disputa.arbitro.codigo,
      modalidade: disputa.modalidade,
      pontos: this.calcularPontos(disputa),
    };

    await this.repositorio.salvar(placar);
    await this.notificador.enviar(
      disputa.arbitro.codigo,
      `Placar ${disputa.id}: ${placar.pontos} ponto(s)`,
    );
    this.disputas.push(disputa);
    return placar;
  }
}
