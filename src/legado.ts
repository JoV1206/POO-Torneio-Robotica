/**
 * Torneio de robótica — versão legada.
 * Ponto de partida da avaliação prática individual.
 */

export type Modalidade = 'ARENA' | 'LABIRINTO';
export type EstadoDisputa = 'AGENDADA' | 'EM_ANDAMENTO' | 'ENCERRADA';

export type PlacarPublicado = Readonly<{
  disputaId: string;
  equipeCodigo: string;
  arbitroCodigo: string;
  modalidade: string;
  pontos: number;
}>;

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

// Dados de uma rodada usados no cálculo
export type DadosRodada = Readonly<{ numero: number; acertos: number; faltas: number }>;

// R06/R09: inteiro dentro do intervalo [minimo, maximo]. Lança RangeError.
export function exigirInteiroEntre(valor: number, minimo: number, maximo: number, campo: string): number {
  if (!Number.isInteger(valor) || valor < minimo || valor > maximo) {
    throw new RangeError(`${campo} deve ser inteiro entre ${minimo} e ${maximo}`);
  }
  return valor;
}

// R09/R12: abstração da pontuação

export abstract class PoliticaPontuacao {
  readonly modalidade: string;
  readonly #valorPorAcerto: number;
  readonly #descontoPorFalta: number;

  protected constructor(modalidade: string, valorPorAcerto: number, descontoPorFalta: number) {
    this.modalidade = exigirTexto(modalidade, 'Modalidade');
    this.#valorPorAcerto = exigirInteiroEntre(valorPorAcerto, 0, 1000, 'Valor por acerto');
    this.#descontoPorFalta = exigirInteiroEntre(descontoPorFalta, 0, 1000, 'Desconto por falta');
  }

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

// R10: acerto vale 10, falta desconta 2
export class PoliticaArena extends PoliticaPontuacao {
  constructor() {
    super('ARENA', 10, 2);
  }
}

//R11: acerto vale 7, falta desconta 1
export class PoliticaLabirinto extends PoliticaPontuacao {
  constructor() {
    super('LABIRINTO', 7, 1);
  }
}

export const LIMITE_RODADAS = 100;
export const LIMITE_POR_RODADA = 100;

/**
 * R07: parte da composição Disputa ◆— Rodada. NÃO é exportada: só a Disputa cria rodadas,
 * e para fora saem apenas cópias (DadosRodada).
 */
class Rodada {
  readonly numero: number;
  readonly acertos: number;
  readonly faltas: number;

  constructor(numero: number, acertos: number, faltas: number) {
    this.numero = numero;
    this.acertos = exigirInteiroEntre(acertos, 0, LIMITE_POR_RODADA, 'Acertos');
    this.faltas = exigirInteiroEntre(faltas, 0, LIMITE_POR_RODADA, 'Faltas');
    Object.freeze(this);
  }

  /** Cópia nova a cada chamada: a instância interna nunca sai da disputa. */
  paraDados(): DadosRodada {
    return { numero: this.numero, acertos: this.acertos, faltas: this.faltas };
  }
}

/**
 * Disputa: AGENDADA → EM_ANDAMENTO → ENCERRADA (R04–R08).
 * Equipe e árbitro são associados; as rodadas são compostas; a pontuação é delegada à política (R12).
 */
export class Disputa {
  readonly id: string;
  readonly #equipe: Equipe;
  readonly #arbitro: Arbitro;
  readonly #politica: PoliticaPontuacao;
  readonly #rodadas: Rodada[] = [];
  #estado: EstadoDisputa = 'AGENDADA';

  constructor(id: string, equipe: Equipe, arbitro: Arbitro, politica: PoliticaPontuacao) {
    this.id = exigirTexto(id, 'Identificador da disputa');
    if (equipe == null) throw new TypeError('Disputa exige uma equipe');
    if (arbitro == null) throw new TypeError('Disputa exige um árbitro');
    if (politica == null) throw new TypeError('Disputa exige uma política de pontuação');
    this.#equipe = equipe;
    this.#arbitro = arbitro;
    this.#politica = politica;
    Object.freeze(this);
  }

  get equipe(): Equipe {
    return this.#equipe;
  }

  get arbitro(): Arbitro {
    return this.#arbitro;
  }

  get modalidade(): string {
    return this.#politica.modalidade;
  }

  get estado(): EstadoDisputa {
    return this.#estado;
  }

  get quantidadeRodadas(): number {
    return this.#rodadas.length;
  }

  /** R05: só de AGENDADA, e com equipe que tenha integrante. */
  iniciar(): void {
    this.#exigirEstado('AGENDADA', 'iniciar');
    if (this.#equipe.quantidadeIntegrantes === 0) {
      throw new Error('Não é possível iniciar a disputa: a equipe não possui integrantes');
    }
    this.#estado = 'EM_ANDAMENTO';
  }

