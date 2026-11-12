# Gerar o instalador do OpenWhispr

No Terminal, na raiz do repositório:

```sh
npm run dmg
```

Ou abra `packaging/gerar-dmg.command` no Finder.

O fluxo prepara Globe, Whisper e Sherpa, executa os testes de regressão,
compila a interface, gera e verifica **um DMG para a arquitetura deste Mac**.
O instalador é entregue na pasta pessoal do usuário — neste Mac,
`/Users/rodrigomiranda/OpenWhispr-<versão>-<arquitetura>-<data>.dmg`.

Os intermediários ficam em `packaging/.build.noindex/`, fora da indexação
normal do Spotlight. São apagados após o sucesso; em caso de falha ficam
preservados para diagnóstico. O comando não cria cópias em `apps/` ou `dist/`.
Cada execução usa uma pasta isolada e um nome de entrega único.

Requisitos: macOS, Node/npm, dependências instaladas (`npm ci`) e ferramentas
Swift/Xcode. A primeira execução pode baixar os binários nativos e o Electron.

Este é um build local sem certificado Apple Developer, sem notarização e sem
publicação no GitHub. Para instalar, encerre o app, abra o DMG e substitua
`/Applications/OpenWhispr.app`. Não execute o aplicativo de dentro do DMG.
As configurações e o histórico ficam no Application Support e não são apagados.

Os comandos antigos de empacotamento continuam disponíveis para desenvolvimento
ou releases especiais; este é o fluxo recomendado para uso neste Mac.
