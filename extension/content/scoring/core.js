(function (root) {
  let deps = {
    t: (key, fallback) => fallback || key,
    liveEnv: () => ({})
  };
  let runEnv = null;
  const diffCache = new Map();
  let sectionFlags = null;

  function t(key, fallback) {
    return deps.t(key, fallback);
  }

  const SPECIAL_LORE_RATE_RU = 0.8;

  const SPECIAL_LORE_RATE_EN = 0.65;

  const MENU_RU = {
    "Подношение": "Offering System",
    "Персонажи": "Character Archive",
    "Галерея персонажей": "Character Archive",
    "Архив NPC": "NPC Archive",
    "NPC": "NPC Archive",
    "Оружие": "Weapons",
    "Артефакты": "Artifacts",
    "Ресурсы Тейвата": "Teyvat's Resources",
    "Книги": "Books",
    "Нации": "Nations",
    "Организации": "Affiliations",
    "Определения": "Definitions",
    "Квесты": "Quests",
    "Архонтские квесты": "Archon Quests",
    "Задания Архонтов": "Archon Quests",
    "Мировые квесты": "World Quests",
    "Мировые задания": "World Quests",
    "Событийные квесты": "Event Quests",
    "Задания легенд": "Story Quests",
    "Задания поручений": "Commission Quests",
    "Хроники племени": "Tribal Chronicles",
    "Лунные хроники": "Selenic Chronicles",
    "Тайные приказы ледяного дворца": "Secret Tsarist Assignment",
    "Истории путешественников": "Travelers' Tales",
    "Истории путешествий": "Travelers' Tales",
    "Страна": "Nations",
    "Группа": "Affiliations",
    "Объяснение терминов": "Definitions",
    "Воздушный планер": "Wind Gliders",
    "Костюм": "Costumes",
    "Именные карты": "Namecards",
    "Именная карта": "Namecards",
    "Секреты актёрского мастерства": "Thespian Tricks",
    "Тема партитуры": "Score Theme",
    "Гардероб": "Wardrobe",
    "Рамка аватара": "Avatar Frames",
    "Сияющий фантазм": "Radiant Phantasms",
    "Облик создания вечного льда": "Prime Ice Construct Appearance",
    "Враги и монстры": "Enemies and Monsters",
    "Дикая природа": "Wildlife",
    "Карточки действий": "Action Cards",
    "Карты действия": "Action Cards",
    "Карточки персонажей": "Character Cards",
    "Карты персонажей": "Character Cards",
    "Карты врагов и монстров": "Enemy and Monster Cards",
    "Карточки врагов и монстров": "Enemy and Monster Cards",
    "Набор карт": "Card Box",
    "Обучение": "Tutorial",
    "Обучающие материалы": "Tutorial",
    "Эхо": "Echo",
    "Экипировка": "Equipment",
    "Домен": "Domain",
    "Домены": "Domain",
    "Подземелье": "Domain",
    "Подземелья": "Domain",
    "Подземелье воли": "Domain",
    "Подземелья воли": "Domain",
    "Огнестрельное оружие": "Firearm",
    "Костюмы персонажей": "Character Outfits",

    "Definiciones": "Definitions",
    "Erläuterung der Begriffe": "Definitions",
    "Définitions": "Definitions",
    "Definizioni": "Definitions",
    "Definições": "Definitions",
    "Tanımlar": "Definitions",
    "名词解释": "Definitions",
    "名詞解釋": "Definitions",
    "用語解説": "Definitions",
    "단어 정의": "Definitions",
    "Glosarium": "Definitions",
    "คำจำกัดความ": "Definitions",
    "Giải Thích Từ Ngữ": "Definitions",
    "Naciones": "Nations",
    "Regionen": "Nations",
    "Nations": "Nations",
    "Nazione": "Nations",
    "Nação": "Nations",
    "Uluslar": "Nations",
    "国度": "Nations",
    "國度": "Nations",
    "国": "Nations",
    "나라": "Nations",
    "Bangsa": "Nations",
    "อาณาจักร": "Nations",
    "Đất Nước": "Nations",
    "Groups": "Affiliations",
    "Organizaciones": "Affiliations",
    "Organisationen": "Affiliations",
    "Organisations": "Affiliations",
    "Organizzazioni": "Affiliations",
    "Organizações": "Affiliations",
    "Kuruluşlar": "Affiliations",
    "组织": "Affiliations",
    "組織": "Affiliations",
    "所属": "Affiliations",
    "Organisasi": "Affiliations",
    "สังกัด": "Affiliations",
    "Tổ Chức": "Affiliations",
    "Organização": "Affiliations",
    "Organizasyonlar": "Affiliations",
    "Zugehörigkeit": "Affiliations",
    "Affiliazione": "Affiliations",
    "소속": "Affiliations",

  };

  const MODULE_RU = {
    "Характеристики": "Attributes",
    "Атрибуты": "Attributes",
    "Галерея": "Gallery",
    "Возвышение": "Ascend",
    "Возвысить": "Ascend",
    "Таланты": "Talents",
    "Навык": "Skills",
    "Навыки": "Skills",
    "Созвездие": "Constellation",
    "Комплект": "Set",
    "Трофеи": "Loot",
    "Озвучка": "Voice-Over",
    "Озвучивание": "Voice-Over",
    "Коллекция видео": "Video Collection",
    "Видео": "Video Collection",
    "Медиа": "Media",
    "Описание": "Description",
    "Дополнительная информация": "Additional Information",
    "Дополнительно": "Additional Information",
    "Подробности": "Properties",
    "Детали": "Properties",
    "Свойства": "Properties",
    "Временная шкала": "Timeline",
    "Магазин": "Shop",
    "Упоминания": "Mentions",
    "Связи": "Relationships",
    "Отношения": "Relationships",
    "Награды": "Rewards",
    "Подарки": "Rewards",
    "Скины": "Skin",
    "Источник": "Source",
    "Связанные карты": "Related Cards",
    "Карта таланта": "Related Cards",
    "Получение": "Source",
    "Дружеская дуэль": "Character Invitation Challenge",
    "Серьёзная схватка": "Character Invitation Challenge",
    "Области": "Areas",
    "Событие": "Event",
    "События": "Event",
    "Лор": "Lore",
    "Бонусы": "Bonus",
    "Связанные задания": "Related Quests",
    "Связанные квесты": "Related Quests",
    "Связанные предметы": "Related Items",
    "Связанные NPC": "Related NPCs",
    "Связанные регионы": "Related Regions",
    "Связанные организации": "Related Affiliations",
    "Достижения": "Achievements",
    "Рекомендации по оружию": "Weapon Recommendations",
    "Рекомендации по артефактам": "Artifact Recommendations",
    "Рекомендации по отрядам": "Team Recommendations",
    "Рекомендации по персонажам": "Team Recommendations",
    "Обзор талантов": "Talent Overview",
    "Рекомендации по оружию, артефактам и отрядам": "Weapon and Artifact Recommendations",
    "Armi e Manufatti consigliati": "Weapon and Artifact Recommendations",
    "Đề Xuất Vũ Khí & Thánh Di Vật": "Weapon and Artifact Recommendations",
    "Recomendaciones de equipamiento y compañeros de equipo": "Weapon and Artifact Recommendations",
    "Recomendações de Armas, Artefatos e Times": "Weapon and Artifact Recommendations",
    "Visão Geral do Personagem": "Talent Overview",
    "Relations": "Relationships",
    "Цели задания": "Quest objectives",
    "Прохождение": "Walkthrough",
    "Награды за задания": "Rewards (for quest chapters)",
    "Диалог": "Dialogue",
    "Диалоги": "Dialogue",
    "Текст": "Text",
    "Приготовление": "Cooking/Alchemy/Forging",
    "Обзор": "Overview",
    "Сборка оружия": "Firearm Customization",
    "Хроники места встречи": "Chronicles",
    "Задания мира": "World Quests",
    "Подношение": "Offering",
    "Запись в путевом дневнике": "Diary",
    "История": "Lore",
    "Испытание": "Trials",
    "Испытания": "Trials",
    "Рекомендуемые элементы": "Recommended Elements",
    "Рекомендуемый элемент": "Recommended Elements",
    "Список монстров": "Monster List",
    "Местоположение": "Location",
    "Локация": "Location",
    "Особенности испытания": "Trial Features",
    "Аномалия артерий земли": "Ley Line Disorder",
    "Описание испытания": "Trial Description",
    "Пробные персонажи": "Trial Characters",
    "Пробный персонаж": "Trial Characters",
    "Обучение": "Tutorial",
    "Обучения": "Tutorial",
    "Обучающие материалы": "Tutorial",
    "Propiedades": "Properties",
    "Propriedades": "Properties",
    "Đặc Tính": "Properties",
    "Eigenschaften": "Properties",
    "상세": "Properties",
    "相关信息": "Properties",
    "相關資訊": "Properties",
    "Menciones": "Mentions",
    "Menções": "Mentions",
    "Đề Cập": "Mentions",
    "Erwähnungen": "Mentions",
    "인물 관계": "Mentions",
    "提及": "Mentions",
    "Relaciones": "Relationships",
    "Relacionamentos": "Relationships",
    "Mối Quan Hệ": "Relationships",
    "Beziehungen": "Relationships",
    "관계": "Relationships",
    "人物关系": "Relationships",
    "人物關係": "Relationships",
    "Misiones relacionadas": "Related Quests",
    "Missões relacionadas": "Related Quests",
    "Missões Relacionadas": "Related Quests",
    "Nhiệm Vụ Liên Quan": "Related Quests",
    "Verwandte Aufträge": "Related Quests",
    "관련 임무": "Related Quests",
    "相关任务": "Related Quests",
    "相關任務": "Related Quests",
    "Libros y objetos relacionads": "Related Items",
    "Libros y objetos relacionados": "Related Items",
    "Itens Relacionados": "Related Items",
    "Sách Và Vật Phẩm Liên Quan": "Related Items",
    "Verwandte Objekte und Bücher": "Related Items",
    "관련 항목": "Related Items",
    "相关书籍与物品": "Related Items",
    "相關書籍與物品": "Related Items",
    "Información adicional": "Additional Information",
    "Outras informações": "Additional Information",
    "Thông Tin Khác": "Additional Information",
    "Weitere Informationen": "Additional Information",
    "더 알아보기": "Additional Information",
    "更多信息": "Additional Information",
    "更多資訊": "Additional Information",
    "Ulteriori informazioni": "Additional Information",
    "Autres informations": "Additional Information",
    "もっと知る": "Additional Information",
    "Dialog": "Dialogue",
    "Dialogos": "Dialogue",
    "Diálogos": "Dialogue",
    "Hội Thoại": "Dialogue",
    "대화": "Dialogue",
    "对话": "Dialogue",
    "對話": "Dialogue",
    "Священный призыв семерых": "Genius Invokation TCG Stage",
    "Invocación de los Sabios": "Genius Invokation TCG Stage",
    "Invocation des Sept : Défis d'aventure": "Genius Invokation TCG Stage",
    "七聖召喚": "Genius Invokation TCG Stage",
    "七圣召唤": "Genius Invokation TCG Stage",
    "일곱 성인의 소환": "Genius Invokation TCG Stage",
    "Desafio Chamado Sagrado dos Sete": "Genius Invokation TCG Stage",
    "Thất Thánh Triệu Hồi TCG": "Genius Invokation TCG Stage",
    "เกมกลเจ็ดอัจฉริยะ": "Genius Invokation TCG Stage",
    "Tienda": "Shop",
    "Boutique": "Shop",
    "Toko": "Shop",
    "ショップ": "Shop",
    "상점": "Shop",
    "Loja": "Shop",
    "ร้านค้า": "Shop",
    "Cửa Hàng": "Shop",
    "Negozio": "Shop",
    "商店": "Shop",

    "Geschichte": "Lore",
    "Storia": "Lore",
    "考据": "Lore",
    "考據": "Lore",
    "背景知識": "Lore",
    "스토리 및 행적": "Lore",
    "เรื่องราว": "Lore",
    "Eventos": "Event",
    "Eventi": "Event",
    "Aktionen": "Event",
    "Événements": "Event",
    "Etkinlikler": "Event",
    "活动": "Event",
    "活動": "Event",
    "イベント": "Event",
    "Sự Kiện": "Event",
    "Événement": "Event",
    "Evento": "Event",
    "Aktion": "Event",
    "Misiones de Arconte": "Archon Quests",
    "Archontenauftrag": "Archon Quests",
    "Quêtes d'Archons": "Archon Quests",
    "Missioni dell'Archon": "Archon Quests",
    "Missão do Arconte": "Archon Quests",
    "Hükümdar Görevleri": "Archon Quests",
    "魔神任务": "Archon Quests",
    "魔神任務": "Archon Quests",
    "마신 임무": "Archon Quests",
    "Quest Archon": "Archon Quests",
    "Nhiệm Vụ Ma Thần": "Archon Quests",
    "Cốt Truyện Ma Thần": "Archon Quests",
    "Áreas": "Areas",
    "Gebiete": "Areas",
    "Zones": "Areas",
    "Aree": "Areas",
    "Bölgeler": "Areas",
    "分区": "Areas",
    "Area": "Areas",
    "Khu Vực": "Areas",
    "Subáreas": "Areas",
    "Sottoaree": "Areas",
    "Subarea": "Areas",
    "Khu Vực Phụ": "Areas",
    "세부 지역": "Areas",
    "Ubicaciones": "Locations",
    "Orte": "Locations",
    "Lieux": "Locations",
    "Luoghi": "Locations",
    "Locais": "Locations",
    "Konumlar": "Locations",
    "地点": "Locations",
    "地點": "Locations",
    "장소": "Locations",
    "Lokasi": "Locations",
    "Локации": "Locations",
    "Địa Điểm": "Locations",
    "Emplacements": "Locations",
    "Posizioni": "Locations",
    "Vị Trí": "Locations",
    "Edificios": "Buildings",
    "Gebäude": "Buildings",
    "Bâtiments": "Buildings",
    "Edifici": "Buildings",
    "Edifícios": "Buildings",
    "Binalar": "Buildings",
    "Bangunan": "Buildings",
    "Công Trình": "Buildings",
    "Государственная организация": "Government Structure",
    "Estructura de gobierno": "Government Structure",
    "Regierungsstruktur": "Government Structure",
    "Structure gouvernementale": "Government Structure",
    "Struttura governativa": "Government Structure",
    "Estrutura de Governo": "Government Structure",
    "Hükümet Yapısı": "Government Structure",
    "Struktur Pemerintahan": "Government Structure",
    "Cấu Trúc Chính Quyền": "Government Structure",

  };

  const SECTION_ALIASES = [
    ["dynamic skin", ["properties-dynamic skin", "dynamic skin"]],
    ["genius invokation tcg stage", [
      "genius invokation tcg stage",
      "adventure challenge",
      "adventure challenges",
      "tcg stage"
    ]],
    ["guest challenge", ["properties-guest challenge", "guest challenge"]],
    ["attributes", [
      "icon & description",
      "icons & description",
      "icon and description",
      "icons and description",
      "top & attributes",
      "top and attributes"
    ]],
    ["properties", ["properties", "propereties"]],
    ["banners", [
      "banners",
      "banner",
      "event wish",
      "event wishes",
      "source event wish",
      "prayer",
      "молитва",
      "молитвы",
      "молитва события",
      "молитвы события"
    ]],
    ["ascend", ["ascension"]],
    ["description", ["story", "character stories", "story (pushed)", "character stories (pushed)"]],
    ["text", ["body"]],
    ["dialogue", ["dialogues", "dialogues (including additional)"]],
    ["relationship", ["relationships", "realtionships"]],
    ["related items", ["related quests", "related items/related quests", "related books and items", "related books & items"]],
    ["video collection", ["videos"]],
    ["voice-over", ["voice over"]],
    ["tutorials", ["tutorial"]],
    ["additional information", ["additional info"]],
    ["challenge information", ["properties", "подробности"]]
  ];

  const SECTION_EN = {
    "herkunft": "source",
    "herstellung": "crafting",
    "figurenaufstieg": "character ascension",
    "verbesserung von talenten": "talent ascension",
    "verwandte materialien": "related materials",
    "kochen": "cooking",
    "einführung": "tutorial",
    "startpunkt": "starting location",
    "allgemeine informationen": "properties",
    "auftragsziele": "quest objectives",
    "vorkommende npcs": "npcs",
    "préparation": "cooking",
    "boutique": "shop",
    "carte interactive": "location",
    "livres connexes": "related books",
    "élévation de personnage": "character ascension",
    "comment la débloquer": "obtaining",
    "succès": "achievements",
    "tutoriel": "tutorial",
    "origine": "source",
    "propriétés": "properties",
    "objets de quête": "quest items",
    "objectifs": "quest objectives",
    "proprietà": "properties",
    "ascensione dell'arma": "weapon ascension",
    "ottenibile da": "obtaining",
    "materiali correlati": "related materials",
    "creazione": "crafting",
    "banco della creazione": "crafting",
    "altre fonti": "other ways",
    "mappa interattiva": "location",
    "negozio": "shop",
    "articoli correlati": "related items",
    "ascensione dei personaggi": "character ascension",
    "ricompense": "rewards",
    "obiettivi": "quest objectives",
    "luogo di partenza": "starting location",
    "obiettivi della missione": "quest objectives",
    "dialoghi": "dialogue",
    "propiedades": "properties",
    "objetivos de misión": "quest objectives",
    "objetos de misión": "quest items",
    "origen": "source",
    "ubicación": "location",
    "uso": "usage",
    "obtención": "obtaining",
    "materiales relacionados": "related materials",
    "tienda": "shop",
    "cocina": "cooking",
    "forja": "forging",
    "ascensión de personajes": "character ascension",
    "recompensas": "rewards",
    "diálogos": "dialogue",
    "propriedades": "properties",
    "localização inicial": "starting location",
    "objetivos da missão": "quest objectives",
    "personagens": "characters",
    "fonte": "source",
    "mapa interativo": "location",
    "utilidade": "usage",
    "conquista": "achievements",
    "conquistas": "achievements",
    "itens relacionados": "related items",
    "ascensão de arma": "weapon ascension",
    "fabricação": "crafting",
    "loja": "shop",
    "properti": "properties",
    "lokasi awal": "starting location",
    "objektif quest": "quest objectives",
    "dijatuhkan oleh": "dropped by",
    "ascension senjata": "weapon ascension",
    "material terkait": "related materials",
    "toko": "shop",
    "kerajinan": "crafting",
    "lokasi": "location",
    "đặc tính": "properties",
    "địa điểm bắt đầu": "starting location",
    "mục tiêu nhiệm vụ": "quest objectives",
    "rơi ra từ": "dropped by",
    "nguyên liệu liên quan": "related materials",
    "đột phá nhân vật": "character ascension",
    "chuyển hóa": "transmutation",
    "cách nhận khác": "other ways",
    "rèn": "forging",
    "công dụng": "usage",
    "cửa hàng": "shop",
    "özellikler": "attributes",
    "karakter geliştirme": "character ascension",
    "silah yükseltme": "weapon ascension",
    "üretim": "crafting",
    "paimon'un dükkanı": "shop",
    "alakalı malzemeler": "related materials",
    "konum": "location",
    "kullanım": "usage",
    "来源": "source",
    "掉落": "dropped by",
    "互动地图": "location",
    "星辉兑换": "starglitter exchange",
    "合成": "crafting",
    "用途": "usage",
    "武器突破": "weapon ascension",
    "相关素材": "related materials",
    "商店": "shop",
    "烹饪": "cooking",
    "相关物品": "related items",
    "属性": "attributes",
    "相关讯息": "properties",
    "相關訊息": "properties",
    "任務接取地點": "starting location",
    "任務流程": "walkthrough",
    "角色": "characters",
    "屬性": "attributes",
    "基礎情報": "properties",
    "受注場所": "starting location",
    "任務目標": "quest objectives",
    "入手方法": "obtaining",
    "報酬": "rewards",
    "アチーブメント": "achievements",
    "関連アイテム": "related items",
    "ショップ": "shop",
    "料理": "cooking",
    "鍛造": "forging",
    "天賦": "talent ascension",
    "위치": "location",
    "관련 업적": "achievements",
    "속성": "attributes",
    "요리": "cooking",
    "제작": "crafting",
    "상점": "shop",
    "관련 아이템": "related items",
    "วัสดุที่เกี่ยวข้อง": "related materials",
    "ดรอปจาก": "dropped by",
    "ยกระดับพรสวรรค์ของตัวละคร": "talent ascension",
    "แปลงวัสดุ": "transmutation",
    "การสรรสร้าง": "crafting",
    "ได้รับจากช่องทางอื่น ๆ": "other ways",
    "สถานที่": "location",
    "ร้านค้า": "shop"
  };

  const SECTION_EN_KEYS = Object.keys(SECTION_EN).sort(
    (left, right) => right.length - left.length
  );

  function sectionEnglish(value) {
    const text = String(value || "").trim().toLowerCase();
    if (!text) return "";
    if (SECTION_EN[text]) return SECTION_EN[text];
    for (const key of SECTION_EN_KEYS) {
      if (key.length >= 4 && text.startsWith(key)) return SECTION_EN[key];
    }
    return text;
  }

  const SECTION_CHOICE_MERGE = "merge";

  function sectionChoiceTitle(title) {
    return String(title || "")
      .replace(/[\s ]+/g, " ")
      .replace(/[:：]\s*$/, "")
      .trim()
      .toLowerCase();
  }

  function sectionChoiceKey(family, title) {
    return [scoringEnv().lang, family, sectionChoiceTitle(title)].join("|");
  }

  function sectionChoice(family, title) {
    if (!title) return "";
    const value = scoringEnv().sectionChoices[sectionChoiceKey(family, title)];
    return typeof value === "string" ? value : "";
  }

  function flagUnrecognizedSection(family, title, moduleTitle) {
    const flags = sectionFlags;
    if (!flags || !title) return;
    const key = sectionChoiceKey(family, title);
    if (flags.some((flag) => flag.key === key)) return;
    flags.push({ key, family, title: String(title).trim(), module: String(moduleTitle || "").trim() });
  }

  function collectSectionFlags(run) {
    const outer = sectionFlags;
    const flags = [];
    sectionFlags = flags;
    let result;
    try {
      result = run();
    } finally {
      sectionFlags = outer;
    }
    if (outer) {
      for (const flag of flags) {
        if (!outer.some((item) => item.key === flag.key)) outer.push(flag);
      }
    }
    if (result && typeof result === "object") result.sectionFlags = flags;
    return result;
  }

  function withoutSectionFlags(run) {
    const outer = sectionFlags;
    sectionFlags = null;
    try {
      return run();
    } finally {
      sectionFlags = outer;
    }
  }

  function normalise(value) {
    return String(value == null ? "" : value)
      .toLowerCase()
      .replace(/ё/g, "е")
      .replace(/&/g, " and ")
      .replace(/[^a-zа-я0-9+/ ]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function tokens(value) {
    const stop = new Set([
      "the", "a", "an", "of", "and", "or", "for", "to", "in", "on",
      "with", "per", "each", "all", "other", "additional", "section",
      "sections", "module", "modules", "info", "information"
    ]);
    return new Set(normalise(value).split(" ").filter((word) => word && !stop.has(word)));
  }

  function canonicalSection(value) {
    const text = normalise(value);
    for (const [key, aliases] of SECTION_ALIASES) {
      for (const alias of aliases) {
        if (text === alias) return key;
      }
    }
    for (const [key, aliases] of SECTION_ALIASES) {
      for (const alias of aliases) {
        if (text.startsWith(alias)) return key;
      }
    }
    return text;
  }

  function textMatchesSection(text, sections) {
    const value = normalise(text);
    const rawValue = String(text || "").toLowerCase();
    if (!value && !rawValue.trim()) return false;
    const valueTokens = tokens(text);
    const valueCanon = canonicalSection(text);
    for (const section of sections || []) {
      const target = normalise(section);
      if (!target) continue;
      if (value === target) return true;
      if (
        target.includes("character invitation challenge") &&
        /friendly fracas|serious showdown|duelo por invitaci[oó]n|duelo amistoso|duelo serio|tantangan undangan karakter|invito del personaggio alla sfida|duello amichevole|duello serio|キャラクター招待|友好対戦|真剣勝負|เชิญตัวละคร|การดูเอลฉันมิตร|การต่อสู้อย่างจริงจัง|khiêu chiến đồng hành|đánh giải trí|đánh nghiêm túc|дружеская дуэль|серьёзная схватка|серьезная схватка/.test(
          rawValue
        )
      ) {
        return true;
      }
      if (
        target.includes("guest challenge") &&
        /duelo de visitante|desaf[ií]o de invitado|invitado|tantangan tamu|sfida (?:con )?l.ospite|ospite|ゲスト|ゲストチャレンジ|แขกที่มาท้าทาย|khách khiêu chiến|гостевое испытание|испытание гостя|guest challenge|gast.herausforderung|gast-herausforderung|défi d.invité|défi de convive|convive|invité|desafio de convidado|desafios do visitante|visitante|convidado|게스트|손님|好友挑战|好友挑戰|来客挑战|來客挑戰|客人挑战/.test(
          rawValue
        )
      ) {
        return true;
      }
      if (
        target.includes("dynamic skin") &&
        /dynamic skin|skin animat|skin dinam|aspecto[s]? din[aá]mic|cubierta[s]? hologr[aá]fic|ダイナミック|ปกไดนามิก|mặt bài kỳ ảo|динамическ[\u0430-\u044f\u0451]*\s+облик|голографическ[\u0430-\u044f\u0451]*\s+дизайн/.test(
          rawValue
        )
      ) {
        return true;
      }
      if (
        target.includes("related cards") &&
        /related cards?|cartas relacionadas|kartu terkait|các thẻ liên quan|связанные карты|関連カード|関連|弓キャラ|他の弓|관련 카드|การ์ดที่เกี่ยวข้อง/.test(
          rawValue
        )
      ) {
        return true;
      }
      if (
        target.includes("skin") &&
        /\bskins?\b|skin kartu|skin animat|mặt bài|облик|дизайн|外观|スキン|스킨|สกิน|скин/.test(
          rawValue
        )
      ) {
        return true;
      }
      const targetTokens = tokens(section);
      const targetWords = [...targetTokens];
      if (targetWords.length && targetWords.every((token) => valueTokens.has(token))) {
        if (targetWords.length > 1 || valueTokens.size <= 1) return true;
      }
      const withoutProperties = targetWords.filter((token) => token !== "properties");
      if (
        withoutProperties.length &&
        withoutProperties.length < targetWords.length &&
        withoutProperties.every((token) => valueTokens.has(token))
      ) {
        return true;
      }
      if (
        targetTokens.size >= 2 &&
        valueTokens.size >= 2 &&
        (value.includes(target) || target.includes(value))
      ) {
        return true;
      }
      if (
        valueTokens.size === 1 &&
        target.startsWith(value) &&
        value.length >= 6
      ) {
        return true;
      }
      if (valueCanon && canonicalSection(section) === valueCanon) return true;
    }
    return false;
  }

  function translateMenu(value) {
    return MENU_RU[String(value || "").trim()] || value;
  }

  function translateModule(value) {
    const text = String(value || "").trim();
    if (MODULE_RU[text]) return MODULE_RU[text];
    for (const [ru, en] of Object.entries(MODULE_RU)) {
      if (ru.length >= 4 && text.startsWith(ru)) return en;
    }
    return text;
  }

  function englishSectionName(value) {
    const text = String(value || "").trim();
    if (!text) return "";
    const translated = translateModule(text);
    if (translated !== text) return translated;
    const canonical = sectionEnglish(text);
    if (canonical && canonical !== text.toLowerCase()) return canonical;
    return text;
  }

  function checklistTotal(rows, field) {
    if (!rows || !rows.length) return 0;
    return rows.reduce((sum, row) => {
      const value = field ? row[field] : row.reward;
      return sum + (Number(value) || 0);
    }, 0);
  }

  function isDialogueComputed(item) {
    const title = String((item.module && (item.module.titleEn || item.module.title)) || "");
    if (/dialog|диалог/i.test(title)) return true;
    return (item.rows || []).some((row) =>
      ((row.rule && row.rule.sections) || []).some((section) =>
        /dialogue/i.test(String(section))
      )
    );
  }

  function loreSectionKind(title, menu) {
    const value = String(englishSectionName(title) || title)
      .trim()
      .toLowerCase();
    const menuValue = String(translateMenu(menu) || menu)
      .trim()
      .toLowerCase();
    if (!value) return "";
    if (/^lore$/.test(value) || /\blore\b/.test(value)) return "lore";
    if (
      /^events?$/.test(value) &&
      /definitions?|explanations?|terms?/.test(menuValue)
    ) {
      return "event";
    }
    if (
      /^archon quests?$/.test(value) &&
      /definitions?|nations?|countr/.test(menuValue)
    ) {
      return "archon";
    }
    if (/^(sub)?(areas?|locations?)$/.test(value) && /definitions?/.test(menuValue)) {
      return "areas";
    }
    if (/^buildings?$/.test(value) && /groups?/.test(menuValue)) {
      return "building";
    }
    if (/^(government structure|government organization)$/.test(value)) {
      return "government";
    }
    if (/^oceanids?$/.test(value)) return "oceanids";
    if (
      /^(sub)?(areas?|locations?)$/.test(value) &&
      /affiliations?|groups?|nations?/.test(menuValue)
    ) {
      return "locations";
    }
    return "";
  }

  function moduleLoreKind(item, menu) {
    const module = item.module || {};
    if (isGeographyProperties(translateMenu(menu) || menu, module)) return "";
    const titles = [
      module.titleEn || module.title || "",
      ...(module.headings || []),
      ...(module.subsections || []).map(
        (subsection) => subsection.titleEn || subsection.title || ""
      )
    ];
    for (const title of titles) {
      const kind = loreSectionKind(title, menu);
      if (kind) return kind;
    }
    return "";
  }

  function loreRowMatchesKind(row, kind) {
    const text = `${row.name || ""} ${row.notes || ""}`;
    if (kind === "lore") return /\(lore\)|lore|лор/i.test(text);
    if (kind === "areas") return /subarea|area|област/i.test(text);
    if (kind === "archon") return /archon quest|задани/i.test(text);
    if (kind === "event") return /event|событ/i.test(text);
    if (kind === "building") return /building|здан/i.test(text);
    if (kind === "government") return /government|правительств/i.test(text);
    if (kind === "oceanids") return /oceanid|океанид/i.test(text);
    if (kind === "locations") {
      return /locations?|areas?|subarea|локаци|област/i.test(text);
    }
    return false;
  }

  function loreRowsForKind(rows, kind) {
    return (rows || []).filter((row) => loreRowMatchesKind(row, kind));
  }

  function loreResults(items, menu, checklist, special) {
    const sheetRows =
      checklist && checklist.kind === "lore"
        ? (checklist.rows || []).filter((row) => !row.kind || row.kind === "lore")
        : [];
    if (!special && !sheetRows.length) return [];
    const label = special
      ? t("checklist.loreWords", "Lore (by words)")
      : t("checklist.lore", "Lore (check list)");
    const usedRows = new Set();
    const results = [];
    for (const item of items) {
      const kind = moduleLoreKind(item, menu);
      if (!kind) continue;
      const delta = item.delta || null;
      const currentWords = countLoreWords(item.module);
      const firstFill = !delta || !contentHasData(delta.oldContent);
      const words = firstFill ? currentWords : addedLoreWords(delta);
      if (!words) continue;
      const share = (value) =>
        firstFill ? value : roundReward(value * (words / Math.max(currentWords, words)));
      let reward;
      let localization;
      if (special) {
        reward = roundReward(words * specialLoreRate(item.module));
        localization = roundReward(reward * 0.7);
      } else {
        let chosen = loreRowsForKind(sheetRows, kind).filter((row) => !usedRows.has(row));
        if (!chosen.length) {
          chosen = sheetRows.filter(
            (row) => !usedRows.has(row) && !/[()]/.test(String(row.name || ""))
          );
        }
        if (!chosen.length) chosen = sheetRows.filter((row) => !usedRows.has(row));
        if (!chosen.length) continue;
        chosen.forEach((row) => usedRows.add(row));
        const full = roundReward(
          chosen.reduce(
            (sum, row) => sum + (Number(row.reward) || 0) + (Number(row.additional) || 0),
            0
          )
        );
        if (!full) continue;
        reward = share(full);
        localization = reward;
      }
      if (!reward) continue;
      localization = Math.min(localization, reward);
      const id = special ? "special-lore-words" : `checklist-lore-${kind}`;
      results.push({
        item,
        kind,
        words,
        reward,
        localization,
        row: {
          rule: {
            id,
            sections: [label],
            reward: { variants: [{ unit: "flat", min: reward, max: reward }] },
            localization: { variants: [{ unit: "flat", min: localization, max: localization }] }
          },
          key: `${id}|${item.module.key}`,
          quantity: 1,
          reward: { min: reward, max: reward },
          localization: { min: localization, max: localization }
        }
      });
    }
    return results;
  }

  function roundReward(value) {
    const number = Number(value) || 0;
    return number > 0 ? Math.ceil(number / 10 - 1e-9) * 10 : 0;
  }

  function rowIsCharacterLink(row) {
    const entries = [
      ...row.querySelectorAll(
        "custom-entry, .custom-entry-wrapper, .common-game-icon, article.common-game-icon"
      )
    ];
    if (!entries.length) {
      const images = row.querySelectorAll("img").length;
      const text = (row.innerText || row.textContent || "")
        .replace(/\s+/g, " ")
        .trim();
      const meaningful = text.replace(/[«»"'.,:;!?()[\]{}\-–—\s]/g, "");
      return Boolean(
        images && meaningful.length <= 20 && !/[.!?。！？…]/.test(text)
      );
    }
    const names = entries
      .map((entry) => (entry.getAttribute("name") || entry.textContent || "").replace(/\s+/g, " ").trim())
      .filter(Boolean);
    if (!names.length) return false;
    let rest = (row.textContent || "").replace(/\s+/g, " ").trim();
    for (const name of names) rest = rest.split(name).join(" ");
    rest = rest.replace(/[«»"'.,:;!?()[\]{}\-–—\s]/g, "");
    if (!rest.length) return true;
    return false;
  }

  function mentionBlockText(node) {
    return (node.innerText || node.textContent || "").replace(/\s+/g, " ").trim();
  }

  function isMentionTitleBlock(node, text) {
    if (!text) return true;
    if (/[:：]\s*\S/.test(text)) return false;
    const strong = node.querySelector("strong, b");
    if (strong && normalise(strong.textContent || "") === normalise(text)) return true;
    return false;
  }

  function isNameOnlyMentionBlock(node, text) {
    if (!text) return true;
    const entries = [
      ...node.querySelectorAll(
        "custom-entry, .custom-entry-wrapper, .common-game-icon, article.common-game-icon"
      )
    ];
    if (!entries.length) return false;
    const names = entries
      .map((entry) =>
        (entry.getAttribute("name") || entry.textContent || "")
          .replace(/\s+/g, " ")
          .trim()
      )
      .filter(Boolean);
    if (!names.length) return false;
    let rest = text;
    for (const name of names) rest = rest.split(name).join(" ");
    rest = rest.replace(/[«»"'.,:;!?()[\]{}\-–—\s]/g, "");
    return rest.length === 0;
  }

  function countMentionBlocks(container) {
    if (!container) return 0;
    const blocks = [...container.querySelectorAll("p, li")].filter(
      (node) => !node.querySelector("p, li")
    );
    if (blocks.length) {
      return blocks.filter((block) => {
        const text = mentionBlockText(block);
        if (isMentionTitleBlock(block, text)) return false;
        return !isNameOnlyMentionBlock(block, text);
      }).length;
    }
    const text = mentionBlockText(container);
    return isNameOnlyMentionBlock(container, text) ? 0 : 1;
  }

  function countMentionRowsInElement(root) {
    if (!root) return 0;
    const tables = [...root.querySelectorAll("table")];
    if (!tables.length) return countMentionBlocks(root);
    let total = 0;
    for (const table of tables) {
      for (const row of table.querySelectorAll("tr")) {
        if (rowIsCharacterLink(row)) continue;
        total += 1;
      }
    }
    return total;
  }

  const MEDIA_DATE =
    /\b\d{1,2}[./-]\d{1,2}[./-]\d{2,4}\b|\b\d{1,2}\s+(января|февраля|марта|апреля|мая|июня|июля|августа|сентября|октября|ноября|декабря|january|february|march|april|may|june|july|august|september|october|november|december)\s+\d{4}\b/i;

  const MEDIA_LINK =
    /hoyolab\.com|youtube\.com|youtu\.be|bilibili|vimeo|twitch|\.mp4\b|https?:\/\//i;

  const MEDIA_VIDEO = /youtube\.com|youtu\.be|bilibili|vimeo|twitch|\.mp4\b/i;

  function mediaEntriesInElement(root) {
    if (!root) return { rich: 0, link: 0 };
    let rich = 0;
    let link = 0;
    const counted = [];
    const candidates = [
      ...root.querySelectorAll(
        "table, custom-post, figure, li, [class*='media'], [class*='video'], [class*='post']"
      )
    ];
    for (const node of candidates) {
      if (counted.some((item) => item.contains(node) || node.contains(item))) continue;
      const text = (node.innerText || node.textContent || "")
        .replace(/\s+/g, " ")
        .trim();
      const html = node.innerHTML || "";
      const hasImage = Boolean(node.querySelector("img, custom-image, picture"));
      const hasVideo =
        Boolean(node.querySelector("iframe, video")) || MEDIA_VIDEO.test(`${text} ${html}`);
      const hasLink = MEDIA_LINK.test(`${text} ${html}`) || /https?:\/\//.test(text);
      const hasDate = MEDIA_DATE.test(text);
      const hasText = text.length > 30;
      if ((hasImage || hasVideo) && hasDate && (hasLink || hasText)) {
        rich += 1;
        counted.push(node);
        continue;
      }
      if ((hasImage || hasVideo) && hasLink && hasText) {
        rich += 1;
        counted.push(node);
        continue;
      }
      if (hasLink && !hasImage && !hasVideo) {
        link += 1;
        counted.push(node);
      }
    }
    return { rich, link };
  }

  const CHARACTER_LORE_FAMILY = "Character Archive lore";

  const RELATIONSHIPS_HEADING =
    /^(взаимоотношения с персонажами|character relationships|relationships|relazioni del personaggio|relaciones entre personajes)$/i;

  const QUEST_SECTION_HEADING =
    /^(Задания Архонтов|Задания легенд|События|Истории путешествий|Archon Quests|Story Quests|World Quests|Events|Travelers'? Tales|Missioni dell['’]Archon|Missioni storia|Eventi)$/i;

  function isGoldColour(colour) {
    const match = String(colour || "").match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
    let rgb = match ? match.slice(1, 4).map(Number) : null;
    const hex = !rgb && String(colour || "").match(/^#([0-9a-f]{6})$/i);
    if (hex) rgb = [0, 2, 4].map((at) => parseInt(hex[1].slice(at, at + 2), 16));
    if (!rgb) return false;
    const [r, g, b] = rgb;
    return r >= 200 && g >= 150 && b <= 190 && r - b >= 60;
  }

  function characterLoreCounts(html, moduleTitle) {
    const doc = new DOMParser().parseFromString(html || "", "text/html");
    const HEADINGS = "h1,h2,h3,h4,h5,h6";
    const clean = (node) => String((node && node.textContent) || "").replace(/\s+/g, " ").trim();
    const levelOf = (heading) => Number(heading.tagName[1]);
    const headings = [...doc.body.querySelectorAll(HEADINGS)].filter((heading) => clean(heading));
    const top = headings.length ? Math.min(...headings.map(levelOf)) : 0;
    const isGoldBold = (element) => {
      const coloured = element && element.closest("[style*='color']");
      return Boolean(element && element.closest("strong,b") && coloured && isGoldColour(coloured.style.color));
    };
    const allBold = (paragraph) => {
      const bold = [...paragraph.querySelectorAll("strong, b")]
        .filter((node) => !node.parentElement.closest("strong, b"))
        .map(clean)
        .join(" ");
      return bold.replace(/\s+/g, "") === clean(paragraph).replace(/\s+/g, "");
    };

    let relationships = 0;
    let questDescriptions = 0;
    let kind = "relationships";
    let unknown = null;
    let quest = null;
    let inGold = false;
    const finishSection = () => {
      if (quest) {
        if (quest.entries.length) {
          questDescriptions += quest.entries.filter((entry) => entry.card).length;
        } else {
          let blocks = 0;
          let titlesWithCards = 0;
          quest.items.forEach((item, index) => {
            if (item !== "T") return;
            if (quest.items[index + 1] === "S") blocks += 1;
            if (quest.items[index + 1] === "C") titlesWithCards += 1;
          });
          questDescriptions += blocks || titlesWithCards;
        }
      }
      if (unknown && unknown.content) flagUnrecognizedSection(CHARACTER_LORE_FAMILY, unknown.title, moduleTitle);
      quest = null;
      unknown = null;
    };

    const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.nodeType === Node.ELEMENT_NODE) {
        if (node.matches(HEADINGS)) {
          const title = clean(node);
          inGold = false;
          if (!title) continue;
          if (levelOf(node) === top) {
            const previous = kind;
            finishSection();
            const chosen = sectionChoice(CHARACTER_LORE_FAMILY, title);
            if (chosen === SECTION_CHOICE_MERGE) kind = previous;
            else if (chosen) kind = chosen;
            else if (RELATIONSHIPS_HEADING.test(title)) kind = "relationships";
            else if (QUEST_SECTION_HEADING.test(title)) kind = "quests";
            else {
              kind = "";
              unknown = { title, content: false };
            }
            if (kind === "quests") quest = { entries: [], items: [] };
          } else if (quest) {
            quest.entries.push({ card: false });
          }
          continue;
        }
        if (node.matches(ENTRY_SELECTOR)) {
          if (!quest || String(node.getAttribute("menuid") || "") === "2") continue;
          if (quest.entries.length) quest.entries[quest.entries.length - 1].card = true;
          else if (quest.items[quest.items.length - 1] !== "C") quest.items.push("C");
          continue;
        }
        if (quest && !quest.entries.length && node.tagName === "P" && !node.closest("table, tr, td")) {
          if (clean(node) && !node.querySelector(ENTRY_SELECTOR)) {
            if (!allBold(node)) quest.items.push("S");
            else if (!isGoldBold(node.querySelector("strong, b"))) quest.items.push("T");
          }
        }
        continue;
      }
      if (!node.nodeValue.trim()) continue;
      const parent = node.parentElement;
      if (!parent || parent.closest(HEADINGS)) continue;
      const gold = isGoldBold(parent);
      if (gold && unknown) unknown.content = true;
      if (gold && !inGold && kind === "relationships") relationships += 1;
      inGold = gold;
    }
    finishSection();
    return { relationships, questDescriptions };
  }

  const ENTRY_SELECTOR = "custom-entry, .custom-entry-wrapper";

  function entryName(node) {
    const clean = (value) => String(value || "").replace(/\s+/g, " ").trim();
    const name = clean(node.getAttribute("name"));
    if (name) return name;
    const label = node.querySelector(".common-game-icon-bottom");
    return clean(label ? label.textContent : node.textContent) || clean(node.getAttribute("epid"));
  }

  function isLabelCell(cell) {
    const text = String((cell && cell.textContent) || "").replace(/\s+/g, " ").trim();
    return Boolean(cell) && !cell.querySelector(ENTRY_SELECTOR) && /^[\d\s+★☆*×-]*\d[\d\s+★☆*×-]*\p{L}*\.?$/u.test(text);
  }

  function rowSuggestions(row) {
    const cells = [...row.children].filter((cell) => /^(td|th)$/i.test(cell.tagName));
    if (cells.length > 1 && isLabelCell(cells[0])) {
      return cells.slice(1).map(leadingEntryNames).filter((names) => names.length);
    }
    const names = leadingEntryNames(row);
    return names.length ? [names] : [];
  }

  function leadingEntryNames(row) {
    const cell = /^(td|th)$/i.test(row.tagName) ? row : row.querySelector("td, th");
    if (!cell) return [];
    const names = [];
    const walker = cell.ownerDocument.createTreeWalker(cell, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.nodeType === 1) {
        if (
          node.matches(ENTRY_SELECTOR) &&
          !(node.parentElement && node.parentElement.closest(ENTRY_SELECTOR))
        ) {
          const name = entryName(node);
          if (name && !names.includes(name)) names.push(name);
        }
        continue;
      }
      if (!String(node.textContent || "").trim()) continue;
      if (node.parentElement && node.parentElement.closest(ENTRY_SELECTOR)) continue;
      break;
    }
    return names;
  }

  const RECOMMENDATION_BLOCKS = [
    ["talent", /обзор талантов|talent overview|panoramica dei talenti|tổng quan thiên phú|nivel y talentos/],
    ["artifact", /артефакт|artifact|artefact|artefat|manufatt|thánh di vật/],
    ["weapon", /оруж|weapon|\barmi\b|\barmas\b|vũ khí/],
    ["team", /отряд|рекомендации по персонажам|team|đội hình|equipo|\btimes\b/]
  ];

  const TEAM_EXAMPLES_HEADING = /примеры отрядов|team examples|team consigliati|đề xuất đội hình|recomendação de times/;

  function recommendationKeys(root) {
    if (!root || typeof root.querySelectorAll !== "function") return null;
    const weapons = new Set();
    const sets = new Set();
    const combos = new Set();
    const teams = new Set();
    let talentOverview = false;
    let teammates = false;
    let block = "";
    let teamExamples = false;
    let found = false;
    const cardNames = (node) => [...node.querySelectorAll(ENTRY_SELECTOR)].map(entryName).filter(Boolean);
    const cardTeam = (paragraph) => {
      const names = cardNames(paragraph);
      const clone = paragraph.cloneNode(true);
      clone.querySelectorAll(ENTRY_SELECTOR).forEach((entry) => entry.remove());
      return names.length >= 2 && !/[\p{L}\p{N}]/u.test(clone.textContent || "") ? names : null;
    };
    const addTeam = (names) => teams.add([...names].sort().join(" + "));
    for (const node of root.querySelectorAll("h1, h2, h3, h4, tr, p")) {
      const tag = node.tagName.toLowerCase();
      if (/^h\d$/.test(tag)) {
        const title = String(node.textContent || "").toLowerCase();
        const match = RECOMMENDATION_BLOCKS.find(([, pattern]) => pattern.test(title));
        if (!match) continue;
        block = match[0];
        found = true;
        if (block === "talent") talentOverview = true;
        teamExamples = block === "team" && TEAM_EXAMPLES_HEADING.test(title);
        continue;
      }
      if (block === "team" && !teamExamples) {
        if (node.querySelector(ENTRY_SELECTOR)) teammates = true;
        continue;
      }
      if (tag === "p") {
        if (!teamExamples || node.closest("tr")) continue;
        const names = cardTeam(node);
        if (names) addTeam(names);
        continue;
      }
      if (node.querySelector("tr, h1, h2, h3, h4")) continue;
      if (block === "weapon" || block === "artifact") {
        for (const names of rowSuggestions(node)) {
          if (block === "weapon") names.forEach((name) => weapons.add(name));
          else if (names.length === 1) sets.add(names[0]);
          else combos.add([...names].sort().join(" + "));
        }
      } else if (teamExamples) {
        const paragraphTeams = [...node.querySelectorAll("p")].map(cardTeam).filter(Boolean);
        if (paragraphTeams.length > 1) paragraphTeams.forEach(addTeam);
        else {
          const names = cardNames(node);
          if (names.length) addTeam(names);
        }
      }
    }
    if (!found) return null;
    return {
      talentOverview,
      teammates,
      weapons: [...weapons],
      sets: [...sets],
      combos: [...combos],
      teams: [...teams]
    };
  }

  function uniqueElements(elements) {
    const result = [];
    const seen = new Set();
    for (const element of elements) {
      if (!element || seen.has(element)) continue;
      if (result.some((parent) => parent.contains(element))) continue;
      for (let index = result.length - 1; index >= 0; index -= 1) {
        if (element.contains(result[index])) result.splice(index, 1);
      }
      seen.add(element);
      result.push(element);
    }
    return result;
  }

  function isDecorativeImage(image) {
    const className = `${image.className || ""} ${image.parentElement ? image.parentElement.className : ""}`;
    if (/gallery/i.test(className)) return false;
    if (/icon|avatar|emoji|sprite|logo|star|level|material|bg|deco|arrow|close|loading|badge|element|weapon-icon|item-icon/i.test(className)) {
      return true;
    }
    const rect = image.getBoundingClientRect();
    if (rect.width && rect.height && rect.width < 36 && rect.height < 36) return true;
    return false;
  }

  const HEADER_LABELS = new Set([
    "монстр", "монстры", "враг", "враги", "уровень", "количество", "кол-во",
    "награда", "награды", "предмет", "предметы", "название", "имя", "тип",
    "описание", "стоимость", "цена", "задание", "цель", "достижение", "этап",
    "статус", "локация", "местоположение", "регион", "элемент", "элементы",
    "персонаж", "персонажи", "изображение", "ссылка", "дата", "время",
    "товар", "товары", "обновление", "обновления", "эффект", "эффекты",
    "monster", "monsters", "enemy", "enemies", "level", "amount", "quantity",
    "reward", "rewards", "item", "items", "name", "type", "description",
    "price", "cost", "quest", "objective", "achievement", "stage", "status",
    "location", "region", "element", "elements", "character", "characters",
    "image", "link", "date", "time", "product", "products", "goods", "update",
    "effect", "effects"
  ]);

  function rowLooksLikeHeader(row) {
    if (!row) return false;
    if (row.querySelector("th")) return true;
    const cells = [...row.children];
    if (!cells.length) return false;
    const values = cells.map((cell) =>
      (cell.textContent || "").replace(/\s+/g, " ").trim()
    );
    const nonEmpty = values.filter(Boolean);
    if (!nonEmpty.length) return false;
    if (
      nonEmpty.length <= 6 &&
      nonEmpty.every((value) => HEADER_LABELS.has(value.toLowerCase().replace(/:$/, "")))
    ) {
      return true;
    }

    const next = row.nextElementSibling;
    const nextCells = next ? [...next.children] : [];
    const allBold = cells.every((cell) => Boolean(cell.querySelector("strong, b")));
    const nextBold =
      nextCells.length > 0 &&
      nextCells.every((cell) => Boolean(cell.querySelector("strong, b")));
    if (allBold && nextCells.length && !nextBold) return true;

    const nextValues = nextCells
      .map((cell) => (cell.textContent || "").replace(/\s+/g, " ").trim())
      .filter(Boolean);
    const nextIsLabels =
      nextValues.length > 0 &&
      nextValues.every((value) =>
        HEADER_LABELS.has(value.toLowerCase().replace(/:$/, ""))
      );
    if (
      nonEmpty.length <= 6 &&
      nonEmpty.every((value) =>
        HEADER_LABELS.has(value.toLowerCase().replace(/:$/, ""))
      ) &&
      nextValues.length &&
      !nextIsLabels
    ) {
      return true;
    }

    const structured = (element) =>
      Boolean(
        element &&
          [...element.children].some((cell) =>
            cell.querySelector("img, a, custom-entry, .custom-entry-wrapper")
          )
      );
    if (!next || !next.children.length) return false;
    if (structured(row) || !structured(next)) return false;
    return nonEmpty.every(
      (value) => value.length <= 40 && !/\d{2,}/.test(value)
    );
  }

  function tableDataRows(root) {
    if (!root) return 0;
    let total = 0;
    for (const table of root.querySelectorAll("table")) {
      const rows = [...table.querySelectorAll("tr")];
      if (!rows.length) continue;
      total += Math.max(0, rows.length - (rowLooksLikeHeader(rows[0]) ? 1 : 0));
    }
    return total;
  }

  function isEntryCard(element) {
    if (element.matches("custom-entry")) return element.getAttribute("displaystyle") !== "text";
    return Boolean(element.querySelector("article, img"));
  }

  function cellText(cell) {
    const copy = cell.cloneNode(true);
    for (const entry of [...copy.querySelectorAll(ENTRY_SELECTOR)]) {
      if (copy.contains(entry) && isEntryCard(entry)) entry.remove();
    }
    return (copy.textContent || "").replace(/\s+/g, " ").trim();
  }

  function tableLooksLikeRelationships(table, minRows = 2) {
    if (!table || typeof table.querySelectorAll !== "function") return false;
    const rows = [...table.querySelectorAll("tr")].filter((row) => row.closest("table") === table);
    if (rows.length < minRows) return false;
    let dataRows = 0;
    let matching = 0;
    for (let index = 0; index < rows.length; index += 1) {
      const row = rows[index];
      const cells = [...row.children].filter(
        (cell) => cell.tagName === "TD" || cell.tagName === "TH"
      );
      if (cells.length !== 2) return false;
      if (index === 0 && rowLooksLikeHeader(row)) continue;
      const [left, right] = cells;
      const rightText = cellText(right);
      if (!rightText) continue;
      dataRows += 1;
      if ([...right.querySelectorAll(ENTRY_SELECTOR)].some(isEntryCard)) continue;
      const leftHasEntry = Boolean(
        left.querySelector(
          "custom-entry, .custom-entry-wrapper, a[href], [data-epid], [data-entry-id], img"
        )
      );
      const leftText = cellText(left);
      if (leftHasEntry || (leftText && leftText.length <= 80 && !/[.!?]$/.test(leftText))) {
        matching += 1;
      }
    }
    return dataRows > 0 && matching >= Math.max(1, Math.ceil(dataRows * 0.8));
  }

  function relationshipRowsInElement(root) {
    if (!root || typeof root.querySelectorAll !== "function") return 0;
    let total = 0;
    for (const table of root.querySelectorAll("table")) {
      if (!tableLooksLikeRelationships(table)) continue;
      const rows = [...table.querySelectorAll("tr")];
      total += Math.max(0, rows.length - (rowLooksLikeHeader(rows[0]) ? 1 : 0));
    }
    return total;
  }

  function tableMaxColumns(root) {
    if (!root) return 0;
    let max = 0;
    for (const table of root.querySelectorAll("table")) {
      for (const row of table.querySelectorAll("tr")) {
        max = Math.max(max, row.children.length);
      }
    }
    return max;
  }

  function countTables(root) {
    if (!root) return 0;
    return tableElements(root).length;
  }

  function tableElements(root) {
    if (!root) return [];
    const tables = [...root.querySelectorAll("table")];
    const wrappers = [...root.querySelectorAll(".tableWrapper")].filter(
      (wrapper) => !wrapper.querySelector("table")
    );
    return uniqueElements([...tables, ...wrappers]);
  }

  function isNavigationalHref(href) {
    const value = String(href || "").trim();
    if (!value) return false;
    if (value === "#" || value.startsWith("#")) return false;
    if (/^javascript:/i.test(value)) return false;
    return true;
  }

  function tableHasEntry(table) {
    if (table.querySelector("custom-entry, [data-epid], [data-entry-id]")) {
      return true;
    }
    return [...table.querySelectorAll(".custom-entry-wrapper")].some(
      (wrapper) =>
        wrapper.matches("[data-epid], [data-entry-id]") ||
        Boolean(
          wrapper.querySelector("article, img, a[href], [data-epid], [data-entry-id]")
        )
    );
  }

  function rowHasLink(tr) {
    if (!tr) return false;
    const table = tr.closest("table");
    const belongs = (element) => !table || element.closest("table") === table;
    const entries = [
      ...tr.querySelectorAll(
        "custom-entry, [data-epid], [data-entry-id], .custom-entry-wrapper"
      )
    ].filter(belongs);
    if (entries.some((entry) => !entry.matches(".custom-entry-wrapper"))) {
      return true;
    }
    if (
      entries.some(
        (wrapper) =>
          wrapper.matches(".custom-entry-wrapper") &&
          (wrapper.matches("[data-epid], [data-entry-id]") ||
            Boolean(
              wrapper.querySelector(
                "article, img, a[href], [data-epid], [data-entry-id]"
              )
            ))
      )
    ) {
      return true;
    }
    const anchors = [...tr.querySelectorAll("a[href]")].filter(belongs);
    if (
      anchors.some((anchor) => isNavigationalHref(anchor.getAttribute("href")))
    ) {
      return true;
    }
    if (
      [...tr.querySelectorAll("custom-map, .custom-map-wrapper")].some(belongs)
    ) {
      return true;
    }
    return /https?:\/\//.test(tr.textContent || "");
  }

  function linkedRowCount(root) {
    if (!root) return 0;
    let count = 0;
    for (const row of root.querySelectorAll("table tr")) {
      if (rowHasLink(row)) count += 1;
    }
    return count;
  }

  function linkedTableCount(root) {
    if (!root) return 0;
    let count = 0;
    for (const table of tableElements(root)) {
      if (tableHasEntry(table)) {
        count += 1;
        continue;
      }
      const anchors = [...table.querySelectorAll("a[href]")].some((anchor) =>
        isNavigationalHref(anchor.getAttribute("href"))
      );
      if (anchors) {
        count += 1;
        continue;
      }
      if (/https?:\/\//.test(table.textContent || "")) count += 1;
    }
    return count;
  }

  function measureElement(root) {
    const wrappers = uniqueElements([
      ...root.querySelectorAll(".custom-image-wrapper, .custom-image, .et-image, custom-image")
    ]);
    const rawImages = [...root.querySelectorAll("img")];
    const contentImages = rawImages.filter((image) => !isDecorativeImage(image));
    const galleryItems = uniqueElements([
      ...root.querySelectorAll(".d-img, .gallery-item, [class*='gallery'] img")
    ]);
    const images = wrappers.length ? wrappers.length : Math.max(contentImages.length, galleryItems.length);

    const videos = videoUnitCount(root);

    const tables = tableElements(root).length;
    const rows = [...root.querySelectorAll("table tbody tr")].length;
    const listItems = [...root.querySelectorAll("li")].length;
    const gifs = [...root.querySelectorAll("img, custom-image")].filter(isGifElement).length;
    const links = uniqueElements([...root.querySelectorAll("a[href]")]).filter((link) => {
      const href = link.getAttribute("href") || "";
      return href && !href.startsWith("#") && !/^javascript:/i.test(href);
    }).length;

    const sectionHeads = [...root.querySelectorAll("h1, h2, h3, h4")].filter(
      (heading) => !heading.closest(".entry-common-module-title")
    );
    const mainSections = sectionHeads.filter((heading) => /^H[12]$/.test(heading.tagName));
    const textLength = (root.innerText || root.textContent || "").trim().length;
    const skills = uniqueElements([
      ...root.querySelectorAll("[class*='skill'], [class*='talent-skill']")
    ]).length;

    return {
      textLength,
      sections: mainSections.length || (textLength > 60 ? 1 : 0),
      headingCount: sectionHeads.length,
      headings: sectionHeads.map((heading) => (heading.innerText || heading.textContent || "").trim()).filter(Boolean),
      images,
      galleryItems: galleryItems.length,
      videos,
      tables,
      linkedTables: linkedTableCount(root),
      linkedRows: linkedRowCount(root),
      rows,
      dataRows: tableDataRows(root),
      relationshipRows: relationshipRowsInElement(root),
      maxColumns: tableMaxColumns(root),
      listItems,
      gifs,
      links,
      skills
    };
  }

  function imageUnitCount(root) {
    if (!root) return 0;
    const wrappers = uniqueElements([
      ...root.querySelectorAll(".custom-image-wrapper, .custom-image, .et-image, custom-image")
    ]);
    const gallerySlots = uniqueElements([
      ...root.querySelectorAll(
        ".gallery-item, .et-gallery-item, .d-img, [class*='gallery'] img, [class*='gallery'] .d-img"
      )
    ]);
    const editorGalleryTabs = uniqueElements([
      ...root.querySelectorAll(
        ".ed-module-gallery .ed-module-tab-item, .ed-module-gallery .ed-module-tab"
      )
    ]);
    const contentImages = [...root.querySelectorAll("img")].filter((image) => {
      if (/ProseMirror-separator/.test(String(image.className || ""))) return false;
      return !isDecorativeImage(image);
    });
    return Math.max(
      wrappers.length,
      gallerySlots.length,
      editorGalleryTabs.length,
      contentImages.length
    );
  }

  function videoUnitCount(root) {
    if (!root) return 0;
    const html = root.innerHTML || "";
    const ids = new Set();
    const patterns = [
      [
        "yt",
        /(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/g
      ],
      ["bili", /bilibili\.com\/video\/(BV[A-Za-z0-9]+)/g],
      ["vimeo", /vimeo\.com\/(\d+)/g]
    ];
    for (const [name, pattern] of patterns) {
      let match;
      while ((match = pattern.exec(html))) ids.add(`${name}:${match[1]}`);
    }
    if (ids.size) return ids.size;
    return uniqueElements([
      ...root.querySelectorAll(
        "iframe[src*='youtube'], iframe[src*='youtu.be'], iframe[src*='bilibili'], iframe[src*='vimeo'], video, custom-video, [class*='video-section'], [class*='video-item'], [class*='video-card'], [class*='videoCollection'] [class*='item']"
      )
    ]).length;
  }

  function extractDomContent(root) {
    const content = emptyContent();
    if (!root) return content;
    const text = (root.textContent || root.innerText || "").replace(/\s+/g, " ").trim();
    const blocks = [...root.querySelectorAll("p, h1, h2, h3, h4, li, td, th, div")]
      .filter((element) => !element.querySelector("p, h1, h2, h3, h4, li, td, th, div"))
      .map((element) => (element.textContent || "").replace(/\s+/g, " ").trim())
      .filter(Boolean);
    const cardIcons = [...root.querySelectorAll(
      "custom-entry img, .custom-entry-wrapper img, .common-game-icon img"
    )];
    const cardIconSet = new Set(cardIcons);
    const cardIconSrcLength = cardIcons.reduce(
      (sum, image) => sum + (image.getAttribute("src") || "").length,
      0
    );
    const images = [...root.querySelectorAll("img")]
      .filter((image) => !cardIconSet.has(image) && !isDecorativeImage(image))
      .map((image) => image.getAttribute("src"))
      .filter(Boolean);
    const entries = [...root.querySelectorAll("custom-entry, .custom-entry-wrapper")].map(
      (element) => ({
        name: (element.getAttribute("name") || element.innerText || element.textContent || "")
          .replace(/\s+/g, " ")
          .trim(),
        amount: element.getAttribute("amount") || "",
        epid: element.getAttribute("epid") || element.getAttribute("data-epid") || ""
      })
    );
    const headings = [...root.querySelectorAll("h1, h2, h3, h4")]
      .map((heading) => (heading.innerText || heading.textContent || "").trim())
      .filter(Boolean);
    const links = [...root.querySelectorAll("a[href]")]
      .map((link) => link.getAttribute("href"))
      .filter((href) => href && !href.startsWith("#"));
    const videos = [...root.querySelectorAll("iframe[src], video[src]")]
      .map((node) => node.getAttribute("src"))
      .filter(Boolean);
    const listItems = [...root.querySelectorAll("li")].map((item) => ({
      key: (item.innerText || item.textContent || "").trim(),
      value: ""
    }));
    const media = mediaEntriesInElement(root);
    Object.assign(content, {
      text,
      textLen: text.length,
      blocks,
      images,
      imageCount: imageUnitCount(root),
      videoCount: videoUnitCount(root),
      entries,
      headings,
      links,
      videos,
      items: listItems,
      mentionRows: countMentionRowsInElement(root),
      mediaRich: media.rich,
      mediaLink: media.link,
      tables: tableElements(root).length,
      linkedTables: linkedTableCount(root),
      linkedRows: linkedRowCount(root),
      rows: root.querySelectorAll("table tbody tr").length,
      dataRows: tableDataRows(root),
      relationshipRows: relationshipRowsInElement(root),
      rawLength: (root.innerHTML || "").length - cardIconSrcLength,
      recommendations: root.querySelector(`${ENTRY_SELECTOR}, h1, h2, h3, h4`) ? recommendationKeys(root) : null
    });
    return content;
  }

  function slug(value) {
    return normalise(value).replace(/[^a-zа-я0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
  }

  const SECTION_HEADING_BLOCKERS =
    ".entry-common-module-title, .ed-module-title, custom-post, figure, li, [class*='media'], [class*='video'], [class*='post']";

  function isSectionHeading(heading, root, tableHeadings) {
    const blocker = heading.closest(SECTION_HEADING_BLOCKERS);
    if (blocker && blocker !== root && root.contains(blocker)) return false;
    const table = heading.closest("table");
    if (!table || !root.contains(table) || tableHeadings) return true;
    return resourceTableIsHeadingOnly(table);
  }

  function splitAtHeadings(root, { tableHeadings = false } = {}) {
    if (!root || typeof root.querySelectorAll !== "function") return [];
    const seen = new Map();
    const sections = [];
    for (const heading of root.querySelectorAll("h1, h2, h3, h4")) {
      if (!isSectionHeading(heading, root, tableHeadings)) continue;
      const title = (heading.innerText || heading.textContent || "").replace(/\s+/g, " ").trim();
      const occurrence = (seen.get(slug(title)) || 0) + 1;
      seen.set(slug(title), occurrence);
      const table = heading.closest("table");
      const anchor = table && root.contains(table) && resourceTableIsHeadingOnly(table) ? table : heading;
      sections.push({ index: sections.length, level: Number(heading.tagName.charAt(1)), title, occurrence, heading, anchor });
    }
    return sections;
  }

  function sectionFragment(root, sections, index) {
    const doc = root.ownerDocument || document;
    const range = doc.createRange();
    range.setStartBefore(sections[index].anchor);
    const next = sections[index + 1];
    if (next) range.setEndBefore(next.anchor);
    else range.setEnd(root, root.childNodes.length);
    const holder = doc.createElement("div");
    holder.appendChild(range.cloneContents());
    return holder;
  }

  function sectionIndexOf(sections, node) {
    let index = -1;
    for (const section of sections) {
      if (section.heading.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) index = section.index;
      else break;
    }
    return index;
  }

  function sectionKeyFor(moduleKey, title, occurrence) {
    return `${moduleKey}::${slug(title)}${occurrence > 1 ? `~${occurrence}` : ""}`;
  }

  function buildSubsections(contentRoot, moduleKey) {
    const split = splitAtHeadings(contentRoot);
    const result = [];
    for (const section of split) {
      const title = section.title;
      if (!title) continue;
      const holder = sectionFragment(contentRoot, split, section.index);
      const body = holder.cloneNode(true);
      if (body.firstChild) body.firstChild.remove();
      const own = measureElement(body);
      if (!own.textLength && !own.images && !own.tables) continue;
      const counts = measureElement(holder);
      const content = extractDomContent(holder);
      result.push({
        key: sectionKeyFor(moduleKey, title, section.occurrence),
        title,
        titleEn: englishSectionName(title),
        headings: [title],
        element: null,
        content,
        mediaRich: content.mediaRich,
        mediaLink: content.mediaLink,
        ...counts,
        sections: counts.textLength ? 1 : 0
      });
    }
    return result;
  }

  function contentHasData(content) {
    if (!content) return false;
    return Boolean(
      (content.text && content.text.trim()) ||
        (content.images || []).length ||
        (content.entries || []).length ||
        (content.items || []).length ||
        (content.tables || 0) ||
        (content.rows || 0) ||
        (content.blocks || []).length ||
        (content.sections || []).length
    );
  }

  function editorKind(module) {
    const title = String(module.titleEn || module.title || "").toLowerCase();
    if (/gallery/.test(title)) return "gallery";
    if (/attributes|characteristics/.test(title)) return "base";
    if (/timeline/.test(title)) return "timeline";
    return "custom";
  }

  function editorRuleUnit(rule) {
    const payload = rule.reward || {};
    const variant = (payload.variants || [])[0];
    if (variant) return variant.unit;
    return "flat";
  }

  function isGalleryModule(module) {
    if (!module) return false;
    const title = String(module.titleEn || module.title || "").trim();
    if (/^gallery$/i.test(title)) return true;
    const ids = (module.components || []).map((component) => component.component_id);
    if (ids.includes("gallery_character")) return true;
    try {
      return Boolean(module.element && module.element.querySelector(".ed-module-gallery"));
    } catch (_) {
      return false;
    }
  }

  function editorGalleryAdded(module, base) {
    if (!isGalleryModule(module)) return 0;
    const count = (content) =>
      content && content.imageCount != null ? Number(content.imageCount) : ((content && content.images) || []).length;
    return Math.max(0, count(module.content) - count(base && base.content));
  }

  function scoreModuleEdit({ module, base, menu, modules, candidates, domainType }) {
    const current = module.content || emptyContent();
    const moduleDelta = cachedDiffUnits(base.content, current, editorKind(module));
    const signatureChanged = Boolean(
      module.signature && base.signature != null && base.signature !== module.signature
    );
    const changed = hasAnyDelta(moduleDelta) || signatureChanged;
    const rows = [];

    const isAbstract = Boolean(module.abstract || String(module.id) === "0");
    const keyPrefix = `edit|${module.key}`;
    const context = { menu, candidates, modules: modules || [module], domainType };
    if (isGalleryModule(module)) {
      const added = editorGalleryAdded(module, base);
      const row = added ? decidedRow(module, "gallery.image", "edit-gallery-10", "Gallery", added, "image") : null;
      if (row) rows.push(row);
    } else {
      const gained =
        editRowsFromMarkup(menu, module, base, keyPrefix, context) ||
        editRowsFromContent(menu, module, base, keyPrefix, context) ||
        [];
      rows.push(...gained);
    }

    const attributes = isAttributesModule(module);
    const topSectionFilled =
      contentHasData(base.content) || Boolean(base.signature && module.signature);
    if ((isAbstract || attributes) && topSectionFilled && changed) {
      const label = attributes ? "Attributes" : "Icons & Description";
      const row = decidedRow(module, attributes ? "base.attributes" : "base.abstract", "edit-top-section-10", label, 1);
      rows.length = 0;
      rows.push({ ...row, key: `edit|${module.key}|top-section-10` });
    }

    if (!rows.length && changed) {
      let row = null;
      if (isAbstract) {
        row = decidedRow(module, "base.abstract", "abstract-change", "Icons & Description", 1);
        if (row) row = { ...row, key: "edit|abstract" };
      } else if (isAttributesModule(module)) {
        row = decidedRow(module, "base.attributes", "edit-attributes", "Attributes", 1);
      } else if (
        !isGalleryModule(module) &&
        !moduleLoreKind({ module }, menu) &&
        contentHasData(current)
      ) {
        row = baseEditRow(module);
        if (row) row = { ...row, key: `${keyPrefix}|base-edit` };
      }
      if (row) rows.push(row);
    }
    return {
      rows: rows.map((row) => ({ ...row, delta: row.delta || moduleDelta })),
      moduleDelta,
      signatureChanged
    };
  }

  function scoringEnv() {
    return runEnv || deps.liveEnv();
  }

  function scoreArticle(args) {
    const previous = runEnv;
    runEnv = args.env || previous || null;
    try {
      return scoreArticleRun(args);
    } finally {
      runEnv = previous;
    }
  }

  function scoreArticleRun({ menu, modules, entries, checklist, specialLore, firstFill, domainType }) {
    const candidates = candidatesFor(menu);
    const warnings = [];
    if (!candidates.length) {
      warnings.push(
        menu
          ? `${t("warn.noRates", "Для этой категории нет ставок.")} (${menu})`
          : t("warn.noCategory", "Категория статьи не определена — выберите её вручную.")
      );
    }
    const items = [];
    const loreMode = Boolean((checklist && checklist.kind === "lore") || specialLore);
    for (const entry of entries) {
      const module = entry.module;
      let item;
      if (entry.hold) {
        item = { ...entry.hold, rows: entry.hold.rows || [], changed: false, held: true };
      } else if (entry.unpaid) {
        item = { rows: [], delta: null, changed: false };
      } else {
        const edit = scoreModuleEdit({
          module,
          base: entry.base,
          menu,
          modules,
          candidates,
          domainType
        });
        let rows = edit.rows;
        if (loreMode && moduleLoreKind({ module }, menu)) rows = [];
        if (isAscendModule(module) && ascendReuseEnabled(module)) {
          rows = rows.map((row) => ({ ...row, reward: { ...row.localization } }));
        }
        item = {
          rows,
          delta: edit.moduleDelta,
          changed: hasAnyDelta(edit.moduleDelta) || edit.signatureChanged
        };
      }
      item.module = module;
      item.entry = entry;
      if (!item.held) sumItemRows(item);
      items.push(item);

      const isBaseEdit = (row) => row.rule && row.rule.id === "base-edit";
      const unrecognised = () =>
        scoreModuleEdit({ module, base: emptyScoringBase(), menu, modules, candidates, domainType }).rows.every(
          isBaseEdit
        );
      if (
        item.changed &&
        item.rows.every(isBaseEdit) &&
        !module.virtual &&
        !module.abstract &&
        !isAttributesModule(module) &&
        !isGalleryModule(module) &&
        !(loreMode && moduleLoreKind({ module }, menu)) &&
        unrecognised()
      ) {
        warnings.push(
          `${t("warn.unrecognized", "Раздел не распознан и не оценён")}: ${
            module.title || module.titleEn || module.id || "?"
          }`
        );
      }
    }

    if (firstFill && checklist && checklist.kind === "game_mechanics") {
      const total = roundReward(checklistOnlyTotal(checklist));
      const label = `${checklist.sheet} — ${t("checklist.wholeArticle", "вся статья")}`;
      for (const item of items) setItemRows(item, []);
      const module = checklistModule(`checklist-${checklist.sheet}`, label, checklist.sheet);
      const item = { module, entry: { module }, delta: null, changed: true, checklist: true };
      setItemRows(item, [checklistRow(module.key, label, total)]);
      items.push(item);
      return { modules: items, wholeArticle: true, warnings, ...articleTotals(items) };
    }

    const anecdote = Boolean(checklist && checklist.kind === "anecdote");
    const dialogueAmount =
      checklist && (checklist.kind === "quest" || anecdote)
        ? roundReward(checklistTotal(checklist.rows, "dialogue"))
        : 0;
    if (dialogueAmount) {
      const payable = (item) => item.changed && !item.entry.unpaid;
      let dialogue = items.filter(
        (item) => payable(item) && (isDialogueModule(item.module) || isDialogueComputed(item))
      );
      const besideStories =
        anecdote &&
        !dialogue.length &&
        !items.some((item) => isDialogueModule(item.module));
      if (besideStories) {
        const dialogueChanged = (item) => {
          if (!travelersTalesRows(item.module)) return false;
          const now = anecdoteDialogueText(item.module.element);
          if (!now) return false;
          const base = item.entry.base || {};
          if (base.element) return anecdoteDialogueText(base.element) !== now;
          return !contentHasData(base.content);
        };
        dialogue = items
          .filter((item) => payable(item) && isTravelersTalesAnthology(item.module) && dialogueChanged(item))
          .slice(0, 1);
      }
      const weights = dialogue.map((item) => Math.max(1, item.max || 0));
      const weightSum = weights.reduce((sum, value) => sum + value, 0);
      let remaining = dialogueAmount;
      dialogue.forEach((item, index) => {
        const value =
          index === dialogue.length - 1
            ? remaining
            : Math.round((dialogueAmount * weights[index]) / weightSum);
        remaining -= value;
        const label = t("checklist.dialogue", "Dialogue (check list)");
        const row = checklistRow(`checklist-dialogue|${item.module.key}`, label, value);
        setItemRows(item, besideStories ? [...(item.rows || []), row] : [row]);
        item.checklist = true;
      });
    }

    for (const result of loreResults(
      items.filter((item) => !item.held && !item.entry.unpaid && !item.module.virtual),
      menu,
      checklist,
      specialLore
    )) {
      setItemRows(result.item, [result.row]);
      result.item.checklist = true;
      result.item.loreWords = result.words;
    }
    const loreSheet =
      checklist && checklist.kind === "lore"
        ? checklist.rows.some((row) => !row.kind || row.kind === "lore")
        : false;
    if (
      loreSheet &&
      items.some(
        (item) =>
          !item.module.virtual &&
          item.module.textLength > 1500 &&
          (item.module.images || 0) >= 3 &&
          !item.rows.length
      )
    ) {
      warnings.push(
        t(
          "warn.loreHeuristic",
          "A large text block with images may be lore. Check its reward in the Lore sheet."
        )
      );
    }

    for (const item of items) {
      const floor = item.entry.floor;
      if (!floor || item.held) continue;
      if (!item.rows.length) {
        setItemRows(item, floor.rows || []);
        Object.assign(item, { min: floor.min, max: floor.max, locMin: floor.locMin, locMax: floor.locMax });
      } else {
        item.min = Math.max(item.min, floor.min);
        item.max = Math.max(item.max, floor.max);
        item.locMin = Math.max(item.locMin, floor.locMin);
        item.locMax = Math.max(item.locMax, floor.locMax);
      }
    }

    const seenRowKeys = new Set();
    let duplicateRows = 0;
    for (const item of items) {
      for (const row of item.rows) {
        const key = row.key || `${item.module.key}|${row.rule && row.rule.id}`;
        if (seenRowKeys.has(key)) duplicateRows += 1;
        else seenRowKeys.add(key);
      }
    }
    if (duplicateRows) {
      warnings.push(`${t("warn.duplicateRows", "Дублирующиеся строки награды")}: ${duplicateRows}`);
    }
    const totals = articleTotals(items);
    if (totals.localizationMax > totals.totalMax) {
      warnings.push(
        t("warn.localizationAboveOriginal", "Локализация больше оригинала — проверьте строки вручную.")
      );
    }
    return { modules: items, wholeArticle: false, warnings, ...totals };
  }

  function sumItemRows(item) {
    item.min = item.max = item.locMin = item.locMax = 0;
    for (const row of item.rows) {
      item.min += row.reward.min;
      item.max += row.reward.max;
      item.locMin += row.localization.min;
      item.locMax += row.localization.max;
    }
    return item;
  }

  function setItemRows(item, rows) {
    item.rows = rows;
    return sumItemRows(item);
  }

  function checklistRow(key, label, reward, localization = reward) {
    const id = key.split("|")[0];
    return {
      rule: {
        id,
        sections: [label],
        reward: { variants: [{ unit: "flat", min: reward, max: reward }] },
        localization: { variants: [{ unit: "flat", min: localization, max: localization }] }
      },
      key,
      quantity: 1,
      reward: { min: reward, max: reward },
      localization: { min: localization, max: localization }
    };
  }

  function checklistModule(key, title, titleEn) {
    return { key, id: "", virtual: true, title, titleEn, subsections: [] };
  }

  function articleTotals(items) {
    let min = 0;
    let max = 0;
    let locMin = 0;
    let locMax = 0;
    let mixedMin = 0;
    let mixedMax = 0;
    let anyTranslation = false;
    for (const item of items) {
      const translation = scoringEnv().translation[item.module.key] === true;
      if (translation) anyTranslation = true;
      min += item.min;
      max += item.max;
      locMin += item.locMin;
      locMax += item.locMax;
      mixedMin += translation ? item.locMin : item.min;
      mixedMax += translation ? item.locMax : item.max;
    }
    return {
      totalMin: roundReward(min),
      totalMax: roundReward(max),
      localizationMin: roundReward(locMin),
      localizationMax: roundReward(locMax),
      mixedMin: roundReward(mixedMin),
      mixedMax: roundReward(mixedMax),
      anyTranslation
    };
  }

  function candidatesFor(menu) {
    const menus = (scoringEnv().rules && scoringEnv().rules.menus) || {};
    const list = menus[translateMenu(menu)] || [];
    return list.map(([category, subcategory]) => ({
      category: normalise(category),
      subcategory: normalise(subcategory)
    }));
  }

  function ruleMatchesMenu(rule, candidates) {
    if (!candidates.length) return false;
    const categories = (rule.categories || []).map(normalise);
    const subcategories = (rule.subcategories || []).map(normalise).filter(Boolean);
    return candidates.some((candidate) => {
      if (!categories.includes(candidate.category)) return false;
      if (!subcategories.length) return true;
      return subcategories.some(
        (subcategory) =>
          subcategory === candidate.subcategory ||
          subcategory.includes(candidate.subcategory) ||
          candidate.subcategory.includes(subcategory)
      );
    });
  }

  function findRulesForModule(module, candidates, allModules) {
    const titleMatches = [];
    const headingMatches = [];
    const moduleTitle = module.titleEn || module.title;
    const otherTitles = (allModules || []).filter((item) => item.key !== module.key);

    const rules = (scoringEnv().rules && scoringEnv().rules.content) || [];
    for (const rule of rules) {
      if (!ruleMatchesMenu(rule, candidates)) continue;
      if (textMatchesSection(moduleTitle, rule.sections)) {
        titleMatches.push(rule);
        continue;
      }
      if (!module.headings.length) continue;
      const headingMatchesRule =
        module.headings.some((heading) =>
          textMatchesSection(heading, rule.sections)
        ) || textMatchesSection(module.headings.join("\n"), rule.sections);
      if (!headingMatchesRule) continue;
      const belongsToOtherModule = (rule.sections || []).some((section) =>
        otherTitles.some((item) => textMatchesSection(item.titleEn || item.title, [section]))
      );
      if (!belongsToOtherModule) headingMatches.push(rule);
    }

    const result = [];
    const seen = new Set();
    for (const rule of [...titleMatches, ...headingMatches]) {
      if (seen.has(rule.id)) continue;
      seen.add(rule.id);
      result.push(rule);
    }
    if (
      !result.length &&
      !(module.subsections || []).length &&
      moduleLooksLikeRelationships(module, module.analysisMenu)
    ) {
      const relationshipRule = rules.find(
        (rule) =>
          ruleMatchesMenu(rule, candidates) &&
          ruleHasSection(rule, "Relationships")
      );
      if (relationshipRule) result.push(relationshipRule);
    }
    const definitionCandidates = (candidates || []).some(
      (candidate) => candidate.category === "teyvat dictionary"
    );
    if (
      definitionCandidates &&
      Array.isArray(module.subsections) &&
      usesLocationOverviewRate(module)
    ) {
      return [locationOverviewRule()];
    }
    const unique = [];
    const seenSections = new Set();
    const mentionsModule = /^mentions?$/i.test(String(moduleTitle || "").trim());
    for (const rule of result) {
      if (mentionsModule && ruleHasSection(rule, "Dialogue")) continue;
      const key = `${(rule.sections || []).map(normalise).join("|")}::${JSON.stringify(
        rule.reward || {}
      )}`;
      if (seenSections.has(key)) continue;
      seenSections.add(key);
      unique.push(rule);
    }
    return unique.map((rule) =>
      rule.id === "2.2/definitions/overview" ? overviewRuleForSize(module) : rule
    );
  }

  function parseComponentData(component) {
    if (!component || !component.data) return null;
    try {
      return JSON.parse(component.data);
    } catch (_) {
      return null;
    }
  }

  function emptyContent() {
    return {
      text: "",
      images: [],
      imageCount: 0,
      videoCount: 0,
      entries: [],
      headings: [],
      links: [],
      videos: [],
      items: [],
      blocks: [],
      sections: [],
      tables: 0,
      linkedTables: 0,
      linkedRows: 0,
      rows: 0,
      dataRows: 0,
      relationshipRows: 0,
      mentionRows: 0,
      additionalEntries: 0,
      mediaRich: 0,
      mediaLink: 0,
      rawLength: 0,
      recommendations: null
    };
  }

  function keyedDiff(oldItems, newItems, keyFn) {
    const oldMap = new Map(oldItems.map((item) => [keyFn(item), item]));
    const newMap = new Map(newItems.map((item) => [keyFn(item), item]));
    const added = [];
    const removed = [];
    for (const [key, item] of newMap) {
      if (!oldMap.has(key)) added.push(item);
    }
    for (const [key, item] of oldMap) {
      if (!newMap.has(key)) removed.push(item);
    }
    return { added, removed };
  }

  function hashText(value) {
    const text = String(value || "");
    let hash = 0;
    for (let index = 0; index < text.length; index += 1) {
      hash = (hash * 31 + text.charCodeAt(index)) | 0;
    }
    return hash;
  }

  function contentFingerprint(content) {
    if (!content) return "0";
    return [
      (content.text || "").length,
      hashText(content.text),
      content.rawLength || 0,
      content.tables || 0,
      content.rows || 0,
      content.dataRows || 0,
      (content.entries || []).length,
      hashText(JSON.stringify(content.entries || [])),
      (content.images || []).length,
      (content.items || []).length,
      hashText(JSON.stringify(content.items || [])),
      (content.headings || []).length,
      hashText(JSON.stringify(content.headings || [])),
      (content.blocks || []).length,
      hashText(JSON.stringify(content.blocks || [])),
      (content.videos || []).length
    ].join(":");
  }

  function cachedDiffUnits(oldContent, newContent, kind) {
    const key = `${kind}|${contentFingerprint(oldContent)}|${contentFingerprint(
      newContent
    )}`;
    if (diffCache.has(key)) return diffCache.get(key);
    const value = diffUnits(oldContent, newContent, kind);
    diffCache.set(key, value);
    if (diffCache.size > 600) diffCache.clear();
    return value;
  }

  function diffUnits(oldContent, newContent, kind) {
    if (!oldContent) oldContent = emptyContent();
    if (!newContent) newContent = emptyContent();
    const images =
      kind === "gallery"
        ? { added: [], removed: [] }
        : keyedDiff(oldContent.images || [], newContent.images || [], (value) => value);
    const optionCount = (content, key) =>
      content && content[key] != null ? Number(content[key]) : 0;
    const addedImages =
      kind === "gallery"
        ? Math.max(
            0,
            optionCount(newContent, "imageCount") - optionCount(oldContent, "imageCount")
          )
        : Math.max(
            images.added.length,
            Math.max(
              0,
              optionCount(newContent, "imageCount") - optionCount(oldContent, "imageCount")
            )
          );
    const entries = keyedDiff(
      oldContent.entries || [],
      newContent.entries || [],
      (entry) => `${entry.name}|${entry.epid}`
    );
    const items =
      kind === "gallery"
        ? keyedDiff(
            oldContent.items || [],
            newContent.items || [],
            (item) => `${item.key}|${item.desc || ""}`
          )
        : keyedDiff(
            oldContent.items || [],
            newContent.items || [],
            (item) => `${item.key}|${item.img || ""}|${item.value || ""}`
          );
    const headings = keyedDiff(oldContent.headings || [], newContent.headings || [], (value) => value);
    const blocks = keyedDiff(oldContent.blocks || [], newContent.blocks || [], (value) => value);
    const addedSentences = blocks.added;
    const removedSentences = blocks.removed;
    const addedTextChars = addedSentences.reduce((sum, block) => sum + String(block).length, 0);
    const removedTextChars = removedSentences.reduce((sum, block) => sum + String(block).length, 0);
    const addedRows = Math.max(0, newContent.rows - oldContent.rows);
    const addedTables = Math.max(0, newContent.tables - oldContent.tables);
    const addedLinkedTables = Math.max(
      0,
      (newContent.linkedTables != null ? Number(newContent.linkedTables) : 0) -
        (oldContent.linkedTables != null ? Number(oldContent.linkedTables) : 0)
    );
    const addedLinkedRows = Math.max(
      0,
      (newContent.linkedRows != null ? Number(newContent.linkedRows) : 0) -
        (oldContent.linkedRows != null ? Number(oldContent.linkedRows) : 0)
    );
    const addedDataRows = Math.max(
      0,
      (newContent.dataRows != null && oldContent.dataRows != null
        ? newContent.dataRows - oldContent.dataRows
        : addedRows - addedTables)
    );
    const addedVideos = Math.max(
      keyedDiff(oldContent.videos || [], newContent.videos || [], (value) => value).added.length,
      Math.max(
        0,
        optionCount(newContent, "videoCount") - optionCount(oldContent, "videoCount")
      )
    );

    const oldEmpty =
      !oldContent.text &&
      !(oldContent.images || []).length &&
      !(oldContent.entries || []).length &&
      !(oldContent.items || []).length &&
      !(oldContent.headings || []).length &&
      !(oldContent.videos || []).length;
    const newEmpty =
      !newContent.text &&
      !(newContent.images || []).length &&
      !(newContent.entries || []).length &&
      !(newContent.items || []).length &&
      !(newContent.headings || []).length &&
      !(newContent.videos || []).length;

    const numericRemoved = (oldContent.blocks || []).filter((block) =>
      /^\d+([.,]\d+)?$/.test(String(block).trim())
    ).length;
    const netEntries = Math.max(0, entries.added.length - numericRemoved);

    let volume = 0;
    if (kind === "gallery") {
      volume = Math.max(items.added.length, addedImages);
    } else if (kind === "base") {
      volume = items.added.length || items.removed.length || oldContent.text !== newContent.text ? 0.5 : 0;
    } else if (kind === "timeline") {
      volume = headings.added.length + addedTextChars / 200;
    } else if (kind === "custom") {
      volume =
        netEntries +
        images.added.length +
        addedVideos +
        addedTables +
        addedRows * 0.2 +
        addedTextChars / 200 +
        headings.added.length * 0.5;
    } else {
      volume =
        items.added.length + addedVideos + addedTextChars / 200 + headings.added.length;
    }

    const removedVolume =
      images.removed.length +
      Math.max(0, entries.removed.length - numericRemoved) +
      items.removed.length +
      Math.max(0, oldContent.rows - newContent.rows) * 0.2 +
      removedTextChars / 200;

    const changedText =
      normalise(oldContent.text) !== normalise(newContent.text) ||
      blocks.added.length > 0 ||
      blocks.removed.length > 0;
    const technicalOnly =
      !oldEmpty &&
      !newEmpty &&
      volume < 0.01 &&
      removedVolume < 0.01 &&
      (oldContent.rawLength !== newContent.rawLength || changedText === false);

    return {
      kind,
      oldContent,
      newContent,
      images,
      addedImages,
      entries,
      items,
      headings,
      blocks,
      addedSentences,
      removedSentences,
      addedTextChars,
      removedTextChars,
      addedRows,
      addedDataRows,
      addedTables,
      addedLinkedTables,
      addedLinkedRows,
      addedVideos,
      oldEmpty,
      newEmpty,
      changedText,
      technicalOnly,
      volume,
      removedVolume
    };
  }

  function hasAnyDelta(delta) {
    if (!delta) return false;
    return Boolean(
      delta.volume > 0 ||
        delta.removedVolume > 0 ||
        delta.changedText ||
        delta.addedTextChars > 0 ||
        (delta.images && (delta.images.added.length || delta.images.removed.length)) ||
        (delta.entries && (delta.entries.added.length || delta.entries.removed.length)) ||
        (delta.items && (delta.items.added.length || delta.items.removed.length)) ||
        (delta.headings && (delta.headings.added.length || delta.headings.removed.length)) ||
        delta.addedTables > 0 ||
        delta.addedRows > 0 ||
        (delta.oldContent &&
          delta.newContent &&
          (delta.oldContent.source || "dom") === (delta.newContent.source || "dom") &&
          (delta.oldContent.rawLength || 0) !== (delta.newContent.rawLength || 0))
    );
  }

  function sentenceList(text) {
    return String(text || "")
      .split(/(?<=[.!?])\s+/)
      .map((sentence) => sentence.trim())
      .filter(Boolean);
  }

  function sentenceTokenSet(text) {
    return new Set((String(text).toLowerCase().match(/[\p{L}\p{N}]+/gu) || []));
  }

  function sentenceSimilarity(a, b) {
    const left = sentenceTokenSet(a);
    const right = sentenceTokenSet(b);
    if (!left.size || !right.size) return 0;
    let common = 0;
    for (const token of left) if (right.has(token)) common += 1;
    return common / Math.max(left.size, right.size);
  }

  function countWords(text) {
    return (String(text || "").match(/[\p{L}\p{N}]+/gu) || []).length;
  }

  function addedLoreWords(delta) {
    if (!delta) return 0;
    const oldText = (delta.oldContent && delta.oldContent.text) || "";
    const newText = (delta.newContent && delta.newContent.text) || "";
    const oldSentences = sentenceList(oldText);
    const oldSet = new Set(oldSentences);
    const added = sentenceList(newText).filter((sentence) => !oldSet.has(sentence));
    let words = countWords(added.join(" "));
    let overlap = 0;
    for (const oldSentence of oldSentences) {
      let best = 0;
      for (const addedSentence of added) {
        const similarity = sentenceSimilarity(oldSentence, addedSentence);
        if (similarity > best) best = similarity;
      }
      if (best > 0.6 && best < 0.95) {
        overlap += countWords(oldSentence);
      }
    }
    return Math.max(0, words - overlap);
  }

  function npcAdditionalLocalizationRate(rule) {
    if (!rule) return 0;
    const cats = (rule.categories || []).map((value) => String(value).toLowerCase());
    const subs = (rule.subcategories || []).map((value) => String(value).toLowerCase());
    const sections = (rule.sections || []).map((value) => String(value).toLowerCase());
    if (!cats.includes("characters") || !subs.includes("npc")) return 0;
    if (!sections.some((value) => value.includes("additional information"))) return 0;
    return 20;
  }

  function clampLocalization(localization, reward) {
    if (!localization || !reward) return localization;
    return {
      min: Math.min(Number(localization.min) || 0, Number(reward.min) || 0),
      max: Math.min(Number(localization.max) || 0, Number(reward.max) || 0)
    };
  }

  function htmlElement(html) {
    const element = document.createElement("div");
    const doc = new DOMParser().parseFromString(String(html || ""), "text/html");
    element.append(...[...doc.body.childNodes].map((node) => document.importNode(node, true)));
    return element;
  }

  function apiModuleElement(apiModule) {
    const element = document.createElement("div");
    for (const component of (apiModule && apiModule.components) || []) {
      const payload = parseComponentData(component);
      if (!payload || typeof payload.data !== "string" || !payload.data) continue;
      const doc = new DOMParser().parseFromString(payload.data, "text/html");
      element.append(...[...doc.body.childNodes].map((node) => document.importNode(node, true)));
    }
    for (const entry of element.querySelectorAll("custom-entry")) {
      if (!entry.textContent.trim() && entry.getAttribute("name")) entry.textContent = entry.getAttribute("name");
    }
    return element;
  }

  function emptyScoringBase() {
    return { content: emptyContent(), subsections: {}, signature: "", element: null, mediaRich: 0, mediaLink: 0 };
  }

  function ruleHasSection(rule, needle) {
    return (rule.sections || []).some((section) => normalise(section).includes(normalise(needle)));
  }

  function ruleUsesSkillRounding(rule) {
    return ruleHasSection(rule, "Skills");
  }

  function roundSkillTotal(value) {
    return roundReward(value);
  }

  function isMediaRule(rule) {
    return (rule.sections || []).some((section) => /^media$/i.test(String(section).trim()));
  }

  const MEDIA_MODULE_NAME = /^(media|медиа|メディア|미디어|媒體|媒体|média|medien|medios|mídia)$/i;

  const TT_STORY_HEADING = /^(информация о[^:]*?задании|quest information)/i;

  const TT_STORY_TEXT = /информация о[^:.]{0,40}?задании|quest information/gi;

  function isTravelersTalesAnthology(module) {
    const title = String(module.titleEn || module.title || "").trim();
    if (/^anthology chapter$/i.test(title)) return true;
    if ((module.headings || []).filter((heading) => TT_STORY_HEADING.test(String(heading).trim())).length >= 2) {
      return true;
    }
    const text = String((module.content && module.content.text) || module.text || "");
    return (text.match(TT_STORY_TEXT) || []).length >= 2;
  }

  const TT_DIALOGUE_LABEL =
    /^(dialogues?|диалоги?|dialoghi|dialogo|diálogos?|dialoge?|dialog|hội thoại|thoại|対話|会話|대화|对话|對話|บทสนทนา)[:：]?$/i;

  function isLabelParagraph(node) {
    if (!node || node.nodeType !== 1) return false;
    if (/^H[1-6]$/.test(node.tagName)) return true;
    if (node.tagName !== "P") return false;
    const text = String(node.textContent || "").trim();
    const bold = node.querySelector("strong, b");
    return Boolean(text && bold && String(bold.textContent || "").trim() === text && text.length <= 60);
  }

  function anecdoteDialogueText(element) {
    if (!element) return "";
    const root = moduleContentRoot(element) || element;
    const parts = [];
    for (const label of root.querySelectorAll("p, h1, h2, h3, h4, h5, h6")) {
      if (label.closest("table") || !isLabelParagraph(label)) continue;
      if (!TT_DIALOGUE_LABEL.test(String(label.textContent || "").trim())) continue;
      for (let node = label.nextElementSibling; node && !isLabelParagraph(node); node = node.nextElementSibling) {
        parts.push(String(node.textContent || "").replace(/\s+/g, " ").trim());
      }
    }
    return parts.filter(Boolean).join("\n");
  }

  const CARD_SHOP_TITLE =
    /card shop|^shop\b|карточн[а-яё]* магазин|магазин|tienda|toko kartu|cửa hàng|negozio|boutique|loja|商店|ショップ|상점|ร้านค้า/i;

  function travelersTalesRows(module) {
    const sections = headingSections(module, { includeTableHeadings: true });
    if (!sections || !sections.length) return null;
    const questHeadings = sections.filter(
      (section) => section.level === 2 && TT_STORY_HEADING.test(String(section.title || "").trim())
    );
    const groupLevel = questHeadings.length ? 2 : Math.min(...sections.map((section) => section.level));
    const groups = sections.filter((section) => section.level === groupLevel);
    if (!groups.length) return null;
    const stories = { info: 0, location: 0, related: 0, chronicle: 0 };
    for (let index = 0; index < groups.length; index += 1) {
      const group = groups[index];
      const next = groups[index + 1];
      const children = sections.filter(
        (section) =>
          section.level > groupLevel && section.index > group.index && (!next || section.index < next.index)
      );
      const childTitled = (pattern) =>
        children.find((section) => pattern.test(String(section.title || "").trim())) || null;
      const info =
        group.tables.find((table) => /description|условия открытия|награда|reward/i.test(table.textContent || "")) ||
        group.tables[0];
      const location =
        childTitled(/starting location|начальная точка|^location$/i) ||
        group.tables.find(
          (table) =>
            table.querySelector("custom-map, custom-image, .custom-image-wrapper, img, iframe") &&
            !/description|requirements|reward|quest description/i.test(table.textContent || "")
        );
      const related = childTitled(/^(related characters?|связанные персонажи|связанный персонаж)/i);
      const chronicle = childTitled(/chronicle|diary|запись в путевом дневнике/i);
      const chronicleTable = (chronicle && chronicle.tables[0]) || group.tables[group.tables.length - 1] || null;
      if (info) stories.info += 1;
      if (location) stories.location += 1;
      if (related) stories.related += 1;
      if (chronicleTable) stories.chronicle += 1;
    }
    const rows = [
      stories.info &&
        sheetFlatRow(module, "2.2/quests/properties", "tt-info", "Quest Information", stories.info, "story"),
      stories.location &&
        sheetFlatRow(
          module,
          "2.2/quests/starting-location+additional-location",
          "tt-location",
          "Location",
          stories.location,
          "story"
        ),
      stories.related &&
        sheetFlatRow(
          module,
          "2.2/quests/related-npcs-affiliations-regions-items",
          "tt-related",
          "Related Characters",
          stories.related,
          "story"
        ),
      stories.chronicle && decidedRow(module, "travelersTales.chronicleLog", "tt-chronicle", "Chronicle Log", stories.chronicle, "story")
    ].filter(Boolean);
    return rows.length ? rows : null;
  }

  function isMediaModule(module) {
    if (!module) return false;
    return [module.title, module.titleEn, module.name, module.englishName].some(
      (name) => MEDIA_MODULE_NAME.test(String(name || "").trim())
    );
  }

  function mediaModuleRule() {
    return {
      id: "media-module",
      sections: ["Media"],
      reward: {
        raw: "50 per media info",
        variants: [{ unit: "mediaInfo", min: 50, max: 50, note: "" }],
        tiers: [],
        thresholds: []
      },
      localization: {
        raw: "40 per media info",
        variants: [{ unit: "mediaInfo", min: 40, max: 40, note: "" }],
        tiers: [],
        thresholds: []
      }
    };
  }

  function isChallengeRule(rule) {
    return ruleHasSection(rule, "Character Invitation Challenge");
  }

  function localizationAmountFor(rule, quantity, key, module) {
    const original = amountFor(rule, quantity, false, key);
    if (rule.localization) {
      const payload = rule.localization;
      const variants = payload.variants || [];
      const variant = variants[scoringEnv().variant[key] || 0] || variants[0] || null;
      if (variant && variant.unit === "flat" && !(payload.tiers || []).length) {
        return clampLocalization({ min: variant.min, max: variant.max }, original);
      }
      return clampLocalization(amountFor(rule, quantity, true, key), original);
    }
    const npcRate = npcAdditionalLocalizationRate(rule);
    if (npcRate) {
      return clampLocalization(
        { min: npcRate * quantity, max: npcRate * quantity },
        original
      );
    }
    return original;
  }

  const RECOMMENDATION_FIELDS = [
    ["Talent Overview", "talentOverview"],
    ["Teammate Recommendations", "teammates"],
    ["Weapon Recommendations", "weapons"],
    ["Artifact Recommendations", "sets"],
    ["Artifact Recommendations: 2+2 set", "combos"],
    ["Team Recommendations", "teams"]
  ];

  const RECOMMENDATION_FLAGS = new Set(["talentOverview", "teammates"]);

  function recommendationTotal(keys, field) {
    if (!keys) return 0;
    if (RECOMMENDATION_FLAGS.has(field)) return keys[field] ? 1 : 0;
    return (keys[field] || []).length;
  }

  function recommendationEditRows(candidates, oldKeys, newKeys, keyPrefix) {
    if (!newKeys) return [];
    const rules = ((scoringEnv().rules && scoringEnv().rules.content) || []).filter((rule) =>
      ruleMatchesMenu(rule, candidates)
    );
    const rows = [];
    for (const [section, field] of RECOMMENDATION_FIELDS) {
      const rule = rules.find((candidate) =>
        (candidate.sections || []).some((name) => normalise(name) === normalise(section))
      );
      if (!rule) continue;
      const before = recommendationTotal(oldKeys, field);
      const added =
        RECOMMENDATION_FLAGS.has(field)
          ? newKeys[field] && !(oldKeys && oldKeys[field]) ? 1 : 0
          : (newKeys[field] || []).filter(
              (key) => !((oldKeys && oldKeys[field]) || []).includes(key)
            ).length;
      if (!added) continue;
      const key = `${keyPrefix}|${rule.id}`;
      let reward;
      let localization;
      if ((rule.reward.tiers || []).length) {
        const tier = (count, loc) => (count > 0 ? amountFor(rule, count, loc, key).min : 0);
        const step = (loc) => Math.max(0, tier(before + added, loc) - tier(before, loc));
        reward = { min: step(false), max: step(false) };
        localization = { min: step(true), max: step(true) };
      } else {
        reward = amountFor(rule, added, false, key);
        localization = localizationAmountFor(rule, added, key, null);
      }
      rows.push({ rule, key, quantity: added, reward, localization });
    }
    return rows;
  }

  function recommendationRows(module, candidates) {
    const keys = module.recommendations || (module.content && module.content.recommendations);
    const rows = recommendationEditRows(candidates, null, keys, module.key);
    return rows.length ? rows : false;
  }

  function mediaTotals(rich, link) {
    const entry = rateFor("media.entry");
    const linkOnly = rateFor("media.link");
    const reward = rich * entry.reward + link * linkOnly.reward;
    const localization = rich * entry.localization + link * linkOnly.localization;
    return {
      quantity: rich + link,
      reward: { min: reward, max: reward },
      localization: { min: localization, max: localization }
    };
  }

  function mediaAmounts(module) {
    let rich = Number(module.mediaRich) || 0;
    let link = Number(module.mediaLink) || 0;
    if (!rich && !link && moduleRoot(module)) {
      const detected = mediaEntriesInElement(moduleRoot(module));
      rich = detected.rich;
      link = detected.link;
    }
    if (!rich && !link) return null;
    return mediaTotals(rich, link);
  }

  function mediaModuleAmounts(module) {
    const media = mediaAmounts(module);
    if (media) return media;
    const tables = Number(module.tables) || 0;
    if (!tables) return null;
    return {
      quantity: tables,
      reward: { min: tables * 50, max: tables * 50 },
      localization: { min: tables * 40, max: tables * 40 }
    };
  }

  function unitBaseQuantity(unit, module) {
    switch (unit) {
      case "section":
        return module.sections || 1;
      case "module":
        return module.additionalEntries != null ? module.additionalEntries : 1;
      case "image":
        return module.images;
      case "video":
        return module.videos;
      case "table":
        return module.tables || 1;
      case "tableRow":
        return Math.max(
          Number(module.linkedRows != null ? module.linkedRows : module.linkedTables) || 0,
          1
        );
      case "row":
        return module.dataRows != null ? module.dataRows : module.rows;
      case "gif":
        return module.gifs;
      case "skill":
        return module.skills || 1;
      case "mediaInfo":
        return module.sections || 1;
      case "link":
        return module.links || 1;
      case "mention":
        return module.mentionRows != null
          ? module.mentionRows
          : module.content && module.content.mentionRows != null
            ? module.content.mentionRows
            : Math.max(0, module.listItems || module.rows || 0);
      case "relationship":
      case "quest":
      case "achievement":
      case "character":
      case "item":
        return Math.max(1, module.listItems || module.rows || module.links || 1);
      case "flat":
        return 1;
      default:
        return 1;
    }
  }

  function variantFor(rule, key) {
    const index = scoringEnv().variant[key] || 0;
    const variants = (rule.reward && rule.reward.variants) || [];
    return { variant: variants[index] || variants[0] || null, index };
  }

  function tierIndexFor(rule, quantity) {
    const tiers = (rule.reward && rule.reward.tiers) || [];
    const thresholds = (rule.reward && rule.reward.thresholds) || [];
    if (!tiers.length) return -1;
    if (!thresholds.length) return Math.min(scoringEnv().tier[rule.id] || 0, tiers.length - 1);
    for (let index = 0; index < thresholds.length; index += 1) {
      const threshold = thresholds[index];
      if (threshold.max == null || quantity <= threshold.max) return Math.min(index, tiers.length - 1);
    }
    return tiers.length - 1;
  }

  function amountFor(rule, quantity, localization, key) {
    const payload = localization ? rule.localization : rule.reward;
    if (!payload) return { min: 0, max: 0, tier: -1, variant: null };
    const tiers = payload.tiers || [];
    if (tiers.length) {
      const index = tierIndexFor(rule, quantity);
      const amount = tiers[index] || 0;
      return { min: amount, max: amount, tier: index, variant: null };
    }
    const variants = payload.variants || [];
    const index = scoringEnv().variant[key] || 0;
    const variant = variants[index] || variants[0] || null;
    if (!variant) return { min: 0, max: 0, tier: -1, variant: null };
    let min = variant.min * quantity;
    let max = variant.max * quantity;
    if (ruleUsesSkillRounding(rule)) {
      min = roundSkillTotal(min);
      max = roundSkillTotal(max);
    }
    return {
      min,
      max,
      tier: -1,
      variant
    };
  }

  const SHOP_RECIPE_TITLE =
    /recipe|recipes|рецепт|receta|receita|recette|rezept|ricetta|ricette|resep|レシピ|레시피|สูตรอาหาร|công thức|食谱|食譜|配方|tarif|recept/i;

  function shopTableStats(module) {
    const root = moduleRoot(module);
    if (!root || typeof root.querySelectorAll !== "function") return [];
    const stats = [];
    const headings = [...root.querySelectorAll("h1, h2, h3, h4")];
    for (const table of root.querySelectorAll("table")) {
      const itemRows = [...table.querySelectorAll("tr")].filter((row) =>
        row.querySelector("custom-entry, .custom-entry-wrapper, img, a[href]")
      ).length;
      if (!itemRows) continue;
      let heading = "";
      for (const node of headings) {
        if (node.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING) {
          heading = (node.innerText || node.textContent || "").trim();
        }
      }
      const firstRow = table.querySelector("tr");
      const headerText = firstRow
        ? [...firstRow.querySelectorAll("td, th")]
            .map((cell) => (cell.textContent || "").trim())
            .join(" ")
        : "";
      stats.push({
        itemRows,
        recipe: SHOP_RECIPE_TITLE.test(`${heading} ${headerText}`)
      });
    }
    return stats;
  }

  function shopItemRowCount(module) {
    const stats = shopTableStats(module);
    if (stats.length) return stats.reduce((sum, item) => sum + item.itemRows, 0);
    return Number(module && module.dataRows) || Number(module && module.rows) || 0;
  }

  function shopParts(module) {
    const stats = shopTableStats(module);
    const total = stats.reduce((sum, item) => sum + item.itemRows, 0);
    if (total < 30 || stats.length < 2) {
      return [{ key: "all", label: "Shop", quantity: shopItemRowCount(module) }];
    }
    const recipes = stats
      .filter((item) => item.recipe)
      .reduce((sum, item) => sum + item.itemRows, 0);
    const food = total - recipes;
    if (recipes > 0 && food > 0) {
      return [
        { key: "recipes", label: "Shop (Recipes)", quantity: recipes },
        { key: "food", label: "Shop (Food & Ingredients)", quantity: food }
      ];
    }
    return [{ key: "all", label: "Shop", quantity: total }];
  }

  function suggestQuantity(rule, module, cap) {
    const { variant } = variantFor(rule, `${module.key}|${rule.id}`);
    if (!variant && !(rule.reward.tiers || []).length) return 1;

    let quantity = unitBaseQuantity(variant ? variant.unit : "flat", module);

    if ((rule.reward.tiers || []).length && (rule.reward.thresholds || []).length) {
      if (/shop/i.test(String(module.titleEn || module.title || ""))) {
        return Math.max(1, shopItemRowCount(module) || 1);
      }
      return Math.max(1, quantity);
    }

    return Math.max(0, quantity);
  }

  function isEnglishWikiPage() {
    return /^en(?:-|$)/i.test(scoringEnv().lang);
  }

  function textScriptRatio(text) {
    const value = String(text || "");
    const latin = (value.match(/[A-Za-z]/g) || []).length;
    const cyrillic = (value.match(/[А-Яа-яЁё]/g) || []).length;
    return { latin, cyrillic };
  }

  function specialLoreRate(module) {
    const text =
      (module && module.content && module.content.text) ||
      (module && module.text) ||
      "";
    const { latin, cyrillic } = textScriptRatio(text);
    if (latin > 0 && latin >= Math.max(20, cyrillic * 3)) {
      return SPECIAL_LORE_RATE_EN;
    }
    if (cyrillic > 0 && cyrillic >= Math.max(20, latin * 3)) {
      return SPECIAL_LORE_RATE_RU;
    }
    return isEnglishWikiPage()
      ? SPECIAL_LORE_RATE_EN
      : SPECIAL_LORE_RATE_RU;
  }

  function countWordsInText(text) {
    return (String(text || "").match(/[\p{L}\p{N}]+/gu) || []).length;
  }

  function loreWordsInElement(root) {
    if (!root) return 0;
    const copy = root.cloneNode(true);
    for (const entry of [...copy.querySelectorAll(ENTRY_SELECTOR)]) {
      if (copy.contains(entry)) entry.replaceWith(document.createTextNode(" entry "));
    }
    for (const block of copy.querySelectorAll("p, div, li, td, th, tr, h1, h2, h3, h4, h5, h6, br, blockquote")) {
      block.after(document.createTextNode(" "));
      block.before(document.createTextNode(" "));
    }
    return countWordsInText(copy.textContent || "");
  }

  function countLoreWords(module) {
    const root = module.customHtml != null ? htmlElement(module.customHtml) : moduleRoot(module);
    if (root && (root.textContent || root.querySelector(ENTRY_SELECTOR))) return loreWordsInElement(root);
    const text = (module.content && module.content.text) || module.text || "";
    return countWordsInText(text);
  }

  function isAscendModule(module) {
    return /^(ascend|возвысить|возвышение)$/i.test(String(module.titleEn || module.title || "").trim());
  }

  function ascendReuseEnabled(module) {
    return scoringEnv().ascendReuse[module.key] === true;
  }

  function isCharacterLoreModule(module) {
    return /^(lore|лор|relationships)$/i.test(String(module.titleEn || module.title || "").trim());
  }

  function isRecommendationsModule(module) {
    return /рекомендац|recommend/i.test(String(module.titleEn || module.title || ""));
  }

  function isRecommendedCharactersModule(module) {
    const title = String(module.titleEn || module.title || "");
    return (
      isRecommendationsModule(module) ||
      /recomendad|recommand|consigliat|empfohlen|empfehl|önerilen|oneri|おすすめ|お勧め|추천|推荐|推薦|แนะนำ|đề xuất|de xuat|gợi ý|goi y/i.test(
        title
      )
    );
  }

  function moduleHasDynamicSkin(module) {
    const text = String((module && module.content && module.content.text) || "");
    return /dynamic\s+skin|skin animat|aspecto[s]? din[aá]mic|cubierta[s]? hologr[aá]fic|ปกไดนามิก|mặt bài kỳ ảo|динамическ[\u0430-\u044f\u0451]*\s+облик|голографическ[\u0430-\u044f\u0451]*\s+дизайн/i.test(text);
  }

  function isActionCardSourceTitle(value) {
    return /^(source|origine|sumber|cách nhận|cach nhan|происхождение|источник|來源|来源|出典|출처|ที่มา|kaynak)$/i.test(
      String(value || "").trim()
    );
  }

  function cardBoxDetailsRows(module) {
    if (!module || (String(module.id) !== "10153" && !/^(properties|details|подробности|更多訊息)$/i.test(
      String(module.titleEn || module.title || "").trim()
    ))) {
      return [];
    }
    const text = `${(module.headings || []).join(" ")} ${
      (module.content && module.content.text) || ""
    }`;
    const rows = [];
    if (
      /card shop|shop|магазин|tienda|toko kartu|cửa hàng|negozio|商店|ショップ|상점|ร้านค้า|牌盒描述/i.test(
        text
      )
    ) {
      rows.push(sheetFlatRow(module, "2.2/card-box/shop", "cb-shop", "Shop", 1));
    }
    if (
      /soundtracks?|саундтрек|音轨|原声|banda sonora|bande originale|colonna sonora|trilha sonora|サウンドトラック|사운드트랙|ซาวด์แทร็ก|nhạc nền|müzik|filmmusik/i.test(
        text
      )
    ) {
      rows.push(decidedRow(module, "cardBox.soundtrack", "cb-soundtrack", "Soundtrack", 1));
    }
    return rows.filter(Boolean);
  }

  function actionCardShopRow(module) {
    if (!module || String(module.id) !== "56") return null;
    const text = `${(module.headings || []).join(" ")} ${
      (module.content && module.content.text) || ""
    }`;
    if (
      !/card shop|shop|магазин|tienda|toko kartu|cửa hàng|negozio|商店|ショップ|상점|ร้านค้า/i.test(
        text
      )
    ) {
      return null;
    }
    return sheetFlatRow(module, "2.2/card-box/shop", "ac-shop", "Shop", 1);
  }

  function actionCardRelatedCount(module) {
    if (!module || String(module.id) !== "56") return 0;
    const relatedPattern =
      /related cards?|cartas relacionadas|kartu terkait|các thẻ liên quan|связанные карты|関連カード|関連|弓キャラ|他の弓|관련 카드|การ์ดที่เกี่ยวข้อง/i;
    const root = moduleRoot(module);
    if (root) {
      let seen = false;
      let count = 0;
      for (const node of root.querySelectorAll("h1, h2, h3, h4, table")) {
        if (/^H[1-4]$/.test(node.tagName)) {
          if (relatedPattern.test(node.textContent || "")) seen = true;
          continue;
        }
        if (seen) count += 1;
      }
      if (count) return count;
    }
    const text = String((module.content && module.content.text) || "");
    if (relatedPattern.test(text)) return Math.max(1, Number(module.tables) || 1);
    return 0;
  }

  function moduleHasContent(module) {
    if (!module) return false;
    return Boolean(
      module.abstract ||
        (module.textLength || 0) > 0 ||
        (module.images || 0) > 0 ||
        (module.videos || 0) > 0 ||
        (module.tables || 0) > 0 ||
        (module.rows || 0) > 0 ||
        (module.additionalEntries || 0) > 0 ||
        (module.mentionRows || 0) > 0 ||
        (module.mediaRich || 0) > 0 ||
        (module.mediaLink || 0) > 0 ||
        (module.skills || 0) > 0
    );
  }

  function checklistOnlyTotal(checklist) {
    const rows = checklist.rows;
    if (checklist.kind === "game_mechanics") return checklistTotal(rows, "reward");
    if (rows.some((row) => Number(row.dialogue) > 0)) return checklistTotal(rows, "dialogue");
    return checklistTotal(rows, "localization") || checklistTotal(rows, "reward");
  }

  function isQuestMenu(menu) {
    return [
      "Archon Quests",
      "Story Quests",
      "World Quests",
      "Commission Quests",
      "Event Quests",
      "Tribal Chronicles",
      "Travelers' Tales",
      "Selenic Chronicles",
      "Secret Tsarist Assignment",
      "Quests"
    ].includes(menu);
  }

  function isDressingMenu(menu) {
    const value = String(menu || "").trim();
    return (
      isCostumeMenu(value) ||
      /^(wind gliders?|namecards?|thespian tricks?|radiant phantasms?|avatar frames?|echo(?:es)?|(?:music )?score themes?|music scores?|wardrobe|prime ice construct appearances?|construct appearances?)$/i.test(
        value
      )
    );
  }

  function isRelatedItemsTitle(title) {
    return /related items|связанные предметы|objets liés|objets lies|objetos relacionados|itens relacionados|oggetti correlati|verwandte gegenstände|verwandte gegenstande|関連アイテム|관련 아이템|相关物品|相關物品|ไอเท็มที่เกี่ยวข้อง|vật phẩm liên quan|vat pham lien quan|ilgili öğeler|ilgili ogeler/i.test(
      String(title || "")
    );
  }

  function isCostumeMenu(menu) {
    return /^(costumes?|character outfits?|outfits?)$/i.test(
      String(menu || "").trim()
    );
  }

  function isCostumeEventTitle(title) {
    return /event|событ|evento|événement|evenement|ereignis|popularity gift|completo regalo|regalo|イベント|이벤트|活动|活動|เหตุการณ์|sự kiện|etkinlik/i.test(
      String(title || "")
    );
  }

  function isCostumeShopTitle(title) {
    return /shop|магазин|boutique|tienda|loja|negozio|laden|store|ショップ|상점|商店|ร้านค้า|cửa hàng|mağaza/i.test(
      String(title || "")
    );
  }

  function isDressingShopTitle(title) {
    return /shop|purchase|buy|store|магазин|покупка|boutique|achat|tienda|compra|loja|negozio|acquisto|laden|kauf|ショップ|購入|구매|商店|购买|購買|ร้านค้า|ซื้อ|cửa hàng|mua|mağaza|satın/i.test(
      String(title || "")
    );
  }

  function isDialogueModule(module) {
    const title = String(module.titleEn || module.title || "").trim();
    return /^(dialogue|диалоги|диалог)$/i.test(title) || /диалог/i.test(String(module.title || ""));
  }

  function isPropertiesModule(module) {
    const menu = translateMenu(
      (scoringEnv().english && scoringEnv().english.menu) || ""
    );
    const id = String(module.id || "");
    if (id) {
      if (menu === "NPC Archive" && id === "36") return true;
      if (menu === "Teyvat's Resources" && id === "41") return true;
      if (
        (menu === "Enemies and Monsters" || menu === "Wildlife") &&
        id === "37"
      ) {
        return true;
      }
      if (menu === "Offering System" && id === "10074") return true;
      if (isQuestMenu(menu) && id === "131") return true;
    }
    return /^(properties|properites|propereties|details?|подробности|детали|свойства|détails|detalles|dettagli|detalhes|propriétés|proprietà|propriedades|propiedades|eigenschaften|properti|đặc tính|詳細|상세|รายละเอียด|chi tiết|ayrıntılar)$/i.test(
      String(module.titleEn || module.title || "").trim()
    );
  }

  function isDescriptionModule(module) {
    return /^(description|описание|история)$/i.test(
      String(module.titleEn || module.title || "").trim()
    );
  }

  function isTimelineModule(module) {
    return /^(timeline|временная шкала)$/i.test(
      String(module.titleEn || module.title || "").trim()
    );
  }

  function isOverviewRule(rule) {
    return (rule.sections || []).some((section) => /^overview$/i.test(String(section).trim()));
  }

  function isAttributesModule(module) {
    return /^(attributes|характеристики|атрибуты)$/i.test(
      String(module.titleEn || module.title || "").trim()
    );
  }

  const DECIDED_RATES = Object.freeze({
    "base.edit": { reward: 10, localization: 10 },
    "base.abstract": { reward: 10, localization: 10 },
    "base.attributes": { reward: 10, localization: 10 },
    "base.errorMode": { reward: 10, localization: 10 },
    "gallery.image": { reward: 10, localization: 10 },
    "media.entry": { reward: 50, localization: 40 },
    "media.link": { reward: 20, localization: 10 },

    "characterArchive.voiceOver": { reward: 100, localization: 100 },
    "quests.timeline": { reward: 100, localization: 100 },
    "quests.additionalInformation": { reward: 20, localization: 20 },
    "quests.relatedQuests": { reward: 20, localization: 10 },
    "travelersTales.chronicleLog": { reward: 20, localization: 20 },

    "geography.row": { reward: 20, localization: 10 },
    "geography.relatedItems": { reward: 20, localization: 10 },
    "affiliations.mention": { reward: 40, localization: 30 },

    "cardBox.soundtrack": { reward: 20, localization: 10 },
    "characterCards.cardShop": { reward: 20, localization: 10 },
    "weapons.source": { reward: 20, localization: 10 },
    "weapons.forging": { reward: 50, localization: 40 },
    "weapons.relatedWeapons": { reward: 20, localization: 10 },

    "offering.additionalCapabilities": { reward: 50, localization: 50 },
    "offering.electrograna": { reward: 20, localization: 10 },
    "offering.miscellaneous": { reward: 20, localization: 10 },

    "wildlife.interactiveMap": { reward: 10, localization: 10 },
    "enemies.tutorialRow": { reward: 20, localization: 10 },
    "enemies.location": { reward: 20, localization: 10 },
    "enemies.achievements": { reward: 20, localization: 10 },
    "enemies.music": { reward: 20, localization: 10 },
    "enemies.additionalInformation": { reward: 20, localization: 20 },
    "enemies.media": { reward: 50, localization: 40 },

    "dressing.relatedItems": { reward: 20, localization: 10 },
    "dressing.event": { reward: 20, localization: 10 },
    "dressing.description": { reward: 60, localization: 60 },

    "resources.propertiesTable": { reward: 20, localization: 10 },
    "resources.crafting": { reward: 50, localization: 40 },
    "resources.craftingMany": { reward: 20, localization: 10 },
    "resources.eventTable": { reward: 50, localization: 40 },
    "resources.exchange": { reward: 20, localization: 10 },
    "resources.location": { reward: 20, localization: 10 },
    "resources.locationNoPicture": { reward: 10, localization: 10 },
    "resources.purchasesOne": { reward: 20, localization: 10 },
    "resources.purchasesRow": { reward: 10, localization: 5 },
    "resources.transmutationOne": { reward: 20, localization: 10 },
    "resources.transmutationRow": { reward: 10, localization: 5 },
    "resources.waysToObtainRow": { reward: 20, localization: 10 },
    "resources.waysToObtainCell": { reward: 10, localization: 10 },
    "resources.otherWaysCell": { reward: 10, localization: 10 },
    "resources.explorationPotential": { reward: 50, localization: 40 },
    "resources.explorationAbility": { reward: 20, localization: 10 },
    "resources.primeIce": { reward: 20, localization: 10 },
    "resources.tutorialRow": { reward: 10, localization: 10 },
    "resources.currency": { reward: 10, localization: 10 }
  });

  function rateFor(key) {
    if (String(key).startsWith("2.2/")) return sheetRate(key);
    const rate = DECIDED_RATES[key];
    if (!rate) throw new Error(`HWGC: no decided rate ${key}`);
    return rate;
  }

  function decidedRow(module, rateKey, id, label, quantity, unit = "flat") {
    const rate = rateFor(rateKey);
    if (!rate) {
      console.debug("HWGC: no rate", rateKey);
      return null;
    }
    return flatRow(module, id, label, quantity, rate.reward, rate.localization, unit);
  }

  function flatRow(module, id, label, quantity, origRate, locRate, unit = "flat") {
    if (!quantity) return null;
    const safeLocRate = Math.min(Number(locRate) || 0, Number(origRate) || 0);
    const rule = {
      id,
      sections: [label],
      reward: { variants: [{ unit, min: origRate, max: origRate }] },
      localization: { variants: [{ unit, min: safeLocRate, max: safeLocRate }] }
    };
    return {
      rule,
      key: `${module.key}|${id}`,
      quantity,
      reward: { min: quantity * origRate, max: quantity * origRate },
      localization: { min: quantity * safeLocRate, max: quantity * safeLocRate }
    };
  }

  function sheetRate(sheetId) {
    const rule = ((scoringEnv().rules && scoringEnv().rules.rules) || []).find((item) => item.id === sheetId);
    const first = (payload) => {
      const variant = payload && (payload.variants || [])[0];
      return variant && Number.isFinite(Number(variant.min)) ? Number(variant.min) : null;
    };
    const reward = rule ? first(rule.reward) : null;
    if (reward == null) return null;
    const localization = first(rule.localization);
    return { reward, localization: localization == null ? reward : localization };
  }

  function sheetTier(sheetId, index) {
    const rule = ((scoringEnv().rules && scoringEnv().rules.rules) || []).find((item) => item.id === sheetId);
    const tier = (payload) => {
      const value = payload && (payload.tiers || [])[index];
      return Number.isFinite(Number(value)) ? Number(value) : null;
    };
    const reward = rule ? tier(rule.reward) : null;
    if (reward == null) return null;
    const localization = tier(rule.localization);
    return { reward, localization: localization == null ? reward : localization };
  }

  function sheetFlatRow(module, sheetId, id, label, quantity, unit = "flat") {
    const rate = sheetRate(sheetId);
    if (!rate) {
      console.debug("HWGC: no sheet row", sheetId);
      return null;
    }
    return flatRow(module, id, label, quantity, rate.reward, rate.localization, unit);
  }

  const GEOGRAPHY_MENUS = new Set(["Nations", "Affiliations", "Definitions"]);

  function isGeographyProperties(menu, module) {
    return GEOGRAPHY_MENUS.has(menu) && isPropertiesModule(module);
  }

  function contentRowCount(table) {
    const rows = [...table.querySelectorAll("tr")].filter((row) =>
      Boolean((row.textContent || "").trim() || row.querySelector(`${ENTRY_SELECTOR}, img`))
    );
    if (rows.length > 1 && rowLooksLikeHeader(rows[0])) return rows.length - 1;
    return rows.length;
  }

  function markupSections(root) {
    const split = splitAtHeadings(root);
    const sections = [
      { title: "", occurrence: 0, tables: [], text: "" },
      ...split.map((section) => ({ title: section.title, occurrence: section.occurrence, tables: [], text: "" }))
    ];
    const headings = new Set(split.map((section) => section.heading));
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (node.nodeType === Node.TEXT_NODE) {
        const parent = node.parentElement;
        if (parent.closest("table")) continue;
        const heading = parent.closest("h1, h2, h3, h4");
        if (heading && headings.has(heading)) continue;
        sections[sectionIndexOf(split, node) + 1].text += node.textContent;
      } else if (node.tagName === "TABLE" && !resourceTableIsHeadingOnly(node) && !node.parentElement.closest("table")) {
        sections[sectionIndexOf(split, node) + 1].tables.push(node);
      }
    }
    return sections;
  }

  function geographyPropertiesRows(module, html) {
    const root = moduleRoot(module);
    const markup = html != null ? html : module.customHtml != null ? module.customHtml : root ? root.innerHTML : "";
    const rows = [];
    let index = 0;
    for (const section of markupSections(htmlElement(markup))) {
      index += 1;
      const label = section.title || module.titleEn || module.title || "";
      const english = englishSectionName(section.title);
      const id = (kind) => `geography-${kind}-${index}`;
      const sectionKey = section.title ? sectionKeyFor(module.key, section.title, section.occurrence) : "";
      const push = (row) => {
        if (row) rows.push({ ...row, sectionKey });
      };
      if (section.tables.length) {
        if (MEDIA_MODULE_NAME.test(section.title) || MEDIA_MODULE_NAME.test(english)) {
          const holder = document.createElement("div");
          holder.append(...section.tables.map((table) => table.cloneNode(true)));
          const { rich, link } = mediaEntriesInElement(holder);
          if (rich + link) {
            const totals = mediaTotals(rich, link);
            push({
              rule: { ...mediaModuleRule(), id: id("media") },
              key: `${module.key}|${id("media")}`,
              quantity: totals.quantity,
              reward: totals.reward,
              localization: totals.localization
            });
          }
          continue;
        }
        if (/^related items$/i.test(english)) {
          push(decidedRow(module, "geography.relatedItems", id("related-items"), "Related Items", 1));
          continue;
        }
        let relationships = 0;
        let other = 0;
        for (const table of section.tables) {
          if (tableLooksLikeRelationships(table, 1)) relationships += contentRowCount(table);
          else other += [...table.querySelectorAll("tr")].filter((row) => row.closest("table") === table && rowHasLink(row)).length;
        }
        push(decidedRow(module, "2.2/nations+affiliation/relationships", id("relationships"), "Relationships", relationships, "row"));
        push(decidedRow(module, "geography.row", id("rows"), label, other, "row"));
      } else if (countWordsInText(section.text)) {
        push(decidedRow(module, "base.edit", id("text"), label, 1));
      }
    }
    return rows.filter(Boolean);
  }

  function geographySummary(module, element) {
    if (!element) return null;
    return geographyPropertiesRows(module, element.innerHTML || "").map((row) => ({
      source: row,
      group: `${row.rule.id.replace(/-\d+$/, "")}|${row.rule.sections[0]}${
        editorRuleUnit(row.rule) === "flat" ? `|${row.sectionKey}` : ""
      }`,
      sectionKey: row.sectionKey,
      rule: row.rule,
      quantity: row.quantity,
      reward: row.reward,
      localization: row.localization
    }));
  }

  function characterLoreRows(module, html) {
    const root = moduleRoot(module);
    const markup = html != null ? html : module.customHtml != null ? module.customHtml : root ? root.innerHTML : "";
    const lore = characterLoreCounts(markup, module.title);
    const rows = [];
    const relationship = sheetFlatRow(module, "2.2/character-archive/relationship", "char-relationship", "Relationship", lore.relationships);
    if (relationship) rows.push(relationship);
    const questDescription = sheetFlatRow(
      module,
      "2.2/character-archive/quest-description",
      "char-quest-description",
      "Quest Description",
      lore.questDescriptions
    );
    if (questDescription) rows.push(questDescription);
    return rows;
  }

  function isBookContentsModule(module) {
    const menu = translateMenu(
      (scoringEnv().english && scoringEnv().english.menu) || ""
    );
    if (menu === "Books" && String(module.id || "") === "42") return true;
    return /^(contents?|содержание|оглавление)$/i.test(
      String(module.titleEn || module.title || "").trim()
    );
  }

  function bookContentsRows(module, allModules) {
    if (!isBookContentsModule(module)) return null;
    const hasBody = (allModules || []).some(
      (other) =>
        other !== module &&
        /^(body|text|текст)$/i.test(
          String(other.titleEn || other.title || "").trim()
        ) &&
        moduleHasContent(other)
    );
    if (hasBody) return null;
    return [sheetFlatRow(module, "2.2/books/text", "book-contents", "Text", 1)];
  }

  function weaponsRows(module, candidates, allModules) {
    if (!isPropertiesModule(module)) return null;
    const rows = [];
    const sections = headingSections(module) || [];
    const SOURCE = /^(source|источник|получение|origine|fonte|fuente|obtención|quelle|sumber|nguồn)$/i;
    const FORGING = /^(forging|ковка|forge|forgiatura|fabricação|forja|schmieden|penempaan|rèn)$/i;
    const RELATED =
      /^(related weapons|связанное оружие|armes associées|armes liées|armi correlate|armas relacionadas|verwandte waffen|senjata terkait|vũ khí liên quan)$/i;
    const RECOMMENDED =
      /^(recommended characters|рекомендуемые персонажи|рекомендации по персонажам|personnages conseillés|personnages recommandés|personaggi consigliati|personajes recomendados|personagens recomendados|empfohlene charaktere|nhân vật đề xuất)$/i;
    const handled = {
      test: (title) => SOURCE.test(title) || FORGING.test(title) || RELATED.test(title) || RECOMMENDED.test(title)
    };
    for (const section of sections) {
      const title = String(section.title || "").trim();
      if (SOURCE.test(title)) {
        const row = decidedRow(module, "weapons.source", `weapon-source-${section.index}`, "Source", 1);
        if (row) rows.push(row);
      } else if (FORGING.test(title)) {
        const row = decidedRow(module, "weapons.forging", `weapon-forging-${section.index}`, "Forging", 1);
        if (row) rows.push(row);
      } else if (RECOMMENDED.test(title)) {
        const cards = section.tables.reduce((sum, table) => sum + table.querySelectorAll("custom-entry").length, 0);
        const quantity = cards || Number(section.dataRows) || 0;
        const row =
          quantity &&
          sheetFlatRow(
            module,
            "2.2/weapons/recommended-characters",
            `weapon-recommended-${section.index}`,
            "Recommended Characters",
            quantity,
            "character"
          );
        if (row) rows.push(row);
      } else if (RELATED.test(title)) {
        const row = decidedRow(module, "weapons.relatedWeapons", `weapon-related-${section.index}`, "Related Weapons", 1);
        if (row) rows.push(row);
      }
    }
    for (const subsection of module.subsections || []) {
      const title = String(subsection.titleEn || subsection.title || "").trim();
      if (handled.test(title)) continue;
      rows.push(...genericSubsectionRows(subsection, candidates, allModules));
    }
    return rows.length ? rows : null;
  }

  function affiliationMentionsRows(module) {
    const count = Math.max(
      Number(module.mentionRows) || 0,
      Number(module.content && module.content.mentionRows) || 0
    );
    return count
      ? [
          decidedRow(module, "affiliations.mention", "affiliation-mentions", "Mentions", count, "mention")
        ]
      : null;
  }

  const DOMAIN = globalThis.HWGC_DOMAIN;

  const SECTION_TABLES = {
    Domain: DOMAIN,
    Firearm: globalThis.HWGC_FIREARM
  };

  function sectionTableFor(menu) {
    return SECTION_TABLES[translateMenu(menu)] || SECTION_TABLES[menu] || null;
  }

  function tableModuleSection(table, module, ...titles) {
    if (module && (module.abstract || String(module.id) === "0")) {
      return table.sectionFor("Icons & Description");
    }
    return table.sectionForModule(module && module.id, ...titles);
  }

  function tableBareRewards(table, hasSections, ...titles) {
    return !hasSections && table.isContainer(...titles) ? table.sectionFor("Rewards") : null;
  }

  function tableItems(table, module, { all = false } = {}) {
    const own = tableModuleSection(table, module, module.titleEn, module.title);
    if (own) return [{ item: module, section: own }];
    const subsections = module.subsections || [];
    const bare = tableBareRewards(table, subsections.length > 0, module.titleEn, module.title);
    if (bare && (Number(module.tables) || 0) > 0) return [{ item: module, section: bare }];
    return subsections
      .map((item) => ({ item, section: table.sectionFor(item.titleEn, item.title) }))
      .filter((entry) => all || entry.section);
  }

  function tablePageUnits(item, section) {
    switch (section.unit) {
      case "row":
        return Math.max(1, Number(item.dataRows) || Number(item.listItems) || 0);
      case "image":
        return Number(item.images) || Number(item.galleryItems) || 0;
      case "record": {
        const records =
          item.additionalEntries != null
            ? item.additionalEntries
            : item.content && item.content.additionalEntries;
        return Math.max(1, Number(records) || 0);
      }
      default:
        return 1;
    }
  }

  function tableRow(table, section, type, key, quantity, extra) {
    const rule = table.ruleFor(section, type);
    const amounts = rule && table.amounts(section, type, quantity);
    if (!amounts) return null;
    return { rule, key, quantity, reward: amounts.reward, localization: amounts.localization, ...extra };
  }

  function tableRows(table, module, type) {
    const rows = [];
    for (const { item, section } of tableItems(table, module, { all: true })) {
      let row = null;
      if (section) {
        const key = `${item.key}|${table.name}/${section.id}`;
        const quantity = tablePageUnits(item, section);
        row = tableRow(table, section, type, key, quantity);
      }
      if (!row && item !== module && contentHasData(item.content)) {
        row = baseEditRow(item);
        if (row) row = { ...row, subsection: item };
      }
      if (row) rows.push(row);
    }
    return rows.length ? rows : false;
  }

  const CONTAINER_TITLE = /^(properties|details|подробности|свойства)$/i;

  function isContainerModule(module) {
    return [module && module.titleEn, module && module.title].some((title) =>
      CONTAINER_TITLE.test(String(title || "").trim())
    );
  }

  function baseEditRow(owner, label) {
    return decidedRow(owner, "base.edit", "base-edit", label || owner.titleEn || owner.title || "Edit", 1);
  }

  function genericSubsectionRows(subsection, candidates, allModules) {
    const rules = findRulesForModule(subsection, candidates, allModules || []);
    const rows = [];
    for (const rule of rules) {
      const key = `${subsection.key}|${rule.id}`;
      const media = isMediaRule(rule) ? mediaAmounts(subsection) : null;
      if (isMediaRule(rule) && !media) continue;
      const quantity = media
        ? media.quantity
        : suggestQuantity(rule, subsection, null);
      rows.push({
        rule,
        key,
        quantity,
        reward: media ? media.reward : amountFor(rule, quantity, false, key),
        localization: media
          ? media.localization
          : localizationAmountFor(rule, quantity, key, subsection)
      });
    }
    return rows;
  }

  function walkthroughSteps(module) {
    const sections = module.subsections || [];
    const other = (section) =>
      /achievement|достижени/i.test(String(section.titleEn || section.title || ""));
    const rows = sections.length
      ? sections.filter((section) => !other(section)).reduce((sum, section) => sum + (Number(section.dataRows) || 0), 0)
      : Number(module.dataRows) || 0;
    return Math.max(1, rows);
  }

  const QUEST_OBJECTIVES_CAP = 5;

  function questObjectives(subsection) {
    const count = Number(subsection.listItems) || Number(subsection.dataRows) || 1;
    return Math.min(count, QUEST_OBJECTIVES_CAP);
  }

  function questModuleRows(module, menu, candidates, allModules) {
    const title = String(
      module.titleEn || sectionEnglish(module.title) || ""
    ).trim();
    if (String(module.id || "") === "133") {
      return [
        sheetFlatRow(module, "2.2/quests/walkthrough", "quest-walkthrough", "Walkthrough", walkthroughSteps(module), "step")
      ];
    }
    if (/^(quest guide|walkthrough|прохождение)$/i.test(title)) {
      return [
        sheetFlatRow(module, "2.2/quests/walkthrough", "quest-walkthrough", "Walkthrough", walkthroughSteps(module), "step")
      ];
    }
    if (
      /^(post quest interactions|взаимодействия после задания)$/i.test(title)
    ) {
      return [
        decidedRow(module, "quests.additionalInformation", "quest-post-interactions", "Additional Information", 1)
      ];
    }
    if (/^(additional information|дополнительная информация|дополнительно)$/i.test(title)) {
      const rule = ((scoringEnv().rules && scoringEnv().rules.content) || []).find(
        (item) => item.id === "2.2/quests/additional-information"
      );
      if (rule) {
        const quantity = Math.max(1, Number(module.headingCount) || (module.headings || []).length || 0);
        const key = `${module.key}|${rule.id}`;
        return [
          {
            rule,
            key,
            quantity,
            reward: amountFor(rule, quantity, false, key),
            localization: localizationAmountFor(rule, quantity, key, module)
          }
        ];
      }
    }
    if (/^quest infomation$/i.test(title)) {
      const rows = questRows(module, menu, candidates, allModules) || [];
      if (!rows.length) {
        rows.push(
          sheetFlatRow(module, "2.2/quests/properties", "quest-info-legacy", "Properties", 1)
        );
      }
      return rows;
    }
    return questRows(module, menu, candidates, allModules);
  }

  function questRows(module, menu, candidates, allModules) {
    if (!isPropertiesModule(module)) return null;
    const rows = [];
    for (const subsection of module.subsections || []) {
      const title = normalise(
        sectionEnglish(subsection.titleEn || subsection.title || "")
      );
      const raw = normalise(sectionEnglish(subsection.title || ""));
      let row = null;
      if (/dialogue|диалог/.test(title) || /диалог/.test(raw)) {
        continue;
      }
      if (/information.*quest|quest info|информаци.*задани/.test(title) || /информаци.*задани/.test(raw)) {
        row = sheetFlatRow(module, "2.2/quests/properties", `quest-properties-${subsection.key}`, "Properties", 1);
      } else if (/starting location|начальная точка/.test(title) || /начальная точка/.test(raw)) {
        row = sheetFlatRow(module, "2.2/quests/starting-location+additional-location", `quest-start-${subsection.key}`, "Starting Location", 1);
      } else if (/quest objectives|цели задания/.test(title) || /цели задания/.test(raw)) {
        row = sheetFlatRow(
          module,
          "2.2/quests/quest-objectives",
          `quest-objectives-${subsection.key}`,
          "Quest objectives",
          questObjectives(subsection),
          "objective"
        );
      } else if (/reward/.test(title) || /награ/.test(raw)) {
        const quantity = subsection.dataRows || 0;
        row = sheetFlatRow(
          module,
          "2.2/quests/rewards",
          `quest-rewards-${subsection.key}`,
          "Rewards (for quest chapters)",
          quantity,
          "quest"
        );
      } else if (/achievement|достижени/.test(title) || /достижени/.test(raw)) {
        const quantity = subsection.dataRows || 0;
        row = sheetFlatRow(
          module,
          "2.2/quests/achievements",
          `quest-achievements-${subsection.key}`,
          "Achievements",
          quantity,
          "achievement"
        );
      } else if (/(related|связанн)/.test(title) || /связанн/.test(raw)) {
        row = decidedRow(module, "quests.relatedQuests", `quest-related-${subsection.key}`, subsection.titleEn || "Related", 1);
      } else if (menu === "Travelers' Tales" && /diary|дневник/.test(title)) {
        row = decidedRow(module, "travelersTales.chronicleLog", `diary-${subsection.key}`, "Diary entry", 1);
      }
      if (row) {
        rows.push(row);
        continue;
      }
      rows.push(...genericSubsectionRows(subsection, candidates, allModules));
    }
    return rows;
  }

  function offeringRows(module, candidates, allModules) {
    const moduleTitle = String(module.titleEn || module.title || "").trim();
    if (
      /^(additional capabilities|дополнительные возможности|дополнительные способности)$/i.test(
        moduleTitle
      )
    ) {
      return [decidedRow(module, "offering.additionalCapabilities", "offering-additional", "Additional Capabilities", 1)];
    }
    if (/^(electrograna|электрогранум)$/i.test(moduleTitle)) {
      return [decidedRow(module, "offering.electrograna", "offering-electrograna", "Electrograna", 1)];
    }
    if (/^(miscellaneous|разное|прочее)$/i.test(moduleTitle)) {
      const tables = tableElements(moduleRoot(module) || module.content).length;
      return [
        decidedRow(module, "offering.miscellaneous", "offering-miscellaneous", "Miscellaneous", Math.max(1, tables), "table")
      ];
    }
    if (!isPropertiesModule(module)) return null;
    const rows = [];
    for (const subsection of module.subsections || []) {
      const title = normalise(
        sectionEnglish(subsection.titleEn || subsection.title || "")
      );
      const raw = normalise(sectionEnglish(subsection.title || ""));
      let row = null;
      if (/offering|подношени/.test(title) || /подношени/.test(raw)) {
        const dataRows = subsection.dataRows || 0;
        const columns = subsection.maxColumns || 0;
        const tier = dataRows > 15 || (columns > 3 && dataRows > 10) ? 2 : dataRows >= 10 ? 1 : 0;
        const rate = sheetTier("2.2/offering/properties", tier);
        row = rate ? flatRow(module, `offering-${subsection.key}`, "Offering", 1, rate.reward, rate.localization) : null;
      } else if (/world quest|задания мира/.test(title) || /задания мира/.test(raw)) {
        const quantity = subsection.dataRows || 0;
        row = decidedRow(module, "2.2/offering/meeting-points", `world-quests-${subsection.key}`, "World Quests", quantity, "quest");
      } else if (/chronicle|хроник/.test(title) || /хроник/.test(raw)) {
        row = decidedRow(module, "2.2/offering/meeting-points-chronicles", `chronicles-${subsection.key}`, "Chronicles", 1);
      }
      if (row) {
        rows.push(row);
        continue;
      }
      rows.push(...genericSubsectionRows(subsection, candidates, allModules));
    }
    return rows;
  }

  function isGifElement(node) {
    if (!node || typeof node.getAttribute !== "function") return false;
    const url = node.getAttribute("url") || node.getAttribute("src") || "";
    return /\.gif(?:[?#]|$)/i.test(url);
  }

  function enemySectionKind(title) {
    const value = sectionEnglish(title);
    if (!value) return "";
    if (
      /tutorial|обучени|training|tutoriel|tutoriale|anleitung|チュートリアル|튜토리얼|教程|教學|สอน|hướng dẫn|eğitim/.test(
        value
      )
    ) {
      return "tutorial";
    }
    if (
      /guide|гайд|руководство|guía|guia|leitfaden|guida|攻略|ガイド|가이드|แนวทาง|rehber/.test(
        value
      )
    ) {
      return "guide";
    }
    if (
      /location|местоположени|interactive map|интерактивная карта|ubicación|localisation|fundort|posizione|ローケーション|位置|위치|สถานที่|vị trí|konum/.test(
        value
      )
    ) {
      return "location";
    }
    if (
      /valiant chronicles|хроники доблести|achievement|достижени|success|logro|trophée|erfolg|obiettivo|prestasi|実績|업적|成就|ความสำเร็จ|thành tựu|başarım/.test(
        value
      )
    ) {
      return "achievements";
    }
    if (
      /animation|анимаци|animazione|animación|animação|animationen|アニメーション|애니메이션|动画|動畫|แอนิเมชัน|hoạt ảnh|animasyon/.test(
        value
      )
    ) {
      return "animations";
    }
    if (
      /media|медиа|média|medien|medios|multimedia|メディア|미디어|媒体|媒體|มีเดีย|truyền thông|medya/.test(
        value
      )
    ) {
      return "media";
    }
    if (/additional|дополнительно/.test(value)) return "additional";
    if (/^music$|^музыка$/.test(value.trim())) return "music";
    if (
      /loot|получаемые ресурсы|ресурсы|drops?|resources|butin|botín|botin|beute|droga|戦利品|드롭|掉落|ของที่ได้รับ|vật phẩm nhận được|ganimet/.test(
        value
      )
    ) {
      return "loot";
    }
    return "";
  }

  function enemyModuleStats(module) {
    const root = moduleRoot(module);
    if (!root || typeof root.querySelectorAll !== "function") return null;
    const headings = [...root.querySelectorAll("h1, h2, h3, h4")].filter(
      (heading) =>
        !heading.closest(".entry-common-module-title") &&
        !heading.closest(".ed-module-title")
    );
    const stats = new Map();
    for (const table of root.querySelectorAll("table")) {
      const tableHeadings = [...table.querySelectorAll("h1, h2, h3, h4")];
      if (tableHeadings.length) {
        const tableImages = table.querySelectorAll("img, custom-image").length;
        const tablePosts = table.querySelector(
          ".custom-post, .custom-post-wrapper, .custom-post-item, [class*='custom-post']"
        );
        const tableText = (table.innerText || table.textContent || "")
          .replace(/\s+/g, " ")
          .trim();
        const headingText = tableHeadings
          .map((heading) => heading.innerText || heading.textContent || "")
          .join(" ")
          .replace(/\s+/g, " ")
          .trim();
        if (
          table.querySelectorAll("tr").length <= 1 &&
          !tableImages &&
          !tablePosts &&
          normalise(tableText) === normalise(headingText)
        ) {
          continue;
        }
      }
      const above = headings.filter(
        (candidate) => candidate.compareDocumentPosition(table) & Node.DOCUMENT_POSITION_FOLLOWING
      );
      const level = (heading) => Number(String(heading.tagName || "").replace(/\D/g, "")) || 7;
      let kind = "";
      let ceiling = 8;
      for (let index = above.length - 1; index >= 0 && !kind; index -= 1) {
        const heading = above[index];
        if (level(heading) >= ceiling) continue;
        ceiling = level(heading);
        kind = enemySectionKind(heading.innerText || heading.textContent || "");
      }
      if (!kind) continue;
      const item = stats.get(kind) || {
        tables: 0,
        rows: 0,
        gifs: 0,
        images: 0,
        hasPost: false,
        textLength: 0
      };
      item.tables += 1;
      const tableRows = [...table.querySelectorAll("tr")];
      const hasHeader =
        tableRows.length && rowLooksLikeHeader(tableRows[0]) ? 1 : 0;
      item.rows += Math.max(0, tableRows.length - hasHeader);
      const images = [...table.querySelectorAll("img, custom-image")];
      item.images += images.length;
      item.gifs += images.filter(isGifElement).length;
      item.hasPost =
        item.hasPost ||
        Boolean(
          table.querySelector(
            ".custom-post, .custom-post-wrapper, .custom-post-item, [class*='custom-post']"
          )
        );
      item.textLength += (table.innerText || table.textContent || "")
        .replace(/\s+/g, " ")
        .trim().length;
      stats.set(kind, item);
    }
    return stats.size ? stats : null;
  }

  function enemyRows(module, menu) {
    const title = String(module.titleEn || module.title || "").trim();
    if (
      menu === "Wildlife" &&
      /^(loot|трофеи|получаемые ресурсы)$/i.test(title) &&
      moduleHasContent(module)
    ) {
      return [sheetFlatRow(module, "2.2/enemies-monsters/loot", "wildlife-loot", "Loot", 1)];
    }
    if (
      menu === "Wildlife" &&
      /^teyvat interactive map$|^интерактивная карта тейвата$|^рыбалка$/i.test(title)
    ) {
      return [
        decidedRow(module, "wildlife.interactiveMap", "wildlife-map", "Teyvat Interactive Map", 1)
      ];
    }
    if (
      String(module.id || "") === "30" ||
      /^additional information$/i.test(title)
    ) {
      return moduleHasContent(module)
        ? [
            decidedRow(module, "enemies.additionalInformation", "enemy-additional", "Additional Information", 1)
          ].filter(Boolean)
        : null;
    }
    if (isPropertiesModule(module)) {
      const stats = enemyModuleStats(module);
      if (stats) {
        const rows = [];
        const media = stats.get("media");
        if (media) {
          rows.push(
            decidedRow(module, "enemies.media", "enemy-media", "Media", media.tables || 1, "table")
          );
        }
        if (menu === "Wildlife" && stats.has("loot")) {
          rows.push(sheetFlatRow(module, "2.2/enemies-monsters/loot", "wildlife-loot", "Loot", 1));
        }
        if (stats.has("guide")) {
          rows.push(sheetFlatRow(module, "2.2/enemies-monsters/guide", "enemy-guide", "Guide", 1));
        }
        const tutorial = stats.get("tutorial");
        if (tutorial) {
          if (tutorial.hasPost && tutorial.rows <= 1) {
            rows.push(
              decidedRow(module, "enemies.media", "enemy-tutorial-media", "Media", tutorial.tables || 1, "table")
            );
          } else if (tutorial.rows > 0) {
            rows.push(
              decidedRow(module, "enemies.tutorialRow", "enemy-tutorial", "Tutorials", tutorial.rows, "row")
            );
          }
        }
        if (stats.has("location")) {
          rows.push(decidedRow(module, "enemies.location", "enemy-location", "Location", 1));
        }
        if (stats.has("achievements")) {
          rows.push(
            decidedRow(module, "enemies.achievements", "enemy-achievements", "Achievements", 1)
          );
        }
        if (stats.has("music")) {
          rows.push(decidedRow(module, "enemies.music", "enemy-music", "Music", 1));
        }
        const animations = stats.get("animations");
        if (animations && animations.gifs) {
          rows.push(
            sheetFlatRow(
              module,
              "2.2/wildlife+enemies-monsters/animations",
              "enemy-animations",
              "Animations",
              animations.gifs,
              "gif"
            )
          );
        }
        if (rows.length) return rows.filter(Boolean);
      }
    }
    if (/^(tutorial|обучение|обучени)$/i.test(title)) {
      const hasPost = Boolean(
        module.element &&
          module.element.querySelector &&
          module.element.querySelector(
            ".custom-post, .custom-post-wrapper, .custom-post-item, [class*='custom-post']"
          )
      );
      const gifs = Number(module.gifs) || 0;
      const images = Number(module.images) || 0;
      if (hasPost && (Number(module.dataRows) || 0) <= 1 && (gifs || images)) {
        return [decidedRow(module, "enemies.media", "enemy-tutorial-media", "Media", 1)];
      }
      const rows = Number(module.dataRows) || 0;
      return rows
        ? [decidedRow(module, "enemies.tutorialRow", "enemy-tutorial", "Tutorials", rows, "row")]
        : null;
    }
    if (/^(guide|гайд)$/i.test(title)) {
      return [sheetFlatRow(module, "2.2/enemies-monsters/guide", "enemy-guide", "Guide", 1)];
    }
    if (/^(animations?|анимаци[яи]?)$/i.test(title)) {
      const gifs = Number(module.gifs) || 0;
      return gifs
        ? [sheetFlatRow(module, "2.2/wildlife+enemies-monsters/animations", "enemy-animations", "Animations", gifs, "gif")]
        : null;
    }
    return null;
  }

  function dressingRows(module, menu, candidates, allModules) {
    const descriptionRate = "dressing.description";
    if (module.isDescription) {
      return [
decidedRow(module, descriptionRate, "dressing-description", "Description", 1)
      ].filter(Boolean);
    }
    if (isDescriptionModule(module)) {
      return [
decidedRow(module, descriptionRate, "dressing-description", "Description", 1)
      ];
    }
    if (isPropertiesModule(module)) {
      const rows = [];
      for (const subsection of module.subsections || []) {
        const tables = Number(subsection.tables) || 0;
        const textLength = Number(subsection.textLength) || 0;
        const title = subsection.titleEn || subsection.title || "";
        if (isRelatedItemsTitle(title) && (tables || textLength)) {
          const row = decidedRow(module, "dressing.relatedItems", `dressing-related-items-${subsection.key}`, "Related Items", 1);
          if (row) rows.push(row);
        }
        if (
          !isCostumeMenu(menu) &&
          isDressingShopTitle(title) &&
          (tables || textLength)
        ) {
          const row = sheetFlatRow(
            module,
            "2.2/dressing-group/shop",
            `dressing-shop-${subsection.key}`,
            "Shop",
            1
          );
          if (row) rows.push(row);
        }
        if (!isCostumeMenu(menu) || !tables) continue;
        if (isCostumeEventTitle(title)) {
          const row = decidedRow(module, "dressing.event", `costume-event-${subsection.key}`, "Event", tables, "table");
          if (row) rows.push(row);
        } else if (isCostumeShopTitle(title)) {
          const row = sheetFlatRow(
            module,
            "2.2/dressing-group/shop",
            `costume-shop-${subsection.key}`,
            "Shop",
            tables,
            "table"
          );
          if (row) rows.push(row);
        }
      }
      if (rows.length) return rows;
      if (isCostumeMenu(menu)) {
        const tables = countTables(moduleRoot(module) || module.content);
        if (tables) {
          return [sheetFlatRow(module, "2.2/dressing-group/shop", "costume-shop", "Shop", tables, "table")].filter(Boolean);
        }
      }
      if (/^thespian tricks?$/i.test(String(menu || "").trim())) {
        const tables = countTables(moduleRoot(module) || module.content);
        if (tables) {
          return [sheetFlatRow(module, "2.2/dressing-group/shop", "thespian-shop", "Shop", 1)];
        }
      }
      const tables = countTables(moduleRoot(module) || module.content);
      const textLength = Number(module.textLength) || 0;
      if (tables || textLength) {
        return [sheetFlatRow(module, "2.2/dressing-group/shop", "dressing-details", "Shop", 1)];
      }
    }
    return null;
  }

  function echoRows(module) {
    if (!isPropertiesModule(module)) return null;
    return [sheetFlatRow(module, "2.2/echoes/challenge-information", "echo-challenge", "Challenge Information", 1)];
  }

  function recommendedCharactersRows(module) {
    const entries = ((module.content && module.content.entries) || []).filter(
      (entry) => entry && entry.name
    );
    const quantity = module.dataRows || entries.length || module.listItems || 0;
    return quantity
      ? [
          sheetFlatRow(
            module,
            module.analysisMenu === "Artifacts" ? "2.2/artifacts/recommended-characters" : "2.2/weapons/recommended-characters",
            "recommended-characters",
            "Recommended Characters",
            quantity,
            "character"
          )
        ]
      : null;
  }

  function resourceTableIsHeadingOnly(table) {
    if (!table) return false;
    const headings = [...table.querySelectorAll("h1,h2,h3,h4")];
    if (!headings.length) return false;
    if (table.querySelector("img, custom-image, custom-entry, a[href]")) return false;
    if (table.querySelectorAll("tr").length > 1) return false;
    const text = (table.textContent || "").replace(/\s+/g, " ").trim();
    const headingText = headings
      .map((heading) => heading.textContent || "")
      .join(" ")
      .replace(/\s+/g, " ")
      .trim();
    return normalise(text) === normalise(headingText);
  }

  function resourceDataRowCount(table) {
    const rows = [...table.querySelectorAll("tr")];
    if (!rows.length) return 0;
    const hasHeader = rowLooksLikeHeader(rows[0]) ? 1 : 0;
    return Math.max(0, rows.length - hasHeader);
  }

  function resourceContentCellCount(table) {
    let count = 0;
    const rows = [...table.querySelectorAll("tr")];
    for (let index = 0; index < rows.length; index += 1) {
      if (index === 0 && rowLooksLikeHeader(rows[0])) continue;
      for (const cell of rows[index].querySelectorAll("td, th")) {
        const text = (cell.textContent || "").replace(/\s+/g, " ").trim();
        if (
          text ||
          cell.querySelector("custom-entry, img, custom-image, a[href]")
        ) {
          count += 1;
        }
      }
    }
    return count;
  }

  function resourceTableIsKeyValue(table) {
    const rows = [...table.querySelectorAll("tr")];
    let checked = 0;
    let interactive = 0;
    for (let index = 0; index < rows.length; index += 1) {
      if (index === 0 && rowLooksLikeHeader(rows[0])) continue;
      const cells = [...rows[index].querySelectorAll("td, th")];
      if (cells.length < 2) return false;
      const first = cells[0];
      const firstText = (first.textContent || "").replace(/\s+/g, " ").trim();
      if (!firstText) return false;
      if (first.querySelector("custom-entry, a[href], img, custom-image")) {
        return false;
      }
      let hasRight = false;
      for (const cell of cells.slice(1)) {
        const text = (cell.textContent || "").replace(/\s+/g, " ").trim();
        const content = text || cell.querySelector("custom-entry, img, custom-image, a[href]");
        if (!content) continue;
        hasRight = true;
        if (cell.querySelector("custom-entry, a[href], img, custom-image")) {
          interactive += 1;
        }
      }
      if (!hasRight) return false;
      checked += 1;
    }
    return checked > 0 && interactive > 0;
  }

  function moduleRoot(module) {
    return moduleContentRoot(module && module.element) || null;
  }

  function headingSections(module, options = {}) {
    const root = moduleRoot(module);
    const split = splitAtHeadings(root, { tableHeadings: options.includeTableHeadings === true });
    if (!split.length) return null;
    const sections = split.map((section) => ({
      index: section.index,
      level: section.level,
      title: section.title,
      tables: [],
      images: 0,
      dataRows: 0,
      cells: 0
    }));
    for (const table of root.querySelectorAll("table")) {
      if (resourceTableIsHeadingOnly(table)) continue;
      const index = sectionIndexOf(split, table);
      if (index >= 0) sections[index].tables.push(table);
    }
    for (const image of root.querySelectorAll("img, custom-image, custom-map")) {
      const index = sectionIndexOf(split, image);
      if (index >= 0) sections[index].images += 1;
    }
    for (const section of sections) {
      section.dataRows = section.tables.reduce((sum, table) => sum + resourceDataRowCount(table), 0);
      section.cells = section.tables.reduce((sum, table) => sum + resourceContentCellCount(table), 0);
    }
    return sections;
  }

  function resourceSections(module) {
    const sections = headingSections(module, { includeTableHeadings: true });
    if (!sections) return null;
    const stack = [];
    for (const section of sections) {
      while (stack.length && stack[stack.length - 1].level >= section.level) {
        stack.pop();
      }
      section.parent = stack[stack.length - 1] || null;
      stack.push(section);
    }
    const recompute = (section) => {
      section.dataRows = section.tables.reduce(
        (sum, table) => sum + resourceDataRowCount(table),
        0
      );
      section.cells = section.tables.reduce(
        (sum, table) => sum + resourceContentCellCount(table),
        0
      );
    };
    for (const section of sections) {
      if (resourceSectionKind(section.title)) continue;
      let parent = section.parent;
      while (parent && !resourceSectionKind(parent.title)) {
        parent = parent.parent;
      }
      if (!parent) continue;
      parent.tables.push(...section.tables);
      parent.images += section.images;
      section.tables = [];
      section.images = 0;
    }
    let previous = null;
    for (const section of sections) {
      const kind = resourceSectionKind(section.title);
      if (kind !== SECTION_CHOICE_MERGE) {
        if (kind) previous = section;
        continue;
      }
      if (!previous) continue;
      previous.tables.push(...section.tables);
      previous.images += section.images;
      section.tables = [];
      section.images = 0;
    }
    for (const section of sections) recompute(section);
    return sections;
  }

  const RESOURCE_FAMILY = "Teyvat's Resources";

  function resourceSectionKind(title) {
    const chosen = sectionChoice(RESOURCE_FAMILY, title);
    if (chosen) return chosen;
    const value = sectionEnglish(title);
    if (!value) return "";
    if (/покупка у торговцев|purchase from merchants?|purchased from/.test(value)) {
      return "merchant";
    }
    if (/другие способы|other ways|other sources/.test(value)) return "other";
    if (/способы получения|ways to obtain|how to obtain/.test(value)) {
      return "methods";
    }
    if (/^(покупка|purchase)$/.test(value.trim())) return "merchant";
    if (/получение|obtaining|acquisition|^source$|^sources$|dropped by|drops? from|gifts?|archon quests|tribal chronicles|world quest series|quest series|fish|рыба|дары|подарки|хроники племени|лунные хроники|задания архонтов|серия мировых заданий/.test(value)) {
      return "source";
    }
    if (/использование|usage|used for/.test(value)) return "usage";
    if (/местоположение|^location$|interactive map|интерактивная карта/.test(value)) return "location";
    if (/связанные предметы|related items|related materials|related entries|related books|связанные книги/.test(value)) return "related";
    if (/возвышение оружия|weapon ascension/.test(value)) return "weaponAsc";
    if (/возвышение персонажей|character ascension/.test(value)) {
      return "charAsc";
    }
    if (/возвышение талантов|talent ascension|character talent level-up|повышение уровня таланта/.test(value)) return "talentAsc";
    if (/изготовление декора|furnishing crafting|decor crafting/.test(value)) {
      return "decor";
    }
    if (/ковка|forging|crafting|создание|firearm customization|сборка оружия/.test(value)) return "forging";
    if (/приготовление|cooking/.test(value)) return "cooking";
    if (/алхимия|alchemy/.test(value)) return "alchemy";
    if (/преобразование|transmutation/.test(value)) return "transmute";
    if (/конвертация|conversion/.test(value)) return "conversion";
    if (/обмен звёздной пыли|stardust exchange/.test(value)) return "stardust";
    if (/обмен звёздного блеска|starglitter exchange/.test(value)) {
      return "starglitter";
    }
    if (/обмен камней истока|genesis crystal exchange/.test(value)) {
      return "genesis";
    }
    if (
      /обмен|exchange|магазин|shop|покупка чертежей|карточный магазин|сувенирный магазин|сокровищница|фейерверк|fireworks|ассоциация|association|подношение|offering|paimon's bargains?|лавка паймон|магазин паймон/.test(
        value
      )
    ) {
      return "exchange";
    }
    if (/обучение|tutorial/.test(value)) return "tutorial";
    if (/exploration ability|способность к исследованию/.test(value)) {
      return "explorationAbility";
    }
    if (/уровень исследовательского потенциала|exploration potential/.test(value)) {
      return "exploration";
    }
    if (/доступные материалы|available materials|доступные артефакты|available artifacts/.test(value)) {
      return "available";
    }
    if (/^(материалы|materials|оружие|weapons|персонажи|characters|артефакты|artifacts|набор|bundle|состав|contents)$/.test(value.trim())) {
      return "related";
    }
    if (/^(награды|rewards|вознаграждение)$/.test(value.trim())) return "rewards";
    if (/^событие|^event\b|событие «|event[: ]/.test(value)) return "event";
    return "";
  }

  function resourceEventKind(filterIds) {
    if (filterIds.has("4207")) return "awaken";
    if (filterIds.has("4229") || filterIds.has("4230")) return "exp";
    if (filterIds.has("4261") || filterIds.has("4233")) return "item";
    return "";
  }

  function resourceEventCount(tables) {
    if (!tables.length) return 0;
    if (tables.length !== 2) return tables.length;
    const first = resourceDataRowCount(tables[0]);
    const second = resourceDataRowCount(tables[1]);
    if (Math.min(first, second) <= 2 && Math.max(first, second) > 2) {
      return 1;
    }
    return 2;
  }

  function resourceEventShopRows(module, sections) {
    const rows = [];
    let eventSeen = false;
    for (const section of sections) {
      const quantity = section.tables.length;
      if (!quantity) continue;
      const festive = /festive shopping|праздничные покупки/i.test(
        section.title
      );
      if (festive && !eventSeen) {
        eventSeen = true;
        rows.push(
          sheetFlatRow(
            module,
            "2.2/teyvats-resources/events",
            `resource-event-shop-event-${section.index}`,
            "Events",
            quantity
          )
        );
      } else {
        rows.push(
          decidedRow(module, "resources.exchange", `resource-event-shop-${section.index}`, "Exchange", quantity)
        );
      }
    }
    if (rows.length) return rows;
    const tables = tableElements(moduleRoot(module) || module.content);
    return tables.length
      ? [
          decidedRow(module, "resources.exchange", "resource-event-shop", "Exchange", tables.length)
        ]
      : null;
  }

  function moduleComponentName(module) {
    const components = (module && module.components) || [];
    if (components.length) return String(components[0].component_id || "");
    const id = (module && module.element && module.element.id) || "";
    const match = /^\d+_([a-z_]+)$/i.exec(id);
    return match ? match[1] : "";
  }

  function isFreeFormModule(module) {
    return moduleComponentName(module) === "customize";
  }

  function freeFormExcluded(menu, module) {
    return Boolean(moduleLoreKind({ module }, menu));
  }

  function moduleContentRoot(element) {
    return (element && element.querySelector && element.querySelector(".ed-module-content")) || element;
  }

  function moduleAtState(module, element) {
    element = moduleContentRoot(element);
    const media = mediaEntriesInElement(element);
    const content = extractDomContent(element);
    return {
      ...module,
      ...measureElement(element),
      element,
      customHtml: element.innerHTML,
      content,
      mentionRows: content.mentionRows,
      recommendations: content.recommendations || null,
      mediaRich: media.rich,
      mediaLink: media.link,
      subsections: buildSubsections(element, module.key)
    };
  }

  function stateRowGroup(row) {
    return `${String(row.rule.id).replace(/(-\d+)+$/, "")}|${row.rule.sections[0] || ""}`;
  }

  function rowSectionKey(row) {
    if (row.subsection && row.subsection.key) return row.subsection.key;
    const head = String(row.key || "").split("|")[0];
    return head.includes("::") ? head : "";
  }

  function stateSummary(rowsFor) {
    return (module, element, quiet = false, context = {}) => {
      if (!element) return null;
      const score = () => {
        const rows = rowsFor(moduleAtState(module, element), context);
        return rows === false ? [] : rows ? rows.filter(Boolean) : null;
      };
      const rows = quiet ? withoutSectionFlags(score) : score();
      if (rows == null) return null;
      return rows.map((row) => ({
        source: row,
        group: `${stateRowGroup(row)}|${rowSectionKey(row)}`,
        key: String(row.key || ""),
        sectionKey: rowSectionKey(row),
        coveredSections: row.coveredSections || [],
        rule: row.rule,
        quantity: row.quantity,
        reward: row.reward,
        localization: row.localization
      }));
    };
  }

  const MARKUP_SCORERS = [
    {
      name: "Teyvat's Resources",
      claims: (menu) => menu === RESOURCE_FAMILY,
      summarize: (module, element, quiet) => resourceRowsSummary(module, element, quiet)
    },
    {
      name: "Character Archive lore",
      claims: (menu, module) => menu === "Character Archive" && isCharacterLoreModule(module),
      summarize: (module, element, quiet) => characterLoreSummary(module, element, quiet)
    },
    {
      name: "Geography Properties",
      claims: (menu, module) => isGeographyProperties(menu, module),
      summarize: (module, element) => geographySummary(module, element)
    },
    {
      name: "Free-form modules",
      sectionBase: true,
      claims: (menu, module) => isFreeFormModule(module) && !freeFormExcluded(menu, module),
      summarize: stateSummary((module, context) => {
        if (!moduleHasContent(module)) return [];
        const result = articleModuleRows(module, {
          menu: context.menu,
          modules: context.modules || [module],
          candidates: context.candidates || [],
          domainType: context.domainType || ""
        });
        return result.rows.length ? result.rows : null;
      })
    }
  ];

  function markupScorerFor(menu, module) {
    return MARKUP_SCORERS.find((scorer) => scorer.claims(menu, module)) || null;
  }

  function resourceRowGroup(row) {
    const stem = String(row.rule.id).replace(/(-\d+)+$/, "");
    if (stem === "resource-cooking-ingredient") return stem;
    return `${stem}|${row.rule.sections[0] || ""}`;
  }

  function resourceRowsSummary(module, element, quiet = false) {
    if (!element) return null;
    const score = () => resourcesRows({ ...module, element });
    const rows = quiet ? withoutSectionFlags(score) : score();
    if (rows == null) return null;
    return rows.map((row) => ({
      source: row,
      group: resourceRowGroup(row),
      rule: row.rule,
      quantity: row.quantity,
      reward: row.reward,
      localization: row.localization
    }));
  }

  function characterLoreSummary(module, element, quiet = false) {
    if (!element) return null;
    const score = () => characterLoreRows(module, element.innerHTML || "");
    return (quiet ? withoutSectionFlags(score) : score()).map((row) => ({
      source: row,
      group: row.rule.id,
      rule: row.rule,
      quantity: row.quantity,
      reward: row.reward,
      localization: row.localization
    }));
  }

  function markupEditRows(module, base, keyPrefix, summarize, context = {}, sectionBase = false) {
    const now = summarize(module, module.element, false, context);
    let oldElement = null;
    let old;
    if (!contentHasData(base.content)) old = [];
    else if (base.element) {
      oldElement = base.element;
      old = summarize(module, oldElement, true, context);
    } else return null;
    if (now == null) return null;
    const rows = gainRows(now, old, keyPrefix);
    if (sectionBase && isContainerModule(module)) {
      rows.push(...sectionBaseRows(module, oldElement, now, rows, keyPrefix));
    }
    return rows;
  }

  function sectionBaseRows(module, oldElement, now, paidRows, keyPrefix) {
    const sectionsOf = (element) =>
      element ? buildSubsections(moduleContentRoot(element), module.key) : [];
    const oldSections = new Map(sectionsOf(oldElement).map((section) => [section.key, section]));
    const gained = new Set(paidRows.map((row) => row.group));
    if ((now || []).some((row) => gained.has(row.group) && !row.sectionKey)) return [];
    const rows = [];
    for (const section of sectionsOf(module.element)) {
      const previous = oldSections.get(section.key);
      if (!contentHasData(section.content)) continue;
      if (previous && !hasAnyDelta(cachedDiffUnits(previous.content, section.content, "custom"))) continue;
      const paid = (now || []).some(
        (row) =>
          gained.has(row.group) &&
          (row.sectionKey === section.key || (row.coveredSections || []).includes(section.key))
      );
      if (paid) continue;
      const row = baseEditRow(section);
      if (row) rows.push({ ...row, key: `${keyPrefix}|${section.key}|base-edit`, subsection: section });
    }
    return rows;
  }

  function gainRows(now, old, keyPrefix) {
    const zero = () => ({ quantity: 0, reward: 0, rewardMax: 0, loc: 0, locMax: 0 });
    const groups = new Map();
    let order = 0;
    const add = (list, side) => {
      for (const row of list || []) {
        const group = groups.get(row.group) || { rule: row.rule, sectionKey: row.sectionKey || "", old: zero(), now: zero() };
        if (side === "now") {
          group.rule = row.rule;
          if (group.order == null) group.order = order;
          (group.nowRows = group.nowRows || []).push({ ...row, order: order++ });
        } else {
          group.hadOld = true;
        }
        const total = group[side];
        total.quantity += row.quantity;
        total.reward += row.reward.min;
        total.rewardMax += row.reward.max;
        total.loc += row.localization.min;
        total.locMax += row.localization.max;
        groups.set(row.group, group);
      }
    };
    add(old, "old");
    add(now, "now");
    const rows = [];
    for (const [name, group] of groups) {
      const gain = (key) => Math.max(0, group.now[key] - group.old[key]);
      if (!gain("reward") && !gain("loc")) continue;
      if (!group.hadOld) {
        for (const row of group.nowRows || []) {
          if (row.source) rows.push({ ...row.source, group: name, order: row.order });
          else rows.push({ rule: row.rule, group: name, order: row.order, key: row.key || `${keyPrefix}|${name}`, quantity: row.quantity, reward: row.reward, localization: row.localization });
        }
        continue;
      }
      rows.push({
        rule: group.rule,
        group: name,
        order: group.order == null ? order : group.order,
        key: `${keyPrefix}|${name}`,
        quantity: Math.max(1, group.now.quantity - group.old.quantity),
        reward: { min: gain("reward"), max: gain("rewardMax") },
        localization: { min: gain("loc"), max: gain("locMax") }
      });
    }
    rows.sort((a, b) => a.order - b.order);
    return rows;
  }

  function editRowsFromMarkup(menu, module, base, keyPrefix, context = {}) {
    const scorer = markupScorerFor(menu, module);
    if (!scorer) return null;
    return markupEditRows(module, base, keyPrefix, scorer.summarize, context, Boolean(scorer.sectionBase));
  }

  function moduleAtContent(module, content) {
    const value = content || emptyContent();
    const component = moduleComponentName(module);
    const items = (value.items || []).length;
    const headings = value.headings || [];
    const isAbstract = Boolean(module.abstract || String(module.id) === "0");
    return {
      ...module,
      ...(isAbstract ? { titleEn: "Icons & Description" } : {}),
      content: value,
      abstract: isAbstract && contentHasData(value),
      textLength: (value.text || "").length,
      images: value.imageCount || (value.images || []).length,
      videos: value.videoCount || (value.videos || []).length,
      tables: value.tables || 0,
      rows: value.rows || 0,
      dataRows: value.dataRows || 0,
      linkedRows: value.linkedRows || 0,
      linkedTables: value.linkedTables || 0,
      additionalEntries: value.additionalEntries || undefined,
      mentionRows: value.mentionRows || 0,
      recommendations: value.recommendations || null,
      mediaRich: value.mediaRich || 0,
      mediaLink: value.mediaLink || 0,
      skills: component === "talent" ? items : module.skills && content === module.content ? module.skills : 0,
      galleryItems: items,
      headings,
      headingCount: headings.length,
      subsections: []
    };
  }

  function componentScored(menu, module) {
    if (!module || isFreeFormModule(module)) return false;
    if (module.abstract || String(module.id) === "0") return true;
    if (isGalleryModule(module)) return false;
    return !moduleLoreKind({ module }, menu);
  }

  function editRowsFromContent(menu, module, base, keyPrefix, context = {}) {
    if (!componentScored(menu, module)) return null;
    const rowsOf = (moduleState) => {
      if (!moduleHasContent(moduleState) && !(moduleState.content.items || []).length) return [];
      const result = articleModuleRows(moduleState, {
        menu,
        modules: context.modules || [module],
        candidates: context.candidates || [],
        domainType: context.domainType || ""
      });
      return result.rows.map((row) => ({
        source: row,
        group: stateRowGroup(row),
        key: String(row.key || ""),
        rule: row.rule,
        quantity: row.quantity,
        reward: row.reward,
        localization: row.localization
      }));
    };
    return gainRows(rowsOf(moduleAtContent(module, module.content)), rowsOf(moduleAtContent(module, base.content)), keyPrefix);
  }

  function resourcesRows(module, candidates, allModules) {
    const moduleTitle = String(module.titleEn || module.title || "").trim();
    const filterIds = scoringEnv().filterIds;
    const eventKind = resourceEventKind(filterIds);
    const root = moduleRoot(module);
    const allTables = root ? tableElements(root) : [];
    if (/^(event rewards?|награды события)$/i.test(moduleTitle)) {
      const count = resourceEventCount(allTables);
      return count
        ? [sheetFlatRow(module, "2.2/teyvats-resources/events", "resource-event-rewards", "Events", count)]
        : null;
    }
    if (/^event rewards?\s*&\s*shop$|^награды события и магазин$/i.test(moduleTitle)) {
      const count = resourceEventCount(allTables) || 1;
      return [
        sheetFlatRow(module, "2.2/teyvats-resources/events", "resource-event-rewards-shop", "Events", count)
      ];
    }
    if (/^prime ice construct archive$|^архив .*льда$/i.test(moduleTitle)) {
      return [
        decidedRow(module, "resources.primeIce", "resource-prime-ice", "Prime Ice Construct Archive", 1)
      ];
    }
    if (!isPropertiesModule(module)) {
      if (/^(event shop|магазин события)$/i.test(moduleTitle)) {
        return resourceEventShopRows(module, headingSections(module) || []);
      }
      if (/^(location|местоположение)$/i.test(moduleTitle)) {
        return [decidedRow(module, "resources.location", "resource-location-module", "Location", 1)];
      }
      if (
        /^(crafting|forging|ковка|создание|firearm customization|сборка оружия)$/i.test(
          moduleTitle
        )
      ) {
        return [
          decidedRow(module, "resources.crafting", "resource-crafting-module", "Forging", Math.max(1, allTables.length))
        ];
      }
      return null;
    }
    if (filterIds.has("4226") && isPropertiesModule(module)) {
      const currencySections = headingSections(module, { includeTableHeadings: true }) || [];
      const rows = currencySections
        .map((section) =>
          resourceSectionKind(section.title) === "other"
            ? decidedRow(module, "resources.currency", `resource-currency-${section.index}`, section.title, section.cells)
            : decidedRow(module, "resources.currency", `resource-currency-${section.index}`, section.title || "Rewards", section.dataRows, "row")
        )
        .filter(Boolean);
      const counted = currencySections.reduce((sum, section) => sum + section.dataRows, 0);
      const all = allTables
        .filter((table) => table.tagName === "TABLE" && !resourceTableIsHeadingOnly(table))
        .reduce((sum, table) => sum + resourceDataRowCount(table), 0);
      const loose = decidedRow(module, "resources.currency", "resource-currency-rows", "Rewards", all - counted, "row");
      if (loose) rows.unshift(loose);
      return rows.length ? rows : null;
    }
    const sections = resourceSections(module);
    if (!sections) {
      if (eventKind === "exp" && allTables.length) {
        const count = resourceEventCount(allTables);
        return count
          ? [sheetFlatRow(module, "2.2/teyvats-resources/events", "resource-event-body", "Events", count)]
          : null;
      }
      return null;
    }
    const rows = [];
    const push = (row) => {
      if (row) rows.push(row);
    };
    const choiceLabel = (section, label) =>
      sectionChoice(RESOURCE_FAMILY, section.title)
        ? `${label} · ${t("section.manual", "выбрано вручную")}`
        : label;
    const tableRow = (section, id, label, quantity, rateKey, unit = "table") => {
      if (!quantity) return;
      push(decidedRow(module, rateKey, `${id}-${section.index}`, choiceLabel(section, label), quantity, unit));
    };
    const eventShopArticle =
      /^(event shop|магазин события)$/i.test(moduleTitle) ||
      sections.some((section) =>
        /festive shopping|праздничные покупки/i.test(section.title)
      );
    let eventRewardSeen = false;
    let cookingPaid = false;
    const craftingTotals = {};
    for (const section of sections) {
      const kind = resourceSectionKind(section.title);
      if (kind === "forging" || kind === "cooking" || kind === "alchemy") {
        craftingTotals[kind] =
          (craftingTotals[kind] || 0) + section.tables.length;
      }
    }
    for (const section of sections) {
      let kind = resourceSectionKind(section.title);
      if (eventShopArticle) {
        if (
          /festive shopping|праздничные покупки/i.test(section.title) &&
          !eventRewardSeen
        ) {
          kind = "eventReward";
          eventRewardSeen = true;
        } else {
          kind = "exchange";
        }
      }
      if (
        eventKind === "exp" &&
        (!kind || kind === "rewards" || kind === "source" || kind === "event")
      ) {
        kind = "event";
      }
      if (eventKind === "awaken" && (!kind || kind === "event")) {
        kind = "event";
      }
      if (eventKind === "item" && (kind === "event" || !kind)) {
        kind = "exchange";
      }
      switch (kind) {
        case "merchant": {
          const count = section.dataRows;
          if (count === 1) {
            tableRow(section, "resource-merchant", "Purchases", 1, "resources.purchasesOne");
          } else if (count > 1) {
            tableRow(section, "resource-merchant", "Purchases", count, "resources.purchasesRow", "row");
          }
          break;
        }
        case "other": {
          if (section.cells) {
            tableRow(section, "resource-other", "Other Ways", section.cells, "resources.otherWaysCell");
          }
          break;
        }
        case "methods": {
          for (const table of section.tables) {
            if (resourceTableIsKeyValue(table)) {
              const count = resourceDataRowCount(table);
              if (count) {
                push(
                  decidedRow(module, "resources.waysToObtainRow", `resource-methods-${section.index}-${rows.length}`, choiceLabel(section, "Ways to Obtain"), count, "row")
                );
              }
            } else {
              const count = resourceContentCellCount(table);
              if (count) {
                push(
                  decidedRow(module, "resources.waysToObtainCell", `resource-methods-${section.index}-${rows.length}`, choiceLabel(section, "Ways to Obtain"), count)
                );
              }
            }
          }
          break;
        }
        case "source":
          tableRow(section, "resource-source", "Obtaining", section.tables.length, "resources.propertiesTable");
          break;
        case "usage":
          tableRow(section, "resource-usage", "Usage", section.tables.length, "resources.propertiesTable");
          break;
        case "related":
          tableRow(section, "resource-related", "Related Items", section.tables.length, "resources.propertiesTable");
          break;
        case "weaponAsc":
          tableRow(section, "resource-weapon-asc", "Weapon Ascension", section.tables.length, "resources.propertiesTable");
          break;
        case "charAsc":
          tableRow(section, "resource-char-asc", "Character Ascension", section.tables.length, "resources.propertiesTable");
          break;
        case "talentAsc":
          tableRow(section, "resource-talent-asc", "Talent Ascension", section.tables.length, "resources.propertiesTable");
          break;
        case "decor":
          tableRow(section, "resource-decor", "Furnishing Crafting", section.tables.length, "resources.propertiesTable");
          break;
        case "conversion":
          tableRow(section, "resource-conversion", "Conversion", section.tables.length, "resources.propertiesTable");
          break;
        case "stardust":
          tableRow(section, "resource-stardust", "Stardust Exchange", section.tables.length, "resources.propertiesTable");
          break;
        case "starglitter":
          tableRow(section, "resource-starglitter", "Starglitter Exchange", section.tables.length, "resources.propertiesTable");
          break;
        case "genesis":
          tableRow(section, "resource-genesis", "Genesis Crystal Exchange", section.tables.length, "resources.propertiesTable");
          break;
        case "exchange":
          tableRow(section, "resource-exchange", "Exchange", section.tables.length, "resources.exchange");
          break;
        case "available":
          tableRow(section, "resource-available", "Available Items", section.tables.length, "resources.propertiesTable");
          break;
        case "tutorial":
          tableRow(section, "resource-tutorial", "Tutorials", section.dataRows, "resources.tutorialRow", "row");
          break;
        case "exploration":
          tableRow(section, "resource-exploration", "Exploration Potential", section.tables.length, "resources.explorationPotential");
          break;
        case "explorationAbility":
          tableRow(section, "resource-exploration-ability", "Exploration Ability", section.tables.length || 1, "resources.explorationAbility");
          break;
        case "forging":
        case "cooking":
        case "alchemy": {
          const count = section.tables.length;
          if (!count) break;
          const label =
            kind === "forging" ? "Forging" : kind === "cooking" ? "Cooking" : "Alchemy";
          if (kind === "cooking" && filterIds.has("4217")) {
            if (cookingPaid) break;
            cookingPaid = true;
            const total = craftingTotals.cooking || count;
            const tens = (value) => Math.ceil(value / 10 - 1e-9) * 10;
            push(
              flatRow(
                module,
                `resource-cooking-ingredient-${section.index}`,
                choiceLabel(section, `${label} (${total} tables)`),
                1,
                tens((10 * total) / 2),
                tens((10 * total) / 3)
              )
            );
            break;
          }
          const total = craftingTotals[kind] || count;
          tableRow(section, `resource-${kind}`, label, count, total > 3 ? "resources.craftingMany" : "resources.crafting");
          break;
        }
        case "transmute": {
          const count = section.dataRows;
          if (count === 1) {
            tableRow(section, "resource-transmute", "Transmutation", 1, "resources.transmutationOne");
          } else if (count > 1) {
            tableRow(section, "resource-transmute", "Transmutation", count, "resources.transmutationRow", "row");
          }
          break;
        }
        case "location":
          if (section.tables.length) {
            const withImage = section.images > 0;
            tableRow(section, "resource-location", "Location", section.tables.length, withImage ? "resources.location" : "resources.locationNoPicture");
          } else if (section.images) {
            tableRow(section, "resource-location", "Location", 1, "resources.location");
          }
          break;
        case "eventReward":
          tableRow(section, "resource-event-reward", "Events", section.tables.length, "2.2/teyvats-resources/events");
          break;
        case "event": {
          if (eventKind === "exp") {
            const count = resourceEventCount(section.tables);
            if (count) {
              push(
                sheetFlatRow(
                  module,
                  "2.2/teyvats-resources/events",
                  `resource-event-${section.index}`,
                  choiceLabel(section, "Events"),
                  count
                )
              );
            }
          } else if (eventKind === "awaken") {
            tableRow(section, "resource-event", "Events", section.tables.length, "resources.eventTable");
          } else if (eventKind === "item") {
            tableRow(section, "resource-event", "Exchange", section.tables.length, "resources.exchange");
          } else {
            tableRow(section, "resource-event", "Events", section.tables.length, "resources.eventTable");
          }
          break;
        }
        case "rewards":
          tableRow(section, "resource-rewards", "Rewards", section.tables.length, "resources.propertiesTable");
          break;
        default:
          if (!kind && (section.tables.length || section.images)) {
            flagUnrecognizedSection(RESOURCE_FAMILY, section.title, module.title);
          }
          break;
      }
    }
    return rows;
  }

  function isOverviewModule(module, menu) {
    if (!isOverviewMenu(menu)) return false;
    if (moduleLooksLikeRelationships(module, menu)) return false;
    if (!isPropertiesModule(module)) return false;
    const subsections = module.subsections || [];
    const hasRelations = subsections.some((subsection) =>
      /relationships|related items|связи|связанные предметы/i.test(
        subsection.titleEn || subsection.title || ""
      )
    );
    if (hasRelations) return false;
    return (
      subsections.length >= 5 ||
      (module.sections || 0) >= 5 ||
      (module.textLength || 0) > 5000
    );
  }

  function overviewRow(module) {
    const rows = Math.max(1, overviewPlateCount(module));
    return sheetFlatRow(module, module.analysisMenu === "Definitions" ? "2.2/definitions/overview" : "2.2/nations/overview", "overview", "Overview", rows, "tableRow");
  }

  function isLocationDefinitionArticle() {
    return scoringEnv().placeName === "yes";
  }

  function isDefinitionsMenu(menu) {
    const text = String(menu || "").trim();
    if (/^(definitions|teyvats dictionary)$/i.test(text)) return true;
    return candidatesFor(text).some(
      (candidate) =>
        candidate.category === "teyvat dictionary" &&
        candidate.subcategory === "definitions"
    );
  }

  function isOverviewMenu(menu) {
    const value = translateMenu(menu) || menu || "";
    return /^(npc archive|nations|geography|affiliations|groups|definitions|teyvat'?s dictionary)$/i.test(
      String(value).trim()
    );
  }

  function overviewPlateCount(module) {
    if (module.linkedRows != null) return Number(module.linkedRows) || 0;
    const direct = Number(module.linkedTables);
    if (Number.isFinite(direct) && direct > 0) return direct;
    return (module.subsections || []).reduce(
      (sum, item) =>
        sum +
        (item.linkedRows != null
          ? Number(item.linkedRows) || 0
          : Number(item.linkedTables) || 0),
      0
    );
  }

  function overviewHeadingCount(module) {
    return (
      (module.subsections || []).length ||
      Number(module.headingCount) ||
      (module.headings || []).length ||
      Number(module.sections) ||
      0
    );
  }

  function moduleHasRelationsSection(module) {
    return (module.subsections || []).some((subsection) =>
      /relationships|related items|связи|связанные предметы/i.test(
        subsection.titleEn || subsection.title || ""
      )
    );
  }

  function isRelationshipShapeMenu(menu) {
    const value = translateMenu(menu) || menu || "";
    return /^(npc archive|nations|geography|affiliations|groups|definitions|teyvat'?s dictionary)$/i.test(
      String(value).trim()
    );
  }

  function moduleLooksLikeRelationships(module, menu) {
    if (!module || !isRelationshipShapeMenu(menu || module.analysisMenu)) {
      return false;
    }
    const rows =
      Number(module.relationshipRows) ||
      (module.element ? relationshipRowsInElement(module.element) : 0);
    return rows > 0;
  }

  function isTableBasedOverview(module) {
    const plates = overviewPlateCount(module);
    if (plates < 3) return false;
    return !moduleHasRelationsSection(module);
  }

  function isOverviewLikeModule(module, menu) {
    if (!isOverviewMenu(menu)) return false;
    if (moduleHasRelationsSection(module)) return false;
    if (moduleLooksLikeRelationships(module, menu)) return false;
    const title = String(module.titleEn || module.title || "").trim();
    if (
      /^(media|video collection|gallery|attributes|timeline|additional information|related items|related quests|related npcs|related regions|related affiliations|relationships)\b/i.test(
        title
      )
    ) {
      return false;
    }
    if ((Number(module.mediaRich) || 0) > 0) {
      return false;
    }
    if (isPropertiesModule(module) || /^(properties|details|overview)$/i.test(title)) {
      return true;
    }
    if (!isDefinitionsMenu(menu)) return false;
    if (isLocationDefinitionArticle() && overviewPlateCount(module) > 0) return true;
    if (isTableBasedOverview(module)) return true;
    return overviewHeadingCount(module) >= 5 || (Number(module.textLength) || 0) > 5000;
  }

  function usesLocationOverviewRate(module, menu) {
    if (menu != null && !isOverviewMenu(menu)) return false;
    if (moduleLooksLikeRelationships(module, menu)) return false;
    const filter = scoringEnv().placeName;
    if (filter === "no") return false;
    if (isTableBasedOverview(module)) return true;
    return filter === "yes" && overviewPlateCount(module) > 0;
  }

  function overviewRuleForSize(module) {
    return locationOverviewRule();
  }

  function locationOverviewRule() {
    return {
      id: "2.2/definitions/overview-location",
      sections: ["Overview"],
      reward: {
        raw: "20 per functional row",
        variants: [{ unit: "tableRow", min: 20, max: 20, note: "" }],
        tiers: [],
        thresholds: []
      },
      localization: {
        raw: "10 per functional row",
        variants: [{ unit: "tableRow", min: 10, max: 10, note: "" }],
        tiers: [],
        thresholds: []
      }
    };
  }

  function overviewRowFor(module) {
    return overviewRow(module);
  }

  function articleModuleRows(module, { menu, modules, candidates, domainType = "" }) {
    if (
      module.analysisMenu !== menu ||
      (module.subsections || []).some((item) => item.analysisMenu !== menu)
    ) {
      module = {
        ...module,
        analysisMenu: menu,
        subsections: (module.subsections || []).map((item) => ({ ...item, analysisMenu: menu }))
      };
    }
    const analysis = { menu, modules: modules || [module] };
    const rules = module.emptyEditor ? [] : findRulesForModule(module, candidates, analysis.modules);
    const rows = [];
    let moduleMin = 0;
    let moduleMax = 0;
    let moduleLocMin = 0;
    let moduleLocMax = 0;
    let challengeAdded = false;
    let challengeRow = null;
    let special = null;
    if (analysis.menu === "Books" && isBookContentsModule(module)) {
      special = bookContentsRows(module, analysis.modules);
    } else if (isMediaModule(module)) {
      const media = mediaModuleAmounts(module);
      special = media
        ? [
            {
              rule: mediaModuleRule(),
              key: `${module.key}|media-module`,
              quantity: media.quantity,
              reward: media.reward,
              localization: media.localization
            }
          ]
        : false;
    } else if (
      analysis.menu === "Travelers' Tales" &&
      isTravelersTalesAnthology(module)
    ) {
      special = travelersTalesRows(module);
    } else if (isQuestMenu(analysis.menu)) {
      special = questModuleRows(module, analysis.menu, candidates, analysis.modules);
      if (
        !special &&
        /^gallery$/i.test(String(module.titleEn || module.title || "").trim())
      ) {
        special = [
          decidedRow(module, "gallery.image", "quest-gallery", "Gallery", module.galleryItems || 1, "image")
        ];
      }
    } else if (
      analysis.menu === "Affiliations" &&
      /^mentions?$/i.test(String(module.titleEn || module.title || "").trim())
    ) {
      special = affiliationMentionsRows(module);
    } else if (analysis.menu === "Offering System") {
      special = offeringRows(module, candidates, analysis.modules);
    } else if (analysis.menu === "Echo") {
      special = echoRows(module);
    } else if (sectionTableFor(analysis.menu)) {
      special = tableRows(sectionTableFor(analysis.menu), module, domainType);
    } else if (isGeographyProperties(analysis.menu, module)) {
      special = geographyPropertiesRows(module);
    } else if (analysis.menu === "Teyvat's Resources") {
      special = resourcesRows(module, candidates, analysis.modules);
    } else if (
      analysis.menu === "Enemies and Monsters" ||
      analysis.menu === "Wildlife"
    ) {
      special = enemyRows(module, analysis.menu);
    } else if (
      (analysis.menu === "Weapons" || analysis.menu === "Artifacts") &&
      isRecommendedCharactersModule(module)
    ) {
      special = recommendedCharactersRows(module);
    } else if (analysis.menu === "Weapons" && isPropertiesModule(module)) {
      special = weaponsRows(module, candidates, analysis.modules);
    } else if (isDressingMenu(analysis.menu)) {
      special = dressingRows(module, analysis.menu, candidates, analysis.modules);
    } else if (isTimelineModule(module)) {
      special = [
        decidedRow(module, "quests.timeline", "timeline", "Timeline", 1)
      ].filter(Boolean);
    } else if (
      analysis.menu === "Character Archive" &&
      isRecommendationsModule(module) &&
      (module.recommendations || (module.content && module.content.recommendations))
    ) {
      special = recommendationRows(module, candidates);
    } else if (
      analysis.menu === "Character Archive" &&
      isCharacterLoreModule(module)
    ) {
      special = characterLoreRows(module);
    } else if (
      analysis.menu === "Character Archive" &&
      /^voice-over$/i.test(String(module.titleEn || "").trim())
    ) {
      special = [decidedRow(module, "characterArchive.voiceOver", "voice-over-full", "Voice-Over", 1)];
    } else if (
      isOverviewModule(module, analysis.menu) ||
      isOverviewLikeModule(module, analysis.menu)
    ) {
      special = [overviewRowFor(module, analysis.menu)].filter(Boolean);
    }

    if (special === false) {
    } else if (special && special.length) {
      for (const row of special) {
        moduleMin += row.reward.min;
        moduleMax += row.reward.max;
        moduleLocMin += row.localization.min;
        moduleLocMax += row.localization.max;
        rows.push(row);
      }
    } else {
      const subsectionRows = [];
      let cardShopRow = null;
      for (const subsection of module.subsections || []) {
        let subRules = findRulesForModule(subsection, candidates, analysis.modules);
        if (
          analysis.menu === "Action Cards" &&
          isActionCardSourceTitle(subsection.titleEn || subsection.title)
        ) {
          continue;
        }
        if (isRecommendationsModule(module)) {
          subRules = subRules.filter(
            (rule) =>
              !ruleHasSection(rule, "Icon & Description") &&
              !ruleHasSection(rule, "Attributes")
          );
        }
        if (analysis.menu === "Character Cards") {
          const challengeTitle =
            /Character Invitation Challenge|Properties-Guest Challenge/i.test(
              subsection.titleEn || subsection.title || ""
            );
          if (challengeTitle) {
            subRules = subRules.filter((rule) => !ruleHasSection(rule, "Dynamic Skin"));
          }
        }

        if (
          analysis.menu === "Affiliations" &&
          /known|известные/i.test(subsection.titleEn || subsection.title || "")
        ) {
          const quantity = subsection.dataRows || subsection.rows || 0;
          const row = sheetFlatRow(
            module,
            "2.2/nations+affiliation/relationships",
            `affiliation-members-${subsection.key}`,
            "Relationships",
            quantity,
            "relationship"
          );
          if (row) {
            moduleMin += row.reward.min;
            moduleMax += row.reward.max;
            moduleLocMin += row.localization.min;
            moduleLocMax += row.localization.max;
            subsectionRows.push({ ...row, subsection });
          }
          continue;
        }

        if (
          analysis.menu === "Character Cards" &&
          CARD_SHOP_TITLE.test(
            String(subsection.titleEn || subsection.title || "")
          )
        ) {
          const row = decidedRow(module, "characterCards.cardShop", `cc-shop-${subsection.key}`, "Shop", 1);
          if (row) {
            cardShopRow = { ...row, coveredSections: [subsection.key] };
          }
          continue;
        }

        if (analysis.menu === "NPC Archive") {
          const subTitle = String(
            subsection.titleEn || subsection.title || ""
          );
          if (/related books|связанные книги/i.test(subTitle)) {
            const row = sheetFlatRow(
              module,
              "2.2/npc/related-items-related-quests",
              `npc-related-books-${subsection.key}`,
              "Related Items",
              1
            );
            if (row) {
              moduleMin += row.reward.min;
              moduleMax += row.reward.max;
              moduleLocMin += row.localization.min;
              moduleLocMax += row.localization.max;
              subsectionRows.push({ ...row, subsection });
            }
            continue;
          }
          if (/visited worlds|посещённые миры|посещенные миры/i.test(subTitle)) {
            const quantity =
              subsection.dataRows || subsection.rows || 1;
            const row = sheetFlatRow(
              module,
              "2.2/npc/relationships",
              `npc-visited-worlds-${subsection.key}`,
              "Relationships",
              quantity,
              "relationship"
            );
            if (row) {
              moduleMin += row.reward.min;
              moduleMax += row.reward.max;
              moduleLocMin += row.localization.min;
              moduleLocMax += row.localization.max;
              subsectionRows.push({ ...row, subsection });
            }
            continue;
          }
        }

        for (const rule of subRules) {
          if (analysis.menu === "Character Cards" && isChallengeRule(rule)) {
            if (challengeAdded) {
              if (challengeRow) challengeRow.coveredSections.push(subsection.key);
              continue;
            }
            challengeAdded = true;
            const key = `${module.key}|cc-challenges`;
            const challengeRate = rateFor("2.2/character-cards/character-invitation-challenge");
            const combo = {
              id: "cc-challenges",
              sections: ["Friendly Fracas + Serious Showdown"],
              reward: { variants: [{ unit: "flat", min: challengeRate.reward, max: challengeRate.reward }] },
              localization: { variants: [{ unit: "flat", min: challengeRate.localization, max: challengeRate.localization }] }
            };
            const reward = { min: challengeRate.reward, max: challengeRate.reward };
            const localization = { min: challengeRate.localization, max: challengeRate.localization };
            moduleMin += reward.min;
            moduleMax += reward.max;
            moduleLocMin += localization.min;
            moduleLocMax += localization.max;
            challengeRow = {
              rule: combo,
              key,
              quantity: 1,
              reward,
              localization,
              subsection,
              coveredSections: [subsection.key]
            };
            subsectionRows.push(challengeRow);
            continue;
          }
          const key = `${subsection.key}|${rule.id}`;
          const media = isMediaRule(rule) ? mediaAmounts(subsection) : null;
          let quantity = media
            ? media.quantity
            : suggestQuantity(rule, subsection, null);
          let reward = media ? media.reward : amountFor(rule, quantity, false, key);
          let localization = media
            ? media.localization
            : localizationAmountFor(rule, quantity, key, module);
          if (isOverviewRule(rule)) {
            const overview = overviewRowFor(module, analysis.menu);
            if (overview) {
              quantity = overview.quantity;
              reward = overview.reward;
              localization = overview.localization;
            }
          }
          if (analysis.menu === "Books" && ruleHasSection(rule, "Text")) {
            quantity = 1;
            reward = amountFor(rule, 1, false, key);
            localization = localizationAmountFor(rule, 1, key, module);
          }
          moduleMin += reward.min;
          moduleMax += reward.max;
          moduleLocMin += localization.min;
          moduleLocMax += localization.max;
          subsectionRows.push({ rule, key, quantity, reward, localization, subsection });
        }
      }

      if (
        analysis.menu === "NPC Archive" &&
        /^genius invokation tcg stage$/i.test(
          String(module.titleEn || module.title || "").trim()
        )
      ) {
        const tcgRule = rules.find((rule) =>
          ruleHasSection(rule, "Genius Invokation TCG Stage")
        );
        const already = subsectionRows.some(
          (row) => tcgRule && row.rule && row.rule.id === tcgRule.id
        );
        if (tcgRule && !already) {
          const key = `${module.key}|${tcgRule.id}`;
          const reward = amountFor(tcgRule, 1, false, key);
          const localization = localizationAmountFor(tcgRule, 1, key, module);
          moduleMin += reward.min;
          moduleMax += reward.max;
          moduleLocMin += localization.min;
          moduleLocMax += localization.max;
          subsectionRows.push({
            rule: tcgRule,
            key,
            quantity: 1,
            reward,
            localization
          });
        }
      }

      if (subsectionRows.length) {
        rows.push(...subsectionRows);
      } else {
        for (const rule of rules) {
          if (
            analysis.menu === "NPC Archive" &&
            ruleHasSection(rule, "Shop")
          ) {
            const parts = shopParts(module);
            if (parts.length > 1) {
              for (const part of parts) {
                const key = `${module.key}|${rule.id}|${part.key}`;
                const quantity =
                  part.quantity;
                const reward = amountFor(rule, quantity, false, key);
                const localization = localizationAmountFor(
                  rule,
                  quantity,
                  key,
                  module
                );
                moduleMin += reward.min;
                moduleMax += reward.max;
                moduleLocMin += localization.min;
                moduleLocMax += localization.max;
                rows.push({
                  rule: { ...rule, sections: [part.label] },
                  key,
                  quantity,
                  reward,
                  localization
                });
              }
              continue;
            }
          }
          if (analysis.menu === "Character Cards" && isChallengeRule(rule)) {
            if (challengeAdded) continue;
            challengeAdded = true;
            const key = `${module.key}|cc-challenges`;
            const challengeRate = rateFor("2.2/character-cards/character-invitation-challenge");
            const combo = {
              id: "cc-challenges",
              sections: ["Friendly Fracas + Serious Showdown"],
              reward: { variants: [{ unit: "flat", min: challengeRate.reward, max: challengeRate.reward }] },
              localization: { variants: [{ unit: "flat", min: challengeRate.localization, max: challengeRate.localization }] }
            };
            const reward = { min: challengeRate.reward, max: challengeRate.reward };
            const localization = { min: challengeRate.localization, max: challengeRate.localization };
            moduleMin += reward.min;
            moduleMax += reward.max;
            moduleLocMin += localization.min;
            moduleLocMax += localization.max;
            rows.push({ rule: combo, key, quantity: 1, reward, localization });
            continue;
          }
          const key = `${module.key}|${rule.id}`;
          const media = isMediaRule(rule) ? mediaAmounts(module) : null;
          let quantity = media
            ? media.quantity
            : suggestQuantity(rule, module, null);
          let reward = media ? media.reward : amountFor(rule, quantity, false, key);
          let localization = media
            ? media.localization
            : localizationAmountFor(rule, quantity, key, module);
          if (isOverviewRule(rule)) {
            const overview = overviewRowFor(module, analysis.menu);
            if (overview) {
              quantity = overview.quantity;
              reward = overview.reward;
              localization = overview.localization;
            }
          }
          if (analysis.menu === "Books" && ruleHasSection(rule, "Text")) {
            quantity = 1;
            reward = amountFor(rule, 1, false, key);
            localization = localizationAmountFor(rule, 1, key, module);
          }
          moduleMin += reward.min;
          moduleMax += reward.max;
          moduleLocMin += localization.min;
          moduleLocMax += localization.max;
          rows.push({ rule, key, quantity, reward, localization });
        }
      }

      if (
        cardShopRow &&
        !rows.some((row) => row && ruleHasSection(row.rule, "Shop"))
      ) {
        moduleMin += cardShopRow.reward.min;
        moduleMax += cardShopRow.reward.max;
        moduleLocMin += cardShopRow.localization.min;
        moduleLocMax += cardShopRow.localization.max;
        rows.push(cardShopRow);
      }

      if (
        analysis.menu === "Action Cards" &&
        String(module.id) === "56" &&
        !rows.some((row) => ruleHasSection(row.rule, "Shop"))
      ) {
        const shop = actionCardShopRow(module);
        if (shop) {
          moduleMin += shop.reward.min;
          moduleMax += shop.reward.max;
          moduleLocMin += shop.localization.min;
          moduleLocMax += shop.localization.max;
          rows.push(shop);
        }
      }

      if (analysis.menu === "Action Cards" && String(module.id) === "56") {
        const count = actionCardRelatedCount(module);
        if (count) {
          const existing = rows.find((row) =>
            ruleHasSection(row.rule, "Related Cards")
          );
          const reward = { min: 20 * count, max: 20 * count };
          const localization = { min: 10 * count, max: 10 * count };
          if (existing) {
            moduleMin += reward.min - existing.reward.min;
            moduleMax += reward.max - existing.reward.max;
            moduleLocMin += localization.min - existing.localization.min;
            moduleLocMax += localization.max - existing.localization.max;
            existing.quantity = count;
            existing.reward = reward;
            existing.localization = localization;
          } else {
            moduleMin += reward.min;
            moduleMax += reward.max;
            moduleLocMin += localization.min;
            moduleLocMax += localization.max;
            rows.push({
              rule: {
                id: "ac-related",
                sections: ["Related Cards"],
                reward: {
                  variants: [{ unit: "table", min: 20, max: 20 }]
                },
                localization: {
                  variants: [{ unit: "table", min: 10, max: 10 }]
                }
              },
              key: `${module.key}|ac-related`,
              quantity: count,
              reward,
              localization
            });
          }
        }
      }

      if (analysis.menu === "Card Box") {
        for (const row of cardBoxDetailsRows(module)) {
          if (rows.some((existing) => ruleHasSection(existing.rule, row.rule.sections[0]))) {
            continue;
          }
          moduleMin += row.reward.min;
          moduleMax += row.reward.max;
          moduleLocMin += row.localization.min;
          moduleLocMax += row.localization.max;
          rows.push(row);
        }
      }

      if (
        analysis.menu === "Character Cards" &&
        /^(properties|details|подробности)$/i.test(
          String(module.titleEn || module.title || "").trim()
        ) &&
        !rows.some((row) => ruleHasSection(row.rule, "Dynamic Skin")) &&
        moduleHasDynamicSkin(module)
      ) {
        const row = decidedRow(module, "2.2/character-cards/properties-dynamic-skin", "cc-dynamic-skin", "Properties-Dynamic Skin", 1);
        if (row) {
          moduleMin += row.reward.min;
          moduleMax += row.reward.max;
          moduleLocMin += row.localization.min;
          moduleLocMax += row.localization.max;
          rows.push(row);
        }
      }

      if (isContainerModule(module) && rows.some((row) => row.subsection)) {
        for (const subsection of module.subsections || []) {
          if (!contentHasData(subsection.content)) continue;
          const title = subsection.titleEn || subsection.title || "";
          const name = normalise(title);
          const covered = rows.some(
            (row) =>
              row.subsection === subsection ||
              (row.coveredSections || []).includes(subsection.key) ||
              (row.rule &&
                (row.rule.sections || []).some((section) => {
                  const label = normalise(section);
                  return Boolean(label) && (name.includes(label) || label.includes(name));
                }))
          );
          if (covered) continue;
          if (analysis.menu === "Action Cards" && isActionCardSourceTitle(title)) continue;
          const row = baseEditRow(subsection);
          if (!row) continue;
          moduleMin += row.reward.min;
          moduleMax += row.reward.max;
          moduleLocMin += row.localization.min;
          moduleLocMax += row.localization.max;
          rows.push({ ...row, subsection });
        }
      }
    }
    return { rows, min: moduleMin, max: moduleMax, locMin: moduleLocMin, locMax: moduleLocMax };
  }

  function checklistScope(rows) {
    if (!rows || !rows.length) return null;
    const first = rows[0];
    return {
      kind: first.kind,
      sheet: first.sheet,
      scope: first.scope,
      rows
    };
  }

  function setModuleCap(module, capsEntry, menuCaps) {
    const entryRow =
      capsEntry && capsEntry.modules
        ? capsEntry.modules.find((row) => String(row[0]) === String(module.id))
        : null;
    const menuRow =
      !entryRow && menuCaps.length
        ? menuCaps.find((row) => normalise(row[1]) === normalise(module.title))
        : null;
    const [first, add, error, unpublished] = entryRow
      ? entryRow.slice(2, 6)
      : menuRow
        ? menuRow.slice(3, 7)
        : [];
    module.cap = entryRow || menuRow ? { first, add, error, unpublished } : null;
    return entryRow || menuRow || null;
  }

  function moduleIsPresent(module, rows, min) {
    if (!module) return false;
    if (rows && rows.length) return true;
    if (Number(min) > 0) return true;
    return moduleHasContent(module);
  }

  function isAttributesTitle(...titles) {
    return titles.some((title) =>
      /^(attributes|характеристики|атрибуты)$/i.test(String(title || "").trim())
    );
  }

  const PLACE_NAME_FILTERS = new Set([
    "название места",
    "place name",
    "place names",
    "location",
    "locations"
  ]);

  function pageHasPlaceNameFilter(page) {
    const filters = page && page.filter_values;
    if (!filters) return false;
    for (const group of Object.values(filters)) {
      for (const type of (group && group.value_types) || []) {
        if (!type) continue;
        if (String(type.mi18n_key || "") === "filter_3022") return true;
        if (PLACE_NAME_FILTERS.has(String(type.value || "").trim().toLowerCase())) {
          return true;
        }
      }
    }
    return false;
  }

  function documentShowsPlaceNameFilter(doc) {
    if (!doc) return false;
    for (const node of doc.querySelectorAll(
      ".detail-header-common-tag .c-entry-tag-item, .c-entry-tag-item, [class*='entry-tag-item']"
    )) {
      if (PLACE_NAME_FILTERS.has((node.textContent || "").trim().toLowerCase())) {
        return true;
      }
    }
    return false;
  }

  function pageHasOtherFilter(page) {
    const filters = page && page.filter_values;
    if (!filters) return false;
    for (const group of Object.values(filters)) {
      for (const type of (group && group.value_types) || []) {
        if (!type) continue;
        const key = String(type.mi18n_key || "").trim();
        const value = String(type.value || "").trim();
        if (!key && !value) continue;
        if (key === "filter_3022") continue;
        if (PLACE_NAME_FILTERS.has(value.toLowerCase())) continue;
        return true;
      }
    }
    return false;
  }

  function englishReference(page) {
    const names = {};
    const html = {};
    (page.modules || []).forEach((module) => {
      const id = String(module.id || "");
      names[id] = module.name || "";
      let markup = "";
      for (const component of module.components || []) {
        if (component.component_id !== "customize") continue;
        const payload = parseComponentData(component);
        if (payload && typeof payload.data === "string") markup += payload.data;
      }
      if (markup) html[id] = markup;
    });
    return { page, names, html, menu: page.menu_name || "" };
  }

  function auditView({ env, data, english: reference = null, englishKey = "", checklist = null, specialLore = false, auditTypes = {}, auditScores = {} }) {
    return collectSectionFlags(() => auditViewRun({ env, data, reference, englishKey, checklist, specialLore, auditTypes, auditScores }));
  }

  function auditViewRun({ env, data, reference, englishKey, checklist, specialLore, auditTypes, auditScores }) {
    const oldPage = data.oldPage || { modules: [], desc: "", version: "0" };
    const newPage = data.newPage || { modules: [], desc: "", version: "0" };
    const scoreConfig = data.scores || [];
    const entryId = data.entryId || (newPage && newPage.id) || (oldPage && oldPage.id) || "";
    const english = reference && englishKey === entryId ? reference : null;
    const rawMenu = newPage.menu_name || oldPage.menu_name || "";
    const menu =
      (english && english.menu && (translateMenu(english.menu) || english.menu)) ||
      translateMenu(rawMenu) ||
      rawMenu;
    const oldModules = new Map((oldPage.modules || []).map((module) => [String(module.id), module]));
    const newModules = new Map((newPage.modules || []).map((module) => [String(module.id), module]));
    const ids = new Set([
      ...newModules.keys(),
      ...oldModules.keys(),
      ...scoreConfig.map((item) => String(item.module_id))
    ]);

    const firstFill = !oldPage.modules || !oldPage.modules.length || String(oldPage.version) === "0";
    const selfScores =
      (data.audit &&
        data.audit.audit_scores &&
        data.audit.audit_scores.self_score &&
        data.audit.audit_scores.self_score.module_scores) ||
      [];
    const selfAbstract = selfScores.find((item) => String(item.module_id) === "0");
    const selfAbstractScore = selfAbstract ? Number(selfAbstract.score && selfAbstract.score.score) || 0 : 0;

    const cards = new Map();
    const entries = [];
    for (const id of ids) {
      const oldModule = oldModules.get(id) || null;
      const newModule = newModules.get(id) || null;
      const config = scoreConfig.find((item) => String(item.module_id) === id) || null;
      const kind = moduleKind(newModule || oldModule || { components: [] });
      const oldContent = firstFill ? emptyContent() : id === "0" ? descContent(oldPage.desc) : extractContent(oldModule);
      const newContent = id === "0" ? descContent(newPage.desc) : extractContent(newModule);
      oldContent.textLen = oldContent.text.length;
      newContent.textLen = newContent.text.length;
      const delta = diffContent(oldContent, newContent, id === "0" ? "list" : kind);
      const shown = newModule || oldModule;
      const name = auditModuleName(shown, config);
      const englishName = english
        ? englishReferenceForModule({ id: String((shown && shown.id) || ""), title: name }, english).name
        : "";
      const component = (((shown && shown.components) || [])[0] || {}).component_id || "";
      const names = { key: `audit-${id}`, id, title: name, titleEn: moduleEnglishTitle(name, component, englishName) };
      const module = scoringModuleFromApi(newModule, { ...names, content: id === "0" ? newContent : null });
      const old = scoringModuleFromApi(firstFill ? null : oldModule, {
        ...names,
        content: id === "0" || firstFill ? oldContent : null
      });
      if (id === "0" && !firstFill) {
        module.signature = pageSignature(newPage);
        old.signature = pageSignature(oldPage);
      }
      const changed = hasAnyDelta(delta) || (id === "0" && !firstFill && module.signature !== old.signature);
      entries.push({
        module,
        base: scoringBaseFromApi(old, module),
        unpaid: !changed && !firstFill,
        hold:
          id === "0" && !changed && selfAbstractScore > 0
            ? setItemRows({ delta }, [
                decidedRow(module, "base.abstract", "abstract-change", "Icons & Description", 1)
              ])
            : null
      });
      cards.set(module.key, {
        id,
        name,
        nameEn: names.titleEn,
        components: ((shown || {}).components || []).map((item) => item.component_id),
        config,
        delta
      });
    }
    const result = scoreArticle({
      env,
      menu,
      modules: (newPage.modules || []).map((item) => {
        const name = String(item.name || "").trim();
        return { key: `audit-${item.id}`, title: name, titleEn: englishSectionName(name) };
      }),
      entries,
      checklist,
      specialLore,
      firstFill,
      domainType: menu === "Domain" ? domainTypeForPage(newPage, oldPage) : ""
    });

    const special = specialLore;
    const rows = result.modules.map((item) => {
      if (item.module.virtual) {
        const id = "checklist-game-mechanics";
        return {
          id,
          name: item.module.title,
          nameEn: item.module.titleEn,
          components: [],
          config: null,
          delta: diffContent(emptyContent(), emptyContent(), "custom"),
          sectionRows: [],
          type: "AddNewContent",
          suggested: item.min,
          localization: item.locMin,
          specialLoreWords: 0,
          checklist: true,
          score: auditScores[id] != null ? Number(auditScores[id]) || 0 : item.min
        };
      }
      const card = cards.get(item.module.key);
      const id = card.id;
      const scored = !item.entry.unpaid;
      let type = auditTypes[id] || chooseAuditType(card.delta, { firstFill });
      const suggested = scored ? item.min : suggestAuditScore(type, card.delta, card.config);
      if (id === "0" && auditTypes[id] == null && (hasAnyDelta(card.delta) || selfAbstractScore > 0)) {
        type = "AddNewContent";
      }
      if (scored && suggested > 0 && type === "Non") type = "AddNewContent";
      const score = auditScores[id] != null ? Number(auditScores[id]) : suggested;
      return {
        ...card,
        sectionRows: scored ? auditBreakdown(item.rows, card.delta || {}, item.module) : [],
        editRows: scored ? item.rows : null,
        scoringModule: scored ? item.module : null,
        type,
        suggested,
        localization: suggested > 0 ? Math.min(scored ? item.locMin : 0, suggested) : 0,
        specialLoreWords: special ? item.loreWords || 0 : 0,
        score: Math.max(0, Number(score) || 0)
      };
    });
    rows.sort((a, b) => {
      const aNum = Number(a.id);
      const bNum = Number(b.id);
      if (Number.isFinite(aNum) && Number.isFinite(bNum)) return aNum - bNum;
      return String(a.id).localeCompare(String(b.id));
    });

    return {
      rows,
      total: roundReward(rows.reduce((sum, row) => sum + row.score, 0)),
      warnings: result.warnings,
      firstFill,
      oldPage,
      newPage,
      entryName: newPage.name || oldPage.name || "",
      entryId: data.entryId
    };
  }

  function editorView({ env, analysis, draftPage, basePage, staff = {}, english = null, checklist = null, specialLore = false }) {
    return collectSectionFlags(() => editorViewRun({ env, analysis, draftPage, basePage, staff, english, checklist, specialLore }));
  }

  function editorViewRun({ env, analysis, draftPage, basePage, staff, english, checklist, specialLore }) {
    const byKey = (page) => new Map(apiPageModules(page, english).map((module) => [module.key, module]));
    const baseModules = byKey(basePage);
    const staffModules = byKey({
      desc: staff[0] ? staff[0].desc : "",
      modules: Object.entries(staff).filter(([id]) => id !== "0").map(([, module]) => module)
    });
    const firstFill = !publishedPageHasContent(basePage);
    const entries = analysis.modules.map((module) => {
      const old = staffModules.get(module.key) || baseModules.get(module.key);
      const base = old ? scoringBaseFromApi(old, module) : emptyScoringBase();
      const changed =
        hasAnyDelta(cachedDiffUnits(base.content, module.content || emptyContent(), editorKind(module))) ||
        Boolean(module.signature && module.signature !== base.signature);
      return { module, base, unpaid: !changed && !firstFill };
    });
    const result = scoreArticle({
      env,
      menu: analysis.menu,
      modules: analysis.modules,
      entries,
      checklist,
      specialLore,
      firstFill,
      domainType:
        analysis.menu === "Domain"
          ? domainTypeForPage(draftPage, basePage, english && english.page)
          : ""
    });
    const modules = result.modules.filter(
      (item) =>
        item.rows.length ||
        item.min ||
        (item.changed && hasAnyDelta(item.delta) && moduleLoreKind({ module: item.module }, analysis.menu))
    );
    return { ...result, analysis, modules };
  }

  function rulesData(rules, caps, checklist, checklistMeta = null) {
    return {
      version: rules.version,
      menus: rules.menus || {},
      rules: rules.rules || [],
      content: (rules.rules || []).filter(
        (rule) =>
          rule.table === "basic" ||
          rule.table === "featured" ||
          rule.table === "domain"
      ),
      caps,
      checklist: (checklist && checklist.by_entry) || {},
      checklistMeta
    };
  }

  function menuFromBreadcrumb(doc) {
    const text = (node) => (node ? node.innerText || node.textContent || "" : "");
    const editorCategory = doc.querySelector(".et-menu-type-value, [class*='menu-type-value']");
    if (editorCategory) {
      const value = text(editorCategory).split("/")[0].trim();
      if (value) {
        const translated = translateMenu(value);
        if (translated) return translated;
      }
    }
    const crumb = doc.querySelector("[class*='bread'], [class*='crumb']");
    if (!crumb) return "";
    const parts = text(crumb)
      .split("/")
      .map((part) => part.trim())
      .filter(Boolean)
      .filter((part) => !/^home$/i.test(part));
    return parts.length >= 2 ? translateMenu(parts[parts.length - 2]) : "";
  }

  function articleAnalysis({ entryId, page, english, caps, pageMenu = "", breadcrumbMenu = () => "", menuOverride = "" }) {
    caps = caps || {};
    const capsEntry = entryId && caps.entries ? caps.entries[entryId] : null;
    const englishRaw = english ? english.menu : "";
    const englishMenu = englishRaw ? translateMenu(englishRaw) || englishRaw : "";
    const detectedMenu =
      (capsEntry && capsEntry.menu) ||
      englishMenu ||
      translateMenu(breadcrumbMenu()) ||
      (pageMenu && (translateMenu(pageMenu) || pageMenu)) ||
      "";
    const menu = menuOverride || detectedMenu;
    const menuCaps = (caps.menu_sections || []).filter((row) => row[0] === menu);
    const modules = page ? apiPageModules(page, english) : [];
    for (const module of modules) {
      setModuleCap(module, capsEntry, menuCaps);
      module.analysisMenu = menu;
      for (const subsection of module.subsections || []) subsection.analysisMenu = menu;
    }
    return {
      entryId,
      title: (page && page.name) || (capsEntry && capsEntry.name) || "",
      menu,
      detectedMenu,
      modules,
      capsEntry
    };
  }

  function placeNameState(pages, domShows, strict) {
    let known = false;
    let other = false;
    for (const page of pages) {
      if (!page || !page.filter_values) continue;
      known = true;
      if (pageHasPlaceNameFilter(page)) return "yes";
      if (pageHasOtherFilter(page)) other = true;
    }
    if (domShows()) return "yes";
    if (known && other) return "no";
    if (known && strict) return "no";
    return "unknown";
  }

  function filterIdsOf(pages) {
    const ids = new Set();
    for (const page of pages) {
      const filters = page && page.filter_values;
      if (!filters) continue;
      for (const group of Object.values(filters)) {
        for (const type of (group && group.value_types) || []) {
          if (type && type.id != null) ids.add(String(type.id));
        }
      }
    }
    return ids;
  }

  function domainTypeFor(analysis, pages) {
    for (const page of pages) {
      const type = DOMAIN.typeFromPage(page);
      if (type) return type;
    }
    const text = ((analysis && analysis.modules) || [])
      .filter((module) => isAttributesTitle(module.titleEn, module.title))
      .map((module) => (module.content && module.content.text) || "")
      .join("\n");
    return DOMAIN.typeFromText(text);
  }

  function articleView({ env, analysis, checklist, include = {}, mode = { useRules: true }, specialLore = false, isStaff = () => false, pages = [] }) {
    return collectSectionFlags(() => {
      const entries = analysis.modules.map((module) => {
        const included = include[module.key] !== false;
        const paid = included && !isStaff(module) && moduleHasContent(module);
        return {
          module,
          base: emptyScoringBase(),
          unpaid: !paid,
          hold: paid && !mode.useRules ? setItemRows({ delta: null }, [decidedRow(module, "base.errorMode", "mode-fixed", mode.label, 1)]) : null
        };
      });
      const result = scoreArticle({
        env,
        menu: analysis.menu,
        modules: analysis.modules,
        entries,
        checklist,
        specialLore,
        firstFill: true,
        domainType: analysis.menu === "Domain" ? domainTypeFor(analysis, pages) : ""
      });
      const modules = result.modules.filter((item) =>
        result.wholeArticle ? item.checklist : moduleIsPresent(item.module, item.rows, item.min)
      );
      for (const item of modules) item.included = include[item.module.key] !== false;
      return { ...result, modules };
    });
  }

  function rowFigures(rule, computed, translated) {
    return {
      name: (rule.sections || []).join(" / ") || rule.heading || rule.id,
      points: translated && computed.localization ? computed.localization : computed.reward,
      loc: computed.localization || { min: 0, max: 0 }
    };
  }

  function articleViewSnapshot(view, translation = {}) {
    const number = (value) => Number(value) || 0;
    const rows = [];
    for (const item of view.modules) {
      const translated = translation[item.module && item.module.key] === true;
      for (const row of item.rows) {
        const figures = rowFigures(row.rule, row, translated);
        rows.push({
          module: String(item.module.title || "").trim(),
          included: item.included !== false,
          name: String(figures.name || "").trim(),
          ruleId: row.rule && row.rule.id != null ? String(row.rule.id) : "",
          qty: number(row.quantity),
          min: number(figures.points && figures.points.min),
          max: number(figures.points && figures.points.max),
          locMin: number(figures.loc.min),
          locMax: number(figures.loc.max)
        });
      }
    }
    const totals = {};
    if (view.anyTranslation) totals.sum = { min: number(view.mixedMin), max: number(view.mixedMax) };
    totals.orig = { min: number(view.totalMin), max: number(view.totalMax) };
    totals.loc = { min: number(view.localizationMin), max: number(view.localizationMax) };
    const unrecognized = (view.sectionFlags || []).map(
      (flag) => `«${flag.title}»${flag.module ? ` (${flag.module})` : ""}`
    );
    return { rows, totals, ...(unrecognized.length ? { unrecognized } : {}) };
  }

  const LIST_HIDDEN_FIELDS = /^(id|ep_?id|icon|icon_url|img|image|url|talent_img|artifactPos|amount|audios?|menu_?id)$/i;

  const LIST_VOLATILE_FIELDS = /^(id|icon|icon_url|img|image|url|talent_img)$/i;

  const STORY_TITLES = new Set(["câu chuyện", "histoire", "história", "historia", "kisah"]);

  function apiPageModules(page, english) {
    const modules = [];
    const desc = descContent(page.desc);
    if (desc.text) {
      modules.push({
        ...scoringModuleFromApi(null, { key: "0", id: "0", title: "Abstract", titleEn: "Icons & Description", content: desc }),
        abstract: true,
        signature: pageSignature(page)
      });
    }
    for (const apiModule of page.modules || []) {
      const id = String(apiModule.id);
      const title = String(apiModule.name || "").trim() || `${t("audit.module", "Модуль")} ${id}`;
      const englishName = english ? englishReferenceForModule({ id, title }, english).name : "";
      const component = ((apiModule.components || [])[0] || {}).component_id || "";
      const module = scoringModuleFromApi(apiModule, {
        key: id,
        id,
        title,
        titleEn: moduleEnglishTitle(title, component, englishName)
      });
      const html = (apiModule.components || [])
        .filter((item) => item.component_id === "customize")
        .map((item) => (parseComponentData(item) || {}).data)
        .filter((data) => typeof data === "string")
        .join("");
      if (html) module.customHtml = html;
      modules.push(module);
    }
    return modules;
  }

  function canonicalData(value) {
    if (typeof value === "string") {
      const embedded = value.match(/^\$(\[.*\])\$$/s);
      if (embedded) {
        try {
          return canonicalData(JSON.parse(embedded[1]));
        } catch {}
      }
      return value;
    }
    if (typeof value === "number" || typeof value === "boolean") return String(value);
    if (Array.isArray(value)) {
      return value.flatMap((entry) => {
        const item = canonicalData(entry);
        return Array.isArray(item) ? item : [item];
      });
    }
    if (value && typeof value === "object") {
      const out = {};
      for (const key of Object.keys(value).sort()) {
        if (LIST_VOLATILE_FIELDS.test(key)) continue;
        const item = canonicalData(value[key]);
        if (item == null || item === "") continue;
        out[key] = item;
      }
      return out;
    }
    return value;
  }

  function countMentionRowsInDoc(doc) {
    return countMentionRowsInElement(doc);
  }

  function descContent(desc) {
    const html = String(desc || "");
    const text = html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
    return { ...emptyContent(), text, rawLength: html.length, textLen: text.length };
  }

  function englishReferenceForModule(module, reference) {
    if (!reference || !module) return { name: "", markup: "" };
    const id = String(module.id || "");
    const name = (id && reference.names && reference.names[id]) || "";
    const markup = (id && reference.html && reference.html[id]) || "";
    const canonical = normalise(englishSectionName(module.titleEn || module.title || ""));
    if (name && normalise(englishSectionName(name)) === canonical) return { name, markup };
    const title = String(module.title || "").trim();
    if (title && translateModule(title) !== title) return { name: "", markup: "" };
    return { name, markup };
  }

  function extractContent(module) {
    const content = emptyContent();
    if (!module) return content;
    content.source = "api";
    const textParts = [];
    for (const component of module.components || []) {
      const payload = parseComponentData(component);
      const dataLength = payloadLength(component, payload);
      content.rawLength += dataLength;
      if (!payload) continue;

      if (component.component_id === "gallery_character") {
        if (payload.pic) content.images.push(payload.pic);
        for (const item of payload.list || []) {
          const entry = {
            key: item.key || "",
            img: item.img || "",
            desc: plainText(item.imgDesc)
          };
          content.items.push(entry);
          if (entry.img) content.images.push(entry.img);
          if (entry.desc) {
            textParts.push(entry.desc);
            content.blocks.push(entry.desc);
          }
        }
        continue;
      }

      if (component.component_id === "baseInfo") {
        for (const item of payload.list || []) {
          const values = canonicalData(item.value || []);
          content.items.push({
            key: item.key || "",
            value: JSON.stringify(values)
          });
          const valueText = (Array.isArray(values) ? values : [values])
            .map((value) =>
              typeof value === "string"
                ? value.replace(/<[^>]*>/g, " ")
                : String((value && (value.name || value.title)) || "")
            )
            .join(" ")
            .replace(/\s+/g, " ")
            .trim();
          if (valueText) {
            textParts.push(valueText);
            content.blocks.push(valueText);
          }
        }
        continue;
      }

      if (component.component_id === "artifact_list" && !Array.isArray(payload.list)) {
        for (const [key, piece] of Object.entries(payload)) {
          if (!piece || typeof piece !== "object") continue;
          content.items.push({ key, value: JSON.stringify(piece) });
          const text = listItemText(piece);
          if (!text) continue;
          textParts.push(text);
          content.blocks.push(text);
        }
        continue;
      }

      if (component.component_id === "video_collection") {
        for (const group of (payload.list || [])) {
          for (const video of (group && group.videos) || []) {
            const url = String((video && (video.url || video.src)) || "").trim();
            if (url) content.videos.push(url);
          }
        }
        continue;
      }

      if (typeof payload.data === "string" && payload.data) {
        const units = htmlUnits(payload.data);
        content.images.push(...units.images);
        content.entries.push(...units.entries);
        content.headings.push(...units.headings);
        content.links.push(...units.links);
        content.videos.push(...units.videos);
        content.blocks.push(...units.blocks);
        content.sections.push(...htmlSections(payload.data));
        content.recommendations = recommendationKeysFromHtml(payload.data) || content.recommendations;
        content.tables += units.tables;
        content.linkedTables += units.linkedTables || 0;
        content.linkedRows += units.linkedRows || 0;
        content.rows += units.rows;
        content.dataRows += units.dataRows || 0;
        content.relationshipRows += units.relationshipRows || 0;
        content.mediaRich += units.mediaRich || 0;
        content.mediaLink += units.mediaLink || 0;
        if (/mention|упоминан/i.test(module.name || "")) {
          content.mentionRows += units.mentionRows;
        }
        if (units.text) textParts.push(units.text);
        continue;
      }

      if (Array.isArray(payload.list)) {
        if (component.component_id === "textual_research") {
          content.additionalEntries = payload.list.length;
          for (const item of payload.list) {
            const title = plainText(item.title || item.name || "");
            const desc = plainText(item.desc || item.text || item.content || "");
            content.items.push({ key: title, value: desc });
            if (title) textParts.push(title);
            if (desc) {
              textParts.push(desc);
              content.blocks.push(desc);
            }
          }
          continue;
        }
        content.rawLength -= dataLength;
        for (const item of payload.list) {
          const value = listItemIdentity(item);
          content.rawLength += value.length;
          content.items.push({
            key: (item && typeof item === "object" && item.key) || "",
            value
          });
          const text = listItemText(item);
          if (!text) continue;
          textParts.push(text);
          content.blocks.push(text);
        }
      }
    }
    content.imageCount = content.images.length;
    content.videoCount = content.videos.length;
    content.text = textParts.join(" ").replace(/\s+/g, " ").trim();
    content.textLen = content.text.length;
    return content;
  }

  function htmlSections(html) {
    const doc = new DOMParser().parseFromString(html || "", "text/html");
    const split = splitAtHeadings(doc.body);
    const sections = [];
    for (const section of split) {
      if (!section.title) continue;
      const units = htmlUnits(sectionFragment(doc.body, split, section.index).innerHTML);
      sections.push({
        title: section.title,
        titleEn: englishSectionName(section.title),
        occurrence: section.occurrence,
        ...units,
        items: [],
        textLen: units.text.length
      });
    }
    return sections;
  }

  function htmlUnits(html) {
    const doc = new DOMParser().parseFromString(html || "", "text/html");
    const blocks = [...doc.querySelectorAll("p, h1, h2, h3, h4, li, td, th, div")]
      .filter((element) => !element.querySelector("p, h1, h2, h3, h4, li, td, th, div"))
      .map((element) => (element.textContent || "").replace(/\s+/g, " ").trim())
      .filter(Boolean);
    const media = mediaEntriesInElement(doc);
    return {
      text: (doc.body.textContent || "").replace(/\s+/g, " ").trim(),
      mediaRich: media.rich,
      mediaLink: media.link,
      blocks,
      images: [...doc.querySelectorAll("img, custom-image")]
        .map((image) => image.getAttribute("src") || image.getAttribute("url"))
        .filter(Boolean),
      entries: [...doc.querySelectorAll("custom-entry")].map((entry) => ({
        name: entry.getAttribute("name") || "",
        amount: entry.getAttribute("amount") || "",
        epid: entry.getAttribute("epid") || ""
      })),
      headings: [...doc.querySelectorAll("h1,h2,h3,h4")]
        .map((heading) => (heading.textContent || "").trim())
        .filter(Boolean),
      links: [...doc.querySelectorAll("a[href]")]
        .map((link) => link.getAttribute("href"))
        .filter((href) => href && !href.startsWith("#")),
      videos: [...doc.querySelectorAll("iframe[src], video[src]")]
        .map((node) => node.getAttribute("src"))
        .filter(Boolean),
      tables: doc.querySelectorAll("table").length,
      linkedTables: linkedTableCount(doc),
      linkedRows: linkedRowCount(doc),
      rows: doc.querySelectorAll("tr").length,
      dataRows: tableDataRows(doc),
      relationshipRows: relationshipRowsInElement(doc),
      mentionRows: countMentionRowsInDoc(doc)
    };
  }

  function listItemIdentity(item) {
    let value = canonicalData(item);
    if (Array.isArray(value) && value.length === 1) value = value[0];
    return typeof value === "string" ? value : JSON.stringify(value);
  }

  function listItemText(item) {
    const parts = [];
    const visit = (value, field) => {
      if (value == null || (field && LIST_HIDDEN_FIELDS.test(field))) return;
      if (typeof value === "string") {
        const embedded = value.match(/^\$(\[.*\])\$$/s);
        if (embedded) {
          try {
            visit(JSON.parse(embedded[1]), "");
            return;
          } catch {}
        }
        if (/^(https?:)?\/\//i.test(value.trim())) return;
        const text = plainText(value);
        if (text) parts.push(text);
        return;
      }
      if (Array.isArray(value)) {
        value.forEach((entry) => visit(entry, ""));
        return;
      }
      if (typeof value === "object") {
        for (const [key, entry] of Object.entries(value)) visit(entry, key);
      }
    };
    visit(item, "");
    return parts.join(" ").replace(/\s+/g, " ").trim();
  }

  function moduleEnglishTitle(title, component, englishName) {
    const text = String(title || "").trim();
    if (component === "customize" && STORY_TITLES.has(text.toLowerCase())) return "Lore";
    const known = translateModule(text);
    if (known && known !== text) return known;
    return englishSectionName(englishName || text);
  }

  function pageSignature(page) {
    const filters = [];
    for (const [key, group] of Object.entries((page && page.filter_values) || {})) {
      const types = (group && group.value_types) || [];
      const values = types.length
        ? types.map((type) => String((type && (type.id || type.value)) || ""))
        : ((group && group.values) || []).map(String);
      for (const value of values) if (value) filters.push(`${key}=${value}`);
    }
    return JSON.stringify([filters.sort(), String((page && page.icon_url) || "")]);
  }

  function payloadLength(component, payload) {
    if (payload == null) return String(component.data || "").length;
    if (typeof payload === "string") return payload.length;
    const keys = Object.keys(payload);
    if (keys.length === 1 && typeof payload.data === "string") return payload.data.length;
    return JSON.stringify(canonicalData(payload)).length;
  }

  function plainText(value) {
    return String(value == null ? "" : value)
      .replace(/<[^>]*>/g, " ")
      .replace(/&nbsp;/gi, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function recommendationKeysFromHtml(html) {
    if (!html || !/custom-entry|<h[1-4]/i.test(html)) return null;
    return recommendationKeys(new DOMParser().parseFromString(html, "text/html").body);
  }

  function scoringModuleFromApi(apiModule, { key, id, title, titleEn, content }) {
    const moduleContent = content || (apiModule ? extractContent(apiModule) : emptyContent());
    const subsections = [];
    for (const component of (apiModule && apiModule.components) || []) {
      const payload = parseComponentData(component);
      if (!payload || typeof payload.data !== "string" || !payload.data) continue;
      const doc = new DOMParser().parseFromString(payload.data, "text/html");
      subsections.push(...buildSubsections(doc.body, key));
    }
    const element = apiModuleElement(apiModule);
    const headings = moduleContent.headings || [];
    return {
      key,
      id,
      title,
      titleEn,
      components: (apiModule && apiModule.components) || [],
      element,
      content: moduleContent,
      subsections,
      headings,
      headingCount: headings.length,
      relationshipRows: moduleContent.relationshipRows || 0,
      tables: moduleContent.tables || 0,
      linkedTables: moduleContent.linkedTables || 0,
      linkedRows: moduleContent.linkedRows || 0,
      dataRows: moduleContent.dataRows || 0,
      rows: moduleContent.rows || 0,
      textLength: (moduleContent.text || "").length,
      images: (moduleContent.images || []).length,
      gifs: (moduleContent.images || []).filter((url) => /\.gif(?:[?#]|$)/i.test(String((url && (url.url || url.src)) || url || ""))).length,
      galleryItems: (moduleContent.items || []).length,
      mediaRich: moduleContent.mediaRich || 0,
      mediaLink: moduleContent.mediaLink || 0,
      videos: moduleContent.videoCount || (moduleContent.videos || []).length,
      mentionRows: moduleContent.mentionRows || 0,
      additionalEntries: moduleContent.additionalEntries || 0,
      recommendations: moduleContent.recommendations || null,
      skills: apiModule && (apiModule.components || []).some((item) => item.component_id === "talent")
        ? (moduleContent.items || []).length
        : 0,
      sections: headings.length,
      signature: "",
      abstract: String(id) === "0"
    };
  }

  function auditBreakdown(editRows, delta, module) {
    if (!editRows || !editRows.length) return [];
    const sections = new Map((delta.sections || []).map((section) => [normalise(section.title || ""), section]));
    const byKey = new Map(((module && module.subsections) || []).map((item) => [item.key, item]));
    const sectionOf = (row) => {
      if (row.subsection) return row.subsection;
      const key =
        rowSectionKey(row) ||
        String(row.group || "")
          .split("|")
          .find((part) => part.includes("::")) ||
        "";
      if (byKey.has(key)) return byKey.get(key);
      const singular = (value) => normalise(value || "").replace(/s$/, "");
      const ruleName = singular((row.rule && row.rule.sections && row.rule.sections[0]) || "");
      return (
        (delta.sections || []).find(
          (section) => ruleName && singular(section.titleEn || englishSectionName(section.title || "")) === ruleName
        ) || null
      );
    };
    return editRows.map((row) => {
      const ruleName = (row.rule && row.rule.sections && row.rule.sections[0]) || "";
      const subsection = sectionOf(row);
      const sectionTitle = (subsection && subsection.title) || "";
      const title = sectionTitle || ruleName;
      const section = sectionTitle ? sections.get(normalise(sectionTitle)) : null;
      return {
        title,
        delta: section || null,
        score: row.reward.min,
        localization: row.localization.min
      };
    });
  }

  function auditLocalizationTotal(computed) {
    return roundReward(computed.rows.reduce((sum, row) => sum + (Number(row.localization) || 0), 0));
  }

  function auditModuleName(module, config) {
    return (
      (module && module.name) ||
      (config && config.module_name) ||
      (module && module.id === "0"
        ? "Abstract"
        : t("audit.module", "Модуль"))
    );
  }

  function chooseAuditType(delta, context) {
    const firstFill = Boolean(context && context.firstFill);
    if (delta.newEmpty) return "Non";
    const addedSomething =
      delta.volume > 0.01 ||
      delta.addedTextChars > 0 ||
      delta.addedRows > 0 ||
      delta.addedTables > 0 ||
      delta.addedVideos > 0 ||
      (delta.images && delta.images.added.length) ||
      (delta.entries && delta.entries.added.length) ||
      (delta.items && delta.items.added.length) ||
      (delta.headings && delta.headings.added.length) ||
      (delta.blocks && delta.blocks.added.length);
    if (addedSomething) {
      return firstFill ? "FirstTimeEditing" : "AddNewContent";
    }
    if (delta.removedVolume > 0.01 || delta.changedText) return "ErrorCorrection";
    if (delta.technicalOnly) return "Non";
    return "Non";
  }

  function diffContent(oldContent, newContent, kind) {
    const base = diffUnits(oldContent, newContent, kind);
    const oldSections = oldContent.sections || [];
    const newSections = newContent.sections || [];
    const oldMap = new Map(oldSections.map((section) => [sectionKey(section), section]));
    const sectionDiffs = [];
    for (const section of newSections) {
      const key = sectionKey(section);
      const previous = oldMap.get(key) || null;
      oldMap.delete(key);
      const diff = diffUnits(previous || emptyContent(), section, "custom");
      diff.title = section.title;
      diff.titleEn = section.titleEn;
      diff.oldSection = previous;
      diff.newSection = section;
      sectionDiffs.push(diff);
    }
    for (const section of oldMap.values()) {
      const diff = diffUnits(section, emptyContent(), "custom");
      diff.title = section.title;
      diff.titleEn = section.titleEn;
      diff.oldSection = section;
      diff.newSection = null;
      sectionDiffs.push(diff);
    }
    return { ...base, sections: sectionDiffs };
  }

  function domainTypeForPage(...pages) {
    for (const page of pages) {
      const type = DOMAIN.typeFromPage(page);
      if (type) return type;
    }
    for (const page of pages) {
      const text = ((page && page.modules) || [])
        .filter((module) => isAttributesTitle(module.name))
        .map((module) => extractContent(module).text || "")
        .join("\n");
      const type = DOMAIN.typeFromText(text);
      if (type) return type;
    }
    return "";
  }

  function moduleKind(module) {
    const ids = (module.components || []).map((component) => component.component_id);
    if (ids.includes("gallery_character")) return "gallery";
    if (ids.includes("baseInfo")) return "base";
    if (ids.includes("timeline")) return "timeline";
    if (ids.includes("customize")) return "custom";
    if (ids.includes("voice") || ids.includes("story") || ids.includes("textual_research")) return "list";
    return "list";
  }

  function moduleScoreConfig(config, type) {
    const defaults = (config && config.default_scores) || [];
    const item = defaults.find((score) => score.type === type);
    if (!item) return null;
    return {
      min: Number(item.min_score) || 0,
      max: Number(item.max_score) || 0,
      score: Number(item.score) || 0
    };
  }

  function scoringBaseFromApi(oldModule, module) {
    const byKey = new Map((oldModule.subsections || []).map((item) => [item.key, item]));
    return {
      content: oldModule.content,
      subsections: Object.fromEntries(
        (module.subsections || []).map((subsection) => {
          const old = byKey.get(subsection.key);
          return [
            subsection.key,
            {
              content: (old && old.content) || emptyContent(),
              mediaRich: (old && old.mediaRich) || 0,
              mediaLink: (old && old.mediaLink) || 0
            }
          ];
        })
      ),
      signature: oldModule.signature || "",
      element: oldModule.element || null,
      mediaRich: oldModule.mediaRich || 0,
      mediaLink: oldModule.mediaLink || 0
    };
  }

  function suggestAuditScore(type, delta, config) {
    if (type === "Non") return 0;
    const bounds = moduleScoreConfig(config, type) || { min: 10, max: type === "FirstTimeEditing" ? 50 : 10 };
    if (!bounds || bounds.max <= 0) return 0;
    const min = Math.max(0, bounds.min);
    const max = Math.max(min, bounds.max);
    if (type === "FirstTimeEditing") return max;
    if (type === "ErrorCorrection") {
      return Math.min(max, Math.max(min, Math.round(min + (delta.removedVolume + (delta.changedText ? 1 : 0)) * 2)));
    }
    if (type === "UnpublishedContent") {
      const ratio = delta.volume > 0 ? Math.min(1, delta.volume / 10) : 0;
      return Math.round(min + (max - min) * ratio);
    }
    const units = Math.max(1, Math.ceil(delta.volume));
    return Math.max(min, Math.min(max, Math.round(min * units)));
  }

  function sectionKey(section) {
    return `${normalise(section.titleEn || section.title)}#${section.occurrence || 0}`;
  }

  function publishedPageHasContent(page) {
    if (!page) return false;
    if (String(page.desc || "").replace(/<[^>]*>/g, "").trim()) return true;
    for (const module of page.modules || []) {
      if (contentHasData(extractContent(module))) return true;
    }
    return false;
  }

  function isUnchangedAuditRow(row) {
    return (
      row.type === "Non" &&
      !row.score &&
      !row.localization &&
      !row.checklist
    );
  }

  const TYPOGRAPHIC_QUOTE = /“[^“”\n]{1,40}”|‘[^‘’\n]{1,40}’|[\p{L}\p{N}]*[‘’“”][\p{L}\p{N}]*/gu;

  function typographicQuoteWarning(parts) {
    const groups = [];
    for (const { section, text } of parts) {
      const matches = [...new Set(String(text || "").match(TYPOGRAPHIC_QUOTE) || [])];
      if (!matches.length) continue;
      const shown = matches.slice(0, 5).join(", ") + (matches.length > 5 ? ` +${matches.length - 5}` : "");
      groups.push(section ? `${shown} (${section})` : shown);
    }
    if (!groups.length) return "";
    return `${t("warn.quotes", "Typographic quotes in English text")}: ${groups.join("; ")}. ${t(
      "warn.quotesHint",
      "Use straight quotes: ' and \"."
    )}`;
  }

  root.HWGC_CORE = {
    configure(options) {
      deps = { ...deps, ...options };
    },
    clearDiffCache() {
      diffCache.clear();
    },
    CHARACTER_LORE_FAMILY,
    DOMAIN,
    RESOURCE_FAMILY,
    SECTION_CHOICE_MERGE,
    addedLoreWords,
    apiModuleElement,
    apiPageModules,
    articleAnalysis,
    articleView,
    articleViewSnapshot,
    ascendReuseEnabled,
    auditBreakdown,
    auditLocalizationTotal,
    auditModuleName,
    auditView,
    buildSubsections,
    cachedDiffUnits,
    candidatesFor,
    checklistScope,
    chooseAuditType,
    collectSectionFlags,
    contentHasData,
    countMentionRowsInElement,
    decidedRow,
    descContent,
    diffContent,
    diffUnits,
    documentShowsPlaceNameFilter,
    domainTypeFor,
    domainTypeForPage,
    editorKind,
    editorView,
    emptyContent,
    emptyScoringBase,
    englishReference,
    englishReferenceForModule,
    englishSectionName,
    extractContent,
    filterIdsOf,
    hasAnyDelta,
    isAscendModule,
    isAttributesTitle,
    isFreeFormModule,
    isUnchangedAuditRow,
    linkedRowCount,
    linkedTableCount,
    mediaEntriesInElement,
    menuFromBreadcrumb,
    moduleEnglishTitle,
    moduleHasContent,
    moduleIsPresent,
    moduleKind,
    moduleLoreKind,
    normalise,
    pageHasOtherFilter,
    pageHasPlaceNameFilter,
    pageSignature,
    parseComponentData,
    placeNameState,
    publishedPageHasContent,
    recommendationKeys,
    relationshipRowsInElement,
    roundReward,
    rowFigures,
    rowSectionKey,
    ruleMatchesMenu,
    rulesData,
    scoreArticle,
    scoringBaseFromApi,
    scoringModuleFromApi,
    sectionFragment,
    sectionTableFor,
    setItemRows,
    setModuleCap,
    splitAtHeadings,
    suggestAuditScore,
    tableDataRows,
    tierIndexFor,
    translateMenu,
    translateModule,
    typographicQuoteWarning
  };
  if (typeof module === "object" && module.exports) module.exports = root.HWGC_CORE;
})(typeof globalThis !== "undefined" ? globalThis : this);