  /** R06/R07: única forma de criar rodada; valida tudo antes do push (R19). */
  registrarRodada(acertos: number, faltas: number): DadosRodada {
    this.#exigirEstado('EM_ANDAMENTO', 'registrar rodada');
    if (this.#rodadas.length >= LIMITE_RODADAS) {
      throw new RangeError(`A disputa admite no máximo ${LIMITE_RODADAS} rodadas`);
    }
    const rodada = new Rodada(this.#rodadas.length + 1, acertos, faltas);
    this.#rodadas.push(rodada);
    return rodada.paraDados();
  }

  /** R07/R18: cópias novas a cada consulta. */
  listarRodadas(): DadosRodada[] {
    return this.#rodadas.map((rodada) => rodada.paraDados());
  }

  /** R08: EM_ANDAMENTO e ao menos uma rodada, para qualquer modalidade. */
  encerrar(): void {
    this.#exigirEstado('EM_ANDAMENTO', 'encerrar');
    if (this.#rodadas.length === 0) {
      throw new Error('Não é possível encerrar uma disputa sem rodadas');
    }
    this.#estado = 'ENCERRADA';
  }

  /** R12: delega à política; a disputa não conhece a modalidade concreta. */
  calcularPontos(): number {
    return this.#politica.calcular(this.listarRodadas());
  }

  #exigirEstado(esperado: EstadoDisputa, operacao: string): void {
    if (this.#estado !== esperado) {
      throw new Error(`Não é possível ${operacao}: disputa está ${this.#estado}, esperado ${esperado}`);
    }
  }
}

// abstrações de colaboradores do publicador de placares
export interface VerificadorElegibilidade {
  verificar(equipeCodigo: string): boolean;
}

export interface RepositorioPlacares{
  salvar(placar: PlacarPublicado): Promise<void>;
}

export interface NotificadorArbitros {
  enviar(arbitroCodigo: string, texto:string): Promise<void>;
}

//publica placar, delegando a colaboradores. Lança Error se pré-condições não forem atendidas.
export class PublicadorPlacares {
  readonly #elegibilidade: VerificadorElegibilidade;
  readonly #repositorio: RepositorioPlacares;
  readonly #notificador:NotificadorArbitros;

  constructor(
    elegibilidade: VerificadorElegibilidade,
    repositorio:RepositorioPlacares,
    notificador: NotificadorArbitros,
  ) {
    this.#elegibilidade = elegibilidade;
    this.#repositorio = repositorio;
    this.#notificador=notificador;
  }

  async publicar(disputa: Disputa): Promise<PlacarPublicado> {
    // 1. Pré-condição local, antes de qualquer colaborador
    if (disputa.estado !=='ENCERRADA') {
      throw new Error(`Somente disputas ENCERRADAS podem ser publicadas (estado atual: ${disputa.estado})`);
    }
    // 2. Elegibilidade
    if (!this.#elegibilidade.verificar(disputa.equipe.codigo)) {
      throw new Error('Equipe não elegível');
    }
    const placar: PlacarPublicado =Object.freeze({
      disputaId: disputa.id,
      equipeCodigo: disputa.equipe.codigo,
      arbitroCodigo: disputa.arbitro.codigo,
      modalidade: disputa.modalidade,
      pontos: disputa.calcularPontos(),
    });
    
     await this.#repositorio.salvar(placar);
    
    await this.#notificador.enviar(placar.arbitroCodigo, `Placar ${placar.disputaId}: ${placar.pontos} ponto(s)`);
    return placar;
  }
}

export class ElegibilidadePorSuspensao implements VerificadorElegibilidade {
  readonly #suspensas: ReadonlySet<string>;

  constructor(codigosSuspensos: Iterable<string> = ['SUSPENSA']) {
    this.#suspensas =new Set(codigosSuspensos);
  }

  verificar(equipeCodigo: string): boolean {
    return !this.#suspensas.has(equipeCodigo);
  }
}

export class RepositorioPlacaresEmMemoria implements RepositorioPlacares {
  readonly #placares: PlacarPublicado[] = [];

  async salvar(placar: PlacarPublicado):Promise<void> {
    this.#placares.push({ ...placar });
  }

  listar(): PlacarPublicado[] {
    return this.#placares.map((p) => ({ ...p }));
  }
}

export type MensagemArbitro = Readonly<{ arbitroCodigo: string;texto: string }>;

export class NotificadorArbitrosEmMemoria implements NotificadorArbitros {
  readonly #mensagens: MensagemArbitro[] = [];

  async enviar(arbitroCodigo: string, texto: string): Promise<void> {
    this.#mensagens.push({ arbitroCodigo, texto });
  }

  listar(): MensagemArbitro[] {
    return this.#mensagens.map((m)=> ({ ...m }));
  }
}

export class CentralTorneio {
  readonly elegibilidade = new ElegibilidadePorSuspensao();
  readonly repositorio = new RepositorioPlacaresEmMemoria();
  readonly notificador = new NotificadorArbitrosEmMemoria();

  transferirIntegrante(origem: Equipe, destino: Equipe, matricula: string): void {
    new CoordenadorTransferencias().transferir(origem, destino, matricula);
  }

  calcularPontos(disputa: Disputa):number {
    return disputa.calcularPontos();
  }

  publicarPlacar(disputa: Disputa): Promise<PlacarPublicado> {
    return new PublicadorPlacares(this.elegibilidade, this.repositorio,this.notificador).publicar(disputa);
  }
}