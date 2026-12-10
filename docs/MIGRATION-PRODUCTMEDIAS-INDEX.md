# Pendência separada: índice de `ProductMedias`

O Entity Framework identifica uma divergência preexistente entre o snapshot e o
modelo atual: o snapshot/histórico contém `IX_ProductMedias_ProductId`, enquanto
o modelo atual declara o índice composto por `ProductId` e `SortOrder`.

Essa pendência não interfere nas migrations da Meta. As migrations
`20261210100000_AddMarketingConsentToOrders` e
`20261210110000_AddMarketingUserAgentToOrders` alteram somente a tabela
`Orders`, adicionando colunas de marketing e seus registros em
`__EFMigrationsHistory`. Não há dependência entre os índices de `ProductMedias`
e essas duas migrations.

O índice deve ser regularizado em uma migration própria, após revisão do impacto
de consultas e do índice já existente no banco de produção. Não deve ser
misturado ao script de publicação da Meta.
