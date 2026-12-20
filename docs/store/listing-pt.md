# Página da loja: português (pt-BR, "você")

SPEC-056 AC 7. Para o Andrei colar no Play Console (Crescimento, Presença na loja, Página principal). `tests/core/listing.test.mjs` lê os três blocos abaixo e falha se um limite for passado ou se aparecer uma palavra proibida. Os fatos são os do jogo (README, `docs/game-design.md`); o que se diz do papai usa as palavras mais suaves de D-1 (um empurrão e uma queda, nunca algo quebrado); sem palavras de ranking, sem preço no texto, sem "grátis" no título nem na descrição curta. A linha de créditos é `creditsIdea` / `creditsMade` de `src/i18n.js` em uma frase.

## Título (no máximo 30 caracteres)

```text
BeBeBe Atrapar
```

## Descrição curta (no máximo 80 caracteres)

```text
Chegue por trás do papai e dê um abraço! Um jogo pensado por crianças.
```

## Descrição completa (no máximo 4000 caracteres)

```text
Chegue por trás do papai e dê um abraço nele!

BeBeBe Atrapar é um jogo de ação visto de cima, para crianças e suas famílias. Você é um dos Pequenos, um time de cinco amigos. O Grandão é o papai, e ele está muito bravo. Cada abraço pelas costas tira um dos corações de bravura dele. Quando o último some, o papai sorri, fica vermelhinho e volta para casa: "O papai ficou bonzinho de novo!"

COMO SE JOGA
• O papai olha em volta com um cone de visão amarelo. Ande por trás dele, esconda-se nos arbustos, atrás de paredes e de árvores, e abrace quando ele não estiver vendo você.
• Se o papai vir você, ele empurra e você cai. Um amigo fica ao seu lado e ajuda você a levantar. Se o papai vencer desta vez, você pode jogar a fase de novo na hora. Ninguém se machuca.
• Perto do papai, ande na ponta dos pés para ele não ouvir você.
• Ganhe moedas e estrelas e gaste com beijinhos, kits de resgate, melhorias e roupas.
• No fim de cada mundo você encontra um chefe: o chefe do parque, o treinador de futebol, o pedreiro e o papai mais bravo de todos.

SEIS MUNDOS
Parque, Campo de futebol, Cidade e Escola, mais os mundos bônus Praia e Inverno. Cada mundo tem 20 fases com casinhas, arbustos, lagos, itens e truques só dele. Depois da última fase, chovem moedas para todo mundo.

JOGUE COM OS AMIGOS
Até cinco crianças, cada uma no seu aparelho, podem jogar uma fase juntas on-line. Uma cria a sala e fala em voz alta o código de 5 letras; os amigos digitam e entram. Não há chat, nem texto livre entre os jogadores, nem contas: as salas são privadas e os nomes são escolhidos em listas.

COLECIONE E SE VISTA
Encontre as figurinhas escondidas para o seu álbum, descubra doze coisas secretas que o papai faz e experimente chapéus, óculos e outras coisas engraçadas nas crianças e no próprio papai.

PARA OS PAIS
• Sem anúncios, sem rastreamento, sem contas.
• O Parque, o tutorial e entrar na partida on-line de um amigo são de graça. Uma única compra, o Jogo completo, abre todos os outros mundos e permite criar partidas on-line. Sem assinaturas.
• O progresso fica no aparelho. Um código da tela dos adultos leva o progresso para outro aparelho.
• O que é para adultos (o código, as cópias, apagar tudo, o texto de privacidade, compartilhar o link de uma sala, a compra) fica atrás de uma pergunta para adultos.
• Depois da primeira abertura, o jogo funciona sem internet; só as salas on-line precisam dela.
• Em português, inglês, espanhol e russo.
• Política de privacidade: https://atrapar.bebebegames.com/privacy

PENSADO POR CRIANÇAS
A ideia e a história foram pensadas por três crianças: Kostya, Italo e Marco. O jogo foi feito pelo Andrei, com o Claude.
```

## Categoria e tags

- Categoria: **Jogos → Casual**.
- Tags (as mais próximas da lista do Play, até cinco): Casual, Arcade, Multijogador, Família, Infantil.
- Contato: `support@bebebegames.com`; site `https://atrapar.bebebegames.com/`; política de privacidade `https://atrapar.bebebegames.com/privacy`.

## Para uma versão sem a compra (antes do SPEC-055)

O item da compra acima só é verdadeiro numa versão com cobrança (SPEC-055). **Até lá, cole estes dois itens no lugar dele** (o segundo e o quarto de PARA OS PAIS), para a ficha nunca falar de uma compra que a versão não tem; volte aos de cima quando a compra sair.

> • Todos os mundos, o tutorial e as partidas on-line são de graça. Sem anúncios, sem assinaturas.
> • O que é para adultos (o código, as cópias, apagar tudo, o texto de privacidade, compartilhar o link de uma sala) fica atrás de uma pergunta para adultos.
