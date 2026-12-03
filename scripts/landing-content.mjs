export const LOCALES = {
  en: { prefix: "", htmlLang: "en", hreflang: "en", ogLocale: "en_US", name: "English" },
  de: { prefix: "de", htmlLang: "de", hreflang: "de", ogLocale: "de_DE", name: "Deutsch" },
  ru: { prefix: "ru", htmlLang: "ru", hreflang: "ru", ogLocale: "ru_RU", name: "Русский" },
  "zh-CN": { prefix: "zh-cn", htmlLang: "zh-Hans", hreflang: "zh-CN", ogLocale: "zh_CN", name: "简体中文" },
  "pt-BR": { prefix: "pt-br", htmlLang: "pt-BR", hreflang: "pt-BR", ogLocale: "pt_BR", name: "Português" },
};

export function urlFor(slug, locale) {
  const prefix = LOCALES[locale].prefix;
  return prefix ? `/${prefix}/${slug}` : `/${slug}`;
}

/** Where a guide lives: every guide sits under /docs, per language. */
export function docsUrl(slug, locale) {
  const prefix = LOCALES[locale].prefix;
  return prefix ? `/${prefix}/docs/${slug}` : `/docs/${slug}`;
}

/** The docs hub for a language. */
export function docsHubUrl(locale) {
  const prefix = LOCALES[locale].prefix;
  return prefix ? `/${prefix}/docs` : "/docs";
}

const LEGACY_EN = [
  { href: "/docs/how-to-make-an-osu-mania-map", label: "How to make an osu!mania map" },
  { href: "/docs/osu-mania-sv-editor", label: "Edit scroll velocity" },
  { href: "/docs/osu-to-stepmania", label: "Convert to StepMania, Quaver or Malody" },
  { href: "/docs/osu-mania-map-viewer", label: "Preview maps online" },
  { href: "/docs/osu-mania-pack-creator", label: "Combine maps into one pack" },
  { href: "/docs/arrowvortex-alternative", label: "Cascade and ArrowVortex compared" },
];

/**
 * Guides that exist in English only, written by hand in public/docs. The
 * hubs list them with this text, marked as English in other languages.
 */
export const ENGLISH_DOCS = {
  "how-to-make-an-osu-mania-map": {
    title: "How to make an osu!mania map",
    description: "Your first map in the browser, step by step: load a song, set BPM and offset, place notes and holds, add hitsounds, export an .osz.",
  },
  "osu-mania-map-viewer": {
    title: "Preview maps online",
    description: "Drop an .osz to watch it scroll with audio and hitsounds, playtest it, and inspect timing and SV.",
  },
  "osu-mania-sv-editor": {
    title: "Edit scroll velocity",
    description: "Generate constant, ramp and stutter SV, preview the curve before applying it, and play it live.",
  },
  "osu-to-stepmania": {
    title: "Convert to StepMania, Quaver or Malody",
    description: "Open .osz, .sm, .qp or .mcz and save it as any of the others.",
  },
  "arrowvortex-alternative": {
    title: "Cascade and ArrowVortex compared",
    description: "What each editor is built for, how charts move between them, and when to use which.",
  },
  "osu-mania-pack-creator": {
    title: "Combine maps into one pack",
    description: "Merge several maps into one .osz with shared metadata, per-map credits and safe file names.",
  },
};

/** How the hubs group the guides. `page` is translated, `english` isn't. */
export const DOCS_GROUPS = [
  { id: "start", items: [{ page: "play-osu-mania-online" }, { english: "how-to-make-an-osu-mania-map" }, { english: "osu-mania-map-viewer" }, { page: "osu-mania-playtest" }] },
  { id: "timing", items: [{ page: "osu-mania-bpm-finder" }, { english: "osu-mania-sv-editor" }] },
  { id: "share", items: [{ page: "osu-mania-aimod" }, { page: "osu-mania-map-card" }, { page: "osu-mania-collab" }] },
  { id: "games", items: [{ english: "osu-to-stepmania" }, { english: "arrowvortex-alternative" }, { english: "osu-mania-pack-creator" }] },
  { id: "desktop", items: [{ download: true }] },
  { id: "community", items: [{ page: "osu-mania-mapping-discord" }] },
];

export const UI = {
  en: {
    more: "More",
    home: "Cascade, the online osu!mania editor",
    discover: "Discover Cascade",
    languages: "Read this in",
    ogImageAlt: "Cascade, the osu!mania editor that runs in your browser",
    docs: "Docs",
    docsTitle: "osu!mania mapping guides",
    docsHeading: "Cascade docs",
    docsIntro: "Short guides to the things people do in Cascade, from a first map to sharing a finished one.",
    docsDescription: "Guides for mapping osu!mania in Cascade: making a first map, timing and SV, checking and sharing a map, converting to other games, and the desktop app.",
    englishOnly: "",
    docsCta: "Open the editor",
    docsGroups: {
      start: "Getting started",
      timing: "Timing and scroll speed",
      share: "Checking and sharing",
      games: "Other games and packs",
      desktop: "The desktop app",
      community: "Community",
    },
    legacy: LEGACY_EN,
  },
  de: {
    more: "Mehr",
    home: "Cascade, der osu!mania-Editor im Browser",
    discover: "Cascade entdecken",
    languages: "Diese Seite auf",
    ogImageAlt: "Cascade, der osu!mania-Editor im Browser",
    docs: "Doku",
    docsTitle: "Anleitungen zum osu!mania-Mapping",
    docsHeading: "Cascade-Doku",
    docsIntro: "Kurze Anleitungen für alles, was man in Cascade tut, von der ersten Map bis zum Teilen einer fertigen.",
    docsDescription: "Anleitungen zum osu!mania-Mapping mit Cascade: die erste Map, Timing und SV, Maps prüfen und teilen, in andere Spiele umwandeln und die Desktop-App.",
    englishOnly: "auf Englisch",
    docsCta: "Editor öffnen",
    docsGroups: {
      start: "Erste Schritte",
      timing: "Timing und Scrollgeschwindigkeit",
      share: "Prüfen und teilen",
      games: "Andere Spiele und Packs",
      desktop: "Die Desktop-App",
      community: "Community",
    },
    legacy: [],
  },
  ru: {
    more: "Ещё",
    home: "Cascade, редактор osu!mania в браузере",
    discover: "Знакомство с Cascade",
    languages: "Эта страница на",
    ogImageAlt: "Cascade, редактор osu!mania в браузере",
    docs: "Документация",
    docsTitle: "Руководства по маппингу osu!mania",
    docsHeading: "Документация Cascade",
    docsIntro: "Короткие руководства по всему, что делают в Cascade: от первой карты до публикации готовой.",
    docsDescription: "Руководства по маппингу osu!mania в Cascade: первая карта, тайминг и SV, проверка и публикация карты, конвертация в другие игры и приложение для компьютера.",
    englishOnly: "на английском",
    docsCta: "Открыть редактор",
    docsGroups: {
      start: "С чего начать",
      timing: "Тайминг и скорость прокрутки",
      share: "Проверка и публикация",
      games: "Другие игры и паки",
      desktop: "Приложение для компьютера",
      community: "Сообщество",
    },
    legacy: [],
  },
  "zh-CN": {
    more: "更多",
    home: "Cascade，浏览器里的 osu!mania 编辑器",
    discover: "了解 Cascade",
    languages: "其他语言",
    ogImageAlt: "Cascade，浏览器里的 osu!mania 编辑器",
    docs: "文档",
    docsTitle: "osu!mania 作图指南",
    docsHeading: "Cascade 文档",
    docsIntro: "简短的指南，涵盖在 Cascade 中从做第一张谱面到分享成品的各种操作。",
    docsDescription: "在 Cascade 中制作 osu!mania 谱面的简短指南：从第一张谱面开始，到找 BPM 和偏移、编辑 SV、按 F5 试玩、用 AiMod 检查、生成谱面卡片和实时协作，再到把谱面转换成 StepMania 等其他游戏的格式，以及下载桌面应用，一步步完成到分享成品。",
    englishOnly: "英文",
    docsCta: "打开编辑器",
    docsGroups: {
      start: "入门",
      timing: "Timing 与滚动速度",
      share: "检查与分享",
      games: "其他游戏与曲包",
      desktop: "桌面应用",
      community: "社区",
    },
    legacy: [],
  },
  "pt-BR": {
    more: "Mais",
    home: "Cascade, o editor de osu!mania no navegador",
    discover: "Conheça o Cascade",
    languages: "Leia em",
    ogImageAlt: "Cascade, o editor de osu!mania no navegador",
    docs: "Docs",
    docsTitle: "Guias de mapeamento de osu!mania",
    docsHeading: "Docs do Cascade",
    docsIntro: "Guias curtos para o que as pessoas fazem no Cascade, do primeiro mapa até compartilhar um pronto.",
    docsDescription: "Guias para mapear osu!mania no Cascade: o primeiro mapa, timing e SV, verificar e compartilhar um mapa, converter para outros jogos e o app para computador.",
    englishOnly: "em inglês",
    docsCta: "Abrir o editor",
    docsGroups: {
      start: "Primeiros passos",
      timing: "Timing e velocidade de rolagem",
      share: "Verificar e compartilhar",
      games: "Outros jogos e packs",
      desktop: "O app para computador",
      community: "Comunidade",
    },
    legacy: [],
  },
};

