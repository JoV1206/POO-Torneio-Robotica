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

// R01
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
  readonly codigo: string;
  readonly nome: string;
  // R02/R18: coleção privada; a chave (matrícula) impede duplicatas.
  readonly #integrantes = new Map<string, Participante>();

  constructor(codigo: string, nome: string) {
    this.codigo = exigirTexto(codigo, 'Código da equipe');
    this.nome = exigirTexto(nome, 'Nome da equipe');
    Object.freeze(this);
  }

  get quantidadeIntegrantes(): number {
    return this.#integrantes.size;
  }

  adicionar(participante: Participante): void {
    if (this.#integrantes.has(participante.matricula)) {
      throw new Error(`Matrícula ${participante.matricula} já pertence à equipe ${this.codigo}`);
    }
    this.#integrantes.set(participante.matricula, participante);
  }

  contem(matricula: string): boolean {
    return this.#integrantes.has(matricula);
  }

  localizar(matricula: string): Participante | undefined {
    return this.#integrantes.get(matricula);
  }

  retirar(matricula: string): Participante {
    const participante = this.#integrantes.get(matricula);
    if (participante === undefined) {
      throw new Error('Participante não encontrado');
    }
    this.#integrantes.delete(matricula);
    return participante;
  }

  // R18: devolve cópia; alterar o array não altera a equipe.
  listarIntegrantes(): Participante[] {
    return [...this.#integrantes.values()];
  }
}

//R03: transfere um participante entre duas equipes. Verifica antes (R19).
export class CoordenadorTransferencias {
  transferir(origem: Equipe, destino: Equipe, matricula: string): void {
    if (origem === destino) {
      throw new Error('Origem e destino da transferência devem ser equipes distintas');
    }
    if (!origem.contem(matricula)) {
      throw new Error(`Matrícula ${matricula} não pertence à equipe de origem ${origem.codigo}`);
    }
    if (destino.contem(matricula)) {
      throw new Error(`Matrícula ${matricula} já existe na equipe de destino ${destino.codigo}`);
    }
    const participante = origem.retirar(matricula);
    destino.adicionar(participante);
  }
}

export class Arbitro {
  readonly codigo: string;
  readonly nome: string;

  constructor(codigo: string, nome: string) {
    this.codigo = exigirTexto(codigo, 'Código do árbitro');
    this.nome = exigirTexto(nome, 'Nome do árbitro');
    Object.freeze(this);
  }
}

export class Rodada {
  constructor(
    public numero: number,
    public acertos: number,
    public faltas: number,
  ) {}
}

// Dados de uma rodada usados no cálculo
export type DadosRodada = Readonly<{ numero: number; acertos: number; faltas: number }>;

// R06/R09: inteiro dentro do intervalo [minimo, maximo]. Lança RangeError
export function exigirInteiroEntre(valor: number, minimo: number, maximo: number, campo: string): number {
  if (!Number.isInteger(valor) || valor < minimo || valor > maximo) {
    throw new RangeError(`${campo} deve ser inteiro entre ${minimo} e ${maximo}`);
  }
  return valor;
}

//R09/R12: abstração da pontuação
export abstract class PoliticaPontuacao {
  readonly modalidade: string;
  readonly #valorPorAcerto: number;
  readonly #descontoPorFalta: number;

  protected constructor(modalidade: string, valorPorAcerto: number, descontoPorFalta: number) {
    this.modalidade = exigirTexto(modalidade, 'Modalidade');
    this.#valorPorAcerto = exigirInteiroEntre(valorPorAcerto, 0, 1000, 'Valor por acerto');
    this.#descontoPorFalta = exigirInteiroEntre(descontoPorFalta, 0, 1000, 'Desconto por falta');
  }

  // pontos = max(0, totalAcertos × valorPorAcerto − totalFaltas × descontoPorFalta)
  calcular(rodadas: readonly DadosRodada[]): number {
    let totalAcertos = 0;
    let totalFaltas = 0;
    for (const rodada of rodadas) {
      totalAcertos += rodada.acertos;
      totalFaltas += rodada.faltas;
    }
    return Math.max(0, totalAcertos * this.#valorPorAcerto - totalFaltas * this.#descontoPorFalta);
  }
}

// R10: acerto vale 10, falta desconta 2.
export class PoliticaArena extends PoliticaPontuacao {
  constructor() {
    super('ARENA', 10, 2);
  }
}

// R11: acerto vale 7, falta desconta 1.
export class PoliticaLabirinto extends PoliticaPontuacao {
  constructor() {
    super('LABIRINTO', 7, 1);
  }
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
    new CoordenadorTransferencias().transferir(origem, destino, matricula);
  }

    // Temporário: delega à política da modalidade
  calcularPontos(disputa: Disputa): number {
    const politicas: Record<Modalidade, PoliticaPontuacao> = {
      ARENA: new PoliticaArena(),
      LABIRINTO: new PoliticaLabirinto(),
    };
    return politicas[disputa.modalidade].calcular(disputa.rodadas);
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
