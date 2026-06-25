# MQTRS Guard

Protótipo educacional desenvolvido como parte de um Trabalho de Conclusão de Curso em Ciência da Computação.

O projeto simula uma extensão de navegador voltada à moderação de toxicidade, assédio e conteúdo de baixo valor informacional em uma rede social fictícia. A proposta demonstra como uma interface digital pode aplicar alertas, censura visual e bloqueio de interações suspeitas para favorecer ambientes digitais mais seguros.

## Objetivo

Demonstrar, em HTML, CSS e JavaScript, um modelo conceitual de apoio à moderação de comentários, mensagens e publicações em redes sociais.

O protótipo não substitui modelos reais de inteligência artificial, revisão humana ou políticas formais de plataforma. Ele serve como prova de conceito para apresentar o fluxo de decisão do MQTRS.

## Principais recursos

- Simulação de rede social com feed, posts, comentários e chat.
- Motor local de análise por regras e pontuação.
- Detecção de toxicidade, assédio, agressividade e baixo valor informacional.
- Censura automática de conteúdo suspeito.
- Bloqueio de inputs conforme nível de segurança.
- Modo moderado e modo rígido.
- Modo parental com senha local.
- Interface de extensão baseada em Manifest V3.

## Estrutura

- `rede-social.html`: simulação principal da rede social.
- `rede-social.css`: estilos da simulação.
- `rede-social.js`: lógica da simulação e interações dos usuários-bot.
- `mqtrs-engine.js`: motor local de classificação.
- `content.js`: script de integração da extensão com a página.
- `content.css`: estilos aplicados pela extensão.
- `popup.html`: painel da extensão.
- `popup.js`: controles do popup, segurança e modo parental.
- `manifest.json`: configuração da extensão Manifest V3.
- `index.html`: demonstração alternativa do protótipo.

## Como executar a simulação

Abra o arquivo `rede-social.html` no navegador.

Para testar como extensão:

1. Abra `chrome://extensions` ou `edge://extensions`.
2. Ative o modo de desenvolvedor.
3. Clique em `Carregar sem compactação`.
4. Selecione a pasta deste projeto.
5. Abra `rede-social.html`.
6. Use o popup da extensão para alternar entre os modos de segurança.

Em alguns navegadores, é necessário permitir que a extensão acesse URLs de arquivo nas configurações da própria extensão.

## Modos de segurança

### Moderado

- Conteúdo suspeito de terceiros é censurado automaticamente.
- O usuário pode revelar o conteúdo censurado.
- Inputs suspeitos do próprio usuário pedem confirmação antes do envio.

### Rígido

- Conteúdo suspeito de terceiros é censurado sem opção de revelação.
- Inputs suspeitos do usuário são bloqueados.
- A tolerância a toxicidade, assédio e conteúdo sem valor informacional é reduzida.

## Modo parental

O modo parental permite bloquear alterações na extensão por senha. Quando ativo, mudanças de modo, sensibilidade e desativação exigem autenticação.

A senha é armazenada localmente como hash com sal, sem salvar o texto puro.

## Observação acadêmica

Este projeto tem finalidade demonstrativa e educacional. A classificação é baseada em regras locais e não representa um sistema final de moderação. Em uma aplicação real, seria necessário combinar processamento de linguagem natural, validação com dados, auditoria de vieses, explicabilidade, revisão humana e conformidade com normas de privacidade.