const playOnline = {
  slug: "play-osu-mania-online",
  updated: "2026-12-03",
  structured: (c, url) => ({
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: c.howToName,
    description: c.ogDescription,
    totalTime: "PT1M",
    tool: { "@type": "HowToTool", name: "Cascade" },
    url,
    step: c.steps.map((s) => ({
      "@type": "HowToStep",
      name: s.name,
      text: s.text,
    })),
  }),
  content: {
    en: {
      navLabel: "Play osu!mania online",
      title: "Play osu!mania Online in Your Browser | Cascade",
      description:
        "Play osu!mania online for free in your browser. Paste any osu! beatmap link or drop an .osz, then play it with real judgement windows, your skin and any rate.",
      ogTitle: "Play osu!mania online in your browser",
      ogDescription:
        "Paste an osu! beatmap link and play it in your browser with real judgement windows, osu! skins and rates from 0.75x to 2x. No download.",
      howToName: "How to play an osu!mania map online in the browser",
      steps: [
        { name: "Find a map", text: "Copy a beatmap link from osu.ppy.sh, or have an .osz file ready." },
        { name: "Import it", text: "Open Cascade, choose Import from osu! and paste the link, or drop the .osz onto the page." },
        { name: "Press F5", text: "The map starts on the playfield. Play 4K with D F J K, or tap the lanes on a touchscreen." },
        { name: "Read your results", text: "Accuracy, combo, unstable rate and a results screen show how the run went. Press F5 again to stop." },
      ],
      h1: "Play osu!mania online, right in your browser",
      lead: `      <p>
        Cascade is an osu!mania editor, and every map you open in it is also
        playable. Paste a link to any beatmap on osu.ppy.sh, press
        <code>F5</code> and play it in the same tab: no download, no install
        and no account.
      </p>`,
      cta: "Open Cascade and play a map",
      body: `      <h2>Any beatmap, from a link</h2>
      <p>
        Copy the address of a beatmap from the osu! website and paste it into
        <strong>Import from osu!</strong>. Cascade fetches the whole set from a
        beatmap mirror, with its song, background, hitsounds and every
        difficulty. A beatmapset ID works too, and so does an
        <code>.osz</code> you already have: drop it onto the page.
      </p>

      <h2>Plays like the game</h2>
      <p>
        Judgement follows osu!mania. The windows come from the map's overall
        difficulty, hits are graded MAX, 300, 200, 100, 50 or miss, and long
        note releases get their own window. While you play you see accuracy,
        combo, unstable rate and live NPS, and the run ends on a results
        screen.
      </p>
      <ul>
        <li><strong>Your skin</strong>: import an <code>.osk</code> and the playfield is laid out the way osu!stable lays it out, with the skin's keys, notes, hit bursts and ranking screen. Two community skins come built in.</li>
        <li><strong>Any rate</strong> from 0.75x to 2x, with judgement windows that scale the way the game scales them.</li>
        <li><strong>Every key count</strong>, 4K, 7K and the rest, with keys you can rebind in Settings.</li>
        <li><strong>Autoplay</strong>: press <code>Tab</code> during a run to let the CPU play the chart and watch how it should be hit.</li>
        <li><strong>Touchscreens</strong>: tap the lanes to play on a tablet or phone.</li>
      </ul>

      <h2>Send a map to a friend</h2>
      <p>
        Share a map from Cascade and its link opens a page that plays it on
        autoplay, with a choice of skins and scroll speed. Anyone who opens it
        can press <strong>Playtest it</strong> and play the map themselves.
      </p>

      <p class="note">
        Cascade is not the osu! client: scores are not submitted and there are
        no online leaderboards. It is the quickest way to play a map without
        installing anything, with a full editor in the same tab.
      </p>

      <h2>And when you want to change it</h2>
      <p>
        The map you are playing is open in the editor. Press <code>F5</code>
        to go back, move the notes that felt wrong, then
        <a href="/docs/osu-mania-playtest">playtest it again</a> or
        <a href="/docs/how-to-make-an-osu-mania-map">start a map of your own</a>.
      </p>`,
    },
    de: {
      navLabel: "osu!mania online spielen",
      title: "osu!mania online im Browser spielen | Cascade",
      description:
        "Spiele osu!mania kostenlos online im Browser. Füge einen osu!-Beatmap-Link ein oder zieh eine .osz hinein und spiele mit echten Wertungsfenstern und Skin.",
      ogTitle: "osu!mania online im Browser spielen",
      ogDescription:
        "Füge einen osu!-Beatmap-Link ein und spiele die Map im Browser, mit echten Wertungsfenstern, osu!-Skins und Raten von 0,75x bis 2x. Ohne Download.",
      howToName: "So spielst du eine osu!mania-Map online im Browser",
      steps: [
        { name: "Map finden", text: "Kopiere einen Beatmap-Link von osu.ppy.sh oder halte eine .osz-Datei bereit." },
        { name: "Importieren", text: "Öffne Cascade, wähle Von osu! importieren und füge den Link ein, oder zieh die .osz auf die Seite." },
        { name: "F5 drücken", text: "Die Map startet auf dem Spielfeld. 4K spielst du mit D F J K, auf einem Touchscreen tippst du auf die Spuren." },
        { name: "Ergebnis ansehen", text: "Genauigkeit, Combo, Unstable Rate und ein Ergebnisbildschirm zeigen, wie der Run lief. Mit F5 hörst du auf." },
      ],
      h1: "osu!mania online spielen, direkt im Browser",
      lead: `      <p>
        Cascade ist ein osu!mania-Editor, und jede Map, die du darin öffnest,
        ist auch spielbar. Füge den Link zu einer beliebigen Beatmap auf
        osu.ppy.sh ein, drück <code>F5</code> und spiel sie im selben Tab:
        ohne Download, ohne Installation und ohne Konto.
      </p>`,
      cta: "Cascade öffnen und eine Map spielen",
      body: `      <h2>Jede Beatmap, per Link</h2>
      <p>
        Kopiere die Adresse einer Beatmap von der osu!-Website und füge sie bei
        <strong>Von osu! importieren</strong> ein. Cascade lädt das ganze Set
        über einen Beatmap-Mirror, mit Song, Hintergrund, Hitsounds und allen
        Schwierigkeiten. Eine Beatmapset-ID geht auch, genauso wie eine
        <code>.osz</code>, die du schon hast: zieh sie einfach auf die Seite.
      </p>

      <h2>Spielt sich wie das Spiel</h2>
      <p>
        Die Wertung folgt osu!mania. Die Fenster ergeben sich aus der Overall
        Difficulty der Map, Treffer werden als MAX, 300, 200, 100, 50 oder Miss
        gewertet, und das Loslassen von Long Notes hat ein eigenes Fenster.
        Während du spielst, siehst du Genauigkeit, Combo, Unstable Rate und
        Live-NPS, und am Ende kommt ein Ergebnisbildschirm.
      </p>
      <ul>
        <li><strong>Dein Skin</strong>: Importiere eine <code>.osk</code>, und das Spielfeld wird so aufgebaut wie in osu!stable, mit den Tasten, Noten, Hit-Effekten und dem Ranking-Bildschirm des Skins. Zwei Community-Skins sind schon dabei.</li>
        <li><strong>Jede Rate</strong> von 0,75x bis 2x, mit Wertungsfenstern, die sich wie im Spiel mitskalieren.</li>
        <li><strong>Jede Tastenzahl</strong>, 4K, 7K und alle anderen, mit Tasten, die du in den Einstellungen neu belegen kannst.</li>
        <li><strong>Autoplay</strong>: Drück während eines Runs <code>Tab</code>, dann spielt der Computer die Map und du siehst, wie sie gespielt wird.</li>
        <li><strong>Touchscreens</strong>: Tippe auf die Spuren, um auf Tablet oder Handy zu spielen.</li>
      </ul>

      <h2>Schick eine Map an Freunde</h2>
      <p>
        Teile eine Map aus Cascade, und ihr Link öffnet eine Seite, die sie auf
        Autoplay abspielt, mit wählbarem Skin und Scrollgeschwindigkeit. Wer sie
        öffnet, kann auf <strong>Selbst spielen</strong> drücken und die Map
        selbst spielen.
      </p>

      <p class="note">
        Cascade ist nicht der osu!-Client: Scores werden nicht eingereicht, und
        es gibt keine Online-Bestenlisten. Es ist der schnellste Weg, eine Map
        ohne Installation zu spielen, mit einem vollen Editor im selben Tab.
      </p>

      <h2>Und wenn du etwas ändern willst</h2>
      <p>
        Die Map, die du spielst, ist im Editor geöffnet. Drück
        <code>F5</code>, um zurückzugehen, verschieb die Noten, die sich falsch
        angefühlt haben, und
        <a href="/de/docs/osu-mania-playtest">spiel sie erneut an</a>.
      </p>`,
    },
    ru: {
      navLabel: "Играть в osu!mania онлайн",
      title: "Играть в osu!mania онлайн в браузере | Cascade",
      description:
        "Играйте в osu!mania онлайн бесплатно в браузере. Вставьте ссылку на карту osu! или перетащите .osz и играйте с настоящими окнами точности, скином и рейтом.",
      ogTitle: "Играть в osu!mania онлайн в браузере",
      ogDescription:
        "Вставьте ссылку на карту osu! и играйте в браузере с настоящими окнами точности, скинами osu! и рейтом от 0,75x до 2x. Без скачивания.",
      howToName: "Как сыграть карту osu!mania онлайн в браузере",
      steps: [
        { name: "Найдите карту", text: "Скопируйте ссылку на карту с osu.ppy.sh или приготовьте файл .osz." },
        { name: "Импортируйте её", text: "Откройте Cascade, выберите «Импортировать из osu!» и вставьте ссылку или перетащите .osz на страницу." },
        { name: "Нажмите F5", text: "Карта запустится на игровом поле. 4K играется клавишами D F J K, а на сенсорном экране можно нажимать на дорожки." },
        { name: "Посмотрите результат", text: "Точность, комбо, UR и экран результатов покажут, как прошла попытка. Нажмите F5 ещё раз, чтобы закончить." },
      ],
      h1: "Играйте в osu!mania онлайн прямо в браузере",
      lead: `      <p>
        В редакторе osu!mania Cascade любую открытую карту можно сразу
        сыграть. Вставьте ссылку на любую карту с
        osu.ppy.sh, нажмите <code>F5</code> и играйте в той же вкладке: без
        скачивания, без установки и без аккаунта.
      </p>`,
      cta: "Открыть Cascade и сыграть карту",
      body: `      <h2>Любая карта по ссылке</h2>
      <p>
        Скопируйте адрес карты с сайта osu! и вставьте его в
        <strong>«Импортировать из osu!»</strong>. Cascade скачает весь сет
        через зеркало карт: песню, фон, хитсаунды и все сложности. Подойдёт и
        ID сета, и уже скачанный <code>.osz</code>: просто перетащите его на
        страницу.
      </p>

      <h2>Играется как в игре</h2>
      <p>
        Оценка попаданий такая же, как в osu!mania. Окна точности зависят от
        overall difficulty карты, попадания оцениваются как MAX, 300, 200, 100,
        50 или miss, а у отпускания лонгнотов своё окно. Во время игры видны
        точность, комбо, UR и NPS в реальном времени, а в конце открывается
        экран результатов.
      </p>
      <ul>
        <li><strong>Ваш скин</strong>: импортируйте <code>.osk</code>, и игровое поле будет устроено так же, как в osu!stable, с клавишами, нотами, эффектами попаданий и экраном результатов из скина. Два скина от сообщества уже встроены.</li>
        <li><strong>Любой рейт</strong> от 0,75x до 2x, а окна точности масштабируются так же, как в игре.</li>
        <li><strong>Любое число клавиш</strong>: 4K, 7K и все остальные, с клавишами, которые можно переназначить в настройках.</li>
        <li><strong>Автоплей</strong>: нажмите <code>Tab</code> во время игры, и карту сыграет компьютер, чтобы вы увидели, как её проходить.</li>
        <li><strong>Сенсорные экраны</strong>: нажимайте на дорожки, чтобы играть на планшете или телефоне.</li>
      </ul>

      <h2>Отправьте карту другу</h2>
      <p>
        Поделитесь картой из Cascade, и по её ссылке откроется страница, где
        карта играется на автоплее, с выбором скина и скорости прокрутки.
        Любой, кто её откроет, может нажать <strong>«Сыграть самому»</strong>
        и пройти карту сам.
      </p>

      <p class="note">
        Cascade не является клиентом osu!: результаты никуда не отправляются, и
        онлайн-таблиц рекордов нет. Это самый быстрый способ сыграть карту
        без установки, с полноценным редактором в той же вкладке.
      </p>

      <h2>А если хочется что-то поправить</h2>
      <p>
        Карта, которую вы играете, уже открыта в редакторе. Нажмите
        <code>F5</code>, чтобы вернуться, передвиньте ноты, которые ощущались
        неправильно, и
        <a href="/ru/docs/osu-mania-playtest">сыграйте её снова</a>.
      </p>`,
    },
    "zh-CN": {
      navLabel: "在线玩 osu!mania",
      title: "在浏览器里在线玩 osu!mania | Cascade",
      description:
        "在浏览器里免费在线玩 osu!mania。粘贴任意 osu! 谱面链接或拖入 .osz 文件，就能用真实的 osu!mania 判定区间、你自己的皮肤和 0.75x 到 2x 的倍速游玩。按 F5 开始，无需下载和安装，也不需要账号，触屏设备上点按轨道同样可以玩。",
      ogTitle: "在浏览器里在线玩 osu!mania",
      ogDescription:
        "粘贴一个 osu! 谱面链接，就能在浏览器里游玩：真实判定区间、osu! 皮肤和 0.75x 到 2x 的倍速，无需下载。",
      howToName: "如何在浏览器里在线游玩 osu!mania 谱面",
      steps: [
        { name: "找一张谱面", text: "从 osu.ppy.sh 复制谱面链接，或者准备好一个 .osz 文件。" },
        { name: "导入", text: "打开 Cascade，选择「从 osu! 导入」并粘贴链接，或者把 .osz 拖到页面上。" },
        { name: "按 F5", text: "谱面会在游戏区域开始。4K 用 D F J K 游玩，触屏设备上点按轨道即可。" },
        { name: "查看结果", text: "准确率、连击、UR 和结算画面会告诉你这次游玩的情况。再按一次 F5 即可结束。" },
      ],
      h1: "在浏览器里直接在线玩 osu!mania",
      lead: `      <p>
        Cascade 是一个 osu!mania 编辑器，你在里面打开的每一张谱面都可以直接游玩。
        粘贴 osu.ppy.sh 上任意谱面的链接，按 <code>F5</code>，就能在同一个标签页里开玩：
        无需下载、无需安装，也不需要账号。
      </p>`,
      cta: "打开 Cascade 玩一张谱面",
      body: `      <h2>任意谱面，一个链接就够</h2>
      <p>
        从 osu! 网站复制谱面地址，粘贴到 <strong>「从 osu! 导入」</strong>。
        Cascade 会通过谱面镜像下载整个谱面集，包括歌曲、背景、音效和所有难度。
        也可以直接输入谱面集 ID，或者把已有的 <code>.osz</code> 拖到页面上。
      </p>

      <h2>手感和游戏一致</h2>
      <p>
        判定遵循 osu!mania：判定区间由谱面的 overall difficulty 推导，
        打击会被判为 MAX、300、200、100、50 或 miss，长条尾部有自己的判定区间。
        游玩时会实时显示准确率、连击、UR 和 NPS，结束后进入结算画面。
      </p>
      <ul>
        <li><strong>你的皮肤</strong>：导入 <code>.osk</code>，游戏区域会按 osu!stable 的方式布局，使用皮肤自带的按键、音符、打击特效和结算画面。还内置了两款社区皮肤。</li>
        <li><strong>任意倍速</strong>：0.75x 到 2x，判定区间会像游戏里一样随倍速缩放。</li>
        <li><strong>任意键数</strong>：4K、7K 以及其他键数，按键可以在设置里重新绑定。</li>
        <li><strong>自动游玩</strong>：游玩中按 <code>Tab</code>，让电脑来打这张谱面，看看应该怎么打。</li>
        <li><strong>触屏</strong>：在平板或手机上点按轨道即可游玩。</li>
      </ul>

      <h2>把谱面发给朋友</h2>
      <p>
        在 Cascade 里分享一张谱面，它的链接会打开一个自动游玩的页面，可以选择皮肤和下落速度。
        打开链接的人都可以点 <strong>「亲自试玩」</strong>，自己来打这张谱面。
      </p>

      <p class="note">
        Cascade 不是 osu! 客户端：成绩不会被提交，也没有在线排行榜。
        它是不用安装任何东西就能玩一张谱面的最快方式，而且同一个标签页里就有完整的编辑器。
      </p>

      <h2>想改的时候</h2>
      <p>
        你正在玩的谱面已经在编辑器里打开了。按 <code>F5</code> 回去，挪动手感不对的音符，
        然后<a href="/zh-cn/docs/osu-mania-playtest">再试玩一次</a>。
      </p>`,
    },
    "pt-BR": {
      navLabel: "Jogar osu!mania online",
      title: "Jogar osu!mania online no navegador | Cascade",
      description:
        "Jogue osu!mania online e grátis no navegador. Cole qualquer link de beatmap do osu! ou arraste um .osz e jogue com as janelas de julgamento reais e sua skin.",
      ogTitle: "Jogue osu!mania online no navegador",
      ogDescription:
        "Cole um link de beatmap do osu! e jogue no navegador com as janelas de julgamento reais, skins do osu! e rates de 0,75x a 2x. Sem download.",
      howToName: "Como jogar um mapa de osu!mania online no navegador",
      steps: [
        { name: "Escolha um mapa", text: "Copie um link de beatmap do osu.ppy.sh ou tenha um arquivo .osz em mãos." },
        { name: "Importe", text: "Abra o Cascade, escolha Importar do osu! e cole o link, ou arraste o .osz para a página." },
        { name: "Aperte F5", text: "O mapa começa no campo de jogo. Jogue 4K com D F J K, ou toque nas pistas numa tela sensível ao toque." },
        { name: "Veja o resultado", text: "Precisão, combo, unstable rate e uma tela de resultados mostram como foi. Aperte F5 de novo para parar." },
      ],
      h1: "Jogue osu!mania online, direto no navegador",
      lead: `      <p>
        O Cascade é um editor de osu!mania, e todo mapa que você abre nele
        também pode ser jogado. Cole o link de qualquer beatmap do osu.ppy.sh,
        aperte <code>F5</code> e jogue na mesma aba: sem download, sem
        instalação e sem conta.
      </p>`,
      cta: "Abrir o Cascade e jogar um mapa",
      body: `      <h2>Qualquer beatmap, a partir de um link</h2>
      <p>
        Copie o endereço de um beatmap do site do osu! e cole em
        <strong>Importar do osu!</strong>. O Cascade baixa o set inteiro por um
        mirror de beatmaps, com música, fundo, hitsounds e todas as
        dificuldades. Um ID de beatmapset também funciona, assim como um
        <code>.osz</code> que você já tem: é só arrastar para a página.
      </p>

      <h2>Joga como o jogo</h2>
      <p>
        O julgamento segue o osu!mania. As janelas vêm do overall difficulty do
        mapa, os acertos recebem MAX, 300, 200, 100, 50 ou miss, e soltar uma
        long note tem a sua própria janela. Enquanto você joga, aparecem
        precisão, combo, unstable rate e NPS ao vivo, e a partida termina numa
        tela de resultados.
      </p>
      <ul>
        <li><strong>Sua skin</strong>: importe um <code>.osk</code> e o campo de jogo fica montado como no osu!stable, com as teclas, notas, efeitos de acerto e tela de ranking da skin. Duas skins da comunidade já vêm incluídas.</li>
        <li><strong>Qualquer rate</strong> de 0,75x a 2x, com janelas de julgamento que escalam como no jogo.</li>
        <li><strong>Qualquer número de teclas</strong>, 4K, 7K e os outros, com teclas que você pode trocar nas Configurações.</li>
        <li><strong>Autoplay</strong>: aperte <code>Tab</code> durante a partida para o computador jogar o mapa e mostrar como acertá-lo.</li>
        <li><strong>Telas sensíveis ao toque</strong>: toque nas pistas para jogar num tablet ou celular.</li>
      </ul>

      <h2>Mande um mapa para um amigo</h2>
      <p>
        Compartilhe um mapa pelo Cascade e o link abre uma página que o toca
        em autoplay, com escolha de skin e velocidade de rolagem. Quem abrir
        pode apertar <strong>Jogar você mesmo</strong> e jogar o mapa.
      </p>

      <p class="note">
        O Cascade não é o cliente do osu!: as pontuações não são enviadas e não
        há rankings online. É o jeito mais rápido de jogar um mapa sem instalar
        nada, com um editor completo na mesma aba.
      </p>

      <h2>E quando quiser mudar algo</h2>
      <p>
        O mapa que você está jogando já está aberto no editor. Aperte
        <code>F5</code> para voltar, mova as notas que pareceram erradas e
        <a href="/pt-br/docs/osu-mania-playtest">jogue de novo</a>.
      </p>`,
    },
  },
};

