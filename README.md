# Prototipo - Sistema de Registro La Mesa

Projeto em Next.js para simular um sistema de registro investigativo/policial.

## Como rodar localmente

```bash
npm install
npm run dev
```

Depois acesse:

```txt
http://localhost:3000
```

Login inicial do prototipo:

```txt
usuario: admin
senha: admin123
```

Voce pode trocar o usuario inicial usando variaveis de ambiente antes da primeira execucao:

```bash
LA_MESA_ADMIN_USER=seu_usuario
LA_MESA_ADMIN_PASSWORD=sua_senha
LA_MESA_ADMIN_NAME="Seu Nome"
```

## Fluxo principal

```txt
Dashboard
  ↓
Pastas de casos
  ↓
Arquivos dentro da pasta
  ↓
Relatorio / Evidencias / Editar
  ↓
Salvar no banco JSON
  ↓
Visualizar e imprimir
```

## Funcionalidades implementadas

- Dashboard institucional com resumo geral.
- Status de pastas: aberto, em investigacao, aguardando revisao, urgente, suspenso, concluido e arquivado.
- Numeracao oficial automatica no padrao `LM-INV-ANO-0001`, `LM-REL-ANO-0001`, `LM-DEP-ANO-0001`, etc.
- Tipos de arquivos diferentes, com campos especificos por tipo.
- Busca e filtros em pastas e arquivos.
- Pessoas envolvidas: vitimas, suspeitos, testemunhas, oficiais, peritos e outros.
- Historico de alteracoes salvo no arquivo.
- Evidencias completas com codigo, tipo, status, coleta, responsavel, local de armazenamento e cadeia de custodia.
- Linha do tempo dos acontecimentos.
- Validacoes antes de salvar e antes de concluir/arquivar uma pasta.
- Login de usuario com sessao em cookie HTTP-only.
- Banco JSON local em `data/db.json`.
- Busca global por pasta, arquivo, pessoa, evento e evidencia.
- Fluxo guiado de status de pastas.

## Persistencia

Sem configuracao de Postgres, os dados ficam em um banco JSON local no servidor Next.js:

```txt
data/db.json
```

O arquivo e criado automaticamente na primeira execucao. Ele guarda usuarios, hashes de senha, sessoes e pastas de casos.

Quando `DATABASE_URL` ou as variaveis `POSTGRES_HOST`, `POSTGRES_DB`, `POSTGRES_USER` e `POSTGRES_PASSWORD` estiverem configuradas, a aplicacao passa a usar PostgreSQL.

## PostgreSQL

Crie uma instancia PostgreSQL na Discloud ou em outro provedor e configure as variaveis no ambiente do app:

```txt
DATABASE_URL=postgres://usuario:senha@host:5432/banco
```

Ou, se receber os dados separados:

```txt
POSTGRES_HOST=host-do-banco
POSTGRES_PORT=5432
POSTGRES_DB=nome_do_banco
POSTGRES_USER=usuario
POSTGRES_PASSWORD=senha
```

Para criar/atualizar tabelas:

```bash
npm run db:migrate
```

Para importar o JSON local atual para o Postgres:

```bash
npm run db:import-json
```

Esse comando substitui o conteudo atual do Postgres pelos dados de `data/db.json`.

## Discloud

O projeto ja inclui:

```txt
discloud.config
.discloudignore
```

Antes de subir, ajuste o `ID` no `discloud.config` para o subdominio real do app principal. A Discloud exige que sites/APIs escutem na porta `8080`, entao o script de producao esta configurado como:

```bash
npm run start
```

que executa:

```bash
next start -p 8080
```
