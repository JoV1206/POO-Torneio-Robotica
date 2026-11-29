# Avaliação Prática Integradora — Torneio de Robótica

**Programação Orientada a Objetos — TypeScript + Vitest**

Trabalho individual, com prazo de duas semanas. Todos os requisitos R01–R20 e os cenários T01–T20 são disponibilizados desde o início; não haverá novos requisitos durante a avaliação.

## Enunciado oficial

Leia `AVALIACAO_TRABALHO_INTEGRADOR.pdf`. O documento apresenta o cenário, as regras, os testes exigidos, a rubrica, a política de uso de IA e o procedimento de defesa prática individual. O PDF não possui camada de texto selecionável; imagens e capturas de tela não são um mecanismo absoluto de proteção.

## Arquivos iniciais

- `src/legado.ts`: código legado com problemas intencionais de design a analisar e refatorar.
- `tests/legado.test.ts`: quatro testes de caracterização de comportamentos válidos.
- `docs/diagrama-legado-completo.drawio`: diagrama UML integrado e editável do legado.
- `docs/diagrama-legado-completo.svg` e `.png`: visualizações do mesmo modelo.
- `docs/COMO_ABRIR.md`: instruções de acesso ao diagrama.
- `package.json` e `tsconfig.json`: configuração do projeto.

## Preparação

Instale Node.js 20 ou superior e npm. Na pasta do projeto, execute:

```bash
npm install
npm run typecheck
npm test
```

O legado não atende necessariamente aos requisitos finais: os problemas são parte intencional da avaliação.

## Autoria e defesa

O estudante deverá apresentar código, testes, UML final, `docs/decisoes.md`, README, histórico Git e `docs/uso-ia.md` preenchido. A defesa prática individual terá peso de 25 pontos na nota total. Consulte o PDF para conhecer o que é permitido ou proibido quanto ao uso de ferramentas de IA e como será realizada a defesa. O arquivo `docs/uso-ia.md` já contém um modelo de registro em tabela. É obrigatório preencher a declaração de uso ou não uso de IA e, havendo uso, registrar as interações relevantes conforme o Apêndice A do enunciado.

**Não contém gabarito, solução de referência ou notas reservadas ao professor.**

# versão final corrigida

O código refatorado está no arquivo legado.ts e os testes no arquivo legado.test.ts;
Tive que atualizar a versão do Vitest de 4.0.0 -> 4.0.18 poid deu erro no inicio na hora de executar;
Adicinei o arquivo vitest.config.ts, porque deu conflito com a pasta AULA_1;

ps: "O arquivo de teste ficou enorme... muuita coisa pra testar..."