const playtest = {
  slug: "osu-mania-playtest",
  updated: "2026-12-03",
  structured: (c, url) => ({
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: c.howToName,
    description: c.ogDescription,
    totalTime: "PT1M",
    tool: { "@type": "HowToTool", name: "Cascade" },
    url,
    step: c.steps.map((s) => ({
      "@type": "HowToStep",
      name: s.name,
      text: s.text,
    })),
  }),
  content: {
    en: {
      navLabel: "Playtest osu!mania maps",
      title: "Playtest osu!mania Maps in Your Browser | Cascade",
      description:
        "Play the chart you are editing right away, with the real osu!mania judgement windows. See accuracy, combo, unstable rate and live NPS. No export needed.",
      ogTitle: "Playtest your osu!mania map without leaving the editor",
      ogDescription:
        "Press F5 and play the chart you are writing, with real judgement windows, accuracy, unstable rate and live NPS.",
      howToName: "How to playtest an osu!mania map in the browser",
      steps: [
        { name: "Open your map", text: "Load a map in Cascade or import an .osz." },
        { name: "Press F5", text: "The editor hands the chart straight to the playfield and starts the run." },
        { name: "Read the run stats", text: "Accuracy, combo, unstable rate, mean hit error and live NPS update while you play." },
        { name: "Go back and fix it", text: "Press F5 again to drop back into the editor at the same spot and adjust the pattern." },
      ],
      h1: "Play your osu!mania map without leaving the editor",
      lead: `      <p>
        The slowest part of mapping is finding out whether a pattern actually
        feels good. Normally that means exporting, opening the game, loading
        the set, playing, then coming back. Cascade removes the round trip:
        press <code>F5</code> and the chart you are editing becomes playable
        immediately, in the same tab, at the same timestamp.
      </p>`,
      cta: "Open the editor and playtest",
      body: `      <h2>Real judgement, not an approximation</h2>
      <p>
        The playfield uses the osu!mania judgement windows derived from your
        map's overall difficulty, so a run tells you something true about the
        chart. Hits are graded MAX, 300, 200, 100, 50 or miss, long note
        releases get their own wider window, and the numbers you get back are
        the ones you would get in game.
      </p>

      <h2>What the run tells you</h2>
      <ul>
        <li><strong>Accuracy and combo</strong> while the run is going, not just at the end.</li>
        <li><strong>Unstable rate</strong> and <strong>mean hit error</strong>, so you can see whether a section is genuinely hard or just badly timed.</li>
        <li><strong>Live NPS and peak NPS</strong>, which turn a vague feeling of density into a number you can compare between sections.</li>
        <li>A <strong>pp estimate</strong> for the difficulty as you write it.</li>
      </ul>

      <h2>Practise at any rate</h2>
      <p>
        Runs can be played anywhere from 0.75x to 2x. Slowing a burst down
        until you can actually read it is the fastest way to tell whether it is
        unfair or just unfamiliar, and speeding a calm section up exposes
        patterns that fall apart under pressure. The judgement windows scale
        with the rate exactly as the game scales them.
      </p>

      <p class="note">
        Playtest is a mapping tool, not a score submission. Nothing leaves your
        browser and no run is uploaded anywhere.
      </p>

      <h2>Then keep working</h2>
      <p>
        Press <code>F5</code> again and you are back in the editor at the same
        point, ready to move the note that just felt wrong. When the chart
        plays the way you want, export a <code>.osu</code> or <code>.osz</code>,
        or carry on with <a href="/docs/osu-mania-sv-editor">scroll velocity</a> and
        <a href="/docs/osu-mania-aimod">a full map check</a>.
      </p>`,
    },
    de: {
      navLabel: "osu!mania-Maps testspielen",
      title: "osu!mania-Maps im Browser testspielen | Cascade",
      description:
        "Spiele die Map, die du baust, sofort an, mit den echten osu!mania-Wertungsfenstern. Mit Genauigkeit, Combo, Unstable Rate und Live-NPS, ganz ohne Export.",
      ogTitle: "Teste deine osu!mania-Map direkt im Editor",
      ogDescription:
        "Drücke F5 und spiele die Map, an der du schreibst: echte Wertungsfenster, Genauigkeit, Unstable Rate und Live-NPS.",
      howToName: "So testest du eine osu!mania-Map im Browser",
      steps: [
        { name: "Map öffnen", text: "Lade eine Map in Cascade oder importiere eine .osz-Datei." },
        { name: "F5 drücken", text: "Der Editor übergibt die Map direkt an das Spielfeld und startet den Durchlauf." },
        { name: "Statistiken lesen", text: "Genauigkeit, Combo, Unstable Rate, mittlerer Trefferfehler und Live-NPS laufen während des Spielens mit." },
        { name: "Zurück und anpassen", text: "Drücke erneut F5, um an derselben Stelle in den Editor zurückzukehren und das Muster zu ändern." },
      ],
      h1: "Spiele deine osu!mania-Map, ohne den Editor zu verlassen",
      lead: `      <p>
        Der langsamste Teil des Mappings ist herauszufinden, ob sich ein Muster
        wirklich gut anfühlt. Normalerweise heißt das: exportieren, Spiel
        öffnen, Set laden, spielen, zurückkommen. Cascade spart diesen Umweg:
        Drücke <code>F5</code> und die Map, die du bearbeitest, ist sofort
        spielbar, im selben Tab und an derselben Stelle.
      </p>`,
      cta: "Editor öffnen und testspielen",
      body: `      <h2>Echte Wertung statt Näherung</h2>
      <p>
        Das Spielfeld nutzt die osu!mania-Wertungsfenster, die sich aus der
        Overall Difficulty deiner Map ergeben. Ein Durchlauf sagt also etwas
        Echtes über die Map aus. Treffer werden als MAX, 300, 200, 100, 50 oder
        Miss gewertet, das Loslassen langer Noten bekommt sein eigenes,
        breiteres Fenster, und die Zahlen entsprechen denen im Spiel.
      </p>

      <h2>Was dir ein Durchlauf verrät</h2>
      <ul>
        <li><strong>Genauigkeit und Combo</strong> laufend, nicht erst am Ende.</li>
        <li><strong>Unstable Rate</strong> und <strong>mittlerer Trefferfehler</strong>: So siehst du, ob eine Passage wirklich schwer oder nur schlecht getimt ist.</li>
        <li><strong>Live-NPS und Spitzen-NPS</strong> machen aus einem vagen Dichtegefühl eine vergleichbare Zahl.</li>
        <li>Eine <strong>pp-Schätzung</strong> für die Schwierigkeit, während du sie schreibst.</li>
      </ul>

      <h2>Übe in jedem Tempo</h2>
      <p>
        Durchläufe sind von 0,75x bis 2x möglich. Einen Burst so weit zu
        verlangsamen, dass du ihn wirklich lesen kannst, ist der schnellste Weg
        herauszufinden, ob er unfair oder nur ungewohnt ist. Umgekehrt zeigt
        eine beschleunigte ruhige Passage Muster, die unter Druck auseinander
        fallen. Die Wertungsfenster skalieren dabei genau wie im Spiel.
      </p>

      <p class="note">
        Testspielen ist ein Mapping-Werkzeug, keine Score-Einreichung. Nichts
        verlässt deinen Browser und kein Durchlauf wird irgendwo hochgeladen.
      </p>

      <h2>Und dann weiterarbeiten</h2>
      <p>
        Drücke wieder <code>F5</code> und du bist an derselben Stelle zurück im
        Editor, bereit, die Note zu verschieben, die sich gerade falsch
        angefühlt hat. Wenn die Map so spielt, wie du willst, exportiere eine
        <code>.osu</code>- oder <code>.osz</code>-Datei.
      </p>`,
    },
    ru: {
      navLabel: "Тестировать карты osu!mania",
      title: "Тестируйте карты osu!mania прямо в браузере | Cascade",
      description:
        "Играйте карту, которую редактируете, сразу, с настоящими окнами точности osu!mania. Точность, комбо, unstable rate и NPS в реальном времени, без экспорта.",
      ogTitle: "Тестируйте карту osu!mania, не выходя из редактора",
      ogDescription:
        "Нажмите F5 и сыграйте карту, которую пишете: настоящие окна точности, точность, unstable rate и NPS в реальном времени.",
      howToName: "Как протестировать карту osu!mania в браузере",
      steps: [
        { name: "Откройте карту", text: "Загрузите карту в Cascade или импортируйте файл .osz." },
        { name: "Нажмите F5", text: "Редактор передаёт карту прямо на игровое поле и запускает заход." },
        { name: "Смотрите статистику", text: "Точность, комбо, unstable rate, средняя ошибка и NPS обновляются прямо во время игры." },
        { name: "Вернитесь и поправьте", text: "Нажмите F5 ещё раз, чтобы вернуться в редактор на том же месте и изменить паттерн." },
      ],
      h1: "Играйте свою карту osu!mania, не выходя из редактора",
      lead: `      <p>
        Самая медленная часть маппинга — понять, действительно ли паттерн
        играется хорошо. Обычно это значит: экспортировать, открыть игру,
        загрузить сет, сыграть и вернуться назад. Cascade убирает этот круг:
        нажмите <code>F5</code>, и карта, которую вы редактируете, сразу
        становится играбельной, в той же вкладке и на том же месте.
      </p>`,
      cta: "Открыть редактор и сыграть",
      body: `      <h2>Настоящая точность, а не приближение</h2>
      <p>
        Игровое поле использует окна точности osu!mania, вычисленные из overall
        difficulty вашей карты, поэтому заход говорит о карте правду. Попадания
        оцениваются как MAX, 300, 200, 100, 50 или промах, отпускание длинных
        нот получает собственное более широкое окно, а числа совпадают с теми,
        что вы увидели бы в игре.
      </p>

      <h2>Что показывает заход</h2>
      <ul>
        <li><strong>Точность и комбо</strong> по ходу игры, а не только в конце.</li>
        <li><strong>Unstable rate</strong> и <strong>средняя ошибка попадания</strong>: видно, действительно ли участок сложный или просто плохо оттаймингован.</li>
        <li><strong>Текущий и пиковый NPS</strong> превращают смутное ощущение плотности в число, которое можно сравнивать.</li>
        <li><strong>Оценка pp</strong> для сложности прямо во время работы.</li>
      </ul>

      <h2>Тренируйтесь на любой скорости</h2>
      <p>
        Заходы доступны от 0,75x до 2x. Замедлить бёрст настолько, чтобы его
        реально можно было прочитать, — самый быстрый способ понять, нечестный
        он или просто непривычный. И наоборот, ускоренный спокойный участок
        покажет паттерны, которые разваливаются под давлением. Окна точности
        масштабируются точно так же, как в игре.
      </p>

      <p class="note">
        Тестовая игра — инструмент маппинга, а не отправка результата. Ничего не
        покидает ваш браузер, и ни один заход никуда не загружается.
      </p>

      <h2>А потом дальше за работу</h2>
      <p>
        Нажмите <code>F5</code> снова, и вы вернётесь в редактор на том же
        месте, готовые подвинуть ноту, которая только что игралась не так.
        Когда карта играется как надо, экспортируйте <code>.osu</code> или
        <code>.osz</code>.
      </p>`,
    },
    "zh-CN": {
      navLabel: "试玩 osu!mania 谱面",
      title: "在浏览器里试玩 osu!mania 谱面 | Cascade",
      description:
        "按 F5 立刻试玩正在编辑的 osu!mania 谱面，无需导出，也不用打开游戏。使用由 OD 推导出的真实判定区间，实时显示准确率、连击、UR、平均误差、NPS 和 pp 估算，还能在 0.75x 到 2x 之间调整倍速练习，再按一次 F5 就回到编辑器。",
      ogTitle: "不离开编辑器，直接试玩你的 osu!mania 谱面",
      ogDescription:
        "按 F5 就能玩你正在写的谱面：真实判定区间、准确率、UR 和实时 NPS。",
      howToName: "如何在浏览器里试玩 osu!mania 谱面",
      steps: [
        { name: "打开谱面", text: "在 Cascade 里加载谱面，或导入一个 .osz 文件。" },
        { name: "按 F5", text: "编辑器会把谱面直接交给游戏区域并开始这一次游玩。" },
        { name: "查看数据", text: "准确率、连击、UR、平均误差和实时 NPS 会在游玩过程中持续更新。" },
        { name: "回去修改", text: "再按一次 F5，就能回到编辑器中相同的位置去调整排键。" },
      ],
      h1: "不离开编辑器，直接玩你的 osu!mania 谱面",
      lead: `      <p>
        做图最慢的一步，是判断一段排键到底手感好不好。通常这意味着导出、打开游戏、
        加载谱面、游玩，然后再回来。Cascade 省掉了这一圈：按下 <code>F5</code>，
        你正在编辑的谱面立刻就能玩，还是同一个标签页、同一个时间点。
      </p>`,
      cta: "打开编辑器并试玩",
      body: `      <h2>真实判定，而不是近似</h2>
      <p>
        游戏区域使用由谱面 overall difficulty 推导出的 osu!mania 判定区间，
        因此一次游玩能真实反映谱面的情况。打击会被判定为 MAX、300、200、100、50
        或 miss，长条尾部有自己更宽的判定区间，得到的数字和游戏里一致。
      </p>

      <h2>一次游玩能告诉你什么</h2>
      <ul>
        <li>游玩过程中实时的<strong>准确率与连击</strong>，而不是只有结算。</li>
        <li><strong>UR</strong> 和<strong>平均打击误差</strong>，让你看清某一段是真的难，还是只是时间轴没对准。</li>
        <li><strong>实时 NPS 与峰值 NPS</strong>，把模糊的密度感受变成可比较的数字。</li>
        <li>边写边看的难度 <strong>pp 估算</strong>。</li>
      </ul>

      <h2>任意倍速练习</h2>
      <p>
        游玩速度可以在 0.75x 到 2x 之间调整。把一段密集串降速到能真正看清，
        是判断它究竟是不合理还是只是不熟悉的最快方法；反过来，把平缓段加速，
        则能暴露出在压力下会崩掉的排键。判定区间会像游戏里那样随倍速缩放。
      </p>

      <p class="note">
        试玩是做图工具，不是成绩提交。所有数据都留在你的浏览器里，任何一次游玩都不会被上传。
      </p>

      <h2>然后继续做图</h2>
      <p>
        再按一次 <code>F5</code>，你就回到编辑器中相同的位置，可以立刻去挪动刚才手感不对的那颗音符。
        当谱面玩起来符合预期，就导出 <code>.osu</code> 或 <code>.osz</code>。
      </p>`,
    },
    "pt-BR": {
      navLabel: "Testar mapas de osu!mania",
      title: "Teste mapas de osu!mania no navegador | Cascade",
      description:
        "Jogue na hora o mapa que você está editando, com as janelas de julgamento reais do osu!mania. Precisão, combo, unstable rate e NPS ao vivo, sem exportar.",
      ogTitle: "Teste seu mapa de osu!mania sem sair do editor",
      ogDescription:
        "Aperte F5 e jogue o mapa que você está escrevendo: janelas de julgamento reais, precisão, unstable rate e NPS ao vivo.",
      howToName: "Como testar um mapa de osu!mania no navegador",
      steps: [
        { name: "Abra seu mapa", text: "Carregue um mapa no Cascade ou importe um .osz." },
        { name: "Aperte F5", text: "O editor entrega o mapa direto para a área de jogo e começa a partida." },
        { name: "Leia as estatísticas", text: "Precisão, combo, unstable rate, erro médio e NPS ao vivo se atualizam enquanto você joga." },
        { name: "Volte e ajuste", text: "Aperte F5 de novo para voltar ao editor no mesmo ponto e mudar o padrão." },
      ],
      h1: "Jogue seu mapa de osu!mania sem sair do editor",
      lead: `      <p>
        A parte mais lenta de mapear é descobrir se um padrão realmente fica
        bom de jogar. Normalmente isso significa exportar, abrir o jogo,
        carregar o set, jogar e voltar. O Cascade elimina essa volta toda:
        aperte <code>F5</code> e o mapa que você está editando fica jogável na
        hora, na mesma aba e no mesmo ponto da música.
      </p>`,
      cta: "Abrir o editor e testar",
      body: `      <h2>Julgamento real, não uma aproximação</h2>
      <p>
        A área de jogo usa as janelas de julgamento do osu!mania derivadas do
        overall difficulty do seu mapa, então uma partida diz algo verdadeiro
        sobre ele. As notas são julgadas como MAX, 300, 200, 100, 50 ou miss, a
        soltura das notas longas tem a própria janela mais larga, e os números
        são os mesmos que você veria no jogo.
      </p>

      <h2>O que a partida mostra</h2>
      <ul>
        <li><strong>Precisão e combo</strong> durante a partida, não só no fim.</li>
        <li><strong>Unstable rate</strong> e <strong>erro médio</strong>, para saber se um trecho é difícil de verdade ou só está mal cronometrado.</li>
        <li><strong>NPS ao vivo e NPS de pico</strong>, que transformam uma sensação vaga de densidade em um número comparável.</li>
        <li>Uma <strong>estimativa de pp</strong> para a dificuldade enquanto você a escreve.</li>
      </ul>

      <h2>Treine em qualquer velocidade</h2>
      <p>
        As partidas rodam de 0,75x a 2x. Desacelerar um burst até conseguir
        lê-lo de verdade é o jeito mais rápido de saber se ele é injusto ou só
        pouco familiar, e acelerar um trecho calmo revela padrões que
        desmoronam sob pressão. As janelas de julgamento escalam junto,
        exatamente como no jogo.
      </p>

      <p class="note">
        O teste é uma ferramenta de mapeamento, não um envio de score. Nada sai
        do seu navegador e nenhuma partida é enviada para lugar nenhum.
      </p>

      <h2>Depois é só continuar</h2>
      <p>
        Aperte <code>F5</code> de novo e você volta ao editor no mesmo ponto,
        pronto para mover a nota que acabou de parecer errada. Quando o mapa
        jogar do jeito que você quer, exporte um <code>.osu</code> ou
        <code>.osz</code>.
      </p>`,
    },
  },
};

