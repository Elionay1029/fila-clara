# Fila Clara

Painel de atendimento para demonstrar uma fila por ordem de chegada, sem servidor e sem dados pessoais. Projeto independente de portfólio em HTML, CSS e JavaScript.

## Prévia da demonstração

![Prévia ilustrada do painel Fila Clara: senha A02 em atendimento, duas aguardando e uma concluída.](docs/demo-fila.svg)

Prévia ilustrada baseada nas cores, nos componentes e nos registros fictícios da interface após chamar a primeira senha. Não é uma captura do navegador.

## Teste em 30 segundos

1. Abra `index.html` em um navegador recente. Não precisa instalar dependências.
2. Clique em **Chamar próxima**. A02 fica em atendimento no Guichê 01.
3. Conclua A02, filtre por **Concluídas** e confira a lista.
4. Combine a situação com o filtro de serviço (por exemplo, **Concluídas** e **Cadastro**). Os contadores continuam mostrando a fila inteira.
5. Emita uma nova senha escolhendo um serviço. Volte para **Todas** e **Todos** e recarregue a página para verificar a persistência.

O navegador pode desativar o armazenamento para arquivos locais. Se isso acontecer, rode `python3 -m http.server 8000` na pasta do projeto e abra `http://localhost:8000`.

## Decisões de implementação

- Uma senha só segue o fluxo **aguardando → em atendimento → concluída**.
- O botão de chamada fica desativado enquanto houver atendimento ativo. A próxima senha é a mais antiga ainda na fila.
- As métricas e a lista são derivadas do mesmo estado. Os filtros de situação e serviço podem ser combinados; mudam somente a lista exibida, nunca os contadores, a ordem FIFO ou as ações do guichê.
- O armazenamento usa `localStorage`; os dados são validados ao carregar. Se o armazenamento falhar, o painel segue em memória e avisa o operador.
- A interface usa rótulos, estados em texto, foco de teclado e mensagens de confirmação anunciadas por leitores de tela.
- Antes de emitir, chamar ou concluir uma senha, o painel verifica se houve mudança no armazenamento desde a última leitura. Se outra aba já salvou uma fila válida, o painel a atualiza e cancela a ação antiga; o operador deve conferi-la e repetir. Se a alteração for inválida ou o armazenamento tiver sido removido, pede recarga e não sobrescreve o conteúdo.

## Como apresentar numa entrevista

> É um painel para simular o atendimento de um guichê. Separei as regras da fila da visualização, de modo que a mesma mudança de estado atualiza contadores, cartões e histórico. Mantive a demo local para eliminar custo e instalação.

Este MVP é para um único operador no navegador. A detecção de alterações entre abas reduz sobrescritas sequenciais, mas não garante operações atômicas em abas simultâneas. Não inclui login, sincronização entre guichês, servidor, emissão em papel nem dados reais.

## Verificação

`node test.cjs` executa o JavaScript da página contra um DOM mínimo em memória, sem dependências: verifica transições da fila, foco, filtros combinados sem alterar métricas nem FIFO, emissão, persistência e falhas de armazenamento. Também verifica a restauração da ordem FIFO, o atendimento ativo após recarregar e a rejeição de estados persistidos malformados (inclusive valores não textuais, IDs duplicados ou dois atendimentos simultâneos), além de preservar alterações já gravadas por outra aba. Para validar a aparência e a navegação em um navegador, use o roteiro manual acima.