const collab = {
  slug: "osu-mania-collab",
  updated: "2026-12-03",
  content: {
    en: {
      navLabel: "Map together in real time",
      title: "Collaborative osu!mania Mapping in Real Time | Cascade",
      description:
        "Invite a mapper by osu! username and edit the same osu!mania map together. Live cursors and playhead, editor or viewer access, and timestamped comments.",
      ogTitle: "Map an osu!mania chart together, live",
      ogDescription:
        "Invite by osu! username, edit the same map at the same time, and leave comments pinned to a timestamp.",
      h1: "Map together, in the same chart, at the same time",
      lead: `      <p>
        Collab mapping normally runs on file swaps: someone exports a
        <code>.osz</code>, someone else opens it, edits, sends it back, and
        whoever forgot to pull first loses their work. Cascade keeps everyone in
        one live chart instead, so a guest difficulty or a full collab set is
        just two people in the same editor.
      </p>`,
      cta: "Open the editor",
      body: `      <h2>Invite by osu! username</h2>
      <p>
        Save a map to your account, open <em>Share</em>, and invite someone by
        their osu! username. They get a notification in their Cascade inbox and
        the map appears in their My Maps. Nobody has to send a file or agree on
        who is holding the latest version.
      </p>

      <h2>Editor or viewer</h2>
      <p>
        Each person you invite is an <strong>editor</strong>, who can change the
        chart, or a <strong>viewer</strong>, who can follow along and comment but
        not edit. Viewer access is the honest way to show a work in progress to
        someone whose opinion you want without risking the file.
      </p>

      <h2>You can see each other work</h2>
      <p>
        Everyone in the session shows up with their avatar, their cursor and
        their playhead, so you can watch where the other person is working and
        stay out of each other's way. Notes appear as they are placed. There is
        no save button to coordinate around and no merge step at the end.
      </p>

      <h2>Comments pinned to a timestamp</h2>
      <p>
        Feedback on a chart is useless if nobody can find the bar it is about.
        Comments in Cascade are anchored to a time in the song and to a
        difficulty, so clicking one jumps the editor straight to the pattern
        being discussed. Threads can be resolved once the note has been dealt
        with.
      </p>

      <p class="note">
        Collaboration needs an account, because invitations are tied to osu!
        usernames. Local maps stay entirely on your machine.
      </p>`,
    },
    de: {
      navLabel: "Gemeinsam in Echtzeit mappen",
      title: "osu!mania gemeinsam in Echtzeit mappen | Cascade",
      description:
        "Lade Mapper per osu!-Namen ein und bearbeitet dieselbe osu!mania-Map gemeinsam. Live-Cursor, Editor- oder Betrachterrechte und Zeitstempel-Kommentare.",
      ogTitle: "Baut eine osu!mania-Map gemeinsam, live",
      ogDescription:
        "Per osu!-Namen einladen, gleichzeitig dieselbe Map bearbeiten und Kommentare an einem Zeitstempel hinterlassen.",
      h1: "Gemeinsam mappen, in derselben Map, zur selben Zeit",
      lead: `      <p>
        Collab-Mapping läuft normalerweise über Dateiaustausch: Jemand
        exportiert eine <code>.osz</code>, jemand anderes öffnet sie,
        bearbeitet sie, schickt sie zurück, und wer vergessen hat, vorher die
        neueste Version zu holen, verliert seine Arbeit. Cascade hält
        stattdessen alle in derselben lebenden Map.
      </p>`,
      cta: "Editor öffnen",
      body: `      <h2>Einladen per osu!-Benutzername</h2>
      <p>
        Speichere eine Map in deinem Konto, öffne <em>Teilen</em> und lade
        jemanden über den osu!-Benutzernamen ein. Die Person bekommt eine
        Benachrichtigung im Cascade-Postfach, und die Map erscheint bei ihr
        unter „Meine Maps“. Niemand muss eine Datei verschicken oder klären,
        wer gerade die aktuelle Fassung hat.
      </p>

      <h2>Bearbeiten oder nur zusehen</h2>
      <p>
        Jede eingeladene Person ist entweder <strong>Editor</strong> und darf
        die Map ändern, oder <strong>Betrachter</strong> und darf mitlesen und
        kommentieren, aber nicht bearbeiten. Betrachterrechte sind der ehrliche
        Weg, jemandem einen Zwischenstand zu zeigen, ohne die Datei zu
        riskieren.
      </p>

      <h2>Ihr seht euch bei der Arbeit zu</h2>
      <p>
        Alle in der Sitzung erscheinen mit Avatar, Cursor und
        Abspielposition. So siehst du, wo die andere Person gerade arbeitet,
        und ihr geht euch nicht gegenseitig in die Quere. Noten tauchen auf,
        sobald sie gesetzt werden. Es gibt keinen Speicherknopf, den ihr
        abstimmen müsst, und keinen Merge-Schritt am Ende.
      </p>

      <h2>Kommentare am Zeitstempel</h2>
      <p>
        Feedback zu einer Map ist wertlos, wenn niemand die gemeinte Stelle
        findet. Kommentare in Cascade hängen an einer Zeit im Song und an einer
        Schwierigkeit. Ein Klick springt im Editor direkt zu der Stelle, um die
        es geht, und erledigte Threads lassen sich abhaken.
      </p>

      <p class="note">
        Zusammenarbeit braucht ein Konto, weil Einladungen an osu!-Namen
        hängen. Lokale Maps bleiben vollständig auf deinem Rechner.
      </p>`,
    },
    ru: {
      navLabel: "Совместный маппинг в реальном времени",
      title: "Совместный маппинг osu!mania в реальном времени | Cascade",
      description:
        "Пригласите маппера по нику osu! и редактируйте одну карту osu!mania вместе. Живые курсоры, права редактора или зрителя и комментарии ко времени.",
      ogTitle: "Стройте карту osu!mania вместе, в реальном времени",
      ogDescription:
        "Приглашайте по нику osu!, редактируйте одну карту одновременно и оставляйте комментарии, привязанные ко времени.",
      h1: "Маппите вместе, в одной карте, одновременно",
      lead: `      <p>
        Совместный маппинг обычно держится на обмене файлами: кто-то
        экспортирует <code>.osz</code>, кто-то другой открывает, правит,
        отправляет обратно, и тот, кто забыл сначала скачать свежую версию,
        теряет свою работу. Cascade вместо этого держит всех в одной живой
        карте.
      </p>`,
      cta: "Открыть редактор",
      body: `      <h2>Приглашение по нику osu!</h2>
      <p>
        Сохраните карту в своём аккаунте, откройте <em>Поделиться</em> и
        пригласите человека по нику osu!. Он получит уведомление во входящих
        Cascade, и карта появится у него в «Мои карты». Никому не нужно
        пересылать файл или выяснять, у кого сейчас актуальная версия.
      </p>

      <h2>Редактор или зритель</h2>
      <p>
        Каждый приглашённый — либо <strong>редактор</strong>, который может
        менять карту, либо <strong>зритель</strong>, который следит за работой и
        комментирует, но не правит. Права зрителя — честный способ показать
        промежуточный результат тому, чьё мнение вам важно, не рискуя файлом.
      </p>

      <h2>Вы видите работу друг друга</h2>
      <p>
        Все участники сессии видны с аватаром, курсором и позицией
        воспроизведения, так что вы понимаете, где сейчас работает другой, и не
        мешаете друг другу. Ноты появляются сразу после установки. Нет кнопки
        сохранения, вокруг которой надо договариваться, и нет слияния версий в
        конце.
      </p>

      <h2>Комментарии, привязанные ко времени</h2>
      <p>
        Отзыв о карте бесполезен, если никто не может найти нужный такт.
        Комментарии в Cascade привязаны ко времени в песне и к сложности:
        щелчок переносит редактор прямо к обсуждаемому месту, а закрытые ветки
        можно отмечать как решённые.
      </p>

      <p class="note">
        Для совместной работы нужен аккаунт, потому что приглашения привязаны к
        никам osu!. Локальные карты полностью остаются на вашем компьютере.
      </p>`,
    },
    "zh-CN": {
      navLabel: "实时协作做图",
      title: "实时协作制作 osu!mania 谱面 | Cascade",
      description:
        "用 osu! 用户名邀请作图者，在浏览器里实时编辑同一张 osu!mania 谱面，不用来回传 .osz 文件。每个人都带着头像、光标和播放位置出现，音符一放下就同步；可以设为编辑者或旁观者，还能留下绑定到时间点和难度的评论，并把处理完的讨论标记为已解决。",
      ogTitle: "多人实时一起做 osu!mania 谱面",
      ogDescription:
        "用 osu! 用户名邀请，同时编辑同一张谱面，并留下绑定到时间点的评论。",
      h1: "同一张谱面，同一时间，一起做图",
      lead: `      <p>
        联合作图通常靠传文件：一个人导出 <code>.osz</code>，另一个人打开、修改、
        再发回来，而忘了先拉取最新版本的那个人就会丢掉自己的工作。
        Cascade 让所有人待在同一张实时谱面里。
      </p>`,
      cta: "打开编辑器",
      body: `      <h2>用 osu! 用户名邀请</h2>
      <p>
        把谱面保存到账号里，打开<em>分享</em>，然后用 osu! 用户名邀请对方。
        对方会在 Cascade 收件箱收到通知，谱面也会出现在他的「我的谱面」里。
        谁都不用发文件，也不用确认最新版本在谁手上。
      </p>

      <h2>编辑者或旁观者</h2>
      <p>
        每个被邀请的人要么是<strong>编辑者</strong>，可以改动谱面；
        要么是<strong>旁观者</strong>，可以跟着看、可以评论，但不能编辑。
        旁观权限是把半成品拿给别人看又不担心文件被改坏的稳妥做法。
      </p>

      <h2>你们能看见彼此的工作</h2>
      <p>
        会话中的每个人都会带着头像、光标和播放位置出现，
        因此你能看到对方正在哪一段工作，互不干扰。音符一放下就会出现。
        没有需要互相协调的保存按钮，最后也不需要合并。
      </p>

      <h2>绑定到时间点的评论</h2>
      <p>
        如果没人找得到说的是哪一小节，对谱面的反馈就毫无意义。
        Cascade 的评论会绑定到歌曲中的某个时间和某个难度，
        点一下就能让编辑器跳到正在讨论的那段排键，处理完的讨论还能标记为已解决。
      </p>

      <p class="note">
        协作需要账号，因为邀请是绑定 osu! 用户名的。本地谱面则完全留在你自己的电脑上。
      </p>`,
    },
    "pt-BR": {
      navLabel: "Mapear junto em tempo real",
      title: "Mapeamento colaborativo de osu!mania em tempo real | Cascade",
      description:
        "Convide um mapper pelo nome de usuário do osu! e editem o mesmo mapa de osu!mania juntos. Cursores ao vivo, acesso de editor ou visualizador e comentários.",
      ogTitle: "Façam um mapa de osu!mania juntos, ao vivo",
      ogDescription:
        "Convide pelo nome de usuário do osu!, editem o mesmo mapa ao mesmo tempo e deixem comentários presos a um instante.",
      h1: "Mapeiem juntos, no mesmo mapa, ao mesmo tempo",
      lead: `      <p>
        Colaboração normalmente funciona na base da troca de arquivos: alguém
        exporta um <code>.osz</code>, outra pessoa abre, edita, devolve, e quem
        esqueceu de pegar a versão nova antes perde o próprio trabalho. O
        Cascade mantém todo mundo no mesmo mapa ao vivo.
      </p>`,
      cta: "Abrir o editor",
      body: `      <h2>Convide pelo nome de usuário do osu!</h2>
      <p>
        Salve um mapa na sua conta, abra <em>Compartilhar</em> e convide alguém
        pelo nome de usuário do osu!. A pessoa recebe uma notificação na caixa
        de entrada do Cascade e o mapa aparece em Meus Mapas. Ninguém precisa
        mandar arquivo nem combinar quem está com a versão mais recente.
      </p>

      <h2>Editor ou visualizador</h2>
      <p>
        Cada pessoa convidada é <strong>editor</strong>, e pode mudar o mapa, ou
        <strong>visualizador</strong>, que acompanha e comenta mas não edita. O
        acesso de visualizador é o jeito honesto de mostrar um trabalho em
        andamento para quem você quer ouvir sem arriscar o arquivo.
      </p>

      <h2>Vocês se veem trabalhando</h2>
      <p>
        Todo mundo na sessão aparece com avatar, cursor e posição de
        reprodução, então dá para ver em que trecho a outra pessoa está e não
        atrapalhar. As notas surgem conforme são colocadas. Não existe botão de
        salvar para combinar nem etapa de merge no fim.
      </p>

      <h2>Comentários presos a um instante</h2>
      <p>
        Um comentário sobre o mapa não serve de nada se ninguém acha o compasso
        de que ele fala. No Cascade os comentários ficam ancorados a um tempo da
        música e a uma dificuldade, então clicar em um leva o editor direto ao
        padrão em discussão, e as conversas resolvidas podem ser marcadas como
        tal.
      </p>

      <p class="note">
        A colaboração precisa de uma conta, porque os convites são ligados a
        nomes de usuário do osu!. Mapas locais ficam inteiramente na sua
        máquina.
      </p>`,
    },
  },
};

const aimod = {
  slug: "osu-mania-aimod",
  updated: "2026-12-03",
  content: {
    en: {
      navLabel: "Check a map before upload",
      title: "osu!mania AiMod: Check Your Map Before You Upload | Cascade",
      description:
        "Check your osu!mania mapset in the browser before you upload. Cascade flags metadata, timing, unsnapped notes and broken long notes, and jumps to each one.",
      ogTitle: "Check your osu!mania map before you upload it",
      ogDescription:
        "Metadata, timing, snapping, long notes and column errors, all flagged in one pass with a jump to each issue.",
      h1: "Find the problems before a modder does",
      lead: `      <p>
        Most of the notes you get on a first mod are not about taste. They are
        unsnapped objects, a difficulty with no red line, two notes stacked in
        one column, a long note one millisecond long. Cascade's
        <strong>AiMod</strong> sweeps the whole mapset for exactly that class of
        problem, so the feedback you do get is about the mapping.
      </p>`,
      cta: "Open the editor and run AiMod",
      body: `      <h2>What it checks</h2>
      <ul>
        <li><strong>Metadata</strong>: missing romanised title, artist or creator, and an empty tags field.</li>
        <li><strong>Mapset</strong>: no audio loaded, no difficulties, difficulties that share a name, and a set that mixes key counts.</li>
        <li><strong>Timing</strong>: a difficulty with no uninherited red line, objects that start before the first timing point, invalid BPM values, duplicate points, and inherited green lines sitting before the first red one.</li>
        <li><strong>Snapping</strong>: objects and long note ends that do not sit on the beat grid.</li>
        <li><strong>Notes</strong>: concurrent objects in the same column, long notes that end before they start, long notes too short to be playable, and objects in a column outside the key count.</li>
      </ul>

      <h2>Errors and warnings are not the same</h2>
      <p>
        Anything marked as an <strong>error</strong> will either break the file
        or get the set rejected: a missing creator, a chart with no timing, a
        note in column five of a 4K difficulty. A <strong>warning</strong> is
        something to look at and possibly keep, like a set that deliberately
        mixes key counts, or an unsnapped object in a section that is
        intentionally free.
      </p>

      <h2>Jump straight to the issue</h2>
      <p>
        Every finding names the difficulty it came from, so a set with eight
        charts still gives you a list you can work through instead of a wall of
        text. Fix, re-run, and watch the list shrink.
      </p>

      <p class="note">
        AiMod checks structure, not taste. It will never tell you a pattern is
        boring, and it is not a substitute for a real mod.
      </p>`,
    },
    de: {
      navLabel: "Map vor dem Upload prüfen",
      title: "osu!mania AiMod: Map vor dem Upload prüfen | Cascade",
      description:
        "Prüfe dein osu!mania-Mapset vor dem Upload. Cascade meldet fehlende Metadaten, Timing-Probleme und nicht gesnappte Objekte und springt zu jedem Fund.",
      ogTitle: "Prüfe deine osu!mania-Map, bevor du sie hochlädst",
      ogDescription:
        "Metadaten, Timing, Snapping, lange Noten und Spaltenfehler in einem Durchlauf, mit Sprung zu jedem Fund.",
      h1: "Finde die Fehler, bevor ein Modder sie findet",
      lead: `      <p>
        Die meisten Anmerkungen aus einem ersten Mod haben nichts mit Geschmack
        zu tun. Es sind ungesnappte Objekte, eine Schwierigkeit ohne rote Linie,
        zwei Noten in derselben Spalte, eine lange Note von einer Millisekunde.
        Cascades <strong>AiMod</strong> durchsucht das ganze Mapset genau nach
        dieser Art Problem, damit das Feedback, das du bekommst, wirklich vom
        Mapping handelt.
      </p>`,
      cta: "Editor öffnen und AiMod starten",
      body: `      <h2>Was geprüft wird</h2>
      <ul>
        <li><strong>Metadaten</strong>: fehlender romanisierter Titel, Künstler oder Creator und ein leeres Tags-Feld.</li>
        <li><strong>Mapset</strong>: kein Audio geladen, keine Schwierigkeiten, Schwierigkeiten mit gleichem Namen und ein Set, das Keymodes mischt.</li>
        <li><strong>Timing</strong>: eine Schwierigkeit ohne rote Linie, Objekte vor dem ersten Timing-Punkt, ungültige BPM-Werte, doppelte Punkte und grüne Linien vor der ersten roten.</li>
        <li><strong>Snapping</strong>: Objekte und Enden langer Noten, die nicht auf dem Raster liegen.</li>
        <li><strong>Noten</strong>: gleichzeitige Objekte in derselben Spalte, lange Noten, die vor ihrem Anfang enden, zu kurze lange Noten und Objekte in Spalten außerhalb des Keymodes.</li>
      </ul>

      <h2>Fehler und Warnungen sind nicht dasselbe</h2>
      <p>
        Was als <strong>Fehler</strong> markiert ist, macht entweder die Datei
        kaputt oder führt zur Ablehnung des Sets: fehlender Creator, eine Map
        ohne Timing, eine Note in Spalte fünf einer 4K-Schwierigkeit. Eine
        <strong>Warnung</strong> ist etwas, das du dir ansehen und bewusst
        behalten kannst, etwa ein Set, das absichtlich Keymodes mischt.
      </p>

      <h2>Direkt zur Fundstelle springen</h2>
      <p>
        Jeder Fund nennt die Schwierigkeit, aus der er stammt. So bekommst du
        auch bei acht Charts eine abarbeitbare Liste statt einer Textwand.
        Beheben, erneut laufen lassen, Liste schrumpfen sehen.
      </p>

      <p class="note">
        AiMod prüft Struktur, nicht Geschmack. Es wird dir nie sagen, dass ein
        Muster langweilig ist, und ersetzt keinen echten Mod.
      </p>`,
    },
    ru: {
      navLabel: "Проверить карту перед загрузкой",
      title: "osu!mania AiMod: проверьте карту перед загрузкой | Cascade",
      description:
        "Проверьте сет osu!mania в браузере перед загрузкой. Cascade находит проблемы метаданных и тайминга, несснапленные объекты и сломанные длинные ноты.",
      ogTitle: "Проверьте карту osu!mania перед загрузкой",
      ogDescription:
        "Метаданные, тайминг, снап, длинные ноты и ошибки колонок за один проход, с переходом к каждой находке.",
      h1: "Найдите проблемы раньше, чем их найдёт моддер",
      lead: `      <p>
        Большинство замечаний в первом моде вообще не про вкус. Это
        несснапленные объекты, сложность без красной линии, две ноты в одной
        колонке, длинная нота длиной в миллисекунду. <strong>AiMod</strong> в
        Cascade прочёсывает весь сет именно на такие проблемы, чтобы отзывы,
        которые вы получаете, были действительно про маппинг.
      </p>`,
      cta: "Открыть редактор и запустить AiMod",
      body: `      <h2>Что проверяется</h2>
      <ul>
        <li><strong>Метаданные</strong>: отсутствие романизированного названия, исполнителя или автора и пустое поле тегов.</li>
        <li><strong>Сет</strong>: не загружено аудио, нет сложностей, сложности с одинаковыми именами и сет, смешивающий количество клавиш.</li>
        <li><strong>Тайминг</strong>: сложность без красной линии, объекты до первой точки тайминга, недопустимые значения BPM, дублирующиеся точки и зелёные линии перед первой красной.</li>
        <li><strong>Снап</strong>: объекты и концы длинных нот, не попадающие в сетку.</li>
        <li><strong>Ноты</strong>: одновременные объекты в одной колонке, длинные ноты, заканчивающиеся раньше начала, слишком короткие длинные ноты и объекты в колонках вне выбранного режима.</li>
      </ul>

      <h2>Ошибки и предупреждения — разные вещи</h2>
      <p>
        Всё, помеченное как <strong>ошибка</strong>, либо ломает файл, либо
        приведёт к отклонению сета: нет автора, карта без тайминга, нота в пятой
        колонке 4K-сложности. <strong>Предупреждение</strong> — это то, на что
        стоит взглянуть и, возможно, оставить как есть, например сет, который
        осознанно смешивает режимы.
      </p>

      <h2>Переход прямо к проблеме</h2>
      <p>
        Каждая находка называет сложность, из которой она пришла, поэтому даже
        сет из восьми карт даёт список, который можно спокойно пройти, а не
        стену текста. Исправили, запустили заново, список стал короче.
      </p>

      <p class="note">
        AiMod проверяет структуру, а не вкус. Он никогда не скажет, что паттерн
        скучный, и не заменяет настоящий мод.
      </p>`,
    },
    "zh-CN": {
      navLabel: "上传前检查谱面",
      title: "osu!mania AiMod：上传前检查你的谱面 | Cascade",
      description:
        "上传前在浏览器里检查整套 osu!mania 谱面。Cascade 的 AiMod 会扫描元数据、谱面集、时间轴、对齐和音符，标出缺少的罗马音标题、没有红线的难度、未对齐的物件、重叠的音符和损坏的长条，区分错误与警告，并能直接跳到每一处问题。",
      ogTitle: "上传前先检查你的 osu!mania 谱面",
      ogDescription:
        "元数据、时间轴、对齐、长条和列错误，一次扫描全部标出，并能跳到每一处。",
      h1: "在 modder 发现之前先找出问题",
      lead: `      <p>
        第一次收到 mod 时，大多数意见其实和审美无关：未对齐的物件、没有红线的难度、
        同一列里叠了两个音符、只有一毫秒长的长条。Cascade 的 <strong>AiMod</strong>
        会针对这一类问题扫描整套谱面，让你真正收到的反馈是关于排键本身的。
      </p>`,
      cta: "打开编辑器并运行 AiMod",
      body: `      <h2>它会检查什么</h2>
      <ul>
        <li><strong>元数据</strong>：缺少罗马音标题、艺术家或作者，以及标签为空。</li>
        <li><strong>谱面集</strong>：没有加载音频、没有难度、难度重名，以及键数混用的谱面集。</li>
        <li><strong>时间轴</strong>：难度没有红线、物件早于第一个时间点、BPM 数值非法、时间点重复，以及绿线出现在第一条红线之前。</li>
        <li><strong>对齐</strong>：没有落在节拍网格上的物件和长条尾部。</li>
        <li><strong>音符</strong>：同一列中的重叠物件、结束早于开始的长条、短到无法游玩的长条，以及超出键数范围的列。</li>
      </ul>

      <h2>错误和警告不是一回事</h2>
      <p>
        标记为<strong>错误</strong>的问题，要么会让文件损坏，要么会导致谱面被拒：
        缺少作者、没有时间轴的谱面、4K 难度里出现在第五列的音符。
        <strong>警告</strong>则是值得看一眼、也可能刻意保留的东西，
        比如一个有意混用键数的谱面集。
      </p>

      <h2>直接跳到问题所在</h2>
      <p>
        每条结果都会标明它来自哪个难度，所以即使一套有八个难度，
        你拿到的也是一份可以逐条处理的清单，而不是一大段文字。
        改完再跑一次，看着清单变短。
      </p>

      <p class="note">
        AiMod 检查的是结构，不是审美。它永远不会告诉你某段排键无聊，也不能替代真正的 mod。
      </p>`,
    },
    "pt-BR": {
      navLabel: "Checar o mapa antes de enviar",
      title: "osu!mania AiMod: cheque seu mapa antes de enviar | Cascade",
      description:
        "Cheque seu mapset de osu!mania no navegador antes de enviar. O Cascade aponta erros de metadados e timing, objetos fora da grade e notas longas quebradas.",
      ogTitle: "Cheque seu mapa de osu!mania antes de enviar",
      ogDescription:
        "Metadados, timing, grade, notas longas e erros de coluna, tudo em uma passada, com um pulo até cada problema.",
      h1: "Ache os problemas antes que um modder ache",
      lead: `      <p>
        A maior parte das observações de um primeiro mod não é sobre gosto. São
        objetos fora da grade, uma dificuldade sem linha vermelha, duas notas
        empilhadas na mesma coluna, uma nota longa de um milissegundo. O
        <strong>AiMod</strong> do Cascade varre o mapset inteiro exatamente
        atrás desse tipo de problema, para que o retorno que você receber seja
        sobre o mapeamento.
      </p>`,
      cta: "Abrir o editor e rodar o AiMod",
      body: `      <h2>O que ele checa</h2>
      <ul>
        <li><strong>Metadados</strong>: título, artista ou criador romanizados faltando, e campo de tags vazio.</li>
        <li><strong>Mapset</strong>: sem áudio carregado, sem dificuldades, dificuldades com o mesmo nome e um set que mistura contagens de teclas.</li>
        <li><strong>Timing</strong>: dificuldade sem linha vermelha, objetos antes do primeiro ponto de timing, BPM inválido, pontos duplicados e linhas verdes antes da primeira vermelha.</li>
        <li><strong>Grade</strong>: objetos e finais de notas longas que não caem na grade de tempo.</li>
        <li><strong>Notas</strong>: objetos simultâneos na mesma coluna, notas longas que terminam antes de começar, notas longas curtas demais e objetos em colunas fora da contagem de teclas.</li>
      </ul>

      <h2>Erro e aviso não são a mesma coisa</h2>
      <p>
        O que aparece como <strong>erro</strong> quebra o arquivo ou faz o set
        ser rejeitado: criador faltando, um mapa sem timing, uma nota na coluna
        cinco de uma dificuldade 4K. Um <strong>aviso</strong> é algo para
        olhar e possivelmente manter, como um set que mistura contagens de
        teclas de propósito.
      </p>

      <h2>Pule direto para o problema</h2>
      <p>
        Cada achado diz de qual dificuldade veio, então um set com oito mapas
        ainda te dá uma lista para percorrer em vez de um muro de texto.
        Corrija, rode de novo e veja a lista encolher.
      </p>

      <p class="note">
        O AiMod checa estrutura, não gosto. Ele nunca vai dizer que um padrão é
        chato, e não substitui um mod de verdade.
      </p>`,
    },
  },
};

const timing = {
  slug: "osu-mania-bpm-finder",
  updated: "2026-12-03",
  structured: (c, url) => ({
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: c.howToName,
    description: c.ogDescription,
    totalTime: "PT2M",
    tool: { "@type": "HowToTool", name: "Cascade" },
    url,
    step: c.steps.map((s) => ({
      "@type": "HowToStep",
      name: s.name,
      text: s.text,
    })),
  }),
  content: {
    en: {
      navLabel: "Find BPM and offset",
      title: "BPM and Offset Finder for osu!mania Maps | Cascade",
      description:
        "Find the BPM and offset of any song in your browser. Cascade detects the tempo from the audio. Tap along to confirm it and check it with a metronome.",
      ogTitle: "Find the BPM and offset of any song, in the browser",
      ogDescription:
        "Detect BPM from the audio, tap to confirm, run a metronome over it and nudge the offset until it locks.",
      howToName: "How to time a song for an osu!mania map",
      steps: [
        { name: "Load the audio", text: "Drop an audio file into Cascade to start a map." },
        { name: "Detect the BPM", text: "Cascade analyses the waveform and proposes a tempo." },
        { name: "Tap to confirm", text: "Tap along with the song and compare the tapped tempo with the detected one." },
        { name: "Set the offset", text: "Put the playhead on the first beat and set the offset from it, then nudge in small steps." },
        { name: "Check with the metronome", text: "Play the song with the metronome on until the click sits exactly on the beat." },
      ],
      h1: "Find the BPM and offset of any song",
      lead: `      <p>
        Timing is the part of mapping that nothing else survives without. If the
        BPM is off by a hundredth or the offset is off by a few milliseconds,
        every snapped note in the chart is wrong and no amount of good patterning
        saves it. Cascade gives you three ways to get it right and a metronome to
        prove it.
      </p>`,
      cta: "Open the editor and start timing",
      body: `      <h2>Detected from the audio</h2>
      <p>
        Drop in a song and Cascade analyses the waveform to propose a tempo
        before you have tapped anything. For a track with a steady beat that is
        usually the answer, or close enough that a small nudge finishes the job.
      </p>

      <h2>Tap it yourself</h2>
      <p>
        Tap tempo is still the most reliable check for anything the detector
        finds ambiguous, like a song with a heavy off-beat or a slow intro. Tap
        along for a few bars and Cascade averages your taps into a BPM and an
        offset you can apply directly. If your tapped tempo and the detected one
        agree, you are done.
      </p>

      <h2>Nail the offset</h2>
      <p>
        Put the playhead on the first beat and set the offset from it, then
        nudge in small steps while the song plays. Turn the metronome on and the
        click either sits exactly on the sound or it does not, which is a far
        faster test than staring at the waveform.
      </p>

      <h2>BPM changes and gimmicks</h2>
      <p>
        Songs that speed up, slow down or drop a bar get more red lines, each
        with its own tempo, and the beat grid follows. Once the timing is right,
        the snap divisor actually means something and you can build the chart on
        top of it, then add
        <a href="/docs/osu-mania-sv-editor">scroll velocity</a> for effects that move
        the notes without moving them in time.
      </p>

      <p class="note">
        Timing first, patterns second. Re-timing a finished chart means
        re-snapping every note in it.
      </p>`,
    },
    de: {
      navLabel: "BPM und Offset finden",
      title: "BPM- und Offset-Finder für osu!mania-Maps | Cascade",
      description:
        "Finde BPM und Offset jedes Songs im Browser. Cascade erkennt das Tempo aus dem Audio, du tappst zur Bestätigung mit und prüfst es mit einem Metronom.",
      ogTitle: "Finde BPM und Offset jedes Songs im Browser",
      ogDescription:
        "BPM aus dem Audio erkennen, per Tap bestätigen, Metronom darüberlegen und den Offset feinjustieren.",
      howToName: "So timest du einen Song für eine osu!mania-Map",
      steps: [
        { name: "Audio laden", text: "Ziehe eine Audiodatei in Cascade, um eine Map zu starten." },
        { name: "BPM erkennen", text: "Cascade analysiert die Wellenform und schlägt ein Tempo vor." },
        { name: "Zur Bestätigung tappen", text: "Tappe zum Song mit und vergleiche dein Tempo mit dem erkannten." },
        { name: "Offset setzen", text: "Setze die Abspielposition auf den ersten Beat, übernimm den Offset und justiere in kleinen Schritten." },
        { name: "Mit Metronom prüfen", text: "Spiele den Song mit eingeschaltetem Metronom, bis der Klick genau auf dem Beat liegt." },
      ],
      h1: "Finde BPM und Offset jedes Songs",
      lead: `      <p>
        Timing ist der Teil des Mappings, ohne den nichts anderes überlebt.
        Stimmt die BPM um ein Hundertstel nicht oder der Offset um ein paar
        Millisekunden, ist jede gesnappte Note falsch, und kein gutes Patterning
        rettet das. Cascade bietet dir drei Wege zum richtigen Wert und ein
        Metronom als Beweis.
      </p>`,
      cta: "Editor öffnen und timen",
      body: `      <h2>Aus dem Audio erkannt</h2>
      <p>
        Zieh einen Song hinein und Cascade analysiert die Wellenform und
        schlägt ein Tempo vor, bevor du überhaupt getappt hast. Bei einem Track
        mit gleichmäßigem Beat ist das meist schon die Antwort oder nah genug,
        dass eine kleine Korrektur reicht.
      </p>

      <h2>Selbst tappen</h2>
      <p>
        Tap-Tempo bleibt die verlässlichste Kontrolle für alles, was die
        Erkennung nicht eindeutig findet, etwa Songs mit starkem Offbeat oder
        langsamem Intro. Tappe ein paar Takte mit, und Cascade mittelt daraus
        BPM und Offset, die du direkt übernehmen kannst. Stimmen getapptes und
        erkanntes Tempo überein, bist du fertig.
      </p>

      <h2>Den Offset treffen</h2>
      <p>
        Setze die Abspielposition auf den ersten Beat, übernimm den Offset und
        justiere dann in kleinen Schritten, während der Song läuft. Schalte das
        Metronom ein: Der Klick liegt entweder genau auf dem Klang oder nicht,
        und das ist deutlich schneller geprüft als am Wellenbild.
      </p>

      <h2>Tempowechsel und Gimmicks</h2>
      <p>
        Songs, die schneller oder langsamer werden, bekommen mehr rote Linien
        mit eigenem Tempo, und das Raster folgt. Sobald das Timing stimmt,
        bedeutet der Snap-Teiler wirklich etwas, und du kannst die Map darauf
        aufbauen.
      </p>

      <p class="note">
        Erst timen, dann mappen. Eine fertige Map neu zu timen heißt, jede Note
        darin neu zu snappen.
      </p>`,
    },
    ru: {
      navLabel: "Найти BPM и оффсет",
      title: "Поиск BPM и оффсета для карт osu!mania | Cascade",
      description:
        "Найдите BPM и оффсет любой песни в браузере. Cascade определяет темп по аудио, даёт подтвердить его отстукиванием и проверить метрономом.",
      ogTitle: "Найдите BPM и оффсет любой песни в браузере",
      ogDescription:
        "Определите BPM из аудио, подтвердите отстукиванием, включите метроном и подведите оффсет.",
      howToName: "Как отайминговать песню для карты osu!mania",
      steps: [
        { name: "Загрузите аудио", text: "Перетащите аудиофайл в Cascade, чтобы начать карту." },
        { name: "Определите BPM", text: "Cascade анализирует волновую форму и предлагает темп." },
        { name: "Подтвердите отстукиванием", text: "Постучите в такт песне и сравните полученный темп с определённым." },
        { name: "Задайте оффсет", text: "Поставьте позицию воспроизведения на первую долю, возьмите оффсет оттуда и подводите малыми шагами." },
        { name: "Проверьте метрономом", text: "Играйте песню с включённым метрономом, пока щелчок не ляжет точно на долю." },
      ],
      h1: "Найдите BPM и оффсет любой песни",
      lead: `      <p>
        Тайминг — та часть маппинга, без которой не выживает ничего остальное.
        Если BPM ошибается на сотую, а оффсет на несколько миллисекунд, то
        каждая снапнутая нота стоит неправильно, и никакое хорошее паттернинг
        этого не спасёт. Cascade даёт три способа попасть точно и метроном,
        чтобы это доказать.
      </p>`,
      cta: "Открыть редактор и начать тайминг",
      body: `      <h2>Определение из аудио</h2>
      <p>
        Перетащите песню, и Cascade проанализирует волновую форму и предложит
        темп ещё до того, как вы что-то отстучали. Для трека с ровным битом это
        обычно и есть ответ или достаточно близко, чтобы небольшая правка
        закончила дело.
      </p>

      <h2>Отстучите сами</h2>
      <p>
        Отстукивание остаётся самой надёжной проверкой для всего, что
        определитель считает неоднозначным: песни с сильным офф-битом или
        медленным вступлением. Постучите несколько тактов, и Cascade усреднит
        удары в BPM и оффсет, которые можно применить сразу. Если ваш темп и
        определённый совпали, дело сделано.
      </p>

      <h2>Точный оффсет</h2>
      <p>
        Поставьте позицию воспроизведения на первую долю, возьмите оффсет
        оттуда и подводите его малыми шагами прямо во время игры. Включите
        метроном: щелчок либо ложится ровно на звук, либо нет, и это гораздо
        более быстрый тест, чем разглядывание волновой формы.
      </p>

      <h2>Смены темпа и гиммики</h2>
      <p>
        Песни, которые ускоряются или замедляются, получают больше красных
        линий со своим темпом, и сетка следует за ними. Как только тайминг
        верен, делитель снапа начинает что-то значить, и на нём уже можно
        строить карту.
      </p>

      <p class="note">
        Сначала тайминг, потом паттерны. Переделать тайминг готовой карты
        означает заново снапнуть каждую ноту в ней.
      </p>`,
    },
    "zh-CN": {
      navLabel: "找 BPM 和偏移",
      title: "osu!mania 谱面的 BPM 与偏移查找器 | Cascade",
      description:
        "在浏览器里找出任意歌曲的 BPM 和偏移，为 osu!mania 谱面打好时间轴的基础。Cascade 会分析波形，直接从音频识别速度；你也可以跟着敲几个小节来确认，再把播放头放到第一拍设置偏移，打开节拍器听咔哒声是否正好对上，变速的歌曲还可以加更多红线。",
      ogTitle: "在浏览器里找出任意歌曲的 BPM 和偏移",
      ogDescription: "从音频识别 BPM，敲击确认，用节拍器检验，并微调偏移直到对齐。",
      howToName: "如何为 osu!mania 谱面对好时间轴",
      steps: [
        { name: "加载音频", text: "把音频文件拖进 Cascade 来开始一张谱面。" },
        { name: "识别 BPM", text: "Cascade 会分析波形并给出一个速度建议。" },
        { name: "敲击确认", text: "跟着歌曲敲击，把敲出来的速度和识别到的速度做对比。" },
        { name: "设置偏移", text: "把播放头放在第一拍上，据此设置偏移，然后小步微调。" },
        { name: "用节拍器检验", text: "开着节拍器播放歌曲，直到咔哒声正好落在拍点上。" },
      ],
      h1: "找出任意歌曲的 BPM 和偏移",
      lead: `      <p>
        时间轴是做图里其他一切赖以存在的部分。BPM 差了百分之一，或者偏移差了几毫秒，
        谱面里每一颗对齐过的音符都是错的，再好的排键也救不回来。
        Cascade 提供三种把它做对的方式，还有一个节拍器来证明。
      </p>`,
      cta: "打开编辑器开始对时间轴",
      body: `      <h2>从音频中识别</h2>
      <p>
        拖入一首歌，Cascade 会分析波形，在你还没敲任何东西之前就给出速度建议。
        对于节拍稳定的曲子，这通常就是答案，或者已经接近到只需要一点微调。
      </p>

      <h2>自己敲一遍</h2>
      <p>
        对于识别器判断模糊的情况，比如重后拍或者慢速前奏的歌，敲击定速仍然是最可靠的核对方式。
        跟着敲几个小节，Cascade 会把你的敲击平均成可以直接应用的 BPM 和偏移。
        如果你敲出来的速度和识别到的一致，那就搞定了。
      </p>

      <h2>把偏移对准</h2>
      <p>
        把播放头放到第一拍上并据此设置偏移，然后一边播放一边小步微调。
        打开节拍器，咔哒声要么正好落在声音上，要么没有，
        这比盯着波形看要快得多。
      </p>

      <h2>变速与花招</h2>
      <p>
        会加速、减速或者少一拍的歌需要更多红线，每条有自己的速度，节拍网格会跟着走。
        时间轴一旦正确，对齐分度才真正有意义，你才能在它上面搭建谱面。
      </p>

      <p class="note">
        先对时间轴，再排键。给做完的谱面重新对时间轴，意味着要把里面每一颗音符重新对齐。
      </p>`,
    },
    "pt-BR": {
      navLabel: "Achar BPM e offset",
      title: "Buscador de BPM e offset para mapas de osu!mania | Cascade",
      description:
        "Descubra o BPM e o offset de qualquer música no navegador. O Cascade detecta o tempo pelo áudio, você bate junto para confirmar e confere com metrônomo.",
      ogTitle: "Ache o BPM e o offset de qualquer música, no navegador",
      ogDescription:
        "Detecte o BPM pelo áudio, bata junto para confirmar, rode um metrônomo e ajuste o offset até travar.",
      howToName: "Como fazer o timing de uma música para osu!mania",
      steps: [
        { name: "Carregue o áudio", text: "Solte um arquivo de áudio no Cascade para começar um mapa." },
        { name: "Detecte o BPM", text: "O Cascade analisa a forma de onda e propõe um andamento." },
        { name: "Bata para confirmar", text: "Bata junto com a música e compare o andamento batido com o detectado." },
        { name: "Defina o offset", text: "Ponha o cursor no primeiro tempo, defina o offset a partir dele e ajuste em passos pequenos." },
        { name: "Confira no metrônomo", text: "Toque a música com o metrônomo ligado até o clique cair exatamente no tempo." },
      ],
      h1: "Ache o BPM e o offset de qualquer música",
      lead: `      <p>
        Timing é a parte do mapeamento sem a qual nada mais sobrevive. Se o BPM
        estiver errado por um centésimo ou o offset por alguns milissegundos,
        toda nota alinhada do mapa está no lugar errado, e nenhum padrão bom
        salva isso. O Cascade dá três caminhos para acertar e um metrônomo para
        provar.
      </p>`,
      cta: "Abrir o editor e começar o timing",
      body: `      <h2>Detectado pelo áudio</h2>
      <p>
        Solte uma música e o Cascade analisa a forma de onda e propõe um
        andamento antes de você bater qualquer coisa. Numa faixa de batida
        constante isso costuma ser a resposta, ou perto o bastante para um
        pequeno ajuste resolver.
      </p>

      <h2>Bata você mesmo</h2>
      <p>
        Bater o tempo continua sendo a checagem mais confiável para tudo que o
        detector achar ambíguo, como músicas com contratempo forte ou intro
        lenta. Bata junto por alguns compassos e o Cascade tira a média em um
        BPM e um offset que dá para aplicar direto. Se o seu andamento e o
        detectado combinam, acabou.
      </p>

      <h2>Acerte o offset</h2>
      <p>
        Ponha o cursor no primeiro tempo e defina o offset a partir dele, depois
        ajuste em passos pequenos com a música tocando. Ligue o metrônomo: o
        clique cai exatamente em cima do som ou não cai, e isso é um teste bem
        mais rápido do que encarar a forma de onda.
      </p>

      <h2>Mudanças de BPM</h2>
      <p>
        Músicas que aceleram, desaceleram ou comem um compasso ganham mais
        linhas vermelhas, cada uma com seu andamento, e a grade acompanha. Com o
        timing certo, o divisor de alinhamento passa a significar algo e dá para
        construir o mapa em cima dele.
      </p>

      <p class="note">
        Timing primeiro, padrões depois. Refazer o timing de um mapa pronto
        significa realinhar cada nota dele.
      </p>`,
    },
  },
};

const mapCardFigure = (src, width, height, alt, caption) => `      <figure>
        <img src="${src}" width="${width}" height="${height}" alt="${alt}" />
        <figcaption>${caption}</figcaption>
      </figure>`;

const mapCard = {
  slug: "osu-mania-map-card",
  updated: "2026-12-03",
  ogImage: { path: "/og-map-card.jpg?v=1", width: 1200, height: 630 },
  structured: (c, url) => ({
    "@context": "https://schema.org",
    "@type": "HowTo",
    name: c.howToName,
    description: c.ogDescription,
    totalTime: "PT2M",
    tool: { "@type": "HowToTool", name: "Cascade" },
    url,
    image: "https://cascade.sheepex.net/shots/map-card.webp",
    step: c.steps.map((s) => ({
      "@type": "HowToStep",
      name: s.name,
      text: s.text,
    })),
  }),
  content: {
    en: {
      navLabel: "Make a map card for your description",
      title: "osu!mania Map Card Generator with MSD | Cascade",
      description:
        "Turn an osu!mania difficulty into an image with its stats and every MSD skillset. Download a PNG or get a direct link for [img] in your map description.",
      ogTitle: "Turn your osu!mania map into a shareable card",
      ogDescription:
        "Star rating, BPM, length, note counts and every MSD skillset in one image, with a direct link for your osu! description.",
      ogImageAlt: "A Cascade map card for a 4K difficulty, with its MSD skillsets as bars",
      howToName: "How to add a map card to an osu! beatmap description",
      steps: [
        { name: "Open your map", text: "Load the map in Cascade, or import its .osz." },
        { name: "Open the Map Card", text: "Pick Map Card in Tools, or Create Map Card in the File menu." },
        { name: "Pick a look", text: "Choose a preset, a background style and the stats to show. The preview is the exact image you get." },
        { name: "Get the link", text: "Upload the card, copy the BBCode and paste it into your beatmap description." },
      ],
      h1: "A card for your map, with every skillset on it",
      lead: `      <p>
        A good description tells players what a map is before they download
        it. Cascade's <strong>Map Card</strong> puts the numbers people look
        for into one image: star rating, BPM, length, note and long note
        counts, and the MSD rating of every skillset, so a stream map reads as
        a stream map at a glance.
      </p>`,
      cta: "Open the editor and make a card",
      body: `${mapCardFigure(
        "/shots/map-card.webp",
        1600,
        1032,
        "A map card for a 4K difficulty with the background as a banner, the overall MSD, seven skillset bars and a row of map stats",
        "A 4K card with the background as a banner and the skillsets as bars.",
      )}

      <h2>Built from the map, not typed in</h2>
      <p>
        Title, artist, mapper and difficulty name come from the map's metadata.
        Star rating, BPM, length, note counts, notes per second, OD and HP are
        the same numbers the editor shows while you map, so the card never
        disagrees with the chart.
      </p>

      <h2>Every MSD skillset</h2>
      <p>
        For 4K, 6K and 7K difficulties the card runs Etterna's MinaCalc and
        shows the overall MSD next to stream, jumpstream, handstream, stamina,
        jackspeed, chordjack and technical, as bars, tiles or compact pills.
        Other key counts get the star rating and the map stats.
      </p>

${mapCardFigure(
  "/shots/map-card-tiles.webp",
  1600,
  802,
  "A map card for a 7K difficulty on a blurred full background, with the skillsets as tiles and an amber accent",
  "A 7K card with a blurred full background, tiles and an amber accent.",
)}

      <h2>Make it yours</h2>
      <ul>
        <li><strong>Background</strong>: the map's background as a banner, blurred behind the whole card, or the plain Cascade style.</li>
        <li><strong>Layout</strong>: a detailed card for the description, or a compact strip for Discord.</li>
        <li><strong>Accent</strong>: Cascade red, a few calm colours, or the colour of the difficulty's star rating.</li>
        <li><strong>Stats</strong>: turn any line on or off.</li>
        <li><strong>Presets</strong>: five built-in looks, plus your own, saved to your account.</li>
      </ul>

      <h2>One link that stays up to date</h2>
      <p>
        Download a PNG, copy the image straight into Discord, or host it on
        Cascade. A hosted card gets a direct image link, so it works inside
        <code>[img]</code> tags:
      </p>
      <p><code>[img]https://cascade.sheepex.net/card/your-card.png[/img]</code></p>
      <p>
        Update the card after a change and the link stays the same, so the
        description you already posted shows the new version. Cascade can also
        offer a card right after you export a map.
      </p>

      <p class="note">
        Hosting needs an osu! login. Everything else, including the PNG
        download, works without an account.
      </p>`,
    },
    de: {
      navLabel: "Map Card für die Beschreibung erstellen",
      title: "osu!mania Map Card mit MSD erstellen | Cascade",
      description:
        "Mach aus einer osu!mania-Schwierigkeit ein Bild mit Werten und allen MSD-Skillsets. Als PNG oder mit direktem Link für [img] in deiner Beschreibung.",
      ogTitle: "Mach aus deiner osu!mania-Map eine teilbare Karte",
      ogDescription:
        "Sternebewertung, BPM, Länge, Notenzahlen und jedes MSD-Skillset in einem Bild, mit direktem Link für deine osu!-Beschreibung.",
      ogImageAlt: "Eine Map Card von Cascade für eine 4K-Schwierigkeit, mit ihren MSD-Skillsets als Balken",
      howToName: "So fügst du eine Map Card in eine osu!-Beatmap-Beschreibung ein",
      steps: [
        { name: "Map öffnen", text: "Lade die Map in Cascade oder importiere ihre .osz." },
        { name: "Map Card öffnen", text: "Wähle unter Werkzeuge die Map Card oder im Menü Datei „Map Card erstellen“." },
        { name: "Aussehen wählen", text: "Wähle ein Preset, einen Hintergrundstil und die Werte, die angezeigt werden. Die Vorschau ist genau das Bild, das du bekommst." },
        { name: "Link holen", text: "Lade die Karte hoch, kopiere den BBCode und füge ihn in deine Beatmap-Beschreibung ein." },
      ],
      h1: "Eine Karte für deine Map, mit jedem Skillset darauf",
      lead: `      <p>
        Eine gute Beschreibung zeigt Spielern, was eine Map ist, bevor sie sie
        herunterladen. Die <strong>Map Card</strong> von Cascade bringt die
        Zahlen, nach denen alle suchen, in ein Bild: Sternebewertung, BPM,
        Länge, Noten und Long Notes sowie die MSD-Bewertung jedes Skillsets.
        So erkennt man eine Stream-Map auf einen Blick als Stream-Map.
      </p>`,
      cta: "Editor öffnen und Karte erstellen",
      body: `${mapCardFigure(
        "/shots/map-card.webp",
        1600,
        1032,
        "Eine Map Card für eine 4K-Schwierigkeit mit dem Hintergrund als Banner, dem Gesamt-MSD, sieben Skillset-Balken und einer Zeile mit Map-Werten",
        "Eine 4K-Karte mit dem Hintergrund als Banner und den Skillsets als Balken.",
      )}

      <h2>Aus der Map, nicht abgetippt</h2>
      <p>
        Titel, Künstler, Mapper und Name der Schwierigkeit kommen aus den
        Metadaten der Map. Sternebewertung, BPM, Länge, Notenzahlen, Noten pro
        Sekunde, OD und HP sind dieselben Werte, die der Editor beim Mappen
        zeigt. Die Karte widerspricht dem Chart also nie.
      </p>

      <h2>Jedes MSD-Skillset</h2>
      <p>
        Für 4K-, 6K- und 7K-Schwierigkeiten nutzt die Karte Etternas MinaCalc
        und zeigt das Gesamt-MSD neben Stream, Jumpstream, Handstream,
        Stamina, Jackspeed, Chordjack und Technical, als Balken, Kacheln oder
        kompakte Chips. Andere Keymodes bekommen die Sternebewertung und die
        Map-Werte.
      </p>

${mapCardFigure(
  "/shots/map-card-tiles.webp",
  1600,
  802,
  "Eine Map Card für eine 7K-Schwierigkeit auf weichgezeichnetem Vollbild-Hintergrund, mit den Skillsets als Kacheln und einem Akzent in Bernstein",
  "Eine 7K-Karte mit weichgezeichnetem Vollbild-Hintergrund, Kacheln und Bernstein-Akzent.",
)}

      <h2>Mach sie zu deiner</h2>
      <ul>
        <li><strong>Hintergrund</strong>: der Hintergrund der Map als Banner, weichgezeichnet hinter der ganzen Karte oder der schlichte Cascade-Stil.</li>
        <li><strong>Layout</strong>: eine ausführliche Karte für die Beschreibung oder ein kompakter Streifen für Discord.</li>
        <li><strong>Akzent</strong>: Cascade-Rot, ein paar ruhige Farben oder die Farbe der Sternebewertung.</li>
        <li><strong>Werte</strong>: jede Zeile lässt sich ein- und ausschalten.</li>
        <li><strong>Presets</strong>: fünf eingebaute Looks und deine eigenen, gespeichert in deinem Konto.</li>
      </ul>

      <h2>Ein Link, der aktuell bleibt</h2>
      <p>
        Lade ein PNG herunter, kopiere das Bild direkt in Discord oder hoste es
        auf Cascade. Eine gehostete Karte bekommt einen direkten Bildlink und
        funktioniert damit in <code>[img]</code>-Tags:
      </p>
      <p><code>[img]https://cascade.sheepex.net/card/your-card.png[/img]</code></p>
      <p>
        Aktualisierst du die Karte nach einer Änderung, bleibt der Link gleich.
        Die Beschreibung, die du schon gepostet hast, zeigt dann die neue
        Version. Nach einem Export kann Cascade dir auch direkt eine Karte
        anbieten.
      </p>

      <p class="note">
        Zum Hosten brauchst du einen osu!-Login. Alles andere, auch der
        PNG-Download, funktioniert ohne Konto.
      </p>`,
    },
    ru: {
      navLabel: "Сделать карточку для описания",
      title: "Map Card для osu!mania со скиллсетами MSD | Cascade",
      description:
        "Превратите сложность osu!mania в изображение со статистикой и всеми скиллсетами MSD. Скачайте PNG или получите прямую ссылку для [img] в описании.",
      ogTitle: "Превратите карту osu!mania в карточку, которой можно поделиться",
      ogDescription:
        "Звёздный рейтинг, BPM, длина, количество нот и все скиллсеты MSD в одном изображении, с прямой ссылкой для описания в osu!.",
      ogImageAlt: "Карточка Map Card из Cascade для сложности 4K со скиллсетами MSD в виде полос",
      howToName: "Как добавить карточку карты в описание beatmap в osu!",
      steps: [
        { name: "Откройте карту", text: "Загрузите карту в Cascade или импортируйте её .osz." },
        { name: "Откройте Map Card", text: "Выберите Map Card в «Инструментах» или «Создать Map Card» в меню «Файл»." },
        { name: "Выберите вид", text: "Выберите пресет, стиль фона и нужную статистику. Предпросмотр в точности совпадает с итоговым изображением." },
        { name: "Получите ссылку", text: "Загрузите карточку, скопируйте BBCode и вставьте его в описание beatmap." },
      ],
      h1: "Карточка для вашей карты, со всеми скиллсетами",
      lead: `      <p>
        Хорошее описание сразу говорит игрокам, что это за карта, ещё до
        загрузки. <strong>Map Card</strong> в Cascade собирает в одно
        изображение то, что все ищут: звёздный рейтинг, BPM, длину, количество
        нот и длинных нот и рейтинг MSD по каждому скиллсету. Стрим-карту
        сразу видно как стрим-карту.
      </p>`,
      cta: "Открыть редактор и сделать карточку",
      body: `${mapCardFigure(
        "/shots/map-card.webp",
        1600,
        1032,
        "Карточка для сложности 4K с фоном в виде баннера, общим MSD, семью полосами скиллсетов и строкой статистики карты",
        "Карточка 4K с фоном в виде баннера и скиллсетами в виде полос.",
      )}

      <h2>Из самой карты, а не вручную</h2>
      <p>
        Название, исполнитель, маппер и название сложности берутся из
        метаданных карты. Звёздный рейтинг, BPM, длина, количество нот, ноты в
        секунду, OD и HP совпадают с тем, что редактор показывает во время
        маппинга, поэтому карточка никогда не расходится с чартом.
      </p>

      <h2>Все скиллсеты MSD</h2>
      <p>
        Для сложностей 4K, 6K и 7K карточка использует MinaCalc из Etterna и
        показывает общий MSD рядом со stream, jumpstream, handstream, stamina,
        jackspeed, chordjack и technical: полосами, плитками или компактными
        метками. Для других раскладок показываются звёздный рейтинг и
        статистика карты.
      </p>

${mapCardFigure(
  "/shots/map-card-tiles.webp",
  1600,
  802,
  "Карточка для сложности 7K на размытом фоне во всю карточку, со скиллсетами в виде плиток и янтарным акцентом",
  "Карточка 7K с размытым фоном во всю карточку, плитками и янтарным акцентом.",
)}

      <h2>Настройте под себя</h2>
      <ul>
        <li><strong>Фон</strong>: фон карты как баннер, размытый за всей карточкой или простой стиль Cascade.</li>
        <li><strong>Макет</strong>: подробная карточка для описания или компактная полоса для Discord.</li>
        <li><strong>Акцент</strong>: красный Cascade, несколько спокойных цветов или цвет звёздного рейтинга сложности.</li>
        <li><strong>Статистика</strong>: любую строку можно включить или выключить.</li>
        <li><strong>Пресеты</strong>: пять встроенных вариантов и ваши собственные, сохранённые в аккаунте.</li>
      </ul>

      <h2>Одна ссылка, которая остаётся актуальной</h2>
      <p>
        Скачайте PNG, скопируйте изображение прямо в Discord или разместите
        его на Cascade. Размещённая карточка получает прямую ссылку на
        изображение, поэтому работает в тегах <code>[img]</code>:
      </p>
      <p><code>[img]https://cascade.sheepex.net/card/your-card.png[/img]</code></p>
      <p>
        Обновите карточку после изменений, и ссылка останется прежней: уже
        опубликованное описание покажет новую версию. После экспорта карты
        Cascade также может сразу предложить сделать карточку.
      </p>

      <p class="note">
        Для размещения нужен вход через osu!. Всё остальное, включая
        скачивание PNG, работает без аккаунта.
      </p>`,
    },
    "zh-CN": {
      navLabel: "为谱面简介生成卡片",
      title: "osu!mania 谱面卡片生成器（含 MSD）| Cascade",
      description:
        "把 osu!mania 难度做成一张图片：星级、BPM、时长、音符和长条数量、OD 与 HP，数据直接取自谱面。4K、6K 和 7K 难度还会用 Etterna 的 MinaCalc 显示全部 MSD 技能。背景和布局都可以自定义，可下载 PNG，或获取用于谱面简介 [img] 标签的直链。",
      ogTitle: "把你的 osu!mania 谱面做成可分享的卡片",
      ogDescription:
        "星级、BPM、时长、音符数量和全部 MSD 技能汇总在一张图片里，并附带用于 osu! 简介的直链。",
      ogImageAlt: "一张 Cascade 谱面卡片，显示一个 4K 难度及其 MSD 技能条形图",
      howToName: "如何在 osu! 谱面简介中加入谱面卡片",
      steps: [
        { name: "打开谱面", text: "在 Cascade 中加载谱面，或导入它的 .osz。" },
        { name: "打开 Map Card", text: "在“工具”中选择 Map Card，或在“文件”菜单中选择“生成 Map Card”。" },
        { name: "选择样式", text: "选择预设、背景样式和要显示的数据。预览就是最终得到的图片。" },
        { name: "获取链接", text: "上传卡片，复制 BBCode 并粘贴到谱面简介中。" },
      ],
      h1: "为你的谱面做一张卡片，所有技能一目了然",
      lead: `      <p>
        好的简介能让玩家在下载前就知道这是一张什么样的谱面。Cascade 的
        <strong>Map Card</strong> 把大家最关心的数据放进一张图片：星级、BPM、
        时长、音符和长条数量，以及每项技能的 MSD 评分。一张 stream 图一眼就能看出是
        stream 图。
      </p>`,
      cta: "打开编辑器生成卡片",
      body: `${mapCardFigure(
        "/shots/map-card.webp",
        1600,
        1032,
        "一张 4K 难度的谱面卡片，背景作为横幅，包含总 MSD、七项技能条形图和一行谱面数据",
        "一张 4K 卡片，背景作为横幅，技能以条形显示。",
      )}

      <h2>数据来自谱面本身，无需手动填写</h2>
      <p>
        标题、艺术家、谱师和难度名取自谱面元数据。星级、BPM、时长、音符数量、每秒音符数、OD
        和 HP 与你制谱时编辑器显示的数值相同，因此卡片永远与谱面一致。
      </p>

      <h2>全部 MSD 技能</h2>
      <p>
        对于 4K、6K 和 7K 难度，卡片使用 Etterna 的 MinaCalc，在总 MSD 旁显示
        stream、jumpstream、handstream、stamina、jackspeed、chordjack 和
        technical，可显示为条形、方块或紧凑标签。其他键数则显示星级和谱面统计。
      </p>

${mapCardFigure(
  "/shots/map-card-tiles.webp",
  1600,
  802,
  "一张 7K 难度的谱面卡片，使用模糊的全幅背景，技能以方块显示，强调色为琥珀色",
  "一张 7K 卡片，使用模糊的全幅背景、方块和琥珀色强调色。",
)}

      <h2>按你的喜好定制</h2>
      <ul>
        <li><strong>背景</strong>：谱面背景作为横幅、模糊铺满整张卡片，或使用简洁的 Cascade 风格。</li>
        <li><strong>布局</strong>：详细卡片适合简介，紧凑长条适合 Discord。</li>
        <li><strong>强调色</strong>：Cascade 红、几种柔和的颜色，或难度星级的颜色。</li>
        <li><strong>数据</strong>：每一行都可以单独开关。</li>
        <li><strong>预设</strong>：五种内置样式，以及保存在你账号中的自定义预设。</li>
      </ul>

      <h2>一个始终保持最新的链接</h2>
      <p>
        下载 PNG、直接复制图片到 Discord，或托管在 Cascade 上。托管的卡片会获得一个图片直链，因此可用于
        <code>[img]</code> 标签：
      </p>
      <p><code>[img]https://cascade.sheepex.net/card/your-card.png[/img]</code></p>
      <p>
        修改后更新卡片，链接保持不变，已发布的简介会显示新版本。导出谱面后，Cascade
        也可以直接提示你生成卡片。
      </p>

      <p class="note">
        托管需要登录 osu!。其余功能，包括下载 PNG，都无需账号。
      </p>`,
    },
    "pt-BR": {
      navLabel: "Criar um card para a descrição",
      title: "Gerador de Map Card para osu!mania com MSD | Cascade",
      description:
        "Transforme uma dificuldade de osu!mania em uma imagem com as estatísticas e todos os skillsets de MSD. Baixe um PNG ou pegue um link direto para [img].",
      ogTitle: "Transforme seu mapa de osu!mania em um card compartilhável",
      ogDescription:
        "Classificação em estrelas, BPM, duração, notas e todos os skillsets de MSD em uma imagem, com link direto para a descrição no osu!.",
      ogImageAlt: "Um Map Card do Cascade para uma dificuldade 4K, com os skillsets de MSD em barras",
      howToName: "Como colocar um map card na descrição de um beatmap do osu!",
      steps: [
        { name: "Abra seu mapa", text: "Carregue o mapa no Cascade ou importe o .osz." },
        { name: "Abra o Map Card", text: "Escolha Map Card em Ferramentas, ou Criar Map Card no menu Arquivo." },
        { name: "Escolha o visual", text: "Escolha um preset, um estilo de fundo e as estatísticas. A prévia é exatamente a imagem que você recebe." },
        { name: "Pegue o link", text: "Envie o card, copie o BBCode e cole na descrição do beatmap." },
      ],
      h1: "Um card para o seu mapa, com todos os skillsets",
      lead: `      <p>
        Uma boa descrição mostra aos jogadores o que é o mapa antes do
        download. O <strong>Map Card</strong> do Cascade reúne numa imagem os
        números que todo mundo procura: classificação em estrelas, BPM,
        duração, contagem de notas e notas longas e o rating de MSD de cada
        skillset, para um mapa de stream ser reconhecido como stream de
        relance.
      </p>`,
      cta: "Abrir o editor e criar um card",
      body: `${mapCardFigure(
        "/shots/map-card.webp",
        1600,
        1032,
        "Um map card de uma dificuldade 4K com o fundo como banner, o MSD geral, sete barras de skillset e uma linha de estatísticas do mapa",
        "Um card 4K com o fundo como banner e os skillsets em barras.",
      )}

      <h2>Feito a partir do mapa, não digitado</h2>
      <p>
        Título, artista, mapper e nome da dificuldade vêm dos metadados do
        mapa. Classificação em estrelas, BPM, duração, contagem de notas, notas
        por segundo, OD e HP são os mesmos números que o editor mostra enquanto
        você mapeia, então o card nunca discorda do chart.
      </p>

      <h2>Todos os skillsets de MSD</h2>
      <p>
        Para dificuldades 4K, 6K e 7K, o card usa o MinaCalc do Etterna e
        mostra o MSD geral ao lado de stream, jumpstream, handstream, stamina,
        jackspeed, chordjack e technical, em barras, blocos ou etiquetas
        compactas. Outros keymodes recebem a classificação em estrelas e as
        estatísticas do mapa.
      </p>

${mapCardFigure(
  "/shots/map-card-tiles.webp",
  1600,
  802,
  "Um map card de uma dificuldade 7K sobre um fundo inteiro desfocado, com os skillsets em blocos e destaque âmbar",
  "Um card 7K com fundo inteiro desfocado, blocos e destaque âmbar.",
)}

      <h2>Deixe do seu jeito</h2>
      <ul>
        <li><strong>Fundo</strong>: o fundo do mapa como banner, desfocado atrás do card inteiro ou o estilo simples do Cascade.</li>
        <li><strong>Layout</strong>: um card detalhado para a descrição ou uma faixa compacta para o Discord.</li>
        <li><strong>Destaque</strong>: vermelho Cascade, algumas cores discretas ou a cor da classificação em estrelas da dificuldade.</li>
        <li><strong>Estatísticas</strong>: ligue ou desligue qualquer linha.</li>
        <li><strong>Presets</strong>: cinco visuais incluídos e os seus, salvos na sua conta.</li>
      </ul>

      <h2>Um link que se mantém atualizado</h2>
      <p>
        Baixe um PNG, copie a imagem direto para o Discord ou hospede no
        Cascade. Um card hospedado ganha um link direto de imagem, então
        funciona em tags <code>[img]</code>:
      </p>
      <p><code>[img]https://cascade.sheepex.net/card/your-card.png[/img]</code></p>
      <p>
        Atualize o card depois de uma mudança e o link continua o mesmo, então
        a descrição que você já publicou mostra a nova versão. Depois de
        exportar um mapa, o Cascade também pode oferecer um card na hora.
      </p>

      <p class="note">
        Hospedar exige login com o osu!. Todo o resto, incluindo o download do
        PNG, funciona sem conta.
      </p>`,
    },
  },
};

export const DISCORD_INVITE = "https://discord.gg/zczMegSvgG";

/**
 * overdosu!, Cascade's Discord, for people searching for an osu!mania mapping
 * Discord. It only says what the server really has: finding collab and GD
 * partners, sharing finished maps, general chat, and Cascade's own channels.
 * There is no map feedback or modding channel, so the page doesn't offer one.
 */
function communityContent(locale, t) {
  const links = { collab: docsUrl("osu-mania-collab", locale), card: docsUrl("osu-mania-map-card", locale) };
  const section = ([heading, text]) => `      <h2>${heading}</h2>
      <p>
        ${text(links)}
      </p>`;
  return {
    navLabel: t.navLabel,
    title: t.title,
    description: t.description,
    ogTitle: t.ogTitle,
    ogDescription: t.ogDescription,
    h1: t.h1,
    cta: t.cta,
    faq: t.faq,
    lead: `      <p>
        ${t.lead}
      </p>`,
    body: [
      ...t.sections.map(section),
      `      <h2>${t.botHeading}</h2>
      <ul>
${t.bot.map((item) => `        <li>${item}</li>`).join("\n")}
      </ul>`,
      section(t.account),
      `      <h2>${t.faqHeading}</h2>
      <dl>
${t.faq.map(([q, a]) => `        <dt>${q}</dt>\n        <dd>${a}</dd>`).join("\n")}
      </dl>`,
    ].join("\n\n"),
  };
}

const community = {
  slug: "osu-mania-mapping-discord",
  updated: "2026-12-03",
  ctaHref: DISCORD_INVITE,
  structured: (c, url) => ({
    "@context": "https://schema.org",
    "@type": "FAQPage",
    name: c.ogTitle,
    url,
    mainEntity: c.faq.map(([q, a]) => ({
      "@type": "Question",
      name: q,
      acceptedAnswer: { "@type": "Answer", text: a },
    })),
  }),
  content: {
    en: communityContent("en", {
      navLabel: "osu!mania mapping Discord",
      title: "osu!mania Mapping Discord Server | Cascade",
      description:
        "Join overdosu!, an osu!mania Discord for players and mappers: find collab and GD partners, share your maps, and get Cascade updates, help and the Cascade bot.",
      ogTitle: "overdosu!, the osu!mania mapping Discord behind Cascade",
      ogDescription:
        "Find collab and GD partners, share your maps, talk osu!mania, and follow Cascade's development.",
      h1: "An osu!mania mapping Discord: overdosu!",
      lead:
        "overdosu! is an osu!mania community for players and mappers, and the home of Cascade on Discord. Come find someone to map with, show off what you've made, and talk osu!mania with people who play and map it.",
      cta: "Join the Discord",
      sections: [
        [
          "Find collab and GD partners",
          (l) =>
            `Looking for a guest difficulty for your set, or a mapper to share a collab with? Ask in the server. Once you've found someone, Cascade lets you <a href="${l.collab}">map the same chart together in real time</a> instead of passing <code>.osz</code> files back and forth.`,
        ],
        [
          "Share your maps",
          (l) =>
            `Post the maps you've finished, ranked or not, and see what others are mapping. A <a href="${l.card}">Map Card</a> turns a difficulty's star rating, MSD skillsets and note counts into one image you can paste straight into Discord.`,
        ],
        [
          "Talk osu!mania",
          () =>
            "Patterns, skins, songs you want to map, the latest ranked sets: the server is a place to talk osu! and osu!mania with other players and mappers.",
        ],
        [
          "Cascade's home on Discord",
          () =>
            "New versions are announced in <code>#cascade-updates</code>. Bugs and feature ideas go in the Cascade forum, where the people making Cascade read and answer them, and you can talk to them directly.",
        ],
      ],
      botHeading: "The Cascade bot",
      bot: [
        "<code>/profile</code> and <code>/stats</code> show a Cascade profile with its mapping time, notes placed and maps edited, as far as the profile shows them to everyone",
        "<code>/leaderboard</code> ranks the mappers who choose to appear, and everyone's contributor points",
        "<code>/bug</code> and <code>/suggest</code> post your report to the forum for you. Accepted ones earn contributor points, and enough points give the Contributor role and a badge on your Cascade profile",
        "<code>/roadmap</code> and <code>/changelog</code> show what's planned and what's new",
      ],
      account: [
        "One account for both",
        () =>
          "You can log in to Cascade with Discord, or connect Discord to the account you already have in Settings, Account. <code>/link</code> in the server takes you there.",
      ],
      faqHeading: "Questions",
      faq: [
        [
          "Is there a Discord for osu!mania mapping?",
          "Yes. overdosu! is an osu!mania community where mappers find collab and GD partners, share their maps and talk osu!mania. It's also Cascade's official Discord.",
        ],
        [
          "Do I need to use Cascade to join?",
          "No. Players and mappers are welcome whichever editor they map in.",
        ],
        [
          "Can I find a guest difficulty mapper there?",
          "Yes. Ask in the server for a GD or a collab partner, then map together in Cascade or swap files as usual.",
        ],
        ["Is it free?", "Yes. The Discord server is free, and so is Cascade."],
      ],
    }),
    de: communityContent("de", {
      navLabel: "osu!mania-Mapping-Discord",
      title: "osu!mania Mapping Discord-Server | Cascade",
      description:
        "Tritt overdosu! bei, dem osu!mania-Discord für Spieler und Mapper: Collab- und GD-Partner finden, Maps teilen, Cascade-News und Hilfe bekommen, den Bot nutzen.",
      ogTitle: "overdosu!, der osu!mania-Mapping-Discord hinter Cascade",
      ogDescription:
        "Finde Collab- und GD-Partner, teile deine Maps, rede über osu!mania und verfolge die Entwicklung von Cascade.",
      h1: "Ein Discord für osu!mania-Mapping: overdosu!",
      lead:
        "overdosu! ist eine osu!mania-Community für Spieler und Mapper und das Zuhause von Cascade auf Discord. Hier findest du Leute zum Mappen, zeigst, was du gemacht hast, und redest mit anderen, die osu!mania spielen und mappen.",
      cta: "Dem Discord beitreten",
      sections: [
        [
          "Collab- und GD-Partner finden",
          (l) =>
            `Du suchst eine Gast-Difficulty für dein Set oder jemanden für eine Collab? Frag im Server. Wenn ihr euch gefunden habt, könnt ihr in Cascade <a href="${l.collab}">gemeinsam in Echtzeit an derselben Map arbeiten</a>, statt <code>.osz</code>-Dateien hin und her zu schicken.`,
        ],
        [
          "Teile deine Maps",
          (l) =>
            `Poste fertige Maps, ob ranked oder nicht, und sieh, woran andere gerade mappen. Eine <a href="${l.card}">Map Card</a> fasst Sternbewertung, MSD-Skillsets und Notenanzahl einer Difficulty in einem Bild zusammen, das du direkt in Discord einfügen kannst.`,
        ],
        [
          "Über osu!mania reden",
          () =>
            "Patterns, Skins, Songs, die du mappen willst, die neuesten Ranked-Sets: Im Server redest du mit anderen Spielern und Mappern über osu! und osu!mania.",
        ],
        [
          "Das Zuhause von Cascade auf Discord",
          () =>
            "Neue Versionen werden in <code>#cascade-updates</code> angekündigt. Fehler und Ideen kommen ins Cascade-Forum, wo die Leute hinter Cascade sie lesen und beantworten, und du kannst direkt mit ihnen reden.",
        ],
      ],
      botHeading: "Der Cascade-Bot",
      bot: [
        "<code>/profile</code> und <code>/stats</code> zeigen ein Cascade-Profil mit Mapping-Zeit, gesetzten Noten und bearbeiteten Maps, soweit das Profil sie allen zeigt",
        "<code>/leaderboard</code> zeigt Bestenlisten der Mapper, die dort erscheinen wollen, und die Beitragspunkte aller",
        "<code>/bug</code> und <code>/suggest</code> posten deinen Bericht für dich im Forum. Angenommene Beiträge bringen Beitragspunkte, und genug Punkte bringen die Contributor-Rolle und ein Abzeichen auf deinem Cascade-Profil",
        "<code>/roadmap</code> und <code>/changelog</code> zeigen, was geplant und was neu ist",
      ],
      account: [
        "Ein Konto für beides",
        () =>
          "Du kannst dich bei Cascade mit Discord anmelden oder Discord in den Einstellungen unter Konto mit deinem bestehenden Konto verbinden. <code>/link</code> im Server bringt dich dorthin.",
      ],
      faqHeading: "Häufige Fragen",
      faq: [
        [
          "Gibt es einen Discord für osu!mania-Mapping?",
          "Ja. overdosu! ist eine osu!mania-Community, in der Mapper Collab- und GD-Partner finden, ihre Maps teilen und über osu!mania reden. Er ist auch der offizielle Discord von Cascade.",
        ],
        [
          "Muss ich Cascade benutzen, um beizutreten?",
          "Nein. Spieler und Mapper sind willkommen, egal mit welchem Editor sie mappen.",
        ],
        [
          "Finde ich dort jemanden für eine Gast-Difficulty?",
          "Ja. Frag im Server nach einer GD oder einem Collab-Partner und mappt dann gemeinsam in Cascade oder tauscht wie gewohnt Dateien.",
        ],
        ["Kostet das etwas?", "Nein. Der Discord-Server ist kostenlos, und Cascade auch."],
      ],
    }),
    ru: communityContent("ru", {
      navLabel: "Discord по маппингу osu!mania",
      title: "Discord-сервер по маппингу osu!mania | Cascade",
      description:
        "overdosu!: Discord по osu!mania для игроков и мапперов. Ищите партнёров для коллабов и GD, делитесь картами, читайте новости Cascade и пользуйтесь его ботом.",
      ogTitle: "overdosu!, Discord по маппингу osu!mania и дом Cascade",
      ogDescription:
        "Ищите партнёров для коллабов и GD, делитесь картами, общайтесь об osu!mania и следите за развитием Cascade.",
      h1: "Discord по маппингу osu!mania: overdosu!",
      lead:
        "Сервер overdosu! объединяет игроков и мапперов osu!mania и служит домом Cascade в Discord. Здесь можно найти, с кем маппить, показать свои карты и поговорить об osu!mania с теми, кто в неё играет и маппит.",
      cta: "Присоединиться к Discord",
      sections: [
        [
          "Партнёры для коллабов и GD",
          (l) =>
            `Ищете гостевую сложность для своего сета или маппера для коллаба? Спросите на сервере. Когда найдёте, в Cascade можно <a href="${l.collab}">маппить одну карту вместе в реальном времени</a>, а не пересылать файлы <code>.osz</code> туда и обратно.`,
        ],
        [
          "Делитесь картами",
          (l) =>
            `Выкладывайте готовые карты, ранкнутые или нет, и смотрите, что маппят другие. <a href="${l.card}">Map Card</a> собирает звёздный рейтинг, MSD-скиллсеты и количество нот сложности в одну картинку, которую можно сразу вставить в Discord.`,
        ],
        [
          "Общение об osu!mania",
          () =>
            "Паттерны, скины, песни, которые хочется замаппить, свежие ранкнутые сеты: на сервере можно поговорить об osu! и osu!mania с другими игроками и мапперами.",
        ],
        [
          "Дом Cascade в Discord",
          () =>
            "О новых версиях объявляют в <code>#cascade-updates</code>. Ошибки и идеи публикуются на форуме Cascade, где их читают и отвечают те, кто делает Cascade, и с ними можно поговорить напрямую.",
        ],
      ],
      botHeading: "Бот Cascade",
      bot: [
        "<code>/profile</code> и <code>/stats</code> показывают профиль Cascade со временем маппинга, поставленными нотами и отредактированными картами, если профиль показывает их всем",
        "<code>/leaderboard</code> показывает рейтинги мапперов, которые решили в них участвовать, и очки вклада всех",
        "<code>/bug</code> и <code>/suggest</code> публикуют ваш отчёт на форуме за вас. Принятые отчёты приносят очки вклада, а за достаточное количество очков даётся роль Contributor и значок в профиле Cascade",
        "<code>/roadmap</code> и <code>/changelog</code> показывают планы и новое",
      ],
      account: [
        "Один аккаунт для всего",
        () =>
          "В Cascade можно войти через Discord или подключить Discord к существующему аккаунту в Настройках, раздел Аккаунт. Команда <code>/link</code> на сервере ведёт туда.",
      ],
      faqHeading: "Вопросы",
      faq: [
        [
          "Есть ли Discord по маппингу osu!mania?",
          "Да. На сервере overdosu! мапперы osu!mania ищут партнёров для коллабов и GD, делятся картами и общаются об osu!mania. Это также официальный Discord Cascade.",
        ],
        [
          "Нужно ли пользоваться Cascade, чтобы зайти?",
          "Нет. Игрокам и мапперам рады, в каком бы редакторе они ни маппили.",
        ],
        [
          "Можно ли найти там маппера для гостевой сложности?",
          "Да. Спросите на сервере про GD или партнёра для коллаба, а потом маппьте вместе в Cascade или обменивайтесь файлами как обычно.",
        ],
        ["Это бесплатно?", "Да. Сервер в Discord бесплатный, как и Cascade."],
      ],
    }),
    "zh-CN": communityContent("zh-CN", {
      navLabel: "osu!mania 作图 Discord",
      title: "osu!mania 作图 Discord 服务器 | Cascade",
      description:
        "加入 overdosu!，一个面向 osu!mania 玩家和作图者的 Discord 社区，也是 Cascade 在 Discord 上的家。在这里寻找合作和客串难度（GD）伙伴，分享你完成的谱面，聊键型和皮肤，在 #cascade-updates 获取新版本消息，在论坛报告 Bug，并使用 Cascade 机器人。",
      ogTitle: "overdosu!，Cascade 背后的 osu!mania 作图 Discord",
      ogDescription: "寻找合作和客串难度伙伴，分享谱面，聊 osu!mania，关注 Cascade 的开发。",
      h1: "osu!mania 作图 Discord：overdosu!",
      lead:
        "overdosu! 是一个面向 osu!mania 玩家和作图者的社区，也是 Cascade 在 Discord 上的家。在这里找人一起作图，展示你的作品，和同样玩 osu!mania、做 osu!mania 谱面的人聊天。",
      cta: "加入 Discord",
      sections: [
        [
          "寻找合作和客串难度伙伴",
          (l) =>
            `想为你的图包找一个客串难度（GD），或者找人一起合作作图？在服务器里问问。找到之后，可以在 Cascade 里<a href="${l.collab}">实时一起编辑同一张谱面</a>，不用来回传 <code>.osz</code> 文件。`,
        ],
        [
          "分享你的谱面",
          (l) =>
            `发布你完成的谱面，不论是否 Ranked，也看看别人在做什么。<a href="${l.card}">Map Card</a> 把一个难度的星级、MSD 技能分布和音符数量做成一张图片，可以直接粘贴到 Discord。`,
        ],
        [
          "聊 osu!mania",
          () => "键型、皮肤、想做的歌、最新的 Ranked 图：服务器里可以和其他玩家、作图者聊 osu! 和 osu!mania。",
        ],
        [
          "Cascade 在 Discord 上的家",
          () =>
            "新版本会在 <code>#cascade-updates</code> 发布。Bug 和功能建议发在 Cascade 论坛里，Cascade 的开发者会阅读和回复，你也可以直接和他们交流。",
        ],
      ],
      botHeading: "Cascade 机器人",
      bot: [
        "<code>/profile</code> 和 <code>/stats</code> 显示 Cascade 资料以及作图时长、放置的音符和编辑过的谱面，前提是资料向所有人公开这些数据",
        "<code>/leaderboard</code> 显示选择参加的作图者排名，以及所有人的贡献积分",
        "<code>/bug</code> 和 <code>/suggest</code> 帮你把报告发到论坛。被采纳的报告会获得贡献积分，积分足够后会获得 Contributor 身份组和 Cascade 资料上的徽章",
        "<code>/roadmap</code> 和 <code>/changelog</code> 显示计划中的内容和更新",
      ],
      account: [
        "同一个账号",
        () =>
          "你可以用 Discord 登录 Cascade，或者在设置的账号页面把 Discord 关联到已有的账号。服务器里的 <code>/link</code> 会带你过去。",
      ],
      faqHeading: "常见问题",
      faq: [
        [
          "有没有 osu!mania 作图的 Discord？",
          "有。在 overdosu!，osu!mania 作图者寻找合作和客串难度伙伴、分享谱面、聊 osu!mania。它也是 Cascade 的官方 Discord。",
        ],
        ["加入需要使用 Cascade 吗？", "不需要。无论用哪个编辑器作图，玩家和作图者都欢迎。"],
        [
          "能在那里找到客串难度的作图者吗？",
          "能。在服务器里找 GD 或合作伙伴，然后在 Cascade 里一起作图，或者照常互传文件。",
        ],
        ["免费吗？", "免费。这个 Discord 服务器是免费的，Cascade 也是。"],
      ],
    }),
    "pt-BR": communityContent("pt-BR", {
      navLabel: "Discord de mapeamento de osu!mania",
      title: "Discord de Mapeamento de osu!mania | Cascade",
      description:
        "overdosu!: Discord de osu!mania para jogadores e mappers. Ache parceiros de collab e GD, compartilhe mapas e receba novidades, ajuda e o bot do Cascade.",
      ogTitle: "overdosu!, o Discord de mapeamento de osu!mania por trás do Cascade",
      ogDescription:
        "Encontre parceiros de collab e GD, compartilhe seus mapas, converse sobre osu!mania e acompanhe o desenvolvimento do Cascade.",
      h1: "Um Discord de mapeamento de osu!mania: overdosu!",
      lead:
        "O overdosu! é uma comunidade de osu!mania para jogadores e mappers, e a casa do Cascade no Discord. Encontre alguém para mapear junto, mostre o que você fez e converse sobre osu!mania com quem joga e mapeia.",
      cta: "Entrar no Discord",
      sections: [
        [
          "Encontre parceiros de collab e GD",
          (l) =>
            `Procurando uma dificuldade convidada para o seu set, ou um mapper para dividir uma collab? Pergunte no servidor. Depois de encontrar alguém, o Cascade permite <a href="${l.collab}">mapear o mesmo chart juntos em tempo real</a>, em vez de mandar arquivos <code>.osz</code> de um lado para o outro.`,
        ],
        [
          "Compartilhe seus mapas",
          (l) =>
            `Poste os mapas que você terminou, ranqueados ou não, e veja o que os outros estão mapeando. Um <a href="${l.card}">Map Card</a> junta o star rating, os skillsets de MSD e as contagens de notas de uma dificuldade em uma imagem que você cola direto no Discord.`,
        ],
        [
          "Converse sobre osu!mania",
          () =>
            "Patterns, skins, músicas que você quer mapear, os sets ranqueados mais recentes: no servidor você conversa sobre osu! e osu!mania com outros jogadores e mappers.",
        ],
        [
          "A casa do Cascade no Discord",
          () =>
            "Novas versões são anunciadas em <code>#cascade-updates</code>. Bugs e ideias vão para o fórum do Cascade, onde quem faz o Cascade lê e responde, e você pode falar com eles diretamente.",
        ],
      ],
      botHeading: "O bot do Cascade",
      bot: [
        "<code>/profile</code> e <code>/stats</code> mostram um perfil do Cascade com tempo de mapeamento, notas colocadas e mapas editados, desde que o perfil os mostre para todos",
        "<code>/leaderboard</code> mostra rankings dos mappers que escolheram aparecer, e os pontos de contribuição de todos",
        "<code>/bug</code> e <code>/suggest</code> postam seu relato no fórum por você. Os aceitos rendem pontos de contribuição, e pontos suficientes dão o cargo Contributor e um selo no seu perfil do Cascade",
        "<code>/roadmap</code> e <code>/changelog</code> mostram o que está planejado e o que é novo",
      ],
      account: [
        "Uma conta para tudo",
        () =>
          "Você pode entrar no Cascade com o Discord ou conectar o Discord à conta que já tem em Configurações, Conta. O <code>/link</code> no servidor leva você até lá.",
      ],
      faqHeading: "Perguntas",
      faq: [
        [
          "Existe um Discord de mapeamento de osu!mania?",
          "Sim. No overdosu!, mappers de osu!mania encontram parceiros de collab e GD, compartilham seus mapas e conversam sobre osu!mania. É também o Discord oficial do Cascade.",
        ],
        [
          "Preciso usar o Cascade para entrar?",
          "Não. Jogadores e mappers são bem-vindos, seja qual for o editor em que mapeiam.",
        ],
        [
          "Dá para encontrar um mapper para uma dificuldade convidada lá?",
          "Sim. Pergunte no servidor por uma GD ou um parceiro de collab, e depois mapeiem juntos no Cascade ou troquem arquivos como sempre.",
        ],
        ["É de graça?", "Sim. O servidor do Discord é gratuito, e o Cascade também."],
      ],
    }),
  },
};

export const PAGES = [playOnline, playtest, collab, aimod, timing, mapCard, community];
