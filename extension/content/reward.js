/*
 * HoYoWiki reward calculator — content script.
 *
 * Adds a "Награда" view to the existing grammar-checker shadow panel.
 * It reads the normalised Rewards 2.2 rules and the observed per-module caps
 * collected from HoYoWiki, scans the current article, suggests quantities and
 * lets a writer or moderator adjust them before copying a report.
 *
 * The page DOM is only read; the calculator never changes the article.
 */

(() => {
  if (window.__hwgcRewardLoaded) return;
  window.__hwgcRewardLoaded = true;

  // The lore author who writes lore before it is added to the check list.
  // For this author the lore is paid by words, not by the check-list row.
  const SPECIAL_LORE_AUTHOR = "237301566";
  // Russian lore is paid at 0.8 per word; English lore is wordier, so the
  // equivalent rate is 0.65.  The localization is always 70% of the original.
  const SPECIAL_LORE_RATE_RU = 0.8;
  const SPECIAL_LORE_RATE_EN = 0.65;

  const MODES = {
    first: { label: t("mode.first", "Первичное заполнение"), short: t("mode.first", "Первичное"), useRules: true },
    add: { label: t("mode.add", "Добавление контента"), short: t("mode.add", "Добавление"), useRules: true },
    error: { label: t("mode.error", "Исправление ошибок"), short: t("mode.error", "Исправление"), useRules: false }
  };

  const AUDIT_TYPES = {
    FirstTimeEditing: t("audit.status.first", "Первичное"),
    AddNewContent: t("audit.status.added", "Добавление"),
    ErrorCorrection: t("audit.status.fixed", "Исправление"),
    UnpublishedContent: t("audit.status.unpublished", "Неопубликованное"),
    Non: t("audit.noChanges", "Без изменений")
  };

  // The audit page can be opened with audit_lang=ru-ru; module/menu names in
  // the API then come in Russian.  These aliases let the English rules match.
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
    "Erl?uterung der Begriffe": "Definitions",
    "D?finitions": "Definitions",
    "Definizioni": "Definitions",
    "Defini??es": "Definitions",
    "Tan?mlar": "Definitions",
    "????": "Definitions",
    "????": "Definitions",
    "????": "Definitions",
    "?? ??": "Definitions",
    "Glosarium": "Definitions",
    "???????????": "Definitions",
    "Gi?i Th?ch T? Ng?": "Definitions",
    "Naciones": "Nations",
    "Regionen": "Nations",
    "Nations": "Nations",
    "Nazione": "Nations",
    "Na??o": "Nations",
    "Uluslar": "Nations",
    "??": "Nations",
    "??": "Nations",
    "?": "Nations",
    "??": "Nations",
    "Bangsa": "Nations",
    "????????": "Nations",
    "??t N??c": "Nations",
    "Groups": "Affiliations",
    "Organizaciones": "Affiliations",
    "Organisationen": "Affiliations",
    "Organisations": "Affiliations",
    "Organizzazioni": "Affiliations",
    "Organiza??es": "Affiliations",
    "Kurulu?lar": "Affiliations",
    "??": "Affiliations",
    "??": "Affiliations",
    "??": "Affiliations",
    "Organisasi": "Affiliations",
    "??????": "Affiliations",
    "T? Ch?c": "Affiliations",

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
    "Серьёзная схватка": "Properties-Guest Challenge",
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
    // Portuguese keeps the Talent Overview as a module of its own (9122).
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
    // The same NPC sections are localised differently on every wiki language.
    // Keep the scoring independent of the UI language.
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

    // Lore-kind module titles across all wiki languages.  "Story" words that
    // also title the Description module (French "Histoire", Vietnamese "Câu
    // Chuyện"...) are in STORY_TITLES: their meaning depends on the module's
    // component (moduleEnglishTitle).
    "Geschichte": "Lore",
    "Storia": "Lore",
    "??": "Lore",
    "??": "Lore",
    "??": "Lore",
    "??? ? ??": "Lore",
    "?????????": "Lore",
    "Eventos": "Event",
    "Eventi": "Event",
    "Aktionen": "Event",
    "?v?nements": "Event",
    "Etkinlikler": "Event",
    "??": "Event",
    "??": "Event",
    "????": "Event",
    "??": "Event",
    "???????": "Event",
    "S? Ki?n": "Event",
    "Misiones de Arconte": "Archon Quests",
    "Archontenauftrag": "Archon Quests",
    "Qu?tes d'Archons": "Archon Quests",
    "Missioni dell'Archon": "Archon Quests",
    "Miss?o do Arconte": "Archon Quests",
    "H?k?mdar G?revleri": "Archon Quests",
    "????": "Archon Quests",
    "????": "Archon Quests",
    "?? ??": "Archon Quests",
    "Quest Archon": "Archon Quests",
    "?????????????": "Archon Quests",
    "Nhi?m V? Ma Th?n": "Archon Quests",
    "???????": "Areas",
    "?reas": "Areas",
    "Gebiete": "Areas",
    "Zones": "Areas",
    "Aree": "Areas",
    "B?lgeler": "Areas",
    "??": "Areas",
    "??": "Areas",
    "??": "Areas",
    "??": "Areas",
    "Area": "Areas",
    "???????": "Areas",
    "Khu V?c": "Areas",
    "Ubicaciones": "Locations",
    "Orte": "Locations",
    "Lieux": "Locations",
    "Luoghi": "Locations",
    "Locais": "Locations",
    "Konumlar": "Locations",
    "??": "Locations",
    "??": "Locations",
    "??": "Locations",
    "??": "Locations",
    "Lokasi": "Locations",
    "???????": "Locations",
    "??a ?i?m": "Locations",
    "Edificios": "Buildings",
    "Geb?ude": "Buildings",
    "B?timents": "Buildings",
    "Edifici": "Buildings",
    "Edif?cios": "Buildings",
    "Binalar": "Buildings",
    "??": "Buildings",
    "??": "Buildings",
    "???": "Buildings",
    "??": "Buildings",
    "Bangunan": "Buildings",
    "????????????": "Buildings",
    "C?ng Tr?nh": "Buildings",
    "??????????????? ???????????": "Government Structure",
    "Estructura de gobierno": "Government Structure",
    "Regierungsstruktur": "Government Structure",
    "Structure gouvernementale": "Government Structure",
    "Struttura governativa": "Government Structure",
    "Estrutura de Governo": "Government Structure",
    "H?k?met Yap?s?": "Government Structure",
    "????": "Government Structure",
    "????": "Government Structure",
    "????": "Government Structure",
    "?? ??": "Government Structure",
    "Struktur Pemerintahan": "Government Structure",
    "???????????????": "Government Structure",
    "C?u Tr?c Ch?nh Quy?n": "Government Structure",

  };

  const UNIT_LABELS = {
    section: "раздел",
    module: "модуль",
    image: "изображение",
    video: "видео",
    table: "таблица",
    tableRow: "строка таблицы",
    row: "строка",
    gif: "gif",
    weapon: "оружие",
    set: "сет",
    team: "команда",
    character: "персонаж",
    relationship: "связь",
    mention: "упоминание",
    quest: "квест",
    achievement: "достижение",
    step: "шаг",
    adoption: "внедрение",
    introduction: "ознакомление",
    mediaInfo: "медиа-блок",
    link: "ссылка",
    skill: "навык",
    item: "предмет",
    objectives: "цели",
    each: "шт.",
    flat: "разово"
  };

  // A rule section is often worded differently from the module title on the
  // page.  Only genuine synonyms are listed here; other matches use tokens.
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

  // Fallback for section headings when the English API is unavailable (or in
  // the editor, where the DOM is the writer's draft).  The API is the primary
  // source, but keeping the most frequent localized names avoids losing a
  // section on a slow/failed request.
  const SECTION_EN = {
    // German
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
    // French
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
    // Italian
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
    // Spanish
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
    // Portuguese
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
    // Indonesian
    "properti": "properties",
    "lokasi awal": "starting location",
    "objektif quest": "quest objectives",
    "dijatuhkan oleh": "dropped by",
    "ascension senjata": "weapon ascension",
    "material terkait": "related materials",
    "toko": "shop",
    "kerajinan": "crafting",
    "lokasi": "location",
    // Vietnamese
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
    // Turkish
    "özellikler": "attributes",
    "karakter geliştirme": "character ascension",
    "silah yükseltme": "weapon ascension",
    "üretim": "crafting",
    "paimon'un dükkanı": "shop",
    "alakalı malzemeler": "related materials",
    "konum": "location",
    "kullanım": "usage",
    // Chinese (simplified)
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
    // Chinese (traditional)
    "相關訊息": "properties",
    "任務接取地點": "starting location",
    "任務流程": "walkthrough",
    "角色": "characters",
    "屬性": "attributes",
    // Japanese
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
    // Korean
    "위치": "location",
    "관련 업적": "achievements",
    "속성": "attributes",
    "요리": "cooking",
    "제작": "crafting",
    "상점": "shop",
    "관련 아이템": "related items",
    // Thai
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

  // ------------------------------------------------------------------ //
  // Section headings the rules do not recognise
  //
  // A heading under no recognised section that holds content (a localized
  // name SECTION_EN does not know, a free-form title) is flagged in the
  // panel with a picker of the sections this category pays.  The choice is
  // local to this browser and saved per article language, category and
  // heading text, so the same heading is recognised in every article.  It is
  // a fallback for recognition failures, not a way to score: moderators send
  // an article back when a recognised heading should have been used
  // (owner, 2026-12-05).
  // ------------------------------------------------------------------ //

  const SECTION_CHOICES_KEY = "hwgcSectionChoices";
  // "merge": part of the section above; "none": not a paid section.
  const SECTION_CHOICE_MERGE = "merge";
  const SECTION_CHOICE_NONE = "none";

  function sectionChoiceTitle(title) {
    return String(title || "")
      .replace(/[\s ]+/g, " ")
      .replace(/[:：]\s*$/, "")
      .trim()
      .toLowerCase();
  }

  function sectionChoiceKey(family, title) {
    return [String(pageLang() || "").toLowerCase(), family, sectionChoiceTitle(title)].join("|");
  }

  /** The kind chosen for a heading of this category, or "". */
  function sectionChoice(family, title) {
    if (!title) return "";
    const value = state.sectionChoices[sectionChoiceKey(family, title)];
    return typeof value === "string" ? value : "";
  }

  // Scoring code calls this for a heading it could not recognise.  Flags
  // are collected only while collectSectionFlags runs (the current revision;
  // an editor baseline or a published revision is scored quietly).
  function flagUnrecognizedSection(family, title, moduleTitle) {
    const flags = state.sectionFlags;
    if (!flags || !title) return;
    const key = sectionChoiceKey(family, title);
    if (flags.some((flag) => flag.key === key)) return;
    flags.push({ key, family, title: String(title).trim(), module: String(moduleTitle || "").trim() });
  }

  function collectSectionFlags(run) {
    const outer = state.sectionFlags;
    const flags = [];
    state.sectionFlags = flags;
    let result;
    try {
      result = run();
    } finally {
      state.sectionFlags = outer;
    }
    if (outer) {
      for (const flag of flags) {
        if (!outer.some((item) => item.key === flag.key)) outer.push(flag);
      }
    }
    if (result && typeof result === "object") result.sectionFlags = flags;
    return result;
  }

  // Scoring that must not flag anything (an old revision).
  function withoutSectionFlags(run) {
    const outer = state.sectionFlags;
    state.sectionFlags = null;
    try {
      return run();
    } finally {
      state.sectionFlags = outer;
    }
  }

  async function loadSectionChoices() {
    try {
      const stored = await chrome.storage.local.get(SECTION_CHOICES_KEY);
      const value = stored && stored[SECTION_CHOICES_KEY];
      state.sectionChoices = Object.assign(
        Object.create(null),
        value && typeof value === "object" ? value : {}
      );
    } catch (_) {
      /* storage can be unavailable on some pages */
    }
  }

  async function saveSectionChoice(key, value) {
    if (!key) return;
    if (value) state.sectionChoices[key] = value;
    else delete state.sectionChoices[key];
    try {
      await chrome.storage.local.set({ [SECTION_CHOICES_KEY]: { ...state.sectionChoices } });
    } catch (_) {
      /* the choice still applies to this page */
    }
  }

  const state = {
    mounted: false,
    shadow: null,
    host: null,
    active: false,
    data: null,
    analysis: null,
    entryData: null,
    entryDataKey: "",
    entryEnglish: null,
    entryEnglishKey: "",
    checklist: null,
    checklistEntry: null,
    audit: null,
    auditData: null,
    auditRows: [],
    auditTranslations: { ids: new Set(), titles: new Set() },
    auditTypes: Object.create(null),
    auditScores: Object.create(null),
    auditOpen: Object.create(null),
    rewardRevision: 0,
    editorBaseline: null,
    editorSettled: false,
    editorSettlePromise: null,
    editorEdits: Object.create(null),
    // Modules open for editing (pencil clicked, not yet confirmed or
    // cancelled).  Their score is frozen at the last confirmation: writers
    // paste large chunks and edit them in place, and a live score would be
    // misleading (owner, 2026-12-05).
    editorOpen: Object.create(null),
    editorConfirmed: Object.create(null),
    confirmedRewards: Object.create(null),
    notificationModules: Object.create(null),
    notificationBaseline: null,
    draftMode: false,
    draftPreImport: false,
    rewardMode: "view",
    importSource: "",
    importSession: null,
    networkObserver: false,
    scoreHistory: [],
    historyIndex: -1,
    diffCache: new Map(),
    sectionChoices: Object.create(null),
    sectionFlags: null,
    englishCache: new Map(),
    englishRetryTimer: null,
    englishRetryCount: 0,
    ruleHints: Object.create(null),
    lateRetryTimer: null,
    lateRetryCount: 0,
    editorView: "delta",
    mode: "first",
    loc: false,
    menuOverride: "",
    qty: Object.create(null),
    variant: Object.create(null),
    tier: Object.create(null),
    include: Object.create(null),
    manual: Object.create(null),
    ascendReuse: Object.create(null),
    staffZero: Object.create(null),
    translation: Object.create(null),
    specialLore: null,
    specialLoreAuto: null,
    currentUid: "",
    articleAuthor: "",
    observer: null,
    tableObserver: null,
    siteObserver: null,
    siteExpected: 0,
    lastEditReward: 0,
    siteSignature: "",
    siteWarningText: "",
    siteCheckTimer: null,
    refreshTimer: null,
    lastPageKey: "",
    lastEntryId: ""
  };

  // ------------------------------------------------------------------ //
  // Helpers
  // ------------------------------------------------------------------ //

  function t(key, fallback) {
    const i18n = window.__HWGC_I18N__;
    const value = i18n && typeof i18n.t === "function" ? i18n.t(key) : "";
    return value || fallback || key;
  }

  function unitLabel(unit) {
    return t(`unit.${unit}`, UNIT_LABELS[unit] || unit);
  }
  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function escapeAttr(value) {
    return escapeHtml(value).replace(/`/g, "&#96;");
  }

  function fmt(value) {
    const number = Number(value);
    if (!Number.isFinite(number)) return "0";
    if (Math.abs(number - Math.round(number)) < 0.001) {
      return Math.round(number).toLocaleString("ru-RU");
    }
    return number.toLocaleString("ru-RU", { maximumFractionDigits: 2 });
  }

  function fmtRange(min, max) {
    const low = Number(min) || 0;
    const high = Number(max) || 0;
    if (Math.abs(low - high) < 0.001) return fmt(low);
    return `${fmt(low)}–${fmt(high)}`;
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

  function plainText(value) {
    return String(value == null ? "" : value)
      .replace(/<[^>]*>/g, " ")
      .replace(/&nbsp;/gi, " ")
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
      // TCG "Character Invitation Challenge" is localized as two named
      // duels.  Match the common headings in every filled wiki language so
      // Friendly Fracas + Serious Showdown still combine into 150 / 100.
      if (
        target.includes("character invitation challenge") &&
        /duelo por invitaci[oó]n|duelo amistoso|duelo serio|tantangan undangan karakter|invito del personaggio alla sfida|duello amichevole|duello serio|キャラクター招待|友好対戦|真剣勝負|เชิญตัวละคร|การดูเอลฉันมิตร|การต่อสู้อย่างจริงจัง|khiêu chiến đồng hành|đánh giải trí|đánh nghiêm túc|дружеская дуэль|серьёзная схватка|серьезная схватка/.test(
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
      // A rule such as "Weapon Recommendations" applies to the page module
      // "Weapon and Artifact Recommendations": all rule words are present.
      if (targetWords.length && targetWords.every((token) => valueTokens.has(token))) {
        // A single generic word ("Media", "Gallery") must not match a longer
        // unrelated heading such as "Social Media Art".
        if (targetWords.length > 1 || valueTokens.size <= 1) return true;
      }
      // "Properties-Guest Challenge" and "Properties-Dynamic Skin" carry a
      // generic TCG prefix; the page heading is just "Guest Challenge: Varka".
      const withoutProperties = targetWords.filter((token) => token !== "properties");
      if (
        withoutProperties.length &&
        withoutProperties.length < targetWords.length &&
        withoutProperties.every((token) => valueTokens.has(token))
      ) {
        return true;
      }
      // Only compare longer phrases by containment; otherwise "Description"
      // would match "Icon & Description" and "Quest Description".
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

  function debounce(fn, delay) {
    let timer = null;
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), delay);
    };
  }

  // Content-script callbacks must never throw: an uncaught exception is shown
  // in chrome://extensions as an extension error.
  function guard(label, fn) {
    return (...args) => {
      try {
        const result = fn(...args);
        if (result && typeof result.catch === "function") {
          result.catch((error) => console.debug("HWGC " + label, error));
        }
        return result;
      } catch (error) {
        console.debug("HWGC " + label, error);
        return undefined;
      }
    };
  }

  function translateMenu(value) {
    return MENU_RU[String(value || "").trim()] || value;
  }

  function translateModule(value) {
    const text = String(value || "").trim();
    if (MODULE_RU[text]) return MODULE_RU[text];
    // Sub-headings are often "Связи: Варка" / "Получение: ..."; match by prefix.
    for (const [ru, en] of Object.entries(MODULE_RU)) {
      if (ru.length >= 4 && text.startsWith(ru)) return en;
    }
    return text;
  }

  // Canonical English name for a module/section title.  Localized module names
  // are translated through MODULE_RU first, then through the wider SECTION_EN
  // map (German, French, Spanish, ...).  This keeps section matching identical
  // in every article language.
  function englishSectionName(value) {
    const text = String(value || "").trim();
    if (!text) return "";
    const translated = translateModule(text);
    if (translated !== text) return translated;
    const canonical = sectionEnglish(text);
    // sectionEnglish() lowercases its result; keep the original casing when
    // the title was already English so reports show "Additional Information"
    // rather than "additional information".
    if (canonical && canonical !== text.toLowerCase()) return canonical;
    return text;
  }

  // "Story" titles: the Description module (a story component) in some
  // languages, the free-form lore module in others (10920 vi: "Câu Chuyện"
  // is both).
  const STORY_TITLES = new Set(["câu chuyện", "histoire", "história", "historia", "kisah"]);

  /**
   * English name of a page module, the key of its rules.  The module's own
   * title decides; the English page of the same entry names only titles the
   * tables do not know (englishName, by module id).
   */
  function moduleEnglishTitle(title, component, englishName) {
    const text = String(title || "").trim();
    if (component === "customize" && STORY_TITLES.has(text.toLowerCase())) return "Lore";
    const known = translateModule(text);
    if (known && known !== text) return known;
    return englishSectionName(englishName || text);
  }

  // The English page's name/markup for a localized module, by module id.
  // Never by position: language teams fill different modules, so the n-th
  // module of one language is another module in English (10920 vi: the
  // recommendations at the position of English Voice-Over).  Compare the
  // canonical titles so "Mentions" never borrows another module's name.
  function englishReferenceForModule(module, reference) {
    if (!reference || !module) return { name: "", markup: "" };
    const id = String(module.id || "");
    const name = (id && reference.names && reference.names[id]) || "";
    const markup = (id && reference.html && reference.html[id]) || "";
    const canonical = normalise(englishSectionName(module.titleEn || module.title || ""));
    if (name && normalise(englishSectionName(name)) === canonical) return { name, markup };
    // A title with a known translation that does not match the English
    // module is another module: 11163 keeps "Media" under the id of its
    // recommendations.  Only unknown titles borrow the English name.
    const title = String(module.title || "").trim();
    if (title && translateModule(title) !== title) return { name: "", markup: "" };
    return { name, markup };
  }

  function clampQuantity(value) {
    const number = Math.floor(Number(value));
    if (!Number.isFinite(number) || number < 0) return 0;
    return Math.min(number, 100000);
  }

  // ------------------------------------------------------------------ //
  // Data
  // ------------------------------------------------------------------ //

  async function ensureData() {
    if (state.data) return state.data;
    const [rulesResponse, capsResponse] = await Promise.all([
      fetch(chrome.runtime.getURL("data/rewards_rules_normalized.json")),
      fetch(chrome.runtime.getURL("data/reward_caps.json"))
    ]);
    if (!rulesResponse.ok) throw new Error(`правила: HTTP ${rulesResponse.status}`);
    if (!capsResponse.ok) throw new Error(`потолки: HTTP ${capsResponse.status}`);
    const rules = await rulesResponse.json();
    const caps = await capsResponse.json();

    // The check list is refreshed in the background from Google Sheets.  Use
    // the stored copy when present and fall back to the bundled snapshot.
    let checklist = null;
    let checklistMeta = null;
    try {
      const stored = await chrome.storage.local.get([
        "translationChecklist",
        "translationChecklistMeta"
      ]);
      if (
        stored.translationChecklist &&
        stored.translationChecklist.by_entry &&
        Object.keys(stored.translationChecklist.by_entry).length
      ) {
        checklist = stored.translationChecklist;
        checklistMeta = stored.translationChecklistMeta || null;
      }
    } catch (_) {
      /* storage can be unavailable on some pages */
    }
    if (!checklist) {
      const checklistResponse = await fetch(
        chrome.runtime.getURL("data/translation_checklist.json")
      ).catch(() => null);
      checklist =
        checklistResponse && checklistResponse.ok
          ? await checklistResponse.json()
          : { by_entry: {} };
    }

    state.data = {
      version: rules.version,
      menus: rules.menus || {},
      rules: rules.rules || [],
      // Domain rules participate in the same lookup as basic/featured rules,
      // so view, audit and writer mode use one rule table.
      content: (rules.rules || []).filter(
        (rule) =>
          rule.table === "basic" ||
          rule.table === "featured" ||
          rule.table === "domain"
      ),
      caps,
      checklist: checklist.by_entry || {},
      checklistMeta
    };
    await loadSectionChoices();
    return state.data;
  }

  function checklistFor(entryId) {
    if (!entryId || !state.data || !state.data.checklist) return null;
    return state.data.checklist[String(entryId)] || null;
  }

  function checklistTotal(rows, field) {
    if (!rows || !rows.length) return 0;
    return rows.reduce((sum, row) => {
      const value = field ? row[field] : row.reward;
      return sum + (Number(value) || 0);
    }, 0);
  }

  // Language-independent dialogue detection: the 2.2 rule sheets are always
  // in English, so a module that matched the "Dialogue" rule is a dialogue
  // module regardless of the page language.
  function isDialogueComputed(item) {
    const title = String((item.module && (item.module.titleEn || item.module.title)) || "");
    if (/dialog|диалог/i.test(title)) return true;
    return (item.rows || []).some((row) =>
      ((row.rule && row.rule.sections) || []).some((section) =>
        /dialogue/i.test(String(section))
      )
    );
  }

  // Sections that are paid as lore from the "Lore" sheet of the check list.
  // The category check uses the English menu name, so it works on any UI
  // language.
  function loreSectionKind(title, menu) {
    // Canonicalize localized titles and menus first: a section must be paid
    // the same way in every wiki language, in the article view, the editor and
    // the moderator audit.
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
    // "Области" is "Areas" or "Locations" in the English wiki.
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

  function loreRowValue(rows, kind) {
    if (!rows || !rows.length) return 0;
    const matches = (pattern) =>
      rows.filter(
        (row) =>
          pattern.test(String(row.name || "")) || pattern.test(String(row.notes || ""))
      );
    let chosen = [];
    if (kind === "areas") chosen = matches(/subarea|area|област/i);
    else if (kind === "lore") chosen = matches(/\(lore\)|lore|лор/i);
    else if (kind === "archon") chosen = matches(/archon quest|задани/i);
    else if (kind === "event") chosen = matches(/event|событ/i);
    else if (kind === "building") chosen = matches(/building|здан/i);
    if (!chosen.length) {
      const generic = rows.filter((row) => !/[()]/.test(String(row.name || "")));
      chosen = generic.length ? generic : rows;
    }
    return chosen.reduce((sum, row) => sum + (Number(row.reward) || 0), 0);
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

  function loreSheetTotal(rows, kind, allowFallback = true) {
    if (!rows || !rows.length) return 0;
    let chosen = kind ? loreRowsForKind(rows, kind) : rows;
    if (!chosen.length) chosen = allowFallback ? rows : [];
    return chosen.reduce(
      (sum, row) => sum + (Number(row.reward) || 0) + (Number(row.additional) || 0),
      0
    );
  }

  // ------------------------------------------------------------------ //
  // Lore: one calculation for the article view, the editor and the audit
  //
  // Lore-kind sections (Lore, Definitions Events/Areas, Archon Quests…) are
  // paid from the check list's "Lore" sheet: each sheet row once, to the
  // first matching section; localization is 0.8 × 0.7 per English word for
  // the Lore section itself, the sheet value for the others.  The special
  // lore author is paid by words instead (RU ×0.8, EN ×0.65, localization
  // 70%).  A first fill pays the whole amount; a later edit pays the share
  // of words it added.
  //
  // items: [{ module, delta }] in page order, only modules that may be paid
  // (delta null or with empty old content = first fill).  Returns
  // [{ item, kind, words, reward, localization, row }].
  // ------------------------------------------------------------------ //
  function loreResults(items, menu, checklist, special) {
    const sheetRows =
      checklist && checklist.kind === "lore"
        ? (checklist.rows || []).filter((row) => !row.kind || row.kind === "lore")
        : [];
    if (!special && !sheetRows.length) return [];
    const label = special
      ? t("checklist.loreWords", "Lore (by words, ID 237301566)")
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
        const fullLocalization =
          kind === "lore"
            ? roundReward(loreLocalizationWords(item.module) * SPECIAL_LORE_RATE_RU * 0.7)
            : full;
        reward = share(full);
        localization = share(fullLocalization);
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

  // The reward always ends in 0; the team rounds to the nearest ten.
  // Every reward is rounded UP to a full ten (owner, 2026-12-05): 131 -> 140.
  // The epsilon keeps float noise (100 * 0.7 = 70.00000000000001) at 70.
  function roundReward(value) {
    const number = Number(value) || 0;
    return number > 0 ? Math.ceil(number / 10 - 1e-9) * 10 : 0;
  }

  // ------------------------------------------------------------------ //
  // Page analysis
  // ------------------------------------------------------------------ //

  function entryIdFromUrl() {
    const match = location.pathname.match(/\/(?:entry|editor)\/(\d+)/);
    return match ? match[1] : "";
  }

  function auditIdFromUrl() {
    const match = location.pathname.match(/\/audit\/([0-9a-z]+)/i);
    return match ? match[1] : "";
  }

  // The editor is an SPA: switching its internal pages changes the URL but
  // not the article.  Key resets by article (entry/audit id), not by href, so
  // the reward and the baseline survive those transitions.
  function rewardPageKey() {
    const entry = entryIdFromUrl();
    if (entry) return `entry:${entry}`;
    const audit = auditIdFromUrl();
    if (audit) return `audit:${audit}`;
    return `url:${location.pathname}${location.search}${location.hash}`;
  }

  function detectAudit() {
    const auditId = auditIdFromUrl();
    if (!auditId) return null;
    const iframe = document.querySelector("#auditContentIframe") || document.querySelector("iframe[src*='/entry/']");
    const src = iframe ? iframe.getAttribute("src") || iframe.src || "" : "";
    const entryMatch = src.match(/\/entry\/(\d+)/);
    const params = new URLSearchParams(location.search);
    return {
      auditId,
      entryId: entryMatch ? entryMatch[1] : "",
      lang: params.get("audit_lang") || params.get("lang") || "en-us",
      iframe
    };
  }

  function rewardModeLabel(mode) {
    const labels = {
      view: t("mode.view", "Просмотр"),
      "edit-new": t("mode.editNew", "Новый черновик"),
      "edit-existing": t("mode.editExisting", "Правка статьи"),
      audit: t("mode.audit", "Аудит"),
      "rejected-import": t("mode.rejected", "Загрузка отклонённой"),
      "notification-import": t("mode.notification", "Загрузка из уведомления"),
      "no-article": t("mode.noArticle", "Статья не открыта")
    };
    return labels[mode] || mode;
  }

  function detectRewardMode() {
    if (auditIdFromUrl() || state.audit) return "audit";
    if (!isEditorPage()) {
      if (!entryIdFromUrl()) return "no-article";
      if (state.importSource === "notification") return "notification-import";
      return "view";
    }
    if (state.importSource === "notification") return "notification-import";
    if (state.draftPreImport || isDraftOrRejectedEditor()) {
      return "rejected-import";
    }
    if (
      state.entryData &&
      state.entryData.page &&
      publishedPageHasContent(state.entryData.page)
    ) {
      return "edit-existing";
    }
    return "edit-new";
  }

  // ------------------------------------------------------------------ //
  // Wiki API: module data that is not visible in the DOM
  // "Дополнительно" opens in a popup, gallery/video items are lazy-loaded,
  // and the editor hides several modules.  The public entry API is the
  // reliable source for those counts.
  // ------------------------------------------------------------------ //

  function pageLang() {
    const params = new URLSearchParams(location.search);
    const fromUrl = params.get("lang") || params.get("audit_lang") || "";
    if (fromUrl) return fromUrl;
    // The wiki keeps the selected language in a cookie; <html lang> and the
    // interface language are fallbacks.  Without this an English article
    // without ?lang=... was treated as Russian and paid at the RU lore rate.
    const cookie = String(document.cookie || "").match(
      /(?:^|;\s*)mi18nLang=([^;]+)/i
    );
    if (cookie) return decodeURIComponent(cookie[1]);
    const htmlLang = document.documentElement && document.documentElement.lang;
    if (htmlLang) return htmlLang;
    const uiLang = window.__HWGC_I18N__ && window.__HWGC_I18N__.lang;
    if (uiLang) return uiLang;
    return "ru-ru";
  }

  function rowIsCharacterLink(row) {
    const entries = [
      ...row.querySelectorAll(
        "custom-entry, .custom-entry-wrapper, .common-game-icon, article.common-game-icon"
      )
    ];
    if (!entries.length) {
      // Some languages render the icon+name cell as plain divs.  A row that has
      // icons but only a name (no sentence) is still a character link.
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
        // One table row is one mention block: a whole dialogue counts once,
        // not once per reply inside it.
        if (rowIsCharacterLink(row)) continue;
        total += 1;
      }
    }
    return total;
  }

  function countMentionRowsInDoc(doc) {
    return countMentionRowsInElement(doc);
  }

  // A media entry looks like: image or video, a date, a title/description and
  // a HoYoLab (or YouTube) link — the link may be plain text.  Such entries
  // often live inside another section, not in a standalone "Media" module.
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

  function mediaEntriesInDoc(doc) {
    return mediaEntriesInElement(doc);
  }

  // Character Archive lore module: relationships 40 / 20 per block, quest
  // descriptions 80 / 60 per quest block (owner, 2026-12-05).
  //
  // The module's top-level headings split it into sections: relationships,
  // quests, or anything else (an introduction, a quote).  Headings are
  // recognised by wording (below) or by the writer's pick in the panel; a
  // section with gold lines (relationship blocks, quest labels such as
  // "Characters:") whose heading is neither is flagged and
  // pays nothing until someone picks (owner: when the format cannot be read
  // reliably, ask).  A module without headings is all relationships (10920
  // vi "Câu Chuyện", fr "Relations").
  //
  // Relationships: one per block, opened by a bold gold line
  // ("Сандроне об Алене Гильотене:", "About Cyno: Jokes", "Về Citlali...",
  // "Sandrone :"); the wording varies, the formatting does not.  White bold
  // lines are sub-headings or speakers; card titles use element colours.
  //
  // Quests: with sub-headings (ru, en, it 2850): one per sub-heading that has
  // a card under it ("Chapter III: Act I & II"; a "None" entry has none).
  // Without (it 10920, 4022): one per block, a bold title followed by a
  // summary paragraph, the batch's acts follow with their own titles and
  // cards (10920: Acts I/II, III/IV, V/VI, VII/VIII = 4; 4022: III/IV, V = 2).
  // Without summaries: one per bold title followed by a quest card.
  const CHARACTER_LORE_FAMILY = "Character Archive lore";
  const CHARACTER_LORE_OPTIONS = [
    ["relationships", "Relationships"],
    ["quests", "Quest descriptions"]
  ];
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
    let kind = "relationships"; // before the first heading
    let unknown = null; // { title, content }
    let quest = null; // { entries: [{ card }], items: ["T" | "S" | "C"] }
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
          // Character cards ("Related characters:") are not quests.
          if (!quest || String(node.getAttribute("menuid") || "") === "2") continue;
          if (quest.entries.length) quest.entries[quest.entries.length - 1].card = true;
          else if (quest.items[quest.items.length - 1] !== "C") quest.items.push("C");
          continue;
        }
        if (quest && !quest.entries.length && node.tagName === "P" && !node.closest("table, tr, td")) {
          if (clean(node) && !node.querySelector(ENTRY_SELECTOR)) {
            // Gold bold lines are labels ("Personaggi correlati:").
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
      // A line split into several bold runs is still one block.
      if (gold && !inGold && kind === "relationships") relationships += 1;
      inGold = gold;
    }
    finishSection();
    return { relationships, questDescriptions };
  }

  // ------------------------------------------------------------------ //
  // Character Archive "Weapon and Artifact Recommendations".
  // The module is reduced to keys (what is recommended); the article view
  // pays all keys, the editor and the audit pay keys that are new since the
  // baseline.  Rates come from the sheet rules of the same name.
  // ------------------------------------------------------------------ //
  const ENTRY_SELECTOR = "custom-entry, .custom-entry-wrapper";

  // Published markup: <custom-entry name="…">.  The editor, while a module is
  // open, renders a .custom-entry-wrapper with an icon, the name
  // (.common-game-icon-bottom) and an amount input, and no name attribute.
  function entryName(node) {
    const clean = (value) => String(value || "").replace(/\s+/g, " ").trim();
    const name = clean(node.getAttribute("name"));
    if (name) return name;
    const label = node.querySelector(".common-game-icon-bottom");
    return clean(label ? label.textContent : node.textContent) || clean(node.getAttribute("epid"));
  }

  // Entries that open the first cell of a table row: what a recommendation
  // "head" row recommends.  A row that starts with text ("Бонусы:", "Set
  // Bonus", notes, "where to find") is a description row, even when it links
  // entries.
  // A label column before the entries: a number with stars or one word
  // ("3★", "4 piezas", "2 + 2 piezas": Spanish 9122).  Rows that start with
  // real text (set bonuses, notes) are no recommendation.
  function isLabelCell(cell) {
    const text = String((cell && cell.textContent) || "").replace(/\s+/g, " ").trim();
    return Boolean(cell) && !cell.querySelector(ENTRY_SELECTOR) && /^[\d\s+★☆*×-]*\d[\d\s+★☆*×-]*\p{L}*\.?$/u.test(text);
  }

  // Recommendations of a table row: the entries the first cell starts with,
  // or, after a label column, those of each following cell (one suggestion
  // per cell).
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
      break; // text before the entries, or the title after them
    }
    return names;
  }

  // Keys of a recommendations module, or null when it has no recommendation
  // blocks.  Blocks start at a heading about talents, weapons, artifacts or
  // teams and last until the next such heading.
  //   weapons: unique weapons of all lists (a weapon listed for two roles is
  //            paid once, owner 2026-12-05)
  //   sets:    full sets (a head row with one artifact)
  //   combos:  2+2 suggestions (a head row with two or more artifacts; one
  //            table per suggestion in English, several per table in Russian)
  //   teams:   rows of the team examples table
  // Block headings of the recommendations module by language (ru, en, it,
  // vi: 10920; es, pt: 9122).  Teams are paid only from the block that
  // shows whole teams: Russian "Рекомендации по отрядам" lists suggested
  // characters, "Примеры отрядов" the teams, while Italian "Team consigliati"
  // and Portuguese "Recomendação de Times" show the teams themselves.
  // Blocks of suggested teammates (ru "Рекомендации по отрядам" and
  // "Рекомендации по персонажам", es "Compañeros de equipo": characters with
  // why they fit) pay a fixed Teammate Recommendations once (owner,
  // 2026-12-05).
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
    // A team written as a paragraph of cards only; a card inside a sentence
    // is a mention.
    const cardTeam = (paragraph) => {
      const names = cardNames(paragraph);
      const clone = paragraph.cloneNode(true);
      clone.querySelectorAll(ENTRY_SELECTOR).forEach((entry) => entry.remove());
      return names.length >= 2 && !/[\p{L}\p{N}]/u.test(clone.textContent || "") ? names : null;
    };
    const addTeam = (names) => teams.add([...names].sort().join(" + "));
    // Headings, rows and paragraphs in document order: modules are often one
    // big table with the block headings inside its cells (9122 es, pt).
    for (const node of root.querySelectorAll("h1, h2, h3, h4, tr, p")) {
      const tag = node.tagName.toLowerCase();
      if (/^h\d$/.test(tag)) {
        const title = String(node.textContent || "").toLowerCase();
        const match = RECOMMENDATION_BLOCKS.find(([, pattern]) => pattern.test(title));
        // Other headings are sub-headings of the current block
        // ("4-Stelle", a team's description).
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
      // Rows that wrap headings or other rows are layout, not content.
      if (node.querySelector("tr, h1, h2, h3, h4")) continue;
      if (block === "weapon" || block === "artifact") {
        for (const names of rowSuggestions(node)) {
          if (block === "weapon") names.forEach((name) => weapons.add(name));
          else if (names.length === 1) sets.add(names[0]);
          else combos.add([...names].sort().join(" + "));
        }
      } else if (teamExamples) {
        // One team per row (a row without cards is a label: Italian
        // "Squadre di danno da Astroconduzione"), or one per paragraph when a
        // row holds several teams as paragraphs (Portuguese).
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

  function recommendationKeysFromHtml(html) {
    if (!html || !/custom-entry|<h[1-4]/i.test(html)) return null;
    return recommendationKeys(new DOMParser().parseFromString(html, "text/html").body);
  }


  // Module names and the menu from the English version of the same entry.
  // Rule sheets are English, so this makes the matching independent of the
  // language the article is displayed in.
  // A slow or rate-limited English API call must not silently downgrade the
  // score: retry it and re-render once the structure arrives.
  function scheduleEnglishRetry(entryId) {
    if (!entryId || state.englishRetryTimer) return;
    if ((state.englishRetryCount || 0) >= 4) return;
    state.englishRetryCount = (state.englishRetryCount || 0) + 1;
    state.englishRetryTimer = setTimeout(() => {
      state.englishRetryTimer = null;
      if (!state.active || !state.mounted || state.audit) return;
      ensureEnglishReference(entryId, pageLang())
        .then(() => {
          if (!state.entryEnglish || state.entryEnglishKey !== entryId) return;
          if (!state.active || !state.mounted || state.audit) return;
          state.analysis = analysePage();
          if (isEditorPage() && state.editorView === "delta") {
            renderEditorDelta();
          } else {
            render();
          }
          state.rewardRevision += 1;
        })
        .catch(() => {});
    }, 1500);
  }

  async function ensureEnglishReference(entryId, lang) {
    if (!entryId) return;
    if (/^en(?:-|$)/i.test(String(lang || ""))) return;
    if (state.entryEnglish && state.entryEnglishKey === entryId) return;
    const cached = state.englishCache.get(entryId);
    if (cached && Date.now() - cached.at < 30 * 60 * 1000) {
      state.entryEnglish = cached.reference;
      state.entryEnglishKey = entryId;
      return;
    }
    try {
      const data = await fetchApi(
        `entry_page_v2?entry_page_id=${entryId}&lang=en-us`,
        "en-us"
      );
      const page = data && data.page;
      if (!page) return;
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
      state.entryEnglish = {
        page,
        names,
        html,
        menu: page.menu_name || ""
      };
      state.entryEnglishKey = entryId;
      state.englishCache.set(entryId, {
        at: Date.now(),
        reference: state.entryEnglish
      });
      if (state.englishCache.size > 12) {
        const oldest = [...state.englishCache.entries()].sort(
          (a, b) => a[1].at - b[1].at
        )[0];
        if (oldest) state.englishCache.delete(oldest[0]);
      }
    } catch (_) {
      // The local language is still usable, but its section names may hide
      // rows.  Retry the English reference in the background.
      scheduleEnglishRetry(entryId);
    }
  }

  async function loadEntryData(entryId) {
    if (!entryId) return null;
    const lang = pageLang();
    const key = `${entryId}|${lang}`;
    if (state.entryData && state.entryDataKey === key) return state.entryData;
    await ensureEnglishReference(entryId, lang);
    try {
      const data = await fetchApi(
        `entry_page_v2?entry_page_id=${entryId}&lang=${encodeURIComponent(lang)}`,
        lang
      );
      const page = (data && data.page) || null;
      if (!page) throw new Error("empty page");
      const modules = {};
      let additional = null;
      for (const module of page.modules || []) {
        const id = String(module.id || "");
        const entry = { id, name: module.name || "", components: [] };
        for (const component of module.components || []) {
          entry.components.push(component.component_id);
          if (component.component_id === "gallery_character") {
            const payload = parseComponentData(component);
            entry.galleryCount =
              (payload && Array.isArray(payload.list) ? payload.list.length : 0) +
              (payload && payload.pic ? 1 : 0);
          } else if (component.component_id === "video_collection") {
            const payload = parseComponentData(component);
            entry.videoCount = ((payload && payload.list) || []).reduce(
              (sum, group) => sum + ((group.videos || []).length),
              0
            );
          } else if (component.component_id === "talent") {
            const payload = parseComponentData(component);
            entry.skillsCount = payload && Array.isArray(payload.list) ? payload.list.length : 0;
          } else if (component.component_id === "story") {
            const payload = parseComponentData(component);
            entry.storyCount = payload && Array.isArray(payload.list) ? payload.list.length : 0;
          } else if (component.component_id === "voice") {
            const payload = parseComponentData(component);
            entry.voiceCount = payload && Array.isArray(payload.list) ? payload.list.length : 0;
          } else if (component.component_id === "textual_research") {
            const payload = parseComponentData(component);
            entry.additionalEntries = payload && Array.isArray(payload.list) ? payload.list.length : 0;
          } else if (component.component_id === "customize") {
            const payload = parseComponentData(component);
            if (payload && typeof payload.data === "string") {
              const doc = new DOMParser().parseFromString(payload.data, "text/html");
              const name = normalise(translateModule(module.name || ""));
              if (/^mentions?$/.test(name) || /mention|упоминан/.test(name)) {
                entry.mentionRows = countMentionRowsInDoc(doc);
              }
              // Media can be a whole module or a section inside another one.
              const media = mediaEntriesInDoc(doc);
              entry.mediaRich = (entry.mediaRich || 0) + media.rich;
              entry.mediaLink = (entry.mediaLink || 0) + media.link;
              // Kept for every free-form module: its title may be in any
              // language.  Scored when the panel renders (characterLoreRows),
              // so a section picked in the panel counts at once.
              entry.customHtml = (entry.customHtml || "") + payload.data;
              if (/рекомендац|recommend/.test(name)) {
                entry.recommendations = recommendationKeysFromHtml(payload.data);
              }
            }
          }
        }
        modules[id] = entry;
        if (entry.additionalEntries != null) additional = entry;
      }
      state.entryData = { page, modules, additional };
      state.entryDataKey = key;
      return state.entryData;
    } catch (_) {
      state.entryData = null;
      state.entryDataKey = key;
      return null;
    }
  }

  function menuFromBreadcrumb() {
    // The editor exposes the category in the side menu, e.g.
    // "Книги/Краткая история…".  Prefer it over page breadcrumbs.
    const editorCategory = document.querySelector(
      ".et-menu-type-value, [class*='menu-type-value']"
    );
    if (editorCategory) {
      const value = (editorCategory.innerText || "").split("/")[0].trim();
      if (value) {
        const translated = translateMenu(value);
        if (translated) return translated;
      }
    }
    const crumb = document.querySelector("[class*='bread'], [class*='crumb']");
    if (!crumb) return "";
    const parts = (crumb.innerText || "")
      .split("/")
      .map((part) => part.trim())
      .filter(Boolean)
      .filter((part) => !/^home$/i.test(part));
    return parts.length >= 2 ? translateMenu(parts[parts.length - 2]) : "";
  }

  function isEditorPage() {
    return /\/editor\/\d+/.test(location.pathname);
  }

  function isEditMode() {
    return (
      /\/editor\//.test(location.pathname) ||
      Boolean(
        document.querySelector(
          "[contenteditable='true'], [contenteditable='true'].ProseMirror, .ProseMirror[contenteditable='true']"
        )
      )
    );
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

  // Column labels that are safe to treat as a header even without <th>.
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

  // The first row is a header only when it really looks like column names:
  // either it uses <th>, every cell is a known label, every cell is bold
  // (HoYoWiki writes headers as <td><p><strong>…), or it is plain text while
  // the data rows below contain links, images or entries.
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
    // HoYoWiki's real table format: the header is a bold <strong> in every
    // <td>, while the data rows below are not bold.  This does not depend on
    // the language or on the exact column names.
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
    // If the first row is plain and the following rows are structured, the
    // first row is a header.  Two plain rows are data.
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

  // A Relationships table (owner, 2026-12-06): two columns in every row; the
  // left one holds a card or a short name, the right one text, which may link
  // articles inline but holds no cards.  This structure is used in NPC,
  // Geography (Nations), Groups (Affiliations) and Definitions articles even
  // when the section title is not literally "Relationships".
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

  // ------------------------------------------------------------------ //
  // Table column widths
  // ------------------------------------------------------------------ //
  // HoYoWiki tables use table-layout: fixed.  With merged cells the widths
  // are naturally different, so those tables are ignored.  A table without
  // merges must have equal columns; an explicit <col style="width:…"> from a
  // column drag makes them unequal.
  function tableColumnWarnings(roots) {
    const warnings = [];
    let index = 0;
    for (const root of roots || []) {
      for (const table of root.querySelectorAll("table")) {
        index += 1;
        if (!table.isConnected) continue;
        if (table.getBoundingClientRect().width < 60) continue;
        // Ignore merged columns, but still check the rest of the table.  Use
        // the first row that has at least two plain cells.
        const rows = [...table.querySelectorAll("tr")];
        const sample = rows
          .map((row) =>
            [...row.children].filter(
              (cell) => cell.tagName === "TD" || cell.tagName === "TH"
            )
          )
          .find(
            (cells) =>
              cells.filter(
                (cell) => cell.colSpan === 1 && cell.rowSpan === 1
              ).length >= 2
          );
        if (!sample) continue;
        const plain = sample.filter(
          (cell) => cell.colSpan === 1 && cell.rowSpan === 1
        );
        const widths = plain
          .map((cell) => cell.getBoundingClientRect().width)
          .filter((width) => width > 0);
        if (widths.length < 2) continue;
        const min = Math.min(...widths);
        const max = Math.max(...widths);
        if (max - min > 1) {
          warnings.push({ index, columns: plain.length });
        }
      }
    }
    return warnings;
  }

  function currentTableColumnWarnings() {
    if (auditIdFromUrl()) return [];
    const roots = isEditorPage()
      ? [...document.querySelectorAll(".ed-module")]
      : [...document.querySelectorAll(".genshin-entry-child-page-module")];
    return tableColumnWarnings(roots);
  }

  const tableWarningTexts = new Set();

  function tableColumnsWarningText(items) {
    const text = items
      .map((item) =>
        `${t("warn.tableColumns", "Ширина колонок изменена")} — ${t(
          "warn.tableColumnsTable",
          "таблица"
        )} ${item.index}. ${t(
          "warn.tableColumnsHint",
          "Колонки неодинаковые: проверьте, не сдвинута ли колонка."
        )}`
      )
      .join(" ");
    if (text) tableWarningTexts.add(text);
    return text;
  }

  // Option lists for the unrecognised-heading picker, per category.
  function sectionChoiceOptions(family) {
    if (family === RESOURCE_FAMILY) return RESOURCE_SECTION_OPTIONS;
    if (family === CHARACTER_LORE_FAMILY) return CHARACTER_LORE_OPTIONS;
    return [];
  }

  function sectionFlagsHtml(flags) {
    if (!flags || !flags.length) return "";
    const lines = flags
      .map((flag) => {
        const options = [
          ["", t("section.choose", "— не распознан —")],
          [SECTION_CHOICE_MERGE, t("section.merge", "Часть раздела выше")],
          ...sectionChoiceOptions(flag.family),
          [SECTION_CHOICE_NONE, t("section.none", "Не оплачивается")]
        ];
        const where = flag.module ? ` <small>(${escapeHtml(flag.module)})</small>` : "";
        return `<label class="hwgc-rw-section-flag"><span>«${escapeHtml(flag.title)}»${where}</span>
          <select class="hwgc-rw-select" data-rw-section-choice="${escapeAttr(flag.key)}">${options
            .map(([value, label]) => `<option value="${escapeAttr(value)}">${escapeHtml(label)}</option>`)
            .join("")}</select></label>`;
      })
      .join("");
    return `<div class="hwgc-rw-warning hwgc-rw-section-flags">• ${escapeHtml(
      t(
        "section.unrecognized",
        "Разделы не распознаны и не оценены. Выберите, что это за раздел: выбор сохраняется только в этом браузере и применяется ко всем статьям с таким заголовком."
      )
    )}${lines}</div>`;
  }

  function fillBanner(banner, warnings, computed) {
    const flags = (computed && computed.sectionFlags) || [];
    banner.hidden = !warnings.length && !flags.length;
    banner.innerHTML =
      warnings.map((warning) => warningLineHtml(warning)).join("") + sectionFlagsHtml(flags);
  }

  function warningLineHtml(warning) {
    // The audit prefixes the warning with the module name ("Прохождение: …"),
    // so an exact Set lookup is not enough.  Match the translated phrase too.
    const marker = t("warn.tableColumns", "Ширина колонок изменена");
    const quoteMarker = t(
      "warn.quotes",
      "Typographic quotes are used in English text (’ “ ”). Use straight quotes: ' and \"."
    );
    const danger =
      tableWarningTexts.has(warning) ||
      (marker && String(warning).includes(marker)) ||
      (quoteMarker && String(warning).includes(quoteMarker))
        ? " hwgc-rw-warning-danger"
        : "";
    return `<div class="hwgc-rw-warning${danger}">• ${escapeHtml(warning)}</div>`;
  }

  // English wiki text uses straight quotes; curly apostrophes and quotation
  // marks are a formatting mistake there (and normal typography in Russian).
  function looksEnglishArticle(text) {
    const sample = String(text || "");
    const cyrillic = (sample.match(/[А-Яа-яЁё]/g) || []).length;
    const latin = (sample.match(/[A-Za-z]/g) || []).length;
    if (cyrillic >= 15 && cyrillic >= latin * 0.22) return false;
    if (latin >= 40 && cyrillic < latin * 0.05) return true;
    const lang = pageLang();
    return /^en/i.test(lang) && !/^ru/i.test(lang);
  }

  function typographicQuoteWarning(text) {
    const sample = String(text || "");
    if (!/[\u2018\u2019\u201C\u201D]/.test(sample)) return "";
    if (!looksEnglishArticle(sample)) return "";
    return t(
      "warn.quotes",
      "Typographic quotes are used in English text (’ “ ”). Use straight quotes: ' and \"."
    );
  }

  // Audit works with the API HTML, where widths are stored in <colgroup>.
  function htmlTableSignatures(module) {
    const signatures = [];
    for (const component of (module && module.components) || []) {
      const payload = parseComponentData(component);
      if (!payload || typeof payload.data !== "string" || !payload.data) continue;
      const doc = new DOMParser().parseFromString(payload.data, "text/html");
      for (const table of doc.querySelectorAll("table")) {
        const cols = [...table.querySelectorAll("colgroup > col")];
        if (cols.length) {
          if (cols.some((col) => Number(col.getAttribute("span") || 1) > 1)) {
            signatures.push("span");
            continue;
          }
          signatures.push(
            cols
              .map((col) => {
                const match = String(col.getAttribute("style") || "").match(
                  /width\s*:\s*([\d.]+)px/i
                );
                return match ? String(Math.round(Number(match[1]))) : "";
              })
              .join("|")
          );
          continue;
        }
        // HoYoWiki stores column widths on the cells as colwidth="492".
        // A table with colspan/rowspan in its first row cannot be mapped to
        // plain columns, so it is ignored.
        const firstRow = table.querySelector("tr");
        if (!firstRow) {
          signatures.push("");
          continue;
        }
        const cells = [...firstRow.children].filter(
          (cell) => cell.tagName === "TD" || cell.tagName === "TH"
        );
        if (
          !cells.length ||
          cells.some((cell) => cell.colSpan > 1 || cell.rowSpan > 1)
        ) {
          signatures.push("span");
          continue;
        }
        signatures.push(
          cells
            .map((cell) => {
              const value = String(cell.getAttribute("colwidth") || "").trim();
              return /^\d+(\.\d+)?$/.test(value)
                ? String(Math.round(Number(value)))
                : "";
            })
            .join("|")
        );
      }
    }
    return signatures;
  }

  function unequalTableSignature(signature) {
    if (!signature || signature === "span") return false;
    const widths = signature
      .split("|")
      .map((value) => (value === "" ? null : Number(value)));
    const explicit = widths.filter((value) => value != null);
    if (!explicit.length) return false;
    const allExplicit = widths.every((value) => value != null);
    const min = Math.min(...explicit);
    const max = Math.max(...explicit);
    return !allExplicit || max - min > 0.5;
  }

  function htmlTableColumnWarnings(newModule, oldModule) {
    const next = htmlTableSignatures(newModule);
    const items = [];
    next.forEach((signature, index) => {
      if (!unequalTableSignature(signature)) return;
      items.push({
        index: index + 1,
        columns: signature.split("|").length
      });
    });
    return items;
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

  // Some editor versions wrap a table in .tableWrapper, others render the
  // wrapper and the table as siblings or reuse the wrapper for a non-table
  // block.  Count every <table> once and add only wrappers that do not contain
  // a table, so the wrapper never doubles the plate count.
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

  // A real entry renders an icon/article or a link; an empty editor
  // placeholder (.et-mce / .custom-entry-wrapper without content) is not a
  // plate.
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

  // A functional Overview row is a table row that actually links somewhere.
  // A row with only words (a section title or column labels) is a header and is
  // not paid, even when the table itself contains entries in another row.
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
    // The site renders the Location Map button as <custom-map url="..."> in
    // the API HTML and as .custom-map-wrapper in the page; both are links.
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

  // A functional Overview plate is a table that actually links somewhere:
  // a wiki entry, a navigational link or a URL.  Heading-only tables and
  // editor toolbars are a formatting quirk and are not paid.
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
      ...root.querySelectorAll(".custom-image-wrapper, .custom-image, .et-image")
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
    const gifs = rawImages.filter((image) => /\.gif(\?|$)/i.test(image.src || "")).length;
    const links = uniqueElements([...root.querySelectorAll("a[href]")]).filter((link) => {
      const href = link.getAttribute("href") || "";
      return href && !href.startsWith("#") && !/^javascript:/i.test(href);
    }).length;

    const sectionHeads = [...root.querySelectorAll("h1, h2, h3, h4")].filter(
      (heading) => !heading.closest(".entry-common-module-title")
    );
    // "Section" as a reward unit means large sections (H1/H2); H3/H4 are
    // usually sub-items inside one section (Relationships, Related Items…).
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

  // Structural image/video counts.  They count slots, not unique URLs: the
  // editor and the gallery render lazy placeholders, so several new pictures
  // can share one placeholder URL and src-diffing would count them as one.
  function imageUnitCount(root) {
    if (!root) return 0;
    const wrappers = uniqueElements([
      ...root.querySelectorAll(".custom-image-wrapper, .custom-image, .et-image")
    ]);
    const gallerySlots = uniqueElements([
      ...root.querySelectorAll(
        ".gallery-item, .et-gallery-item, .d-img, [class*='gallery'] img, [class*='gallery'] .d-img"
      )
    ]);
    // The editor gallery is a tab strip: one tab per picture, but only the
    // active tab renders its image.  Count the tabs, not the visible preview.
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
    // Videos can be iframes, cards, links or rows of the editor's Excel
    // preview.  Count unique video ids from the whole markup so a section with
    // several videos gives several units.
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
    // An entry card's icon is part of the card (counted in `entries`).  The
    // editor lazy-loads it: a placeholder src is replaced by the real icon
    // while the writer scrolls, which is not a change (1915 Butter).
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
      // Cards or headings: a Talent Overview alone is text under a heading.
      recommendations: root.querySelector(`${ENTRY_SELECTOR}, h1, h2, h3, h4`) ? recommendationKeys(root) : null
    });
    return content;
  }

  function slug(value) {
    return normalise(value).replace(/[^a-zа-я0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80);
  }

  function buildSubsections(contentRoot, moduleKey) {
    const headings = [...contentRoot.querySelectorAll("h1, h2, h3, h4")].filter(
      (heading) =>
        !heading.closest(".entry-common-module-title") &&
        // A title inside a media entry must not split the section.
        !heading.closest(
          "table, custom-post, figure, li, [class*='media'], [class*='video'], [class*='post']"
        )
    );
    const result = [];
    for (const heading of headings) {
      const title = (heading.innerText || heading.textContent || "").trim();
      if (!title) continue;
      const nodes = [];
      let node = heading;
      while (node) {
        nodes.push(node);
        node = node.nextSibling;
        if (node && node.nodeType === 1 && /^H[1-4]$/.test(node.tagName)) break;
      }
      const holder = document.createElement("div");
      for (const part of nodes) holder.appendChild(part.cloneNode(true));
      const counts = measureElement(holder);
      if (!counts.textLength && !counts.images && !counts.tables) continue;
      const content = extractDomContent(holder);
      result.push({
        key: `${moduleKey}::${slug(title)}`,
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

  // Abstract in the editor keeps the filter/tags outside the description
  // editor, so a tag-only change is invisible to the text diff.  Capture the
  // module markup (buttons/chrome stripped) so any change there counts.
  // Filters and tags are interactive controls.  Their state often lives in
  // properties (`checked`, `selectedIndex`) rather than attributes, so a clone
  // of the markup does not see the change.  Read the live values instead.
  function editorFilterSignature(element) {
    if (!element) return "";
    const parts = [];
    const selector =
      "input, select, textarea, [aria-pressed], [aria-selected], [class*='filter'], [class*='tag'], [class*='chip']";
    let nodes = [...element.querySelectorAll(selector)];
    if (!nodes.length && element.parentElement) {
      // Some editor layouts keep the filter bar next to the module instead of
      // inside it.
      nodes = [...element.parentElement.querySelectorAll(selector)].filter(
        (node) => !node.closest(".ed-module") || node.closest(".ed-module") === element
      );
    }
    for (const node of nodes) {
      if (node.closest(".ed-module-btn, button")) continue;
      const bits = [node.tagName, String(node.className || "").replace(/\s+/g, " ").slice(0, 120)];
      if ("type" in node) bits.push(String(node.type));
      if ("checked" in node) bits.push(node.checked ? "1" : "0");
      if ("value" in node && typeof node.value === "string" && node.value.length <= 80) {
        bits.push(node.value);
      }
      if ("selectedIndex" in node) bits.push(String(node.selectedIndex));
      for (const attr of ["aria-pressed", "aria-selected", "aria-checked", "data-value", "data-selected"]) {
        const value = node.getAttribute(attr);
        if (value != null) bits.push(`${attr}=${value}`);
      }
      const text = (node.innerText || "").replace(/\s+/g, " ").trim().slice(0, 80);
      if (text) bits.push(text);
      parts.push(bits.join("~"));
    }
    return parts.join("|");
  }

  function editorModuleSignature(element) {
    if (!element) return "";
    const clone = element.cloneNode(true);
    for (const node of clone.querySelectorAll(
      ".ed-module-btn, button, svg, script, style"
    )) {
      node.remove();
    }
    let html = clone.innerHTML || "";
    html = html.replace(/<!--[\s\S]*?-->/g, " ");
    html = html.replace(
      /ProseMirror-(focused|selectednode|hideselection|trailingBreak)/g,
      ""
    );
    html = html.replace(/\s+\d+\s*\/\s*\d+\s*/g, " ");
    html = html.replace(/\sstyle="[^"]*"/g, "");
    html = html.replace(/\s+/g, " ").trim();
    return html;
  }

  function analyseModule(element, index) {
    try {
      return analyseModuleUnsafe(element, index);
    } catch (error) {
      console.debug("HWGC module", error);
      return null;
    }
  }

  function publishedModuleName(moduleId) {
    const page = state.entryData && state.entryData.page;
    if (!moduleId || !page || state.entryDataKey !== `${entryIdFromUrl()}|${pageLang()}`) return "";
    const module = (page.modules || []).find((item) => String(item.id) === String(moduleId));
    return (module && module.name) || "";
  }

  function analyseModuleUnsafe(element, index) {
    if (
      !element ||
      element.nodeType !== 1 ||
      typeof element.querySelector !== "function"
    ) {
      return null;
    }
    const idMatch = (element.id || "").match(/^(\d+)_(.*)$/);
    const moduleId = idMatch ? idMatch[1] : "";
    const component = idMatch ? idMatch[2] : "";
    const titleElement =
      element.querySelector(".entry-common-module-title") ||
      element.querySelector(".ed-module-title") ||
      element.querySelector("[class*='module-title']");
    const headings = [...element.querySelectorAll("h1, h2, h3, h4")].filter(
      (heading) => !heading.closest(".entry-common-module-title")
    );
    const firstHeading = headings[0];
    // While a module is open for editing its title is a <textarea
    // class="ed-title-input"> (its value is not in innerText, which is then a
    // single space).  If it is still
    // empty, the published name of the same module id comes before the first
    // heading, which is a section ("Обзор талантов"), not the module.
    const titleInput =
      titleElement && titleElement.querySelector("textarea.ed-title-input:not(.hidden), input");
    const title = (
      (titleElement && titleElement.innerText.trim()) ||
      (titleInput && titleInput.value.trim()) ||
      publishedModuleName(moduleId) ||
      (firstHeading && firstHeading.innerText) ||
      ""
    ).trim().replace(/\s+/g, " ");

    let contentRoot =
      element.querySelector(".ed-module-content") ||
      element.querySelector(".et-custom-editor");
    // Some editor modules (for example an empty Timeline) have no content
    // container at all.  Falling back to the whole .ed-module would count the
    // title and the Edit/Confirm buttons as text and pay the module as if it
    // had content.  Strip that chrome before measuring instead.
    if (!contentRoot && element.classList.contains("ed-module")) {
      const clone = element.cloneNode(true);
      for (const chrome of clone.querySelectorAll(
        ".ed-module-top, .ed-module-title, .ed-module-btn, .ed-module-btn-edit, .ed-module-actions, [class*='module-title']"
      )) {
        chrome.remove();
      }
      contentRoot = clone;
    }
    if (!contentRoot) contentRoot = element;
    const counts = measureElement(contentRoot);
    const moduleKey = moduleId || `module-${index}`;
    const englishReference =
      state.entryEnglish && state.entryEnglishKey === entryIdFromUrl()
        ? state.entryEnglish
        : null;
    const englishName = englishReference
      ? englishReferenceForModule({ id: moduleId, title }, englishReference).name
      : "";
    const titleEn = moduleEnglishTitle(title, component, englishName);
    // ID 0 and the English title are language-independent; the first module
    // of the editor is also the Abstract when a translated title is unknown.
    const isAbstractModule =
      moduleId === "0" ||
      /icons?\s*(&|and)\s*description|^abstract$/i.test(titleEn) ||
      index === 0;

    const content = extractDomContent(contentRoot);
    let placeholderOnly = false;
    if (
      element.classList.contains("ed-module") &&
      isEditorPlaceholderText(content.text) &&
      !counts.images &&
      !counts.videos &&
      !counts.tables &&
      !counts.dataRows &&
      !counts.skills &&
      !content.entries.length &&
      !content.images.length &&
      !content.videos.length
    ) {
      placeholderOnly = true;
      counts.textLength = 0;
      counts.sections = 0;
      counts.headingCount = 0;
      counts.headings = [];
      content.text = "";
      content.textLen = 0;
      content.blocks = [];
      content.rawLength = 0;
    }
    const isAdditional =
      /^additional information$/i.test(String(titleEn || "").trim()) ||
      /^дополнительно$/i.test(String(title || "").trim()) ||
      moduleId === "25" ||
      moduleId === "27";
    if (isAdditional) {
      const records = countAdditionalRecords(contentRoot);
      if (records) content.additionalEntries = records;
    }

    return {
      key: moduleKey,
      id: moduleId,
      index,
      element,
      title: title || `Модуль ${moduleId || index + 1}`,
      titleEn,
      content,
      mediaRich: mediaEntriesInElement(contentRoot).rich,
      mediaLink: mediaEntriesInElement(contentRoot).link,
      signature: isAbstractModule
        ? `${editorModuleSignature(element)}##${editorFilterSignature(element)}`
        : "",
      emptyEditor: placeholderOnly,
      ...counts,
      subsections: buildSubsections(contentRoot, moduleKey)
    };
  }

  function analysePage() {
    try {
      return analysePageUnsafe();
    } catch (error) {
      console.debug("HWGC page analysis", error);
      return {
        entryId: entryIdFromUrl(),
        title: document.title || "",
        menu: "",
        edit: false,
        modules: [],
        fallback: true,
        error: true
      };
    }
  }

  function analysePageUnsafe() {
    const entryId = entryIdFromUrl();
    // The panel can be refreshed before the rule files finish loading (slow
    // storage, an SPA switch, a retry after an error).  Treat missing data as
    // empty instead of throwing a TypeError in the content script.
    const caps = (state.data && state.data.caps) || {};
    const capsEntry = entryId && caps.entries ? caps.entries[entryId] : null;
    const englishRaw =
      state.entryEnglish && state.entryEnglishKey === entryId
        ? state.entryEnglish.menu
        : "";
    const englishMenu = englishRaw ? translateMenu(englishRaw) || englishRaw : "";
    const detectedMenu =
      (capsEntry && capsEntry.menu) || englishMenu || translateMenu(menuFromBreadcrumb()) || "";
    const menu = state.menuOverride || detectedMenu;
    const menuCaps = (caps.menu_sections || []).filter((row) => row[0] === menu);
    const edit = isEditMode();

    let moduleElements = uniqueElements([
      ...document.querySelectorAll(".genshin-entry-child-page-module"),
      ...document.querySelectorAll(".ed-module"),
      ...document.querySelectorAll("[class*='anchor_entry_module_']")
    ]);

    let fallback = false;
    if (!moduleElements.length && entryId) {
      const editorRoots = uniqueElements([
        ...document.querySelectorAll(".et-custom-editor"),
        ...document.querySelectorAll(".ProseMirror")
      ]).filter((element) => (element.innerText || "").trim().length > 20);
      if (editorRoots.length) {
        moduleElements = editorRoots;
        fallback = true;
      } else {
        const root = document.querySelector(".genshin-entry-page, main, article") || document.body;
        moduleElements = [root];
        fallback = true;
      }
    }

    const modules = moduleElements
      .map((element, index) => {
        try {
          return analyseModule(element, index);
        } catch (error) {
          console.debug("HWGC: module skipped", error);
          return null;
        }
      })
      .filter(Boolean)
      .map((module) => {
        if (fallback) {
          module.title = module.title || "Статья";
          module.fallback = true;
        }
      const entryCapRow =
        capsEntry && capsEntry.modules
          ? capsEntry.modules.find((row) => String(row[0]) === String(module.id))
          : null;
      const menuCapRow =
        !entryCapRow && menuCaps.length
          ? menuCaps.find((row) => normalise(row[1]) === normalise(module.title))
          : null;
      const capRow = entryCapRow || menuCapRow || null;
      module.cap = entryCapRow
        ? { first: entryCapRow[2], add: entryCapRow[3], error: entryCapRow[4], unpublished: entryCapRow[5] }
        : menuCapRow
          ? { first: menuCapRow[3], add: menuCapRow[4], error: menuCapRow[5], unpublished: menuCapRow[6] }
          : null;
      if ((!module.title || /^Модуль \d+$/.test(module.title)) && capRow && capRow[1]) {
        module.title = String(capRow[1]);
      }
      return module;
    });

    // The editor keeps Description / Additional Information / Voice-Over as
    // child blocks inside the Abstract module.  They have their own caps and
    // rules, so promote each child block to a module-like row.
    if (moduleElements.some((element) => element.classList.contains("ed-module"))) {
      const children = [...document.querySelectorAll(".ed-module-header-child")];
      for (const child of children) {
        const title = (child.querySelector(".ed-module-header-child-title")?.innerText || "").trim();
        if (!title) continue;
        const translated = englishSectionName(title);
        const capRow =
          capsEntry && capsEntry.modules
            ? capsEntry.modules.find(
                (row) =>
                  normalise(row[1]) === normalise(translated) ||
                  normalise(row[1]) === normalise(title)
              )
            : null;
        const id = capRow ? String(capRow[0]) : "";
        if (id && modules.some((module) => String(module.id) === id)) continue;
        const empty = Boolean(child.querySelector(".ed-module-header-child-empty"));
        const counts = empty
          ? {
              textLength: 0,
              sections: 0,
              headingCount: 0,
              headings: [],
              images: 0,
              galleryItems: 0,
              videos: 0,
              tables: 0,
              rows: 0,
              listItems: 0,
              gifs: 0,
              links: 0,
              skills: 0
            }
          : measureElement(child);
        const childContent = empty ? emptyContent() : extractDomContent(child);
        if (
          !empty &&
          (/^additional information$/i.test(String(translated || "").trim()) ||
            /^дополнительно$/i.test(String(title || "").trim()))
        ) {
          const records = countAdditionalRecords(child);
          if (records) childContent.additionalEntries = records;
        }
        let childKey = id ? `child-${id}` : `child-${slug(title)}`;
        if (modules.some((module) => module.key === childKey)) {
          let suffix = 2;
          while (modules.some((module) => module.key === `${childKey}-${suffix}`)) {
            suffix += 1;
          }
          childKey = `${childKey}-${suffix}`;
        }
        modules.push({
          key: childKey,
          id,
          index: modules.length,
          element: child,
          title,
          titleEn: translated,
          content: childContent,
          ...counts,
          ...(childContent.additionalEntries
            ? { additionalEntries: childContent.additionalEntries }
            : {}),
          subsections: [],
          emptyEditor: empty,
          cap: capRow
            ? { first: capRow[2], add: capRow[3], error: capRow[4], unpublished: capRow[5] }
            : null
        });
      }
    }

    // Modules known from the wiki database but not rendered in the current
    // view (tabs, child pages, lazy sections).  They still count for error
    // correction and remind the moderator that the article has more sections.
    if (capsEntry && capsEntry.modules) {
      const realIds = new Set(modules.map((module) => String(module.id || "")).filter(Boolean));
      for (const row of capsEntry.modules) {
        const id = String(row[0] || "");
        const name = String(row[1] || "").trim();
        if (!id || !name || realIds.has(id)) continue;
        modules.push({
          key: `virtual-${id}`,
          id,
          virtual: true,
          index: modules.length,
          element: null,
          title: name,
          titleEn: id === "0" ? "Icons & Description" : translateModule(name),
          content: emptyContent(),
          textLength: 0,
          sections: 0,
          headingCount: 0,
          headings: [],
          images: 0,
          galleryItems: 0,
          videos: 0,
          tables: 0,
          rows: 0,
          gifs: 0,
          links: 0,
          skills: 0,
          cap: { first: row[2], add: row[3], error: row[4], unpublished: row[5] }
        });
      }
    }

    // Merge module data from the entry API: gallery/video counts, skills,
    // mentions (rows minus the character-link row), media entries and the
    // "Дополнительно" popup, which is not rendered as a normal module.
    if (state.entryData) {
      for (const module of modules) {
        const remote = state.entryData.modules[String(module.id)];
        if (!remote) continue;
        // The editor sometimes shows the placeholder name "Blank" while the
        // module is known as "Медиа"/"Media" in the API.  Use the API name so
        // the module is classified (and titled) correctly.
        const rawTitle = String(module.title || "").trim();
        if (remote.name && (!rawTitle || /^(blank|модуль \d+|module \d+)$/i.test(rawTitle))) {
          module.title = remote.name;
          const english =
            state.entryEnglish &&
            state.entryEnglish.names &&
            state.entryEnglish.names[String(module.id)];
          // A known name is translated; the English module of the same id
          // can be another module (11163: id 34 is "Media" in English).
          const known = translateModule(remote.name) !== remote.name;
          module.titleEn = englishSectionName(known ? remote.name : english || remote.name);
        }
        // The editor draft is the source of truth for counts; the public API
        // only enriches the viewer.
        if (!edit) {
          if (remote.galleryCount != null) {
            module.galleryItems = remote.galleryCount;
            module.images = remote.galleryCount;
          }
          if (remote.videoCount != null) module.videos = remote.videoCount;
          if (remote.skillsCount != null) module.skills = Math.max(module.skills || 0, remote.skillsCount);
          if (remote.storyCount > 0) {
            module.textLength = Math.max(module.textLength || 0, 1);
            module.sections = Math.max(module.sections || 0, 1);
            module.storyCount = remote.storyCount;
          }
          if (remote.voiceCount > 0) {
            module.textLength = Math.max(module.textLength || 0, 1);
            module.sections = Math.max(module.sections || 0, 1);
            module.voiceCount = remote.voiceCount;
          }
        }
        if (remote.mentionRows != null) module.mentionRows = remote.mentionRows;
        if (remote.customHtml != null) module.customHtml = remote.customHtml;
        if (remote.recommendations) module.recommendations = remote.recommendations;
        if (remote.mediaRich != null) {
          module.mediaRich = remote.mediaRich;
          module.mediaLink = remote.mediaLink || 0;
        }
        if (remote.additionalEntries != null) {
          const editorPath = /\/editor\//.test(location.pathname);
          if (!editorPath) {
            // The published API is authoritative for the viewer.  Counting
            // selector matches on the rendered page can pick up unrelated
            // nodes (e.g. comment editors) and inflate one record to dozens.
            module.additionalEntries = remote.additionalEntries;
          } else {
            const localEntries =
              Number(module.content && module.content.additionalEntries) || 0;
            module.additionalEntries = Math.min(
              500,
              Math.max(
                remote.additionalEntries,
                localEntries,
                moduleHasContent(module) ? 1 : 0
              )
            );
          }
        }
      }

      for (const remote of Object.values(state.entryData.modules || {})) {
        if (!remote.id || modules.some((module) => String(module.id) === String(remote.id))) continue;
        const isStory = (remote.storyCount || 0) > 0;
        const isVoice = (remote.voiceCount || 0) > 0;
        if (!isStory && !isVoice) continue;
        modules.push({
          key: `api-${remote.id}`,
          id: String(remote.id),
          virtual: true,
          index: modules.length,
          element: null,
          title: remote.name || (isStory ? "Описание" : "Озвучивание"),
          titleEn: isStory ? "Description" : "Voice-Over",
          content: emptyContent(),
          textLength: 1,
          sections: 1,
          headingCount: 0,
          headings: [],
          images: 0,
          galleryItems: 0,
          videos: 0,
          tables: 0,
          rows: 0,
          listItems: 0,
          gifs: 0,
          links: 0,
          skills: 0,
          storyCount: remote.storyCount || 0,
          voiceCount: remote.voiceCount || 0,
          subsections: []
        });
      }

      const additional = state.entryData.additional;
      if (
        additional &&
        additional.additionalEntries > 0 &&
        !modules.some((module) => String(module.id) === String(additional.id))
      ) {
        modules.push({
          key: `additional-${additional.id || "25"}`,
          id: additional.id || "25",
          virtual: true,
          index: modules.length,
          element: null,
          title: additional.name || "Дополнительно",
          titleEn: "Additional Information",
          content: emptyContent(),
          textLength: 0,
          sections: 0,
          headingCount: 0,
          headings: [],
          images: 0,
          galleryItems: 0,
          videos: 0,
          tables: 0,
          rows: 0,
          listItems: 0,
          gifs: 0,
          links: 0,
          skills: 0,
          additionalEntries: additional.additionalEntries,
          subsections: []
        });
      }
    }

    // Abstract is the article header (icon + short description), not a DOM
    // module in the public view.
    const abstractModule = modules.find(
      (module) =>
        String(module.id) === "0" ||
        /icons?\s*(&|and)\s*description|^abstract$/i.test(module.titleEn || module.title)
    );
    const headerDesc =
      document.querySelector(".detail-header-common-describe")?.innerText?.trim() ||
      document.querySelector(".detail-header-cover-describe")?.innerText?.trim() ||
      "";
    if (!edit && abstractModule) {
      if (!moduleHasContent(abstractModule)) {
        // A name-only page has no Abstract: do not invent a description or a
        // section for it.  Only real header content is rewarded.
        abstractModule.textLength = headerDesc.length;
        abstractModule.sections = headerDesc ? 1 : 0;
        abstractModule.titleEn = "Icons & Description";
        abstractModule.abstract = Boolean(headerDesc.trim());
      }
    } else if (!edit && !abstractModule && entryId && headerDesc.trim()) {
      // Only a real article page gets an Abstract.  List pages such as the
      // Review Center have no entry id and must not show a phantom 10.
      modules.unshift({
          key: "abstract",
          id: "0",
          virtual: true,
          abstract: true,
          index: 0,
          element: null,
          title: "Abstract",
          titleEn: "Icons & Description",
          content: emptyContent(),
          textLength: headerDesc.length,
          sections: headerDesc ? 1 : 0,
          headingCount: 0,
          headings: [],
          images: 0,
          galleryItems: 0,
          videos: 0,
          tables: 0,
          rows: 0,
          listItems: 0,
          gifs: 0,
          links: 0,
          skills: 0,
          subsections: []
        });
    }

    for (const module of modules) {
      module.analysisMenu = menu;
      for (const subsection of module.subsections || []) {
        subsection.analysisMenu = menu;
      }
    }

    return {
      entryId,
      title: (capsEntry && capsEntry.name) || document.title.replace(/\s*[-|].*$/, "") || "",
      menu,
      detectedMenu,
      edit,
      fallback,
      modules,
      capsEntry,
      url: location.href
    };
  }

  // ------------------------------------------------------------------ //
  // Editor: reward only for content added after the baseline snapshot
  // ------------------------------------------------------------------ //

  // A schema bump invalidates baselines captured by older versions (they could
  // be taken before the editor finished loading).
  const EDITOR_BASELINE_SCHEMA = 5;

  function editorBaselineKey(entryId) {
    let token = "";
    try {
      token = sessionStorage.getItem("hwgcTabToken") || "";
      if (!token) {
        token = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
        sessionStorage.setItem("hwgcTabToken", token);
      }
    } catch (_) {
      token = "default";
    }
    return `rewardEditorBaseline:${entryId}:${token}`;
  }

  async function saveEditorBaseline(baseline) {
    if (!baseline || !baseline.entryId) return;
    try {
      await chrome.storage.local.set({ [editorBaselineKey(baseline.entryId)]: baseline });
    } catch (_) {
      /* storage can be unavailable in some profiles */
    }
  }

  async function loadEditorBaseline(entryId) {
    if (!entryId) return null;
    try {
      const key = editorBaselineKey(entryId);
      const stored = await chrome.storage.local.get(key);
      const baseline = stored && stored[key];
      return baseline && baseline.entryId === entryId && baseline.modules ? baseline : null;
    } catch (_) {
      return null;
    }
  }

  function snapshotEditorBaseline(analysis) {
    if (!analysis) return;
    state.diffCache.clear();
    state.draftPreImport = false;
    state.editorEdits = Object.create(null);
    state.editorOpen = Object.create(null);
    state.editorConfirmed = Object.create(null);
    state.confirmedRewards = Object.create(null);
    state.notificationModules = Object.create(null);
    state.notificationBaseline = null;
    state.editorBaseline = {
      entryId: analysis.entryId,
      at: Date.now(),
      schema: EDITOR_BASELINE_SCHEMA,
      importSource: state.importSource || "",
      importSession: state.importSession || null,
      confirmed: {},
      notification: {},
      modules: Object.fromEntries(
        (analysis.modules || []).map((module) => [
          module.key,
          {
            content: module.content || emptyContent(),
            signature: module.signature || "",
            mediaRich: module.mediaRich || 0,
            mediaLink: module.mediaLink || 0,
            // Resource rows at the Edit click (the stored baseline has no DOM).
            ...baselineMarkup(analysis.menu, module, module.element),
            subsections: Object.fromEntries(
              (module.subsections || []).map((subsection) => [
                subsection.key,
                {
                  content: subsection.content || emptyContent(),
                  mediaRich: subsection.mediaRich || 0,
                  mediaLink: subsection.mediaLink || 0
                }
              ])
            )
          }
        ])
      )
    };
    saveEditorBaseline(state.editorBaseline);
    state.editorSettled = true;
  }

  function editorDomSignature() {
    return [...document.querySelectorAll(".ed-module")]
      .map((element) => {
        const text = (element.innerText || "").replace(/\s+/g, " ").trim();
        return `${text.length}:${element.querySelectorAll("img").length}:${element.querySelectorAll("table tbody tr").length}`;
      })
      .join("|");
  }

  // The editor fills modules asynchronously (attributes, loot, images).  Wait
  // until the module DOM stops changing so the baseline is not taken from a
  // half-loaded state.
  async function waitForEditorSettled() {
    if (state.editorSettled) return;
    if (state.editorSettlePromise) return state.editorSettlePromise;
    state.editorSettlePromise = (async () => {
      let last = "";
      let stable = 0;
      const started = Date.now();
      // 1.6 s of quiet is enough for the editor to finish its first paint.
      // The hard cap keeps the panel responsive even if images keep loading.
      while (Date.now() - started < 4500) {
        const signature = editorDomSignature();
        if (signature && signature === last) {
          stable += 1;
          if (stable >= 4) {
            state.editorSettled = true;
            break;
          }
        } else {
          stable = 0;
          last = signature;
        }
        await new Promise((resolve) => setTimeout(resolve, 400));
      }
      state.editorSettlePromise = null;
    })();
    return state.editorSettlePromise;
  }

  // The editor delta must be measured against the published article, not
  // against whatever was already typed when the extension was opened.  For a
  // new article the published modules are empty, so all editor content counts
  // as added; for an existing article only the difference is rewarded.
  function publishedEditorBaseline(analysis) {
    const data = state.entryData;
    if (!data || !data.page || !analysis) return null;
    const page = data.page;
    const publishedById = new Map(
      (page.modules || []).map((module) => [String(module.id), module])
    );
    const modules = {};
    for (const module of analysis.modules || []) {
      const id = String(module.id || "");
      let content;
      let published = null;
      if (id === "0") {
        const desc = String(page.desc || "");
        content = {
          ...emptyContent(),
          text: desc.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim(),
          rawLength: desc.length
        };
      } else {
        published = publishedById.get(id);
        if (!published && (module.titleEn || module.title)) {
          const target = normalise(module.titleEn || module.title);
          published = (page.modules || []).find(
            (item) =>
              normalise(item.name || "") === target ||
              normalise(translateModule(item.name || "")) === target
          );
        }
        content = published ? extractContent(published) : emptyContent();
      }
      const sectionMap = new Map();
      for (const section of content.sections || []) {
        if (section.title) sectionMap.set(normalise(section.title), section.content);
        if (section.titleEn) sectionMap.set(normalise(section.titleEn), section.content);
      }
      const subsections = {};
      for (const subsection of module.subsections || []) {
        const found =
          sectionMap.get(normalise(subsection.title || "")) ||
          sectionMap.get(normalise(subsection.titleEn || ""));
        subsections[subsection.key] = { content: found || emptyContent() };
      }
      modules[module.key] = {
        content,
        subsections,
        ...baselineMarkup(analysis.menu, module, published ? apiModuleElement(published) : null)
      };
    }
    return {
      entryId: analysis.entryId,
      at: Date.now(),
      version: String(page.version || ""),
      published: true,
      modules
    };
  }

  // Editor placeholders are not article text.  The wiki shows "Empty"/"Пусто"
  // inside an unfilled module, and counting it made an empty Timeline look like
  // a finished section worth 100 points.
  function isEditorPlaceholderText(text) {
    const value = String(text || "").trim().toLowerCase().replace(/\s+/g, " ");
    if (!value) return true;
    return /^(empty|no data|no content|enter content|add content|enter text|пусто|нет данных|нет содержимого|добавить контент|добавить|введите текст)$/i.test(
      value
    );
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

  function publishedPageHasContent(page) {
    if (!page) return false;
    if (String(page.desc || "").replace(/<[^>]*>/g, "").trim()) return true;
    for (const module of page.modules || []) {
      if (contentHasData(extractContent(module))) return true;
    }
    return false;
  }

  async function ensureEditorBaseline(analysis) {
    if (!isEditorPage() || !analysis) return;
    // During SPA navigation the editor briefly renders no modules.  Do not
    // overwrite a good baseline with that empty state; wait for the modules.
    if (!analysis.modules || !analysis.modules.length) return;
    // Reuse the baseline already captured for this article.  It survives page
    // switches and reloads, so the reward keeps counting only additions.
    if (
      state.editorBaseline &&
      state.editorBaseline.entryId === analysis.entryId &&
      !state.editorBaseline.published &&
      state.editorBaseline.schema === EDITOR_BASELINE_SCHEMA
    ) {
      if (!state.editorConfirmed || !Object.keys(state.editorConfirmed).length) {
        state.editorConfirmed = { ...(state.editorBaseline.confirmed || {}) };
      }
      if (!state.notificationModules || !Object.keys(state.notificationModules).length) {
        state.notificationModules = { ...(state.editorBaseline.notification || {}) };
      }
      return;
    }
    const stored = await loadEditorBaseline(analysis.entryId);
    if (
      stored &&
      stored.entryId === analysis.entryId &&
      !stored.published &&
      stored.schema === EDITOR_BASELINE_SCHEMA
    ) {
      state.editorBaseline = stored;
      state.editorConfirmed = { ...(stored.confirmed || {}) };
      state.notificationModules = { ...(stored.notification || {}) };
      if (stored.importSource) state.importSource = stored.importSource;
      if (stored.importSession) state.importSession = stored.importSession;
      state.editorSettled = true;
      return;
    }
    // First visit to this article: remember the editor as it is now.  Wait
    // until asynchronous modules finish loading so partially rendered content
    // is not counted as a later addition.
    state.editorBaseline = null;
    await waitForEditorSettled();
    const settled = analysePage();
    if (!settled.modules || !settled.modules.length) return;
    snapshotEditorBaseline(settled);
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

  function editorAddedUnits(rule, delta) {
    const unit = editorRuleUnit(rule);
    switch (unit) {
      case "image":
        // Compare counts, not sources: lazy loading the editor gallery
        // changes image URLs but does not add pictures.  Count placeholders
        // too, so several pictures added in one edit are not collapsed into
        // one shared placeholder URL.
        if (delta && delta.addedImages != null) return delta.addedImages;
        return Math.max(
          0,
          ((delta.newContent && delta.newContent.images) || []).length -
            ((delta.oldContent && delta.oldContent.images) || []).length
        );
      case "video":
        return delta.addedVideos;
      case "table":
        return delta.addedTables;
      case "tableRow":
        // Only rows that actually link somewhere are functional; a row with
        // only words is a section title or column header and is not paid.
        if (delta.addedLinkedRows != null) return delta.addedLinkedRows;
        if (delta.addedLinkedTables != null) return delta.addedLinkedTables;
        return Math.max(delta.addedTables || 0, addedTableRows(delta));
      case "row":
        return delta.addedDataRows != null
          ? delta.addedDataRows
          : Math.max(0, delta.addedRows - (delta.addedTables || 0));
      case "gif":
        return delta.images.added.filter((src) => /\.gif(\?|$)/i.test(src)).length;
      case "link":
        return delta.items.added.length + delta.addedSentences.length;
      case "section": {
        // "20/Section": every new titled section is paid (11530: four titled
        // tables in Additional Information = 80).  Without new headings, a
        // change is one section.
        const headings = ((delta.headings && delta.headings.added) || []).length;
        if (headings > 0) return headings;
        return delta.volume > 0.01 || delta.addedTextChars >= 20 ? 1 : 0;
      }
      case "flat":
        return delta.volume > 0.01 || delta.addedTextChars >= 20 ? 1 : 0;
      case "tutorial":
        // Teyvat's Resources "10/Tutorial": one tutorial per table row.
        return delta.addedDataRows != null
          ? delta.addedDataRows
          : Math.max(0, (delta.addedRows || 0) - (delta.addedTables || 0));
      case "mediaInfo":
        return (
          delta.entries.added.length +
          delta.images.added.length +
          delta.addedSentences.length
        );
      case "mention":
        return Math.max(
          0,
          (delta.newContent.mentionRows || 0) - (delta.oldContent.mentionRows || 0)
        );
      case "relationship":
        // Only a new table row is a new relationship; a link inside an existing
        // row is a content edit and is handled by the text-edit fallback.
        return relationshipAddedUnits(delta);
      case "item":
      case "quest":
      case "achievement":
      case "character":
        return delta.volume > 0
          ? Math.max(1, delta.entries.added.length + delta.items.added.length)
          : 0;
      case "module":
        {
          const records = Math.max(
            0,
            (delta.newContent.additionalEntries || 0) -
              (delta.oldContent.additionalEntries || 0)
          );
          if (records > 0) return records;
          // Additional Information is always initialised with
          // additionalEntries: 0, so a real edit whose record markup was not
          // recognised must still count as one module edit.
          return delta.volume > 0.01 || delta.addedTextChars >= 20 ? 1 : 0;
        }
      default:
        return delta.volume > 0.01 ? 1 : 0;
    }
  }

  // Gallery pictures added in the editor.  The published API count is the
  // reliable baseline: editor images can be lazily rendered or get new URLs
  // without the writer adding anything.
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
    const contentImages = (module.content && module.content.images) || [];
    const current =
      module.content && module.content.imageCount != null
        ? Number(module.content.imageCount)
        : contentImages.length;
    // In the editor the published gallery is a floor for the baseline
    // (lazy rendering); a page revision (article view, audit) is complete.
    const remote =
      !(base && base.fromPage) && state.entryData && state.entryData.modules
        ? state.entryData.modules[String(module.id)]
        : null;
    const published =
      remote && remote.galleryCount != null ? Number(remote.galleryCount) : null;
    // Take the larger of the editor snapshot and the published count: lazy
    // rendering can leave the snapshot short, while a draft may already have
    // more images than the published version when the panel is opened.
    const baseImages = (base && base.content && base.content.images) || [];
    const domBaseline =
      base && base.content && base.content.imageCount != null
        ? Number(base.content.imageCount)
        : baseImages.length;
    let baseline = Math.max(domBaseline, published != null ? published : 0);
    // An empty gallery still shows one "Enter content" tab.  It is not a
    // picture: the first upload replaces it, so the baseline is zero.
    if (!baseImages.length && !(published > 0)) baseline = 0;
    return Math.max(0, current - baseline);
  }

  function isDraftOrRejectedEditor() {
    // Any draft/rejected marker in the query string, e.g. ?draft=1,
    // ?status=rejected, ?is_unpublished=true.
    if (/draft|reject|unpublished/i.test(String(location.search || ""))) {
      return true;
    }
    if (/\/(?:draft|reject(?:ed)?)(?:\/|$)/i.test(location.pathname)) return true;

    // A plain "Сохранить черновик" action button must not switch the whole
    // editor into draft mode, otherwise every module is scored against the
    // published API as changed.  Only an explicit state label counts.
    // No \b here: JavaScript word boundaries do not treat Cyrillic letters as
    // word characters, so "Отклонено" would never match.
    const labels =
      /^(черновик|отклонен|отклонён|статья\s+отклонен|draft|rejected|entwurf|borrador|brouillon|bozza|草案|초안|ฉบับร่าง|bản nháp|taslak|чернетка|abgelehnt|rechazado|rejeté|rifiutato|已拒绝|거부|ถูกปฏิเสธ|bị từ chối|reddedildi|відхилено)/i;
    const classNodes = document.querySelectorAll(
      "[class*='draft'], [class*='reject'], [class*='unpublish'], [class*='status-badge'], [class*='state-badge'], .ed-status, .editor-status"
    );
    for (const node of classNodes) {
      if (
        node.closest(
          "button, a, [role='button'], .et-button, [class*='btn'], .ed-scores-pop, [class*='scores-pop'], .modals-container"
        )
      ) {
        continue;
      }
      const value = (node.innerText || node.textContent || "").trim();
      if (value.length <= 40 && labels.test(value)) return true;
    }

    // The real editor may render the state as plain text without a telling
    // class (e.g. "Отклонено модератором").  Scan short visible labels.
    const root =
      document.querySelector(".genshin-editor-child-page, .genshin-editor, main") ||
      document.body;
    if (!root) return false;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const text = (walker.currentNode.nodeValue || "").trim();
      if (!text || text.length > 40 || !labels.test(text)) continue;
      const parent = walker.currentNode.parentElement;
      if (
        !parent ||
        parent.closest(
          "button, a, select, option, script, style, [role='button'], .et-button, [class*='btn'], .ed-bottom-btn, .ed-scores-pop, [class*='scores-pop'], .modals-container"
        )
      ) {
        continue;
      }
      const style = window.getComputedStyle(parent);
      if (style.display === "none" || style.visibility === "hidden") continue;
      return true;
    }
    return false;
  }

  function editorModuleForElement(element) {
    if (!element) return null;
    const analysis = state.analysis || analysePage();
    const modules = analysis.modules || [];
    return (
      modules.find((module) => module.element === element) ||
      modules.find((module) => module.element && module.element.contains(element)) ||
      null
    );
  }

  // The module of an editor element and the child blocks promoted from it.
  function editorModulesWithin(element) {
    const analysis = state.analysis || analysePage();
    return (analysis.modules || []).filter(
      (module) =>
        module.element &&
        (module.element === element || (element.contains && element.contains(module.element)))
    );
  }

  function setEditorOpen(element, open) {
    for (const module of editorModulesWithin(element)) {
      if (open) state.editorOpen[module.key] = true;
      else delete state.editorOpen[module.key];
    }
  }

  function captureEditorEdit(moduleElement) {
    if (!moduleElement) return;
    state.analysis = analysePage();
    const module = editorModuleForElement(moduleElement);
    if (!module) return;
    // Keep the first Edit baseline for this module.  Pressing «Редактировать»
    // again after a confirmation must not reset the reward: the second edit is
    // cumulative with the first one.  Only Cancel or a baseline reset clears it.
    if (state.editorEdits[module.key]) return;
    // After a reload the in-memory edit session is gone, but the module may
    // already be confirmed.  Reuse the original saved baseline instead of the
    // current (already edited) DOM, otherwise the reward drops to zero.
    const savedBaseline =
      state.editorConfirmed[module.key] === true &&
      state.editorBaseline &&
      state.editorBaseline.modules
        ? state.editorBaseline.modules[module.key] || null
        : null;
    state.editorEdits[module.key] = {
      startedAt: Date.now(),
      baseline: savedBaseline || {
        content: module.content || emptyContent(),
        signature: module.signature || "",
        mediaRich: module.mediaRich || 0,
        mediaLink: module.mediaLink || 0,
        ...baselineMarkup(state.analysis && state.analysis.menu, module, module.element),
        subsections: Object.fromEntries(
          (module.subsections || []).map((subsection) => [
            subsection.key,
            {
              content: subsection.content || emptyContent(),
              mediaRich: subsection.mediaRich || 0,
              mediaLink: subsection.mediaLink || 0
            }
          ])
        )
      }
    };
  }

  function markEditorConfirmed(moduleElement) {
    const analysis = state.analysis || analysePage();
    // Confirming Abstract also confirms its child blocks (Description,
    // Additional Information, Voice-Over).  The writer edits them inside the
    // parent module and never sees a separate confirm button for the child.
    const targets = (analysis.modules || []).filter(
      (module) =>
        module.element &&
        (module.element === moduleElement ||
          (moduleElement.contains && moduleElement.contains(module.element)))
    );
    if (!targets.length) return;
    const confirmed = { ...(state.editorConfirmed || {}) };
    for (const module of targets) confirmed[module.key] = true;
    state.editorConfirmed = confirmed;
    if (state.editorBaseline && state.editorBaseline.entryId === entryIdFromUrl()) {
      state.editorBaseline.confirmed = {
        ...(state.editorBaseline.confirmed || {}),
        ...Object.fromEntries(targets.map((module) => [module.key, true]))
      };
      saveEditorBaseline(state.editorBaseline);
    }
  }

  // Rows for one module changed from `base` to `module.content`: what the
  // editor pays for an edit, and what the moderator audit pays for the same
  // change (owner: the audit scores exactly like the editor).
  //   module: { key, id, title, titleEn, content, subsections, signature,
  //             mediaRich, mediaLink, abstract }
  //   base:   { content, subsections (by subsection key), signature,
  //             mediaRich, mediaLink }
  //   menu, modules (all modules of the page), candidates (rules of the
  //   menu), domainType
  function scoreModuleEdit({ module, base, menu, modules, candidates, domainType }) {
    const analysis = { menu, modules: modules || [module] };
    const current = module.content || emptyContent();
    const kind = editorKind(module);
    const moduleDelta = cachedDiffUnits(base.content, current, kind);
    // Abstract filters/tags live outside the description text.  A signature
    // change (for example a new filter) is still an Abstract change, but
    // only when measured against the state at the Edit click.
    const signatureBase = base.signature;
    const signatureChanged = Boolean(
      module.signature &&
        signatureBase != null &&
        signatureBase !== module.signature
    );
    const rows = [];

    const mediaModule = isMediaModule(module);
    const subsectionRows = [];
    // A Domain module that is one section (Gallery, Additional
    // Information…) is scored whole; its headings are not sections.
    const table = sectionTableFor(analysis.menu);
    const tableWhole =
      Boolean(table) && Boolean(tableModuleSection(table, module, module.titleEn, module.title));
    const timeline = isTimelineModule(module);
    const recommendations =
      analysis.menu === "Character Archive" && isRecommendationsModule(module);
    const ruleContext = { menu: analysis.menu, candidates, modules: analysis.modules, domainType };
    const markupRows =
      editRowsFromMarkup(analysis.menu, module, base, `edit|${module.key}`, ruleContext) ||
      editRowsFromContent(analysis.menu, module, base, `edit|${module.key}`, ruleContext);
    if (!mediaModule && !tableWhole && !timeline && !recommendations && !markupRows) for (const subsection of module.subsections || []) {
      const baseSubsection = base.subsections[subsection.key] || { content: emptyContent() };
      const subsectionDelta = cachedDiffUnits(
        baseSubsection.content,
        subsection.content || emptyContent(),
        "custom"
      );
      // A rejected import is a fix of moderator findings: corrections inside
      // an existing section are not rewarded, only new rows/sections.
      if (correctionOnlyModule(baseSubsection.content, subsectionDelta)) {
        continue;
      }
      if (table) {
        const result = tableEditAmounts(
          table,
          table.sectionFor(subsection.titleEn, subsection.title),
          domainType,
          subsectionDelta,
          baseSubsection.content
        );
        if (result) {
          subsectionRows.push({
            ...result,
            key: `edit|${subsection.key}|${result.rule.id}`,
            subsection,
            delta: subsectionDelta
          });
        }
        continue;
      }
      // A section that was already filled is not paid as a new whole
      // section.  For Achievements (e.g. inside an enemy/Blank module) pay
      // only for the changed achievements: 10 / 5 each.
      const existingSection = contentHasData(baseSubsection.content);
      const achievementSection = /achievement|достижени/i.test(
        subsection.titleEn || subsection.title || ""
      );
      const rules = findRulesForModule(subsection, candidates, analysis.modules);
      if (
        analysis.menu === "Action Cards" &&
        isActionCardSourceTitle(subsection.titleEn || subsection.title)
      ) {
        continue;
      }
      if (existingSection && achievementSection) {
        const added = sectionChangeUnits(subsectionDelta);
        if (added > 0) {
          const rule = existingAchievementRule(subsection);
          const firstFill = sectionFirstFillAmounts(
            rules,
            baseSubsection.content
          );
          // A change to an already filled section cannot exceed the reward
          // for filling that section from scratch.  Cap the paid units too,
          // so the row does not show "7 × 10 = 10".
          const maxUnits =
            firstFill.original > 0
              ? Math.max(1, Math.floor(firstFill.original / 10))
              : added;
          const paidUnits = Math.min(added, maxUnits);
          const key = `edit|${subsection.key}|existing-achievements`;
          const quantity =
            state.qty[key] != null ? state.qty[key] : paidUnits;
          const reward = amountFor(rule, quantity, false, key);
          const localization = localizationAmountFor(
            rule,
            quantity,
            key,
            subsection
          );
          subsectionRows.push({
            rule,
            key,
            quantity,
            reward,
            localization,
            subsection,
            delta: subsectionDelta
          });
        }
        continue;
      }
      const subsectionRowsBefore = subsectionRows.length;
      for (const rule of rules) {
        const media = isMediaRule(rule)
          ? mediaAdded(subsection, {
              mediaRich:
                (baseSubsection.content && baseSubsection.content.mediaRich) ||
                baseSubsection.mediaRich ||
                0,
              mediaLink:
                (baseSubsection.content && baseSubsection.content.mediaLink) ||
                baseSubsection.mediaLink ||
                0
            })
          : null;
        let units = media ? media.quantity : editorAddedUnits(rule, subsectionDelta);
        if (!units) continue;
        const key = `edit|${subsection.key}|${rule.id}`;
        const quantity = state.qty[key] != null ? state.qty[key] : units;
        const reward = media ? media.reward : amountFor(rule, quantity, false, key);
        const localization = media
          ? media.localization
          : localizationAmountFor(rule, quantity, key, subsection);
        subsectionRows.push({
          rule,
          key,
          quantity,
          reward,
          localization,
          subsection,
          delta: subsectionDelta
        });
      }
      if (
        subsectionRows.length === subsectionRowsBefore &&
        existingSection &&
        structuredSectionBase(baseSubsection.content) &&
        !deltaAddsNewStructure(subsectionDelta) &&
        hasAnyDelta(subsectionDelta)
      ) {
        // Text added inside an existing table row (a sentence or a wiki
        // link): a content edit worth 10, not a new row.
        const textEdit = textEditAmounts(rules, baseSubsection.content);
        const key = `edit|${subsection.key}|text-edit`;
        subsectionRows.push({
          rule: {
            id: "existing-text-edit",
            sections: [subsection.titleEn || subsection.title || "Edit"],
            reward: {
              variants: [
                { unit: "flat", min: textEdit.original, max: textEdit.original }
              ]
            },
            localization: {
              variants: [
                {
                  unit: "flat",
                  min: textEdit.localization,
                  max: textEdit.localization
                }
              ]
            }
          },
          key,
          quantity: 1,
          reward: { min: textEdit.original, max: textEdit.original },
          localization: {
            min: textEdit.localization,
            max: textEdit.localization
          },
          subsection,
          delta: subsectionDelta
        });
      } else if (
        subsectionRows.length === subsectionRowsBefore &&
        existingSection &&
        hasAnyDelta(subsectionDelta)
      ) {
        // No rate matched a change in an existing section: the base edit
        // reward (textEditAmounts).
        const textEdit = textEditAmounts(rules, baseSubsection.content);
        const key = `edit|${subsection.key}|existing-section-edit`;
        subsectionRows.push({
          rule: {
            id: "existing-section-edit",
            sections: [subsection.titleEn || subsection.title || "Edit"],
            reward: {
              variants: [
                { unit: "flat", min: textEdit.original, max: textEdit.original }
              ]
            },
            localization: {
              variants: [
                {
                  unit: "flat",
                  min: textEdit.localization,
                  max: textEdit.localization
                }
              ]
            }
          },
          key,
          quantity: 1,
          reward: { min: textEdit.original, max: textEdit.original },
          localization: {
            min: textEdit.localization,
            max: textEdit.localization
          },
          subsection,
          delta: subsectionDelta
        });
      }
    }

    // A container module scored section by section: every other changed
    // section with content gets the base edit reward.  (Without paid
    // sections the module-level rates apply first, as in the article view.)
    if (subsectionRows.length && isContainerModule(module)) {
      for (const subsection of module.subsections || []) {
        if (subsectionRows.some((row) => row.subsection === subsection)) continue;
        if (!contentHasData(subsection.content)) continue;
        if (
          analysis.menu === "Action Cards" &&
          isActionCardSourceTitle(subsection.titleEn || subsection.title)
        ) {
          continue;
        }
        const baseSubsection = base.subsections[subsection.key] || { content: emptyContent() };
        const sectionDelta = cachedDiffUnits(baseSubsection.content, subsection.content, "custom");
        if (!hasAnyDelta(sectionDelta)) continue;
        const row = baseEditRow(subsection);
        if (row) {
          subsectionRows.push({ ...row, key: `edit|${subsection.key}|base-edit`, subsection, delta: sectionDelta });
        }
      }
    }

    const moduleTitle = String(module.titleEn || module.title || "").trim();
    const correctionsOnly = correctionOnlyModule(base.content, moduleDelta);
    if (subsectionRows.length) {
      rows.push(...subsectionRows);
    } else if (isGalleryModule(module)) {
      const added = editorGalleryAdded(module, base);
      const row = added
        ? flatRow(module, "edit-gallery-10", "Gallery", added, 10, 10, "image")
        : null;
      if (row) rows.push({ ...row, delta: moduleDelta });
    } else if (
      !correctionsOnly &&
      isAttributesModule(module) &&
      contentHasData(base.content) &&
      (hasAnyDelta(moduleDelta) || signatureChanged)
    ) {
      // A change to filled Attributes is one edit worth 10, like any
      // Abstract change, also where filling them is worth more (TCG 20).
      const row = flatRow(module, "edit-attributes", "Attributes", 1, ATTRIBUTES_RATE.reward, ATTRIBUTES_RATE.localization);
      if (row) rows.push({ ...row, delta: moduleDelta });
    } else if (
      analysis.menu === "Echo" &&
      !correctionsOnly &&
      isPropertiesModule(module) &&
      (hasAnyDelta(moduleDelta) || signatureChanged)
    ) {
      const row = flatRow(
        module,
        "edit-echo-challenge",
        "Challenge Information",
        1,
        50,
        50
      );
      if (row) rows.push({ ...row, delta: moduleDelta });
    } else if (markupRows && !correctionsOnly) {
      for (const row of markupRows) rows.push({ ...row, delta: moduleDelta });
    } else if (recommendations && !correctionsOnly) {
      for (const row of recommendationEditResult(
        candidates,
        base.content,
        module.content,
        moduleDelta,
        `edit|${module.key}`
      )) {
        rows.push({ ...row, delta: moduleDelta });
      }
    } else if (timeline && !correctionsOnly) {
      const result = timelineEditAmounts(moduleDelta, base.content);
      if (result) rows.push({ ...result, key: `edit|${module.key}|${result.rule.id}`, delta: moduleDelta });
    } else if (table && !correctionsOnly) {
      rows.push(...editorTableRows(table, module, domainType, base, moduleDelta));
    } else if (!correctionsOnly) {
      let rules = findRulesForModule(module, candidates, analysis.modules);
      if (mediaModule) {
        rules = [mediaModuleRule()];
      } else if (!rules.length && isOverviewLikeModule(module, analysis.menu)) {
        rules.push(
          usesLocationOverviewRate(module, analysis.menu)
            ? locationOverviewRule()
            : overviewRuleForSize(module)
        );
      }
      const rowsBefore = rows.length;
      for (const rule of rules) {
        const baseMedia = {
          mediaRich: base.mediaRich || 0,
          mediaLink: base.mediaLink || 0,
          tables: (base.content && base.content.tables) || 0
        };
        const media = isMediaRule(rule)
          ? mediaModule
            ? mediaModuleAdded(module, baseMedia)
            : mediaAdded(module, baseMedia)
          : null;
        const units = media ? media.quantity : editorAddedUnits(rule, moduleDelta);
        if (!units) continue;
        const key = `edit|${module.key}|${rule.id}`;
        const quantity = state.qty[key] != null ? state.qty[key] : units;
        const reward = media ? media.reward : amountFor(rule, quantity, false, key);
        const localization = media
          ? media.localization
          : localizationAmountFor(rule, quantity, key, module);
        rows.push({ rule, key, quantity, reward, localization, delta: moduleDelta });
      }
      const additionalRules = rules.filter(isAdditionalRule);
      if (
        rows.length === rowsBefore &&
        additionalRules.length &&
        contentHasData(base.content) &&
        hasAnyDelta(moduleDelta) &&
        !deltaAddsRecords(moduleDelta)
      ) {
        // A line added inside an existing Additional Information record:
        // a content edit worth 10, not a new record.
        const textEdit = textEditAmounts(additionalRules, base.content);
        const key = `edit|${module.key}|text-edit`;
        rows.push({
          rule: {
            id: "existing-text-edit",
            sections: ["Additional Information"],
            reward: {
              variants: [
                { unit: "flat", min: textEdit.original, max: textEdit.original }
              ]
            },
            localization: {
              variants: [
                {
                  unit: "flat",
                  min: textEdit.localization,
                  max: textEdit.localization
                }
              ]
            }
          },
          key,
          quantity: 1,
          reward: { min: textEdit.original, max: textEdit.original },
          localization: {
            min: textEdit.localization,
            max: textEdit.localization
          },
          delta: moduleDelta
        });
      }
      // A text change inside an existing Relationships / Related Items /
      // Mentions section is worth 10, not another row/mention.
      const npcSectionRules = rules.filter(isNpcExistingSectionRule);
      if (
        rows.length === rowsBefore &&
        npcSectionRules.length &&
        contentHasData(base.content) &&
        hasAnyDelta(moduleDelta) &&
        !deltaAddsRecords(moduleDelta) &&
        !deltaAddsNewStructure(moduleDelta)
      ) {
        const textEdit = textEditAmounts(npcSectionRules, base.content);
        rows.push({
          rule: {
            id: "existing-text-edit",
            sections: [module.titleEn || module.title || "Edit"],
            reward: {
              variants: [
                { unit: "flat", min: textEdit.original, max: textEdit.original }
              ]
            },
            localization: {
              variants: [
                {
                  unit: "flat",
                  min: textEdit.localization,
                  max: textEdit.localization
                }
              ]
            }
          },
          key: `edit|${module.key}|text-edit`,
          quantity: 1,
          reward: { min: textEdit.original, max: textEdit.original },
          localization: {
            min: textEdit.localization,
            max: textEdit.localization
          },
          delta: moduleDelta
        });
      }
    }

    // Any change in Abstract (even a new tag) is one addition worth 10.
    if (
      !rows.length &&
      !correctionsOnly &&
      (module.abstract || String(module.id) === "0") &&
      (hasAnyDelta(moduleDelta) || signatureChanged)
    ) {
      const rule = {
        id: "abstract-change",
        sections: ["Icons & Description"],
        reward: { variants: [{ unit: "flat", min: ABSTRACT_RATE.reward, max: ABSTRACT_RATE.reward }] },
        localization: {
          variants: [{ unit: "flat", min: ABSTRACT_RATE.localization, max: ABSTRACT_RATE.localization }]
        }
      };
      rows.push({
        rule,
        key: "edit|abstract",
        quantity: 1,
        reward: { min: ABSTRACT_RATE.reward, max: ABSTRACT_RATE.reward },
        localization: { min: ABSTRACT_RATE.localization, max: ABSTRACT_RATE.localization },
        delta: moduleDelta
      });
    }

    // Defaults for categories without their own rates: Attributes 10.
    if (
      !rows.length &&
      !correctionsOnly &&
      !(module.abstract || String(module.id) === "0") &&
      (hasAnyDelta(moduleDelta) || signatureChanged)
    ) {
      if (isAttributesModule(module)) {
        const row = flatRow(module, "edit-attributes", "Attributes", 1, ATTRIBUTES_RATE.reward, ATTRIBUTES_RATE.localization);
        if (row) rows.push({ ...row, delta: moduleDelta });
      }
    }

    // Anything else that changed: the base edit reward.  Not for a gallery
    // (paid per added image; new URLs from lazy loading are no edit), lore
    // (paid by words or the check list once the writer picks the mode) or
    // the whole-page fallback of an article without modules.
    if (
      !rows.length &&
      !correctionsOnly &&
      !module.fallback &&
      !isGalleryModule(module) &&
      !moduleLoreKind({ module }, analysis.menu) &&
      (hasAnyDelta(moduleDelta) || signatureChanged) &&
      contentHasData(current)
    ) {
      const row = baseEditRow(module);
      if (row) rows.push({ ...row, key: `edit|${module.key}|base-edit`, delta: moduleDelta });
    }

    return { rows, moduleDelta, signatureChanged, correctionsOnly };
  }

  // The result carries `sectionFlags`: headings this revision has that the
  // rules did not recognise (see flagUnrecognizedSection).
  function computeEditorDelta() {
    return collectSectionFlags(computeEditorDeltaScored);
  }

  function computeEditorDeltaScored() {
    const analysis = state.analysis;
    const baseline = state.editorBaseline;
    if (!analysis || !baseline) return null;
    const candidates = candidatesFor(analysis.menu);
    const domainType =
      analysis.menu === "Domain" ? domainTypeForAnalysis(analysis) : "";
    const published = publishedEditorBaseline(analysis);
    const draftMode = state.draftMode || isDraftOrRejectedEditor();
    const editorLoreChecklist = checklistScope(checklistFor(analysis.entryId));
    const modules = [];
    let totalMin = 0;
    let totalMax = 0;
    let localizationMin = 0;
    let localizationMax = 0;
    const warnings = [];
    const tableWarnings = currentTableColumnWarnings();
    if (tableWarnings.length) {
      warnings.push(tableColumnsWarningText(tableWarnings));
    }
    const editorQuoteWarning = typographicQuoteWarning(
      (analysis.modules || [])
        .map((module) => (module.content && module.content.text ? module.content.text : ""))
        .join("\n")
    );
    if (editorQuoteWarning) warnings.push(editorQuoteWarning);

    for (const module of analysis.modules) {
      // Only modules the writer actually edited and confirmed are rewarded.
      // Drafts and rejected articles are compared with the published version.
      const confirmed = draftMode || state.editorConfirmed[module.key] === true;
      if (!confirmed) continue;
      if (state.editorOpen[module.key]) {
        // Open for editing: keep the score of the last confirmation.
        const frozen = state.confirmedRewards[module.key];
        if (frozen) {
          totalMin += frozen.min;
          totalMax += frozen.max;
          localizationMin += frozen.locMin;
          localizationMax += frozen.locMax;
          modules.push({
            module,
            rows: frozen.rows || [],
            delta: frozen.delta || null,
            min: frozen.min,
            max: frozen.max,
            locMin: frozen.locMin,
            locMax: frozen.locMax
          });
        }
        continue;
      }
      const editSession = state.editorEdits[module.key] || null;
      // Content loaded from the staff notification is not the writer's work.
      // It only counts if the writer then edits the module themselves.
      if (state.notificationModules[module.key] && !editSession) continue;
      const publishedModule =
        published && published.modules ? published.modules[module.key] : null;
      const domBase = baseline.modules[module.key] || null;
      const current = module.content || emptyContent();
      const kind = editorKind(module);
      const fromEntry = (entry, signature) => {
        const content = (entry && entry.content) || emptyContent();
        return {
          content,
          subsections: (entry && entry.subsections) || {},
          signature,
          mediaRich: (entry && entry.mediaRich) || content.mediaRich || 0,
          mediaLink: (entry && entry.mediaLink) || content.mediaLink || 0,
          ...(entry && entry.moduleHtml !== undefined ? { moduleHtml: entry.moduleHtml } : {}),
          ...(entry && entry.resourceHtml !== undefined ? { resourceHtml: entry.resourceHtml } : {}),
          ...(entry && entry.resourceRows !== undefined ? { resourceRows: entry.resourceRows } : {})
        };
      };
      let base;
      if (editSession) {
        // Normal editing: measure only what changed between «Редактировать»
        // and «Подтвердить».
        base = fromEntry(editSession.baseline, editSession.baseline.signature || "");
      } else if (draftMode) {
        // A draft / rejected version was loaded on top of the version that was
        // there before.  When the pre-import snapshot exists, always compare
        // against it — including modules that did not exist before the import
        // (their base is empty).  The published API is not used here: it can
        // already contain the rejected text and would produce 0.
        if (state.draftPreImport) {
          base = fromEntry(domBase, domBase ? domBase.signature || "" : null);
        } else {
          const domDelta = domBase ? cachedDiffUnits(domBase.content, current, kind) : null;
          if (domBase && hasAnyDelta(domDelta)) {
            base = fromEntry(domBase, domBase.signature || "");
          } else if (publishedModule) {
            base = fromEntry(publishedModule, null);
          } else {
            base = fromEntry(domBase, domBase ? domBase.signature || "" : null);
          }
        }
      } else if (domBase) {
        // A confirmed module after a reload (the edit session is gone):
        // compare with the editor as it was on the first visit.  The
        // published API is rendered differently from the editor DOM (entry
        // cards with amounts and number inputs, lazy icons), so comparing
        // with it pays an unchanged module (1915 Butter).
        base = fromEntry(domBase, domBase.signature || "");
      } else if (publishedModule) {
        base = fromEntry(publishedModule, null);
      } else {
        base = fromEntry(null, null);
      }
      const { rows, moduleDelta, signatureChanged, correctionsOnly } = scoreModuleEdit({
        module,
        base,
        menu: analysis.menu,
        modules: analysis.modules,
        candidates,
        domainType
      });

      if (!rows.length) {
        // The same module was already confirmed and rewarded.  Re-opening
        // «Редактировать» without new changes must not drop its reward.
        const cached = confirmed ? state.confirmedRewards[module.key] : null;
        if (cached) {
          totalMin += cached.min;
          totalMax += cached.max;
          localizationMin += cached.locMin;
          localizationMax += cached.locMax;
          modules.push({
            module,
            rows: cached.rows || [],
            delta: moduleDelta,
            min: cached.min,
            max: cached.max,
            locMin: cached.locMin,
            locMax: cached.locMax
          });
          continue;
        }
        // Lore sections may have no 2.2 rule of their own; still keep the
        // module so the check-list value can be assigned below.  Keep it even
        // when neither the check list nor the author detection is ready yet:
        // the card carries the "paid by words" toggle, and without the card
        // that toggle could never be turned on for a new article.
        const isLoreChange =
          hasAnyDelta(moduleDelta) &&
          Boolean(moduleLoreKind({ module }, analysis.menu));
        if (!isLoreChange) continue;
      }
      let moduleMin = 0;
      let moduleMax = 0;
      let moduleLocMin = 0;
      let moduleLocMax = 0;

      // Abstract and Attributes are paid 20 when filled for the first time.
      // A later addition to an already filled top section (a new filter or one
      // Attributes line) is a small edit worth 10, not a second 20.
      const topSection =
        module.abstract ||
        String(module.id) === "0" ||
        isAttributesModule(module);
      const topSectionFilled =
        contentHasData(base.content) || Boolean(base.signature && module.signature);
      if (
        topSection &&
        topSectionFilled &&
        !correctionsOnly &&
        (hasAnyDelta(moduleDelta) || signatureChanged)
      ) {
        rows.length = 0;
        const label = isAttributesModule(module) ? "Attributes" : "Icons & Description";
        const rule = {
          id: "edit-top-section-10",
          sections: [label],
          reward: { variants: [{ unit: "flat", min: 10, max: 10 }] },
          localization: { variants: [{ unit: "flat", min: 10, max: 10 }] }
        };
        rows.push({
          rule,
          key: `edit|${module.key}|top-section-10`,
          quantity: 1,
          reward: { min: 10, max: 10 },
          localization: { min: 10, max: 10 },
          delta: moduleDelta
        });
      }

      for (const row of rows) {
        moduleMin += row.reward.min;
        moduleMax += row.reward.max;
        moduleLocMin += row.localization.min;
        moduleLocMax += row.localization.max;
      }
      // Never reduce an already confirmed module on a repeated edit.
      const cachedReward = confirmed
        ? state.confirmedRewards[module.key]
        : null;
      if (cachedReward) {
        moduleMin = Math.max(moduleMin, cachedReward.min);
        moduleMax = Math.max(moduleMax, cachedReward.max);
        moduleLocMin = Math.max(moduleLocMin, cachedReward.locMin);
        moduleLocMax = Math.max(moduleLocMax, cachedReward.locMax);
      }
      if (confirmed) {
        state.confirmedRewards[module.key] = {
          min: moduleMin,
          max: moduleMax,
          locMin: moduleLocMin,
          locMax: moduleLocMax,
          rows: rows.slice(),
          delta: moduleDelta
        };
      }
      totalMin += moduleMin;
      totalMax += moduleMax;
      localizationMin += moduleLocMin;
      localizationMax += moduleLocMax;

      modules.push({
        module,
        rows,
        delta: moduleDelta,
        min: moduleMin,
        max: moduleMax,
        locMin: moduleLocMin,
        locMax: moduleLocMax
      });
    }

    // Quest dialogues are paid from the check-list file (Wiki Translation
    // Check List), not by the per-row 2.2 rate.  When the writer changed a
    // dialogue module, show the check-list value instead of the row total.
    const questChecklist = checklistScope(checklistFor(analysis.entryId));
    if (questChecklist && questChecklist.kind === "quest") {
      const dialogue = roundReward(checklistTotal(questChecklist.rows, "dialogue"));
      const dialogueModules = dialogue ? modules.filter(isDialogueComputed) : [];
      if (dialogueModules.length) {
        const weights = dialogueModules.map((item) => Math.max(1, item.max || 0));
        const weightSum = weights.reduce((sum, value) => sum + value, 0);
        let remaining = dialogue;
        dialogueModules.forEach((item, index) => {
          const value =
            index === dialogueModules.length - 1
              ? remaining
              : Math.round((dialogue * weights[index]) / weightSum);
          remaining -= value;
          totalMin -= item.min;
          totalMax -= item.max;
          localizationMin -= item.locMin;
          localizationMax -= item.locMax;
          item.rows = [
            {
              rule: {
                id: `checklist-dialogue-${index}`,
                sections: [t("checklist.dialogue", "Dialogue (check list)")],
                reward: { variants: [{ unit: "flat", min: value, max: value }] },
                localization: { variants: [{ unit: "flat", min: value, max: value }] }
              },
              key: "checklist-dialogue",
              quantity: 1,
              reward: { min: value, max: value },
              localization: { min: value, max: value }
            }
          ];
          item.min = value;
          item.max = value;
          item.locMin = value;
          item.locMax = value;
          item.checklist = true;
          totalMin += value;
          totalMax += value;
          localizationMin += value;
          localizationMax += value;
        });
      }
    }

    // Lore-kind sections: the article view's calculation (loreResults); an
    // edit that extends a lore section pays the share of words it added.
    const loreChecklist =
      editorLoreChecklist && editorLoreChecklist.kind === "lore" ? editorLoreChecklist : null;
    for (const result of loreResults(
      modules.filter((item) => !item.module.virtual),
      analysis.menu,
      loreChecklist,
      isSpecialLoreAuthor()
    )) {
      const item = result.item;
      totalMin += result.reward - item.min;
      totalMax += result.reward - item.max;
      localizationMin += result.localization - item.locMin;
      localizationMax += result.localization - item.locMax;
      item.rows = [result.row];
      item.min = result.reward;
      item.max = result.reward;
      item.locMin = result.localization;
      item.locMax = result.localization;
      item.checklist = true;
    }

    let mixedMin = 0;
    let mixedMax = 0;
    let anyTranslation = false;
    for (const item of modules) {
      const translation = state.translation[item.module.key] === true;
      if (translation) anyTranslation = true;
      mixedMin += translation ? item.locMin : item.min;
      mixedMax += translation ? item.locMax : item.max;
    }

    return {
      analysis,
      modules,
      totalMin: roundReward(totalMin),
      totalMax: roundReward(totalMax),
      localizationMin: roundReward(localizationMin),
      localizationMax: roundReward(localizationMax),
      mixedMin: roundReward(mixedMin),
      mixedMax: roundReward(mixedMax),
      anyTranslation,
      warnings,
      baselineAt: baseline.at
    };
  }

  function candidatesFor(menu) {
    const menus = (state.data && state.data.menus) || {};
    const list = menus[translateMenu(menu)] || [];
    return list.map(([category, subcategory]) => ({
      category: normalise(category),
      subcategory: normalise(subcategory)
    }));
  }

  // English section names offered as a read-only hint when a module was not
  // recognised.  Selecting one never changes the score.
  function hintSectionsFor(menu) {
    const table = sectionTableFor(menu);
    if (table) {
      return table.SECTIONS.map((section) => section.label).sort((a, b) => a.localeCompare(b));
    }
    const candidates = candidatesFor(menu);
    const out = new Set();
    for (const rule of (state.data && state.data.content) || []) {
      if (!ruleMatchesMenu(rule, candidates)) continue;
      for (const section of rule.sections || []) {
        const text = String(section || "").trim();
        if (text) out.add(text);
      }
    }
    return [...out].sort((left, right) => left.localeCompare(right));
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

    const rules = (state.data && state.data.content) || [];
    for (const rule of rules) {
      if (!ruleMatchesMenu(rule, candidates)) continue;
      if (textMatchesSection(moduleTitle, rule.sections)) {
        titleMatches.push(rule);
        continue;
      }
      if (!module.headings.length) continue;
      // Check headings one by one: a "Source" + "Event Wish" pair must still
      // match the "Banners" rule, and the joined text would hide it.
      const headingMatchesRule =
        module.headings.some((heading) =>
          textMatchesSection(heading, rule.sections)
        ) || textMatchesSection(module.headings.join("\n"), rule.sections);
      if (!headingMatchesRule) continue;
      // Do not pull a rule from a sub-heading if that section is actually a
      // separate module on the page (e.g. "Voice-Over" inside "Mentions").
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
    // A place Overview is one module-level unit.  Returning the per-section
    // "Related Items" rule together with it would pay the same rows twice.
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
    // Inside the Mentions module the word "Dialogues"/"Dialog" is a heading,
    // not a separate NPC Dialogue module.  Pay only the Mentions rate there.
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

  // ------------------------------------------------------------------ //
  // Audit page: compare the published revision with the pending one
  // ------------------------------------------------------------------ //

  async function fetchApi(path, lang) {
    const url = path.startsWith("http")
      ? path
      : `https://sg-act-public-api.hoyolab.com/hoyowiki/genshin/wapi/${path}`;
    // Content-script fetch keeps the page origin and cookies; the HoYoWiki API
    // allows https://wiki.hoyolab.com and returns the same JSON as the site.
    const response = await fetch(url, {
      credentials: "include",
      headers: {
        accept: "application/json, text/plain, */*",
        "x-rpc-language": lang || "en-us",
        "x-rpc-wiki_app": "genshin"
      }
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    if (payload && payload.retcode !== 0) {
      throw new Error(payload.message || `retcode ${payload.retcode}`);
    }
    return payload ? payload.data : null;
  }

  async function loadAuditData(audit) {
    if (!audit || !audit.auditId) throw new Error("Не удалось определить audit_content_id из URL.");
    const lang = encodeURIComponent(audit.lang || "en-us");
    const newData = await fetchApi(
      `get_audit_content?lang=${lang}&audit_content_id=${audit.auditId}`,
      audit.lang
    );
    const newPage = (newData && newData.page) || null;
    const entryId = audit.entryId || (newPage && newPage.id) || "";
    // English names/menu are the canonical structure for the moderator audit
    // too, so Events/Lore/Locations are recognised in every article language.
    await ensureEnglishReference(entryId, audit.lang);
    if (!entryId) throw new Error("В данных аудита нет entry_page_id.");
    const [oldData, scoreData] = await Promise.all([
      fetchApi(`entry_page_v2?entry_page_id=${entryId}&lang=${lang}`, audit.lang),
      fetchApi(`score/default_module_score?lang=${lang}&entry_page_id=${entryId}`, audit.lang)
    ]);
    state.auditData = {
      auditId: audit.auditId,
      entryId,
      lang: audit.lang,
      newPage,
      oldPage: (oldData && oldData.page) || null,
      audit: newData || null,
      scores: (scoreData && scoreData.scores) || []
    };
    return state.auditData;
  }

  function parseComponentData(component) {
    if (!component || !component.data) return null;
    try {
      return JSON.parse(component.data);
    } catch (_) {
      return null;
    }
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
      images: [...doc.querySelectorAll("img")]
        .map((image) => image.getAttribute("src"))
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

  function htmlSections(html) {
    const doc = new DOMParser().parseFromString(html || "", "text/html");
    const headings = [...doc.querySelectorAll("h1, h2, h3, h4")].filter(
      (heading) =>
        !heading.closest(
          "table, custom-post, figure, li, [class*='media'], [class*='video'], [class*='post']"
        )
    );
    const sections = [];
    const occurrences = new Map();
    for (const heading of headings) {
      const title = (heading.textContent || "").trim();
      if (!title) continue;
      const nodes = [];
      let node = heading;
      while (node) {
        nodes.push(node);
        node = node.nextSibling;
        if (node && node.nodeType === 1 && /^H[1-4]$/.test(node.tagName)) break;
      }
      const holder = doc.createElement("div");
      for (const part of nodes) holder.appendChild(part.cloneNode(true));
      const units = htmlUnits(holder.innerHTML);
      const titleNorm = normalise(title);
      const occurrence = occurrences.get(titleNorm) || 0;
      occurrences.set(titleNorm, occurrence + 1);
      sections.push({
        title,
        titleEn: englishSectionName(title),
        occurrence,
        ...units,
        items: [],
        textLen: units.text.length
      });
    }
    return sections;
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

  // Additional Information is a list of records.  The editor renders each
  // record as an ".ed-story-item" (the same preview component used by the
  // Body/Story modules), so count the current records from the DOM instead of
  // trusting the published API count.  The API can already contain the
  // rejected version, which would make new records look old.
  function countAdditionalRecords(root) {
    if (!root || typeof root.querySelectorAll !== "function") return 0;
    const selectors = [
      ".ed-story-item",
      "[class*='additional-item']",
      "[class*='additional-record']",
      "[data-additional-record]"
    ];
    for (const selector of selectors) {
      const count = root.querySelectorAll(selector).length;
      if (count) return count;
    }
    return 0;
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

  // Visible text of a structured list item: every string, nested ones too,
  // except ids, icons, pictures and links.  Some lists store entries as
  // "$[{…}]$" strings (loot: drop_material).
  const LIST_HIDDEN_FIELDS = /^(id|ep_?id|icon|icon_url|img|image|url|talent_img|artifactPos|amount|audios?|menu_?id)$/i;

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

  function extractContent(module) {
    const content = emptyContent();
    if (!module) return content;
    // API markup is serialised differently from the editor DOM (entities,
    // attribute order), so its raw length is comparable only with API
    // markup.  See hasAnyDelta.
    content.source = "api";
    const textParts = [];
    for (const component of module.components || []) {
      const payload = parseComponentData(component);
      content.rawLength += (component.data || "").length;
      if (!payload) continue;

      if (component.component_id === "gallery_character") {
        // The main picture is a gallery image too (the article view counts
        // `pic` + the list: 11163 has 1 + 7 = 8).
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
          content.items.push({
            key: item.key || "",
            value: JSON.stringify(item.value || "")
          });
          const valueText = (item.value || [])
            .map((value) => String(value).replace(/<[^>]*>/g, " "))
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

      // An artifact set: one object per piece (flower_of_life, …), not a list.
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
        // The video module stores one group per section (Cameo, Animation, …)
        // and several videos inside each group.  Count every video URL, not
        // the group and not only the iframes the page happens to render.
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
          // Compare visible text only: re-uploaded images and <p>/<br>
          // formatting are not content changes.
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
        // Structured lists (ascension, talents, constellations, stories,
        // voice-over, loot…) keep their visible text in nested fields.
        // Without it a filled list looked empty to the audit and paid nothing.
        for (const item of payload.list) {
          content.items.push({
            key: (item && typeof item === "object" && item.key) || "",
            value: typeof item === "string" ? item : JSON.stringify(item)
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

  // Incremental diff cache: a module that did not change between two panel
  // refreshes reuses its previous delta instead of walking the whole DOM.
  function cachedDiffUnits(oldContent, newContent, kind) {
    const key = `${kind}|${contentFingerprint(oldContent)}|${contentFingerprint(
      newContent
    )}`;
    if (state.diffCache.has(key)) return state.diffCache.get(key);
    const value = diffUnits(oldContent, newContent, kind);
    state.diffCache.set(key, value);
    if (state.diffCache.size > 600) state.diffCache.clear();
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
    // Data rows exclude table headers exactly when the header is recognised.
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

  // A small correction: up to two links/rows were added to an existing
  // module, without new tables, images, videos or headings.  Such an edit is
  // worth a flat 10 even when the table itself is large.
  function isSmallEditDelta(delta, oldContent) {
    if (!delta || !oldContent) return false;
    const existedBefore = Boolean(
      oldContent.text ||
        (oldContent.entries || []).length ||
        (oldContent.items || []).length ||
        (oldContent.tables || 0) > 0 ||
        (oldContent.images || []).length > 0
    );
    if (!existedBefore) return false;
    const addedImages = ((delta.images && delta.images.added) || []).length;
    const addedEntries = ((delta.entries && delta.entries.added) || []).length;
    const addedItems = ((delta.items && delta.items.added) || []).length;
    const addedBlocks = ((delta.blocks && delta.blocks.added) || []).length;
    const addedHeadings = ((delta.headings && delta.headings.added) || []).length;
    if (addedImages || delta.addedVideos > 0 || delta.addedTables > 0) return false;
    if (addedHeadings || delta.addedRows > 2) return false;
    if (addedEntries + addedItems > 2) return false;
    if (addedBlocks > 6) return false;
    return delta.volume > 0 || addedBlocks > 0 || delta.addedRows > 0;
  }

  function isLinkModuleTitle(module) {
    return /mentions?|related items|links?|упоминан|связанные предметы|ссылки/i.test(
      String((module && (module.titleEn || module.title)) || "").trim()
    );
  }

  function sectionKey(section) {
    return `${normalise(section.titleEn || section.title)}#${section.occurrence || 0}`;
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
      // "First fill" only when the published article had no modules at all.
      // Adding content to an existing article — including an existing blank
      // module — is "content addition", not a first fill.
      return firstFill ? "FirstTimeEditing" : "AddNewContent";
    }
    // A module can gain rows/items while its text volume stays 0 (Loot,
    // Trophies).  Such changes are content additions, not "no changes".
    if (delta.removedVolume > 0.01 || delta.changedText) return "ErrorCorrection";
    if (delta.technicalOnly) return "Non";
    return "Non";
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

  // Added lore words for the author who writes lore before it reaches the
  // check list: new sentences minus the old sentences they rewrite.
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
      // 0.6–0.95: a rewritten sentence.  ≥0.95: punctuation-only change.
      if (best > 0.6 && best < 0.95) {
        overlap += countWords(oldSentence);
      }
    }
    return Math.max(0, words - overlap);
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

  function changedSectionCount(delta) {
    const sections = delta.sections || [];
    const changed = sections.filter(
      (section) =>
        section &&
        (section.volume > 0 ||
          section.addedTextChars > 0 ||
          section.addedTables > 0 ||
          (section.headings && (section.headings.added || []).length))
    ).length;
    if (changed) return changed;
    if (delta.headings && (delta.headings.added || []).length) {
      return delta.headings.added.length;
    }
    return delta.volume > 0 ? 1 : 0;
  }

  function sectionAddedUnits(delta, unit) {    switch (unit) {
      case "image":
        return delta && delta.addedImages != null
          ? delta.addedImages
          : delta.images.added.length;
      case "video":
        return delta.addedVideos;
      case "table":
        return delta.addedTables;
      case "tableRow":
        // Only rows that actually link somewhere are functional; words-only
        // header rows are not paid.
        if (delta.addedLinkedRows != null) return delta.addedLinkedRows;
        if (delta.addedLinkedTables != null) return delta.addedLinkedTables;
        return Math.max(delta.addedTables || 0, addedTableRows(delta));
      case "row":
        // Header rows are not paid, and only rows that look like column names
        // are treated as headers (see rowLooksLikeHeader).
        return delta.addedDataRows != null
          ? delta.addedDataRows
          : Math.max(0, delta.addedRows - (delta.addedTables || 0));
      case "gif":
        return 0;
      case "section":
        return changedSectionCount(delta);
      case "mediaInfo":
        return delta.entries.added.length + delta.images.added.length + delta.addedSentences.length;
      case "mention":
        return Math.max(
          0,
          (delta.newContent.mentionRows || 0) - (delta.oldContent.mentionRows || 0)
        );
      case "relationship":
        // A relationship is a table row.  Inline wiki links (mentions) inside
        // an existing row must not be counted as new relationships.
        return relationshipAddedUnits(delta);
      case "item":
      case "quest":
      case "achievement":
      case "character":
        return delta.volume > 0
          ? Math.max(1, delta.entries.added.length + delta.items.added.length)
          : 0;
      case "module":
        {
          const records = Math.max(
            0,
            (delta.newContent.additionalEntries || 0) -
              (delta.oldContent.additionalEntries || 0)
          );
          if (records > 0) return records;
          return delta.volume > 0 || delta.addedTextChars >= 20 ? 1 : 0;
        }
      case "flat":
        return delta.volume > 0 ? 1 : 0;
      default:
        return delta.volume > 0 ? 1 : 0;
    }
  }

  // New table rows added since the previous version.  The row count is the
  // reliable signal: a sentence or a wiki link typed inside an existing row
  // does not add a row.
  function addedTableRows(delta) {
    if (!delta) return 0;
    const direct = Number(delta.addedDataRows);
    if (Number.isFinite(direct) && direct > 0) return direct;
    const rows = Math.max(0, Number(delta.addedRows) || 0);
    const tables = Math.max(0, Number(delta.addedTables) || 0);
    return Math.max(0, rows - tables);
  }

  function relationshipAddedUnits(delta) {
    if (!delta) return 0;
    const oldTables = (delta.oldContent && delta.oldContent.tables) || 0;
    const newTables = (delta.newContent && delta.newContent.tables) || 0;
    const rows = Math.max(
      addedTableRows(delta),
      Math.max(
        0,
        (Number(delta.addedRows) || 0) - (Number(delta.addedTables) || 0)
      )
    );
    const entries = (delta.entries && delta.entries.added
      ? delta.entries.added.length
      : 0) + (delta.items && delta.items.added ? delta.items.added.length : 0);
    // New rows are the reliable signal.  When the table parser misses a row
    // but the new rows carry wiki entries, use the larger count; a link added
    // inside an existing row has no row delta and must not be paid as a new
    // relationship.
    if (rows > 0) return Math.max(rows, entries);
    // List-style relationships (no table) still count added list items.
    if (!oldTables && !newTables) {
      return delta.volume > 0
        ? Math.max(1, entries)
        : 0;
    }
    return 0;
  }

  // NPC Additional Information pays 20 for localization per record even though
  // the sheet leaves the localization column empty.
  function npcAdditionalLocalizationRate(rule) {
    if (!rule) return 0;
    const cats = (rule.categories || []).map((value) => String(value).toLowerCase());
    const subs = (rule.subcategories || []).map((value) => String(value).toLowerCase());
    const sections = (rule.sections || []).map((value) => String(value).toLowerCase());
    if (!cats.includes("characters") || !subs.includes("npc")) return 0;
    if (!sections.some((value) => value.includes("additional information"))) return 0;
    return 20;
  }

  // An already filled table section that only got text (a sentence or a wiki
  // link inside a row) is a content edit, worth 10, capped by the first fill.
  // A content edit that adds no paid unit: the base edit reward.
  function textEditAmounts() {
    return { original: BASE_EDIT_RATE.reward, localization: BASE_EDIT_RATE.localization };
  }

  function structuredSectionBase(content) {
    if (!content) return false;
    return Boolean(
      (content.rows || 0) > 0 ||
        (content.tables || 0) > 0 ||
        (content.dataRows || 0) > 0
    );
  }

  // Localization never pays more than the original reward for the same row.
  function clampLocalization(localization, reward) {
    if (!localization || !reward) return localization;
    return {
      min: Math.min(Number(localization.min) || 0, Number(reward.min) || 0),
      max: Math.min(Number(localization.max) || 0, Number(reward.max) || 0)
    };
  }

  // The number of changed units inside an existing section (achievements,
  // rows, entries, images…).  Used instead of a flat "whole section" rate.
  // A new table, row, image or video is new content.  Text corrections inside
  // an existing row or paragraph are fixes, not new content.
  function deltaAddsNewStructure(delta) {
    if (!delta) return false;
    if ((delta.addedRows || 0) > 0) return true;
    if (addedTableRows(delta) > 0) return true;
    if ((delta.addedTables || 0) > 0) return true;
    if ((delta.addedVideos || 0) > 0) return true;
    if (((delta.images && delta.images.added) || []).length > 0) return true;
    if (((delta.items && delta.items.added) || []).length > 0) return true;
    if (((delta.headings && delta.headings.added) || []).length > 0) return true;
    return false;
  }

  // A new record in Additional Information / Description.
  function deltaAddsRecords(delta) {
    if (!delta || !delta.newContent || !delta.oldContent) return false;
    const count = (content) =>
      content.additionalEntries != null
        ? content.additionalEntries
        : (content.items || []).length;
    return count(delta.newContent) > count(delta.oldContent);
  }

  // After a rejected article is imported for fixing, moderator corrections are
  // not rewarded.  Only genuinely new rows, tables, sections, records, images
  // or modules are.
  function correctionOnlyModule(baseContent, delta) {
    return Boolean(
      state.draftPreImport &&
        contentHasData(baseContent) &&
        !deltaAddsNewStructure(delta) &&
        !deltaAddsRecords(delta)
    );
  }

  function sectionChangeUnits(delta) {
    if (!delta) return 0;
    const addedRows =
      delta.addedDataRows != null ? delta.addedDataRows : delta.addedRows || 0;
    const units = Math.max(
      addedRows,
      (delta.entries && delta.entries.added.length) || 0,
      (delta.items && delta.items.added.length) || 0,
      (delta.images && delta.images.added.length) || 0,
      delta.addedTables || 0
    );
    if (units > 0) return units;
    return delta.volume > 0.01 || delta.addedTextChars > 0 ? 1 : 0;
  }

  function existingAchievementRule(subsection) {
    return {
      id: `existing-achievements-${subsection.key}`,
      sections: ["Achievements"],
      reward: { variants: [{ unit: "achievement", min: 10, max: 10 }] },
      localization: { variants: [{ unit: "achievement", min: 5, max: 5 }] }
    };
  }

  function contentUnitCount(content) {
    if (!content) return 0;
    const structural = Math.max(
      content.dataRows || 0,
      (content.entries || []).length,
      (content.items || []).length
    );
    if (structural > 0) return structural;
    return Math.max(
      content.rows || 0,
      (content.images || []).length,
      (content.blocks || []).length
    );
  }

  // Reward for filling the whole section from scratch.  A change to an
  // already filled section cannot exceed this amount.
  function sectionFirstFillAmounts(rules, baseContent) {
    const content = baseContent || emptyContent();
    const delta = diffUnits(emptyContent(), content, "custom");
    let original = 0;
    let localization = 0;
    for (const rule of rules || []) {
      const variant = ((rule.reward || {}).variants || [])[0];
      if (!variant) continue;
      let units = sectionAddedUnits(delta, variant.unit);
      if (
        !units &&
        /^(achievement|item|quest|relationship|character|section|flat|module)$/i.test(
          variant.unit
        )
      ) {
        units = contentUnitCount(content) || 1;
      }
      if (!units) continue;
      original += variant.min * units;
      const locVariant = ((rule.localization || {}).variants || [])[0];
      localization +=
        (locVariant ? locVariant.min : npcAdditionalLocalizationRate(rule) || variant.min) *
        units;
    }
    if (!original) {
      const units = contentUnitCount(content);
      original = units * 10;
      localization = units * 5;
    }
    return { original, localization };
  }

  function suggestSectionScore(delta, rules, config) {
    if (delta.volume <= 0 && !delta.addedTextChars) return 0;
    let total = 0;
    for (const rule of rules) {
      const payload = rule.reward || {};
      const variant = (payload.variants || [])[0];
      const unit = variant ? variant.unit : payload.tiers && payload.tiers.length ? "flat" : "flat";
      const units = sectionAddedUnits(delta, unit);
      if (!units) continue;
      if (payload.tiers && payload.tiers.length) {
        const index = Math.min(units - 1, payload.tiers.length - 1);
        total += payload.tiers[Math.max(0, index)];
      } else if (variant) {
        total += variant.min * units;
      }
    }
    if (!total) {
      // A section that has no explicit rate is worth a flat 10.  Using the
      // module limit minimum here would inflate one small section to 380.
      total = 10;
    }
    if (rules.some(ruleUsesSkillRounding)) total = roundSkillTotal(total);
    return total;
  }

  // Localization for one section, computed from the localization column of the
  // same rules.  A flat localization rate is paid once per section and is not
  // multiplied by rows.  Rules without a localization column mirror the
  // original reward, so localization is always visible.
  function suggestSectionLocalization(delta, rules, score) {
    if (delta.volume <= 0 && !delta.addedTextChars) return 0;
    let total = 0;
    for (const rule of rules) {
      const reward = rule.reward || {};
      const variant = (reward.variants || [])[0];
      const unit = variant ? variant.unit : "flat";
      const units = sectionAddedUnits(delta, unit);
      if (!units) continue;
      const loc = rule.localization;
      if (!loc) {
        // NPC Additional Information keeps its 20 per record localization.
        const npcRate = npcAdditionalLocalizationRate(rule);
        if (npcRate) {
          total += npcRate * units;
          continue;
        }
        // No localization rate: localization equals the original for the rule.
        if (reward.tiers && reward.tiers.length) {
          const index = Math.min(units - 1, reward.tiers.length - 1);
          total += reward.tiers[Math.max(0, index)];
        } else if (variant) {
          total += variant.min * units;
        }
        continue;
      }
      const locVariant = (loc.variants || [])[0];
      if (loc.tiers && loc.tiers.length) {
        const index = Math.min(units - 1, loc.tiers.length - 1);
        total += loc.tiers[Math.max(0, index)];
      } else if (locVariant) {
        total += (locVariant.unit === "flat" ? 1 : units) * locVariant.min;
      }
    }
    // The section was paid by the module minimum, not by a rate: mirror it.
    if (!total && score > 0) return score;
    if (rules.some(ruleUsesSkillRounding)) total = roundSkillTotal(total);
    return total;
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

  // An API module in the shape scoreModuleEdit expects (the editor builds the
  // same shape from its DOM).  `content` is given for Abstract (id 0), whose
  // text is the page description.
  // A revision's module HTML as a detached DOM, for scorers that read
  // structure (Teyvat's Resources).
  // Stored module markup (an editor baseline) as a detached DOM.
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
    return element;
  }

  // Module markup to keep in an editor baseline for modules scored from
  // their markup (plain data: baselines are stored), scored again on every
  // delta.
  function baselineMarkup(menu, module, element) {
    return scoredFromMarkup(menu, module) ? { moduleHtml: element ? element.innerHTML : null } : {};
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
      galleryItems: (moduleContent.items || []).length,
      mediaRich: moduleContent.mediaRich || 0,
      mediaLink: moduleContent.mediaLink || 0,
      signature: "",
      abstract: String(id) === "0"
    };
  }

  // The editor's base for `module`: the old revision, section by section.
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
      signature: "",
      element: oldModule.element || null,
      mediaRich: oldModule.mediaRich || 0,
      mediaLink: oldModule.mediaLink || 0,
      // A page revision: the whole old state, not an editor snapshot.
      fromPage: true
    };
  }

  // The result carries `sectionFlags`: headings this revision has that the
  // rules did not recognise (see flagUnrecognizedSection).
  function computeAuditRows() {
    return collectSectionFlags(computeAuditRowsScored);
  }

  function computeAuditRowsScored() {
    const data = state.auditData;
    if (!data) return null;
    const oldPage = data.oldPage || { modules: [], desc: "", version: "0" };
    const newPage = data.newPage || { modules: [], desc: "", version: "0" };
    const scoreConfig = data.scores || [];
    const entryId = data.entryId || (newPage && newPage.id) || (oldPage && oldPage.id) || "";
    const english =
      state.entryEnglish && state.entryEnglishKey === entryId
        ? state.entryEnglish
        : null;
    const rawMenu = newPage.menu_name || oldPage.menu_name || "";
    const menu =
      (english && english.menu && (translateMenu(english.menu) || english.menu)) ||
      translateMenu(rawMenu) ||
      rawMenu;
    const candidates = candidatesFor(menu);
    const domainType = menu === "Domain" ? domainTypeForPage(newPage, oldPage) : "";
    const table = sectionTableFor(menu);
    const oldModules = new Map((oldPage.modules || []).map((module) => [String(module.id), module]));
    const newModules = new Map((newPage.modules || []).map((module) => [String(module.id), module]));

    const ids = new Set([
      ...newModules.keys(),
      ...oldModules.keys(),
      ...scoreConfig.map((item) => String(item.module_id))
    ]);

    const rows = [];
    const warnings = [];
    for (const [id, newModule] of newModules) {
      const items = htmlTableColumnWarnings(newModule, oldModules.get(id));
      if (!items.length) continue;
      const label = newModule && newModule.name ? `${newModule.name}: ` : "";
      warnings.push(label + tableColumnsWarningText(items));
    }
    const firstFill = !oldPage.modules || !oldPage.modules.length || String(oldPage.version) === "0";
    const checklist = checklistScope(checklistFor(data.entryId));
    const questDialogue =
      checklist && checklist.kind === "quest"
        ? roundReward(checklistTotal(checklist.rows, "dialogue"))
        : 0;
    if (!newPage.modules || !newPage.modules.length) {
      warnings.push(
        t(
          "audit.newMissing",
          "Новая версия страницы не загрузилась или не содержит модулей."
        )
      );
    }
    if (!oldPage.modules || !oldPage.modules.length || String(oldPage.version) === "0") {
      warnings.push(
        t(
          "audit.oldMissing",
          "Опубликованная версия пуста: весь контент считается первичным заполнением."
        )
      );
    }

    // All modules of the new revision, for rule matching (a heading that is
    // a module of its own elsewhere on the page is not matched).
    const auditScoringModules = (newPage.modules || []).map((item) => {
      const name = String(item.name || "").trim();
      return { key: `audit-${item.id}`, title: name, titleEn: englishSectionName(name) };
    });
    for (const id of ids) {
      let auditEditRows = null;
      let scoringModule = null;
      const oldModule = oldModules.get(id) || null;
      const newModule = newModules.get(id) || null;
      const config = scoreConfig.find((item) => String(item.module_id) === id) || null;
      const kind = moduleKind(newModule || oldModule || { components: [] });

      const oldContent = firstFill
        ? emptyContent()
        : id === "0"
          ? {
              ...emptyContent(),
              text: String(oldPage.desc || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim(),
              rawLength: String(oldPage.desc || "").length
            }
          : extractContent(oldModule);
      const newContent = id === "0"
        ? {
            ...emptyContent(),
            text: String(newPage.desc || "").replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim(),
            rawLength: String(newPage.desc || "").length
          }
        : extractContent(newModule);
      oldContent.textLen = oldContent.text.length;
      newContent.textLen = newContent.text.length;

      const delta = diffContent(oldContent, newContent, id === "0" ? "list" : kind);
      const module = newModule || oldModule;
      const moduleName = auditModuleName(module, config);
      const englishName = english
        ? englishReferenceForModule({ id: String((module && module.id) || ""), title: moduleName }, english).name
        : "";
      const component = (((module && module.components) || [])[0] || {}).component_id || "";
      const moduleNameEn = moduleEnglishTitle(moduleName, component, englishName);
      const overviewPseudo = {
        key: `audit-${id}`,
        title: moduleName,
        titleEn: moduleNameEn,
        analysisMenu: menu,
        relationshipRows: newContent.relationshipRows || 0,
        headings: newContent.headings || [],
        headingCount: (newContent.headings || []).length,
        tables: newContent.tables,
        linkedTables: newContent.linkedTables,
        linkedRows: newContent.linkedRows,
        textLength: newContent.textLen,
        mediaRich: newContent.mediaRich,
        mediaLink: newContent.mediaLink,
        dataRows: newContent.dataRows,
        rows: newContent.rows,
        subsections: (delta.sections || []).map((section) => ({
          title: section.title,
          titleEn: section.titleEn,
          tables: (section.newContent && section.newContent.tables) || 0,
          linkedTables: (section.newContent && section.newContent.linkedTables) || 0,
          linkedRows: (section.newContent && section.newContent.linkedRows) || 0
        }))
      };
      // A place Overview is paid per functional row for the whole module, not
      // per section heading: do not build section rows for it.
      const placeOverview =
        isOverviewLikeModule(overviewPseudo, menu) &&
        usesLocationOverviewRate(overviewPseudo, menu);
      const sectionRows = [];
      const tableSection = table
        ? tableModuleSection(table, { id }, moduleNameEn, moduleName) ||
          tableBareRewards(table, (delta.sections || []).length > 0, moduleNameEn, moduleName)
        : null;
      const timelineModule = isTimelineModule({ titleEn: moduleNameEn, title: moduleName });
      const recommendationsModule =
        menu === "Character Archive" &&
        isRecommendationsModule({ titleEn: moduleNameEn, title: moduleName });
      for (const sectionDelta of delta.sections || []) {
        if (placeOverview || tableSection || timelineModule || recommendationsModule) break;
        const pseudo = {
          title: sectionDelta.title,
          titleEn:
            sectionDelta.titleEn ||
            englishSectionName(sectionDelta.title || ""),
          analysisMenu: menu,
          relationshipRows:
            (sectionDelta.newContent && sectionDelta.newContent.relationshipRows) || 0,
          headings: [sectionDelta.title],
          images: sectionDelta.newContent.images.length,
          tables: sectionDelta.newContent.tables,
          rows: sectionDelta.newContent.rows,
          listItems: sectionDelta.newContent.items.length
        };
        const existingSection = contentHasData(sectionDelta.oldSection);
        const achievementSection = /achievement/i.test(
          englishSectionName(sectionDelta.titleEn || sectionDelta.title || "")
        );
        const rules = findRulesForModule(pseudo, candidates, []);
        // Inside the NPC Mentions module the "Dialogues" heading belongs to
        // Mentions (40 / 30), not to the separate NPC Dialogue rate.
        let sectionRules = rules;
        if (menu === "NPC Archive" && /^mentions?$/i.test(moduleNameEn)) {
          sectionRules = rules.filter((rule) => !ruleHasSection(rule, "Dialogue"));
          if (!sectionRules.length) {
            sectionRules = findRulesForModule(overviewPseudo, candidates, []).filter(
              (rule) => ruleHasSection(rule, "Mentions")
            );
          }
        }
        if (existingSection && achievementSection) {
          const added = sectionChangeUnits(sectionDelta);
          if (added > 0) {
            const rule = existingAchievementRule({
              key: normalise(sectionDelta.title || "")
            });
            const firstFillAmounts = sectionFirstFillAmounts(
              sectionRules,
              sectionDelta.oldSection
            );
            const maxUnits = firstFillAmounts.original
              ? Math.max(1, Math.floor(firstFillAmounts.original / 10))
              : added;
            const paidUnits = Math.min(added, maxUnits);
            sectionRows.push({
              title: sectionDelta.title,
              delta: sectionDelta,
              rules: [rule],
              score: paidUnits * 10,
              localization: paidUnits * 5
            });
          }
          continue;
        }
        if (table) {
          const result = tableEditAmounts(
            table,
            table.sectionFor(
              sectionDelta.titleEn || englishSectionName(sectionDelta.title || ""),
              sectionDelta.title
            ),
            domainType,
            sectionDelta,
            sectionDelta.oldSection
          );
          if (result) {
            sectionRows.push({
              title: sectionDelta.title,
              delta: sectionDelta,
              rules: [result.rule],
              score: result.reward.min,
              localization: result.localization.min
            });
          }
          continue;
        }
        if (!sectionRules.length) continue;
        let sectionScore = suggestSectionScore(sectionDelta, sectionRules, config);
        let sectionLocalization = suggestSectionLocalization(
          sectionDelta,
          sectionRules,
          sectionScore
        );
        // Media entries may sit inside another section (image + date + text +
        // HoYoLab/YouTube link).  Count them by their format, not by the
        // section name.
        const isMediaSection =
          sectionRules.some(isMediaRule) || /^(media|медиа)$/i.test(sectionDelta.title || "");
        if (isMediaSection) {
          const oldSection = sectionDelta.oldSection || {};
          const newSection = sectionDelta.newSection || {};
          const rich = Math.max(
            0,
            (Number(newSection.mediaRich) || 0) - (Number(oldSection.mediaRich) || 0)
          );
          const link = Math.max(
            0,
            (Number(newSection.mediaLink) || 0) - (Number(oldSection.mediaLink) || 0)
          );
          if (rich || link) {
            sectionScore = rich * 50 + link * 20;
            sectionLocalization = rich * 40 + link * 10;
          }
        }
        // A table section whose row count did not grow only received text
        // (a sentence or a wiki link inside an existing row).  That is a
        // content edit: 10, not a new relationship or section.
        if (
          existingSection &&
          !isMediaSection &&
          structuredSectionBase(sectionDelta.oldSection) &&
          !deltaAddsNewStructure(sectionDelta) &&
          hasAnyDelta(sectionDelta)
        ) {
          const textEdit = textEditAmounts(sectionRules, sectionDelta.oldSection);
          sectionScore = textEdit.original;
          sectionLocalization = textEdit.localization;
        }
        if (sectionDelta.volume > 0 || sectionScore > 0 || sectionLocalization > 0) {
          sectionRows.push({
            title: sectionDelta.title,
            delta: sectionDelta,
            rules: sectionRules,
            score: sectionScore,
            localization: sectionLocalization
          });
        }
      }

      // Localization never pays more than the original for the same section.
      for (const section of sectionRows) {
        const score = Number(section.score) || 0;
        const localization = Number(section.localization) || 0;
        section.localization = score > 0 ? Math.min(localization, score) : 0;
      }
      if (placeOverview) sectionRows.length = 0;
      if (menu === "Action Cards") {
        for (let index = sectionRows.length - 1; index >= 0; index -= 1) {
          if (isActionCardSourceTitle(sectionRows[index].title)) {
            sectionRows.splice(index, 1);
          }
        }
      }
      let moduleRules = !sectionRows.length
        ? findRulesForModule(overviewPseudo, candidates, [])
        : [];
      // The Overview is one module-level unit: do not add per-section rules
      // ("Related Items", 20/Section) on top of the functional-row rate.
      if (placeOverview) moduleRules = [locationOverviewRule()];
      if (isMediaModule(overviewPseudo)) moduleRules = [mediaModuleRule()];
      // Definitions → Locations lists its Overview module as "Подробности"
      // ("Properties"), which does not match the "Overview" rule by name.  The
      // module is detected by structure (functional table rows), so a localised
      // or renamed title works too.  A place definition is paid 20 per
      // functional row (10 localization); other definitions use the size-based
      // rate.
      if (!moduleRules.length && isDefinitionsMenu(menu)) {
        if (isOverviewLikeModule(overviewPseudo, menu)) {
          moduleRules.push(
            usesLocationOverviewRate(overviewPseudo, menu)
              ? locationOverviewRule()
              : overviewRuleForSize(overviewPseudo)
          );
        }
      }
      const moduleRuleScore =
        moduleRules.length > 0 ? suggestSectionScore(delta, moduleRules, config) : 0;
      const moduleRuleLocalization =
        moduleRules.length > 0
          ? suggestSectionLocalization(delta, moduleRules, moduleRuleScore)
          : 0;
      let moduleMediaScore = 0;
      let moduleMediaLocalization = 0;
      if (moduleRules.some(isMediaRule)) {
        const rich = Math.max(
          0,
          (Number(newContent.mediaRich) || 0) - (Number(oldContent.mediaRich) || 0)
        );
        const link = Math.max(
          0,
          (Number(newContent.mediaLink) || 0) - (Number(oldContent.mediaLink) || 0)
        );
        if (rich || link) {
          moduleMediaScore = rich * 50 + link * 20;
          moduleMediaLocalization = rich * 40 + link * 10;
        }
      }
      // A module explicitly named "Media" is media even when the entries are
      // not recognised individually: each new table is one media block.
      if (!moduleMediaScore && isMediaModule(overviewPseudo)) {
        const tables = Math.max(0, newContent.tables - oldContent.tables);
        if (tables) {
          moduleMediaScore = tables * 50;
          moduleMediaLocalization = tables * 40;
        }
      }

      let type = state.auditTypes[id] || chooseAuditType(delta, { firstFill });
      let suggested = suggestAuditScore(type, delta, config);
      if (sectionRows.length) {
        const raw = sectionRows.reduce((sum, section) => sum + section.score, 0);
        let bounds = moduleScoreConfig(config, type);
        // A section-based edit can have module volume 0 (headings/tables only)
        // and be classified as "Non".  Do not zero a real section reward.
        if (!bounds || (raw > 0 && bounds.max <= 0)) {
          bounds = moduleScoreConfig(config, "AddNewContent");
        } else if (raw > bounds.max) {
          // Several table sections can exceed the first-fill limit of the
          // module; use the content-addition limit instead of truncating the
          // sum of the sections.
          const added = moduleScoreConfig(config, "AddNewContent");
          if (added && added.max >= raw) bounds = added;
        }
        // The live limit is a ceiling, never a floor.  Raising 150+20+80+20
        // to the limit minimum produced 380 instead of 270.
        let value = raw;
        if (bounds) {
          if (bounds.max > 0) value = Math.min(value, bounds.max);
          if (raw <= 0 && bounds.min > 0) value = bounds.min;
        }
        suggested = value;
      } else if (moduleMediaScore > 0) {
        suggested = moduleMediaScore;
      } else if (moduleRuleScore > 0) {
        // The section headings may not match the rule wording (for example
        // "Quick start" inside "Additional Information").  Fall back to the
        // rule for the module title so 20/section is still applied.
        suggested = moduleRuleScore;
      }
      const topSectionNameEn = String(moduleNameEn || "").trim();
      const topSectionEdit =
        !firstFill &&
        (String(id) === "0" || /^attributes$/i.test(topSectionNameEn)) &&
        (contentHasData(oldContent) ||
          (String(id) === "0" && pageHasOtherFilter(oldPage))) &&
        hasAnyDelta(delta);
      if (topSectionEdit) {
        type = "AddNewContent";
        suggested = 10;
      }
      // Any change in Abstract (including a new tag) is one addition worth 10.
      // The published entry may already contain the change, so the author's
      // declared Abstract score is used as a fallback.
      if (String(id) === "0" && state.auditTypes[id] == null) {
        const selfScores =
          (state.auditData &&
            state.auditData.audit &&
            state.auditData.audit.audit_scores &&
            state.auditData.audit.audit_scores.self_score &&
            state.auditData.audit.audit_scores.self_score.module_scores) ||
          [];
        const selfRow = selfScores.find((item) => String(item.module_id) === "0");
        const selfScore = selfRow ? Number(selfRow.score && selfRow.score.score) || 0 : 0;
        if (hasAnyDelta(delta) || selfScore > 0) {
          type = "AddNewContent";
          suggested = Math.max(10, suggested || 0);
        }
      }
      let fixedLocalization = null;
      // Teyvat's Resources: the Tutorials section is 10 per table row.
      if (menu === "Teyvat's Resources" && hasAnyDelta(delta) && sectionRows.length) {
        let raw = 0;
        let hasTutorials = false;
        for (const section of sectionRows) {
          const sectionTitle = String(section.title || "").trim();
          if (/^(tutorials?|обучение)$/i.test(sectionTitle)) {
            hasTutorials = true;
            section.score = Math.max(0, section.delta.addedRows || 0) * 10;
            raw += section.score;
          } else {
            raw += section.score;
          }
        }
        if (hasTutorials) suggested = raw;
      }
      // Categories without their own rate sheet still get the base rules:
      // Abstract 10, Attributes 10, Gallery 10 per added image.
      if (!candidates.length && hasAnyDelta(delta)) {
        if (/^attributes$/i.test(moduleNameEn)) {
          suggested = 10;
        } else if (/^gallery$/i.test(moduleNameEn)) {
          suggested = ((delta.images && delta.images.added) || []).length * 10;
        }
      }
      // A small edit to an existing module — a couple of links or rows — is
      // worth a flat 10, no matter how large the table is.  Only when no rate
      // was found: a matched rule (for example 30 per new Additional
      // Information record) must never be overwritten by this fallback.
      if (
        state.auditScores[id] == null &&
        type !== "Non" &&
        !sectionRows.length &&
        moduleRuleScore <= 0 &&
        moduleMediaScore <= 0 &&
        isSmallEditDelta(delta, oldContent)
      ) {
        suggested = 10;
      }
      // Section-table categories (Domain, Firearm): the same amounts as the
      // editor, with no HoYoWiki limits.
      // Abstract keeps the common "any change is 10" rule above.
      if (table && String(id) !== "0" && hasAnyDelta(delta)) {
        let tableScore = null;
        if (tableSection) {
          const result = tableEditAmounts(table, tableSection, domainType, delta, oldContent);
          tableScore = result
            ? { reward: result.reward.min, localization: result.localization.min }
            : { reward: 0, localization: 0 };
        } else if (sectionRows.length) {
          tableScore = {
            reward: sectionRows.reduce((sum, section) => sum + (section.score || 0), 0),
            localization: sectionRows.reduce((sum, section) => sum + (section.localization || 0), 0)
          };
        }
        if (tableScore) {
          suggested = tableScore.reward;
          fixedLocalization = tableScore.localization;
          if (suggested > 0 && type === "Non") type = "AddNewContent";
        }
      }
      if (recommendationsModule && hasAnyDelta(delta)) {
        const recommendationRowsAdded = recommendationEditResult(
          candidates,
          oldContent,
          newContent,
          delta,
          `audit|${id}`
        );
        suggested = recommendationRowsAdded.reduce((sum, row) => sum + row.reward.min, 0);
        fixedLocalization = recommendationRowsAdded.reduce(
          (sum, row) => sum + row.localization.min,
          0
        );
        if (suggested > 0 && type === "Non") type = "AddNewContent";
      }
      if (timelineModule && hasAnyDelta(delta)) {
        const result = timelineEditAmounts(delta, oldContent);
        suggested = result ? result.reward.min : 0;
        fixedLocalization = result ? result.localization.min : 0;
        if (suggested > 0 && type === "Non") type = "AddNewContent";
      }
      // The amounts are the editor's for the same change (owner: the audit
      // scores exactly like the editor; HoYoWiki limits do not apply).
      if (hasAnyDelta(delta) || firstFill) {
        const scoringKey = `audit-${id}`;
        const scoringNew = scoringModuleFromApi(newModule, {
          key: scoringKey,
          id,
          title: moduleName,
          titleEn: moduleNameEn,
          content: id === "0" ? newContent : null
        });
        const scoringOld = scoringModuleFromApi(firstFill ? null : oldModule, {
          key: scoringKey,
          id,
          title: moduleName,
          titleEn: moduleNameEn,
          content: id === "0" || firstFill ? oldContent : null
        });
        const edit = scoreModuleEdit({
          module: scoringNew,
          base: scoringBaseFromApi(scoringOld, scoringNew),
          menu,
          modules: auditScoringModules,
          candidates,
          domainType
        });
        scoringModule = scoringNew;
        auditEditRows = edit.rows;
        suggested = edit.rows.reduce((sum, row) => sum + row.reward.min, 0);
        fixedLocalization = edit.rows.reduce((sum, row) => sum + row.localization.min, 0);
        if (suggested > 0 && type === "Non") type = "AddNewContent";
      }
      let localization =
        sectionRows.reduce((sum, section) => sum + (section.localization || 0), 0) +
        moduleMediaLocalization;
      if (!localization && moduleRuleLocalization) {
        localization = moduleRuleLocalization;
      }
      // Abstract has no separate localization column; its localization
      // mirrors the original (10 for a description/tag change).
      if (String(id) === "0" && suggested > 0 && !localization) {
        localization = suggested;
      }
      if (fixedLocalization != null) {
        localization = fixedLocalization;
      }
      if (topSectionEdit) localization = 10;
      // Categories without their own rate sheet mirror the original.
      if (!localization && !candidates.length && suggested > 0) {
        localization = suggested;
      }
      // Localization is a variant of the same reward: never above the original.
      if (suggested > 0) {
        localization = Math.min(localization, suggested);
      } else {
        localization = 0;
      }
      const score = state.auditScores[id] != null ? Number(state.auditScores[id]) : suggested;

      rows.push({
        id,
        name: moduleName,
        nameEn: moduleNameEn,
        components: ((newModule || oldModule || {}).components || []).map(
          (component) => component.component_id
        ),
        config,
        delta,
        sectionRows,
        editRows: auditEditRows,
        scoringModule,
        type,
        suggested,
        localization,
        specialLoreWords: 0,
        score: Math.max(0, Number(score) || 0)
      });
    }

    // Lore-kind sections: the article view's calculation (loreResults); an
    // edit that extends a lore section pays the share of words it added.
    const special = isSpecialLoreAuthor();
    for (const result of loreResults(
      rows
        .filter((row) => row.scoringModule)
        .map((row) => ({ module: row.scoringModule, delta: row.delta, row })),
      menu,
      checklist,
      special
    )) {
      const row = result.item.row;
      row.suggested = result.reward;
      row.localization = result.localization;
      row.editRows = [result.row];
      row.specialLoreWords = special ? result.words : 0;
      if (row.type === "Non") row.type = "AddNewContent";
      if (state.auditScores[row.id] == null) row.score = result.reward;
    }

    // A quest's dialogue reward comes from the check list, not from the
    // per-row 2.2 rate.  Assign that value to the dialogue module(s) so the
    // audit shows the same number as the reward panel.  An unchanged article
    // must not receive any dialogue reward at all.
    const hasAnyAuditChange = rows.some(
      (row) => hasAnyDelta(row.delta) || row.type !== "Non"
    );
    if (questDialogue > 0 && hasAnyAuditChange) {
      // The article view's test: the module's English name, then its own.
      const dialogueRows = rows.filter(
        (row) => isDialogueModule({ title: row.name, titleEn: row.nameEn }) && hasAnyDelta(row.delta)
      );
      // Without a module titled Dialogue the check list is its own row, as in
      // the article view (no guessing which module holds the dialogue).
      if (dialogueRows.length) {
        const weights = dialogueRows.map((row) => Math.max(1, row.suggested || 0));
        const weightSum = weights.reduce((sum, value) => sum + value, 0);
        let remaining = questDialogue;
        dialogueRows.forEach((row, index) => {
          const value =
            index === dialogueRows.length - 1
              ? remaining
              : Math.round((questDialogue * weights[index]) / weightSum);
          remaining -= value;
          row.suggested = value;
          row.localization = value;
          if (state.auditScores[row.id] == null) row.score = value;
        });
      } else {
        const emptyDelta = diffContent(emptyContent(), emptyContent(), "custom");
        rows.push({
          id: "checklist-dialogue",
          name: t("checklist.dialogue", "Dialogue (check list)"),
          nameEn: "Dialogue",
          components: [],
          config: null,
          delta: emptyDelta,
          sectionRows: [],
          type: "AddNewContent",
          suggested: questDialogue,
          localization: questDialogue,
          specialLoreWords: 0,
          checklist: true,
          score:
            state.auditScores["checklist-dialogue"] != null
              ? Number(state.auditScores["checklist-dialogue"]) || 0
              : questDialogue
        });
      }
    }

    // Game Mechanics: the check list is the whole article's reward, as in
    // the article view, for a first fill.
    if (firstFill && checklist && checklist.kind === "game_mechanics") {
      const total = roundReward(checklistOnlyTotal(checklist));
      for (const row of rows) {
        row.suggested = 0;
        row.localization = 0;
        row.editRows = [];
        if (state.auditScores[row.id] == null) row.score = 0;
      }
      rows.push({
        id: "checklist-game-mechanics",
        name: `${checklist.sheet} — ${t("checklist.wholeArticle", "вся статья")}`,
        nameEn: checklist.sheet,
        components: [],
        config: null,
        delta: diffContent(emptyContent(), emptyContent(), "custom"),
        sectionRows: [],
        type: "AddNewContent",
        suggested: total,
        localization: total,
        specialLoreWords: 0,
        checklist: true,
        score:
          state.auditScores["checklist-game-mechanics"] != null
            ? Number(state.auditScores["checklist-game-mechanics"]) || 0
            : total
      });
    }

    rows.sort((a, b) => {
      const aNum = Number(a.id);
      const bNum = Number(b.id);
      if (Number.isFinite(aNum) && Number.isFinite(bNum)) return aNum - bNum;
      return String(a.id).localeCompare(String(b.id));
    });

    const auditQuoteWarning = typographicQuoteWarning(
      [
        newPage.desc || "",
        ...(newPage.modules || []).map((module) => extractContent(module).text || "")
      ].join("\n")
    );
    if (auditQuoteWarning && !warnings.includes(auditQuoteWarning)) {
      warnings.push(auditQuoteWarning);
    }

    // Totals round up to a full ten, as in the article view and the editor.
    const total = roundReward(rows.reduce((sum, row) => sum + row.score, 0));
    return {
      rows,
      total,
      warnings,
      oldPage,
      newPage,
      entryName: newPage.name || oldPage.name || "",
      entryId: data.entryId
    };
  }

  function updateAuditTotal() {
    const computed = computeAuditRows();
    if (!computed || !state.host) return computed;
    const total = state.host.querySelector("[data-rw='summary'] .hwgc-rw-total");
    if (total) {
      total.innerHTML = `${fmt(computed.total)}<small>${escapeHtml(
        t("audit.points", "баллов")
      )}</small>`;
    }
    const count = state.host.querySelector("[data-rw='summary'] [data-rw='audit-changed']");
    if (count) count.textContent = String(computed.rows.filter((row) => row.score > 0 || row.type !== "Non").length);
    const locTotal = state.host.querySelector("[data-rw='summary'] .hwgc-rw-total.loc");
    if (locTotal) {
      locTotal.innerHTML = `${fmt(auditLocalizationTotal(computed))}<small>${escapeHtml(t("res.localization", "локализация"))}</small>`;
    }
    const banner = state.host.querySelector("[data-rw='banner']");
    if (banner) {
      const warnings = [...computed.warnings];
      const suggestedTotal = computed.rows.reduce((sum, row) => sum + (row.suggested || 0), 0);
      state.siteExpected = suggestedTotal || Number(computed.total) || 0;
      if (suggestedTotal > 0 && computed.total > suggestedTotal * 1.1 + 0.001) {
        warnings.push(
          t(
            "warn.above",
            "Вы уверены, что хотите выбрать награду выше ожидаемой? Выбранная награда более чем на 10% превышает оригинальную."
          )
        );
      }
      fillBanner(banner, warnings, computed);
      updateSiteWarning();
    }
    for (const row of computed.rows) {
      const card = state.host.querySelector(`[data-rw-audit="${CSS.escape(row.id)}"]`);
      const points = card && card.querySelector(".hwgc-rw-points");
      if (points) points.textContent = fmt(row.score);
    }
    return computed;
  }

  function auditDeltaText(delta) {
    const parts = [];
    const pair = (label, oldValue, newValue, added) => {
      if (oldValue || newValue || added) {
        parts.push(`${label} ${oldValue}→${newValue}${added ? ` (+${added})` : ""}`);
      }
    };
    pair(t("delta.images", "изобр."), delta.oldContent.images.length, delta.newContent.images.length, delta.images.added.length);
    pair(
      t("delta.videos", "видео"),
      Number(delta.oldContent.videoCount || 0),
      Number(delta.newContent.videoCount || 0),
      delta.addedVideos || 0
    );
    pair(t("delta.entries", "записи"), delta.oldContent.entries.length, delta.newContent.entries.length, delta.entries.added.length);
    pair(t("delta.items", "элементы"), delta.oldContent.items.length, delta.newContent.items.length, delta.items.added.length);
    pair(t("delta.tables", "таблицы"), delta.oldContent.tables, delta.newContent.tables, delta.addedTables);
    pair(t("delta.rows", "строки"), delta.oldContent.rows, delta.newContent.rows, delta.addedRows);
    if (delta.headings.added.length) {
      parts.push(`${t("delta.sections", "разделы")} +${delta.headings.added.length}`);
    }
    if (delta.oldContent.textLen || delta.newContent.textLen) {
      parts.push(
        `${t("delta.text", "текст")} ${delta.oldContent.textLen || 0}→${delta.newContent.textLen || 0}`
      );
    }
    return parts.join(" · ") || t("delta.none", "без изменений");
  }

  function auditSampleList(delta) {
    const samples = [];
    for (const image of delta.images.added.slice(0, 3)) {
      samples.push(`${t("delta.images", "изображение")}: ${image}`);
    }
    for (const entry of delta.entries.added.slice(0, 3)) {
      samples.push(`${t("delta.entries", "запись")}: ${entry.name || entry.epid}`);
    }
    for (const sentence of delta.addedSentences.slice(0, 3)) {
      samples.push(`${t("delta.text", "текст")}: ${sentence}`);
    }
    for (const heading of delta.headings.added.slice(0, 3)) {
      samples.push(`${t("counts.sections", "раздел")}: ${heading}`);
    }
    return samples;
  }

  function isUnchangedAuditRow(row) {
    return (
      row.type === "Non" &&
      !row.score &&
      !row.localization &&
      !row.checklist
    );
  }

  function auditRowCard(row) {
    const config = row.config;
    const typeConfig = moduleScoreConfig(config, row.type);
    const bounds = typeConfig || { min: 0, max: 0 };
    const status = AUDIT_TYPES[row.type] || row.type;
    const samples = auditSampleList(row.delta);
    return `
      <article class="hwgc-rw-mod audit" data-rw-audit="${escapeAttr(row.id)}">
        <div class="hwgc-rw-mod-head">
          <span class="hwgc-rw-audit-type">${escapeHtml(status)}</span>
          <span class="hwgc-rw-mod-title">${escapeHtml(
            row.name || t("audit.module", "Модуль")
          )}</span>
          ${
            state.auditTranslations &&
            (state.auditTranslations.ids.has(String(row.id)) ||
              state.auditTranslations.titles.has(normalise(row.name || "")))
              ? `<span class="hwgc-rw-cap">${escapeHtml(
                  t("toggle.translationShort", "loc")
                )}</span>`
              : ""
          }
          ${config ? `<span class="hwgc-rw-cap">${escapeHtml(AUDIT_TYPES[row.type] || row.type)}</span>` : ""}
        </div>
        <div class="hwgc-rw-counts">${escapeHtml(
          row.checklist
            ? t("checklist.dialogue", "Dialogue (check list)")
            : auditDeltaText(row.delta)
        )}</div>
        ${
          row.sectionRows && row.sectionRows.length
            ? `<div class="hwgc-rw-audit-sections">${row.sectionRows
                .map(
                  (section) =>
                    `<div class="hwgc-rw-audit-section" data-rw-score="${escapeAttr(String(Number(section.score) || 0))}" data-rw-loc-score="${escapeAttr(String(Number(section.localization) || 0))}"><span>${escapeHtml(section.title)}</span><span class="hwgc-rw-rate">${escapeHtml(auditDeltaText(section.delta))}</span>${section.localization ? `<span class="hwgc-rw-loc">${fmt(section.localization)} loc</span>` : ""}<b>${fmt(section.score)}</b></div>`
                )
                .join("")}</div>`
            : ""
        }
        ${
          samples.length
            ? `<details class="hwgc-rw-audit-samples"><summary>${escapeHtml(
                t("audit.addedSamples", "Что добавлено")
              )} (${samples.length})</summary>${samples
                .map((sample) => `<div>• ${escapeHtml(sample)}</div>`)
                .join("")}</details>`
            : ""
        }
        <div class="hwgc-rw-audit-controls">
          <select class="hwgc-rw-select" data-rw-audit-type="${escapeAttr(row.id)}">
            ${Object.entries(AUDIT_TYPES)
              .map(
                ([type, label]) =>
                  `<option value="${type}"${type === row.type ? " selected" : ""}>${escapeHtml(label)}</option>`
              )
              .join("")}
          </select>
          <span class="hwgc-rw-points" data-rw-score="${escapeAttr(String(Number(row.score) || 0))}" data-rw-loc-score="${escapeAttr(String(Number(row.localization) || 0))}">${fmt(row.score)}</span>
          ${
            row.localization
              ? `<span class="hwgc-rw-loc">${fmt(row.localization)} loc</span>`
              : ""
          }
        </div>
      </article>`;
  }

  function auditLocalizationTotal(computed) {
    return roundReward(computed.rows.reduce((sum, row) => sum + (Number(row.localization) || 0), 0));
  }

  function renderAudit() {
    const host = state.host;
    if (!host) return;
    setArticleChrome(true);
    const computed = computeAuditRows();
    const summary = host.querySelector("[data-rw='summary']");
    const banner = host.querySelector("[data-rw='banner']");
    const list = host.querySelector("[data-rw='list']");
    const sub = host.querySelector("[data-rw='sub']");
    const note = host.querySelector("[data-rw='note-text']");
    const modes = host.querySelector("[data-rw='modes']");
    const menu = host.querySelector("[data-rw='menu']");
    const locLabel = host.querySelector("[data-rw='loc']")?.closest("label");

    if (modes) {
      modes.innerHTML = `<button class="hwgc-rw-mode active" data-rw-action="audit-refresh" title="${escapeAttr(
        t("btn.refresh", "Обновить")
      )}">⟳ ${escapeHtml(t("btn.refresh", "Обновить"))}</button>`;
    }
    if (menu) menu.hidden = true;
    if (locLabel) locLabel.hidden = true;
    const status = state.shadow?.querySelector("[data-role='status']");
    if (status) {
      status.textContent = t("audit.compare", "Сравнение версий");
    }

    if (!computed) {
      summary.innerHTML = `<div class="hwgc-rw-note">${escapeHtml(
        t("audit.loadingVersions", "Загружаю старую и новую версии…")
      )}</div>`;
      list.innerHTML = "";
      return;
    }

    const oldVersion = String(computed.oldPage.version || "").trim();
    const newVersion = String(computed.newPage.version || "").trim();
    const hasVersion =
      (oldVersion && oldVersion !== "0") || (newVersion && newVersion !== "0");
    const versionText = hasVersion
      ? `${t("audit.old", "стар.")} ${
          oldVersion && oldVersion !== "0" ? oldVersion : "—"
        } → ${t("audit.new", "новая")} ${
          newVersion && newVersion !== "0" ? newVersion : "—"
        }`
      : `${t("audit.published", "опубликованная")} → ${t(
          "audit.reviewed",
          "проверяемая"
        )}`;
    sub.textContent = [
      computed.entryName || `entry ${computed.entryId}`,
      versionText,
      state.audit ? state.audit.lang : ""
    ]
      .filter(Boolean)
      .join(" · ");

    summary.innerHTML = `
      <div class="hwgc-rw-total" data-rw-min="${Number(computed.total) || 0}" data-rw-max="${Number(computed.total) || 0}">${fmt(computed.total)}<small>${
        computed.rows.some((row) => row.localization)
          ? escapeHtml(t("res.original", "оригинал"))
          : escapeHtml(t("audit.points", "баллов"))
      }</small></div>
      ${
        computed.rows.some((row) => row.localization)
          ? `<div class="hwgc-rw-total loc" data-rw-min="${auditLocalizationTotal(computed)}" data-rw-max="${auditLocalizationTotal(computed)}">${fmt(
              auditLocalizationTotal(computed)
            )}<small>${escapeHtml(t("res.localization", "локализация"))}</small></div>`
          : ""
      }
      <div class="hwgc-rw-break">
        <span>${escapeHtml(t("audit.changedModules", "Изменённых модулей"))}: <b data-rw="audit-changed">${computed.rows.filter((row) => row.score > 0 || row.type !== "Non").length}</b></span>
        <span>${escapeHtml(t("audit.totalModules", "Всего модулей"))}: <b>${computed.rows.length}</b></span>
        ${
          computed.rows.some((row) => row.localization)
            ? `<span>${escapeHtml(t("res.localization", "Локализация"))}: <b>${fmt(
                computed.rows.reduce((sum, row) => sum + (row.localization || 0), 0)
              )}</b></span>`
            : ""
        }
      </div>`;

    const warnings = [...computed.warnings];
    const suggestedTotal = computed.rows.reduce((sum, row) => sum + (row.suggested || 0), 0);
    state.siteExpected = suggestedTotal || Number(computed.total) || 0;
    if (suggestedTotal > 0 && computed.total > suggestedTotal * 1.1 + 0.001) {
      warnings.push(
        t(
          "warn.above",
          "Вы уверены, что хотите выбрать награду выше ожидаемой? Выбранная награда более чем на 10% превышает оригинальную."
        )
      );
    }
    fillBanner(banner, warnings, computed);
    updateSiteWarning();

    const visibleRows = computed.rows.filter((row) => !isUnchangedAuditRow(row));
    list.innerHTML = computed.rows.length
      ? visibleRows.length
        ? visibleRows.map(auditRowCard).join("")
        : `<div class="hwgc-rw-empty-row">${escapeHtml(
            t("delta.none", "Нет изменений")
          )}</div>`
      : `<div class="hwgc-rw-empty-row">${escapeHtml(
          t("audit.noRows", "Не удалось получить модули аудита.")
        )}</div>`;

    note.textContent = t(
      "audit.note",
      "Сравниваются опубликованная и проверяемая версии. Баллы предлагаются только за добавленный или изменённый контент и ограничены живыми лимитами HoYoWiki; итог утверждает модератор."
    );
  }

  function ruleHasSection(rule, needle) {
    return (rule.sections || []).some((section) => normalise(section).includes(normalise(needle)));
  }

  // TCG skills cost 15 each, but the section total is rounded up to a full ten
  // (7 skills = 105 -> 110), as required by the 2.2 sheet.
  function ruleUsesSkillRounding(rule) {
    return ruleHasSection(rule, "Skills");
  }

  function roundSkillTotal(value) {
    return roundReward(value);
  }

  function isAdditionalRule(rule) {
    return ruleHasSection(rule, "Additional Information");
  }

  function isNpcExistingSectionRule(rule) {
    return (
      ruleHasSection(rule, "Mentions") ||
      ruleHasSection(rule, "Relationships") ||
      ruleHasSection(rule, "Related Items") ||
      ruleHasSection(rule, "Related Quests")
    );
  }

  function isMediaRule(rule) {
    return (rule.sections || []).some((section) => /^media$/i.test(String(section).trim()));
  }

  // A module whose own name is "Media" in any language is a media module even
  // when the editor shows the placeholder name "Blank".  Everything inside it
  // belongs to the Media rule, not to generic section/table rules.
  const MEDIA_MODULE_NAME = /^(media|медиа|メディア|미디어|媒體|媒体|média|medien|medios|mídia)$/i;

  function isTravelersTalesAnthology(module) {
    const title = String(module.titleEn || module.title || "").trim();
    if (/^anthology chapter$/i.test(title)) return true;
    if (
      (module.headings || []).filter((heading) =>
        /^(информация о задании|quest information)/i.test(heading)
      ).length >= 2
    ) {
      return true;
    }
    const text = String(
      (module.content && module.content.text) || module.text || ""
    );
    return (
      (text.match(/информация о задании|quest information/gi) || []).length >= 2
    );
  }

  function travelersTalesRows(module) {
    const sections = headingSections(module, { includeTableHeadings: true });
    if (!sections || !sections.length) return null;
    const questHeadings = sections.filter(
      (section) =>
        section.level === 2 &&
        /^(информация о задании|quest information)/i.test(section.title)
    );
    const groupLevel = questHeadings.length
      ? 2
      : Math.min(...sections.map((section) => section.level));
    const groups = sections.filter((section) => section.level === groupLevel);
    if (!groups.length) return null;
    const rows = [];
    for (let index = 0; index < groups.length; index += 1) {
      const group = groups[index];
      const next = groups[index + 1];
      const children = sections.filter(
        (section) =>
          section.level > groupLevel &&
          section.index > group.index &&
          (!next || section.index < next.index)
      );
      const info =
        group.tables.find((table) =>
          /description|условия открытия|награда|reward/i.test(
            table.textContent || ""
          )
        ) || group.tables[0];
      const location =
        children.find((section) =>
          /starting location|начальная точка|^location$/i.test(
            String(section.title || "").trim()
          )
        ) ||
        group.tables.find(
          (table) =>
            table.querySelector(
              "custom-map, custom-image, .custom-image-wrapper, img, iframe"
            ) &&
            !/description|requirements|reward|quest description/i.test(
              table.textContent || ""
            )
        );
      const chronicle =
        children.find((section) =>
          /chronicle|diary|запись в путевом дневнике/i.test(
            String(section.title || "").trim()
          )
        ) || null;
      const dialogueTables = group.tables.filter(
        (table) =>
          table !== info &&
          table !== location &&
          table !== chronicle &&
          /(?:traveler|paimon|[A-ZА-Я][^:]{1,40}):/i.test(
            table.textContent || ""
          )
      );
      const dialogue =
        children.find((section) =>
          /dialogue|диалог/i.test(String(section.title || "").trim())
        ) || (dialogueTables.length ? dialogueTables[0] : null);
      const chronicleTable =
        (chronicle && chronicle.tables[0]) ||
        group.tables[group.tables.length - 1] ||
        null;
      if (info) {
        const row = flatRow(
          module,
          `tt-info-${index}`,
          "Quest Information",
          1,
          50,
          30
        );
        if (row) rows.push(row);
      }
      if (location) {
        const row = flatRow(module, `tt-location-${index}`, "Location", 1, 20, 10);
        if (row) rows.push(row);
      }
      if (dialogue || info || chronicleTable) {
        const row = flatRow(module, `tt-dialogue-${index}`, "Dialogue", 1, 5, 5);
        if (row) rows.push(row);
      }
      if (chronicleTable) {
        const row = flatRow(
          module,
          `tt-chronicle-${index}`,
          "Chronicle Log",
          1,
          20,
          20
        );
        if (row) rows.push(row);
      }
    }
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
    // Friendly Fracas + Serious Showdown are paid together as 150 / 100.
    // Guest Challenge is a separate section (80 / 50) and must not be
    // swallowed by this combination.
    return ruleHasSection(rule, "Character Invitation Challenge");
  }

  function localizationAmountFor(rule, quantity, key, module) {
    const original = amountFor(rule, quantity, false, key);
    // If a rule has no localization column, localization equals the original.
    if (rule.localization) {
      const payload = rule.localization;
      const variants = payload.variants || [];
      const variant = variants[state.variant[key] || 0] || variants[0] || null;
      // A flat localization rate is one amount for the block and must not be
      // multiplied by the number of rows/sections.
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

  // Paid once when present, not per key.
  const RECOMMENDATION_FLAGS = new Set(["talentOverview", "teammates"]);

  function recommendationTotal(keys, field) {
    if (!keys) return 0;
    if (RECOMMENDATION_FLAGS.has(field)) return keys[field] ? 1 : 0;
    return (keys[field] || []).length;
  }

  // Rows for recommendations added between two key sets (old = null for the
  // article view: everything is new).  Per-unit rules pay the new keys; a
  // tiered rule (2+2) pays the step from the old total to the new one.
  function recommendationEditRows(candidates, oldKeys, newKeys, keyPrefix) {
    if (!newKeys) return [];
    const rules = ((state.data && state.data.content) || []).filter((rule) =>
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

  // Editor and audit: the recommendations added by an edit.  A change that
  // adds no recommendation (a note, a stat line) is a content edit.
  function recommendationEditResult(candidates, oldContent, newContent, delta, keyPrefix) {
    const rows = recommendationEditRows(
      candidates,
      oldContent && oldContent.recommendations,
      newContent && newContent.recommendations,
      keyPrefix
    );
    if (rows.length) return rows;
    const edit = ruleEditAmounts(null, null, delta, oldContent);
    return edit ? [{ ...edit, key: `${keyPrefix}|${edit.rule.id}` }] : [];
  }

  function recommendationRows(module, candidates) {
    const keys = module.recommendations || (module.content && module.content.recommendations);
    const rows = recommendationEditRows(candidates, null, keys, module.key);
    return rows.length ? rows : false;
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
    return {
      quantity: rich + link,
      reward: { min: rich * 50 + link * 20, max: rich * 50 + link * 20 },
      localization: { min: rich * 40 + link * 10, max: rich * 40 + link * 10 }
    };
  }

  // Media entries added since the baseline (editor mode).
  function mediaAdded(current, base) {
    const rich = Math.max(
      0,
      (Number(current.mediaRich) || 0) - (Number(base.mediaRich) || 0)
    );
    const link = Math.max(
      0,
      (Number(current.mediaLink) || 0) - (Number(base.mediaLink) || 0)
    );
    if (!rich && !link) return null;
    return {
      quantity: rich + link,
      reward: { min: rich * 50 + link * 20, max: rich * 50 + link * 20 },
      localization: { min: rich * 40 + link * 10, max: rich * 40 + link * 10 }
    };
  }

  // A module named "Media" is paid as media even if its entries are not
  // recognised individually: every table inside it is one media block.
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

  function mediaModuleAdded(module, base) {
    const media = mediaAdded(module, base);
    if (media) return media;
    const tables = Math.max(
      0,
      (Number(module.tables) || 0) - (Number(base.tables) || 0)
    );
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
        // A "Related Cards" subsection is often just a heading inside a
        // one-cell table; the table itself is the unit.
        return module.tables || 1;
      case "tableRow":
        return Math.max(
          Number(module.linkedRows != null ? module.linkedRows : module.linkedTables) || 0,
          1
        );
      case "row":
        // Header rows are not paid; measureElement already exposes the data
        // row count separately from the raw <tr> count.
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
    const index = state.variant[key] || 0;
    const variants = (rule.reward && rule.reward.variants) || [];
    return { variant: variants[index] || variants[0] || null, index };
  }

  function tierIndexFor(rule, quantity) {
    const tiers = (rule.reward && rule.reward.tiers) || [];
    const thresholds = (rule.reward && rule.reward.thresholds) || [];
    if (!tiers.length) return -1;
    if (!thresholds.length) return Math.min(state.tier[rule.id] || 0, tiers.length - 1);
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
    const index = state.variant[key] || 0;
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
      // The heading is often a sibling of the table wrapper, not of <table>.
      // Use the last heading that precedes this table in document order.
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
    // Editor / audit modules built from API data do not keep the live DOM.
    return Number(module && module.dataRows) || Number(module && module.rows) || 0;
  }

  // A very large NPC shop is paid as two shops: Recipes separately from food
  // and ingredients.  Smaller shops stay one unit.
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

    // Tiers with thresholds are driven by the detected amount (e.g. shop size).
    if ((rule.reward.tiers || []).length && (rule.reward.thresholds || []).length) {
      if (/shop/i.test(String(module.titleEn || module.title || ""))) {
        return Math.max(1, shopItemRowCount(module) || 1);
      }
      return Math.max(1, quantity);
    }

    // No caps: the team counts the actual content, not the observed maximum.
    return Math.max(0, quantity);
  }

  function isLoreModuleTitle(module) {
    return /^(lore|лор|области|areas|событие|event)$/i.test(
      String(module.titleEn || module.title || "").trim()
    );
  }

  function loreModuleFromEnglish(modules) {
    const page = state.entryEnglish && state.entryEnglish.page;
    if (!page) return null;
    const english = (page.modules || []).find((module) =>
      /^(lore|лор)$/i.test(translateModule(module.name || ""))
    );
    if (!english) return null;
    const id = String(english.id || "");
    return (modules || []).find((module) => id && String(module.id) === id) || null;
  }

  function collectAuthorIds(value, ids, depth = 0) {
    if (!value || depth > 8) return;
    if (Array.isArray(value)) {
      for (const item of value) collectAuthorIds(item, ids, depth + 1);
      return;
    }
    if (typeof value !== "object") return;
    for (const [key, item] of Object.entries(value)) {
      if (
        /^(icon_url|header_img_url|avatar|avatar_url)$/i.test(key) &&
        typeof item === "string"
      ) {
        const match = item.match(
          /\/(?:hoyolab-wiki|event-ugc-hoyowiki)\/\d{4}\/\d{2}\/\d{2}\/(\d{5,})\//
        );
        if (match) ids.add(match[1]);
      }
      if (
        /^(uid|user_?id|author|author_?uid|creator|creator_?uid|created_?by|editor|editor_?uid)$/i.test(
          key
        ) &&
        (typeof item === "string" || typeof item === "number") &&
        /^\d{5,}$/.test(String(item))
      ) {
        ids.add(String(item));
      } else {
        collectAuthorIds(item, ids, depth + 1);
      }
    }
  }

  async function loadAuthorIds() {
    if (!state.currentUid) {
      try {
        const response = await fetch(
          "https://bbs-api-os.hoyolab.com/community/user/wapi/getUserFullInfo",
          { credentials: "include", headers: { accept: "application/json" } }
        );
        const payload = await response.json();
        state.currentUid = String(
          (payload && payload.data && payload.data.user_info && payload.data.user_info.uid) || ""
        );
      } catch (_) {
        /* not signed in or endpoint unavailable */
      }
    }
    const ids = new Set();
    const audit = state.auditData || {};
    collectAuthorIds(audit.newPage, ids);
    collectAuthorIds(audit.oldPage, ids);
    collectAuthorIds(audit.audit, ids);
    collectAuthorIds(state.entryData && state.entryData.page, ids);
    collectAuthorIds(state.entryEnglish && state.entryEnglish.page, ids);
    for (const element of document.querySelectorAll(
      "[data-uid], [data-author-id], [data-user-id]"
    )) {
      for (const attribute of ["data-uid", "data-author-id", "data-user-id"]) {
        const value = element.getAttribute(attribute);
        if (value) ids.add(String(value));
      }
    }
    state.articleAuthor = [...ids][0] || "";
    state.specialLoreAuto =
      state.currentUid === SPECIAL_LORE_AUTHOR || ids.has(SPECIAL_LORE_AUTHOR);
  }

  function isSpecialLoreAuthor() {
    if (state.specialLore != null) return state.specialLore;
    return state.specialLoreAuto === true;
  }

  function isEnglishWikiPage() {
    return /^en(?:-|$)/i.test(String(pageLang() || ""));
  }

  function textScriptRatio(text) {
    const value = String(text || "");
    const latin = (value.match(/[A-Za-z]/g) || []).length;
    const cyrillic = (value.match(/[А-Яа-яЁё]/g) || []).length;
    return { latin, cyrillic };
  }

  // Original lore: Russian words use 0.8, English words use 0.65.  The text
  // itself is the most reliable signal: the interface language and the URL can
  // differ from the article language, and an English article without ?lang was
  // being paid at the Russian rate.  Fall back to the page language only when
  // the text is too short or mixed to decide.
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

  // Lore words, counted in the module's markup in every mode: each entry
  // (a card or an inline link) is one word (owner, 2026-12-06).
  function loreWordsInElement(root) {
    if (!root) return 0;
    const copy = root.cloneNode(true);
    for (const entry of [...copy.querySelectorAll(ENTRY_SELECTOR)]) {
      if (copy.contains(entry)) entry.replaceWith(document.createTextNode(" entry "));
    }
    // Block boundaries separate words ("…</h2><p>…" has no space between).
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

  function englishLoreModuleFor(module) {
    const page = state.entryEnglish && state.entryEnglish.page;
    if (!page) return null;
    const id = String((module && module.id) || "");
    const modules = page.modules || [];
    return (
      modules.find((item) => id && String(item.id) === id) ||
      modules.find((item) => /^(lore|лор)$/i.test(translateModule(item.name || ""))) ||
      null
    );
  }

  function englishLoreWords(module) {
    const english = englishLoreModuleFor(module);
    if (!english) return 0;
    return loreWordsInElement(apiModuleElement(english));
  }

  function loreLocalizationWords(module) {
    return englishLoreWords(module) || countLoreWords(module);
  }

  function isAscendModule(module) {
    return /^(ascend|возвысить|возвышение)$/i.test(String(module.titleEn || module.title || "").trim());
  }

  function parseMaterialList(raw) {
    if (Array.isArray(raw)) return raw;
    const text = String(raw || "").trim();
    if (!text) return [];
    const inner = text.replace(/^\$/, "").replace(/\$$/, "");
    try {
      const value = JSON.parse(inner);
      return Array.isArray(value) ? value : [];
    } catch (_) {
      return [];
    }
  }

  function ascensionMaterialNames(module) {
    const names = [];
    if (module && Array.isArray(module.components) && module.components.length) {
      for (const component of module.components) {
        const payload = parseComponentData(component);
        for (const row of (payload && payload.list) || []) {
          for (const raw of row.materials || []) {
            for (const item of parseMaterialList(raw)) {
              if (item && item.nickname) {
                names.push({
                  epid: String(item.ep_id || ""),
                  name: String(item.nickname)
                });
              }
            }
          }
        }
      }
      return names;
    }
    const entries = (module && module.content && module.content.entries) || [];
    for (const entry of entries) {
      if (entry && entry.name) {
        names.push({ epid: String(entry.epid || ""), name: String(entry.name) });
      }
    }
    return names;
  }

  // A writer may fill an Ascend table with another language's content.  The
  // material names then stay untranslated; in that case the original reward is
  // the localization rate (70), not 100.
  function ascendImportedFromAnotherLanguage(module) {
    const page = state.entryEnglish && state.entryEnglish.page;
    if (!page) return false;
    if (/^en(?:-|$)/i.test(String(pageLang() || ""))) return false;
    const id = String((module && module.id) || "");
    const englishModule = id
      ? (page.modules || []).find((item) => String(item.id) === id)
      : null;
    if (!englishModule) return false;
    const local = ascensionMaterialNames(module);
    const english = ascensionMaterialNames(englishModule);
    if (local.length < 3 || english.length < 3) return false;
    const englishByEpid = new Map();
    for (const item of english) {
      if (item.epid) englishByEpid.set(item.epid, item.name);
    }
    let shared = 0;
    let same = 0;
    for (const item of local) {
      if (!item.epid || !englishByEpid.has(item.epid)) continue;
      shared += 1;
      if (
        String(item.name).trim().toLowerCase() ===
        String(englishByEpid.get(item.epid)).trim().toLowerCase()
      ) {
        same += 1;
      }
    }
    return shared >= 3 && same === shared;
  }

  function ascendReuseEnabled(module) {
    if (state.ascendReuse[module.key] != null) {
      return state.ascendReuse[module.key] === true;
    }
    return ascendImportedFromAnotherLanguage(module);
  }

  // Character Archive: the lore module, or a module that is all
  // relationships (10920 fr "Relations").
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

  // Action Cards keep the shop in the Details module, often without a rule
  // for this category.  It is a separate 20 / 10 section.
  // "Source"/"Origine"/"Cách Nhận" is only a heading inside the Action Card
  // shop block; it is not a separate paid section.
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
      rows.push(flatRow(module, "cb-shop", "Shop", 1, 20, 10));
    }
    if (
      /soundtracks?|саундтрек|音轨|原声|banda sonora|bande originale|colonna sonora|trilha sonora|サウンドトラック|사운드트랙|ซาวด์แทร็ก|nhạc nền|müzik|filmmusik/i.test(
        text
      )
    ) {
      rows.push(flatRow(module, "cb-soundtrack", "Soundtrack", 1, 20, 10));
    }
    // A real Source section (a table of its own) is a separate 20 / 10
    // block.  A heading-only "Source" table that merely wraps Card Shop is
    // not functional and must not add a second row.
    const source = (headingSections(module) || []).find(
      (section) =>
        /^source$|^источник$/i.test(String(section.title || "").trim()) &&
        (section.tables.length || section.images)
    );
    if (source) {
      rows.push(flatRow(module, "cb-source", "Source", 1, 20, 10));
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
    return flatRow(module, "ac-shop", "Shop", 1, 20, 10);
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

  // Modules that are only known from the wiki database (or a leftover
  // placeholder) must not be displayed as if they exist in the article.
  // A module is present when it has real content or a paid row; an empty
  // fallback container that only repeats the article title is not.
  function moduleIsPresent(module, rows, min) {
    if (!module) return false;
    if (rows && rows.length) return true;
    if (Number(min) > 0) return true;
    if (!moduleHasContent(module)) return false;
    if (module.fallback) {
      const title = normalise(String(module.title || ""));
      if (!rows.length && /^(модуль|module)\s+\d+$/.test(title)) return false;
      const text = normalise(String((module.content && module.content.text) || ""));
      if (text && title && text === title) return false;
    }
    return true;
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
      (state.entryEnglish && state.entryEnglish.menu) || ""
    );
    const id = String(module.id || "");
    if (id) {
      // Stable module ids are a second signal when the localised title is
      // missing or slightly misspelled.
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
    return /^(properties|properites|propereties|details?|подробности|детали|свойства|détails|detalles|dettagli|detalhes|詳細|상세|รายละเอียด|chi tiết|ayrıntılar)$/i.test(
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

  // ------------------------------------------------------------------ //
  // Nations, Affiliations, Definitions: the Properties module, scored from
  // its markup in every mode (owner, 2026-12-06).
  //
  // Each section (heading) pays by its tables:
  //   - Related Items (Related Books and Items, Related Quests): 20 / 10 per
  //     section;
  //   - a two-column relationships table (names, then text): 30 / 20 per
  //     row (GEOGRAPHY_RELATIONSHIP_RATE);
  //   - any other table: 20 / 10 per row (the Overview rate), whatever the
  //     heading says ("Области", "Area", "Задания Архонтов" too: cards are
  //     never lore words here);
  //   - a section with text and no table: the base edit reward.
  // ------------------------------------------------------------------ //
  const GEOGRAPHY_MENUS = new Set(["Nations", "Affiliations", "Definitions"]);
  const GEOGRAPHY_ROW_RATE = Object.freeze({ reward: 20, localization: 10 });
  // Sheet rate, confirmed by the owner: 30 / 20 per row of "Связи" and
  // "Известные члены" (6998).
  const GEOGRAPHY_RELATIONSHIP_RATE = Object.freeze({ reward: 30, localization: 20 });
  const GEOGRAPHY_RELATED_ITEMS_RATE = Object.freeze({ reward: 20, localization: 10 });

  function isGeographyProperties(menu, module) {
    return GEOGRAPHY_MENUS.has(menu) && isPropertiesModule(module);
  }

  // Rows of a table that carry content; a header row is not one.
  function contentRowCount(table) {
    const rows = [...table.querySelectorAll("tr")].filter((row) =>
      Boolean((row.textContent || "").trim() || row.querySelector(`${ENTRY_SELECTOR}, img`))
    );
    if (rows.length > 1 && rowLooksLikeHeader(rows[0])) return rows.length - 1;
    return rows.length;
  }

  // Sections of a module's markup split at its headings (headings inside a
  // content table are table content).  Content before the first heading is
  // a section without a title.
  function markupSections(root) {
    const sections = [{ title: "", tables: [], text: "" }];
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    let node = walker.nextNode();
    while (node) {
      const current = sections[sections.length - 1];
      if (node.nodeType === Node.TEXT_NODE) {
        if (!node.parentElement.closest("table")) current.text += node.textContent;
      } else if (/^H[1-4]$/.test(node.tagName) && (!node.closest("table") || resourceTableIsHeadingOnly(node.closest("table")))) {
        sections.push({ title: (node.textContent || "").replace(/\s+/g, " ").trim(), tables: [], text: "" });
        // Skip the heading's own text.
        let next = walker.nextSibling();
        while (!next && walker.parentNode()) next = walker.nextSibling();
        node = next;
        continue;
      } else if (node.tagName === "TABLE" && !resourceTableIsHeadingOnly(node) && !node.parentElement.closest("table")) {
        current.tables.push(node);
      }
      node = walker.nextNode();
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
      // The section each row belongs to, keyed as buildSubsections keys it.
      const sectionKey = section.title ? `${module.key}::${slug(section.title)}` : "";
      const push = (row) => {
        if (row) rows.push({ ...row, sectionKey });
      };
      if (section.tables.length) {
        // A Media section keeps the Media rule: 50 / 40 per entry with an
        // image, 20 / 10 for a link only.
        if (MEDIA_MODULE_NAME.test(section.title) || MEDIA_MODULE_NAME.test(english)) {
          const holder = document.createElement("div");
          holder.append(...section.tables.map((table) => table.cloneNode(true)));
          const { rich, link } = mediaEntriesInElement(holder);
          if (rich + link) {
            const reward = rich * 50 + link * 20;
            const localization = rich * 40 + link * 10;
            push({
              rule: { ...mediaModuleRule(), id: id("media") },
              key: `${module.key}|${id("media")}`,
              quantity: rich + link,
              reward: { min: reward, max: reward },
              localization: { min: localization, max: localization }
            });
          }
          continue;
        }
        if (/^related items$/i.test(english)) {
          push(flatRow(module, id("related-items"), "Related Items", 1, GEOGRAPHY_RELATED_ITEMS_RATE.reward, GEOGRAPHY_RELATED_ITEMS_RATE.localization));
          continue;
        }
        let relationships = 0;
        let other = 0;
        for (const table of section.tables) {
          // Relationship rows count with or without a wiki link (6998:
          // "Ayizu"); other tables count functional rows, as the Overview
          // always has: an entry, a link or the map button, not a words-only
          // title row or an empty editor placeholder.
          // A one-row table is a relationship too (6998 "Связи").
          if (tableLooksLikeRelationships(table, 1)) relationships += contentRowCount(table);
          else other += [...table.querySelectorAll("tr")].filter((row) => row.closest("table") === table && rowHasLink(row)).length;
        }
        push(flatRow(module, id("relationships"), "Relationships", relationships, GEOGRAPHY_RELATIONSHIP_RATE.reward, GEOGRAPHY_RELATIONSHIP_RATE.localization, "row"));
        push(flatRow(module, id("rows"), label, other, GEOGRAPHY_ROW_RATE.reward, GEOGRAPHY_ROW_RATE.localization, "row"));
      } else if (countWordsInText(section.text)) {
        push(flatRow(module, id("text"), label, 1, BASE_EDIT_RATE.reward, BASE_EDIT_RATE.localization));
      }
    }
    return rows.filter(Boolean);
  }

  // Editor and audit: one state of a geography Properties module.  Rows are
  // grouped by kind and title, so a section moved within the module is not
  // paid again.
  function geographySummary(module, element) {
    if (!element) return null;
    return geographyPropertiesRows(module, element.innerHTML || "").map((row) => ({
      // A per-section amount (Related Items, text) is its section's own.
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

  // html: the module's markup (the published one by default).
  function characterLoreRows(module, html) {
    const root = moduleRoot(module);
    const markup = html != null ? html : module.customHtml != null ? module.customHtml : root ? root.innerHTML : "";
    const lore = characterLoreCounts(markup, module.title);
    const rows = [];
    // Rewards 2.2: 40 per relationship, localization 20.
    const relationship = flatRow(module, "char-relationship", "Relationship", lore.relationships, 40, 20);
    if (relationship) rows.push(relationship);
    const questDescription = flatRow(
      module,
      "char-quest-description",
      "Quest Description",
      lore.questDescriptions,
      80,
      60
    );
    if (questDescription) rows.push(questDescription);
    return rows;
  }

  function isBookContentsModule(module) {
    const menu = translateMenu(
      (state.entryEnglish && state.entryEnglish.menu) || ""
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
    return [flatRow(module, "book-contents", "Text", 1, 60, 60)];
  }

  function weaponsRows(module, candidates, allModules) {
    if (!isPropertiesModule(module)) return null;
    const rows = [];
    const sections = headingSections(module) || [];
    const handled = /^(source|источник|получение|forging|ковка|related weapons|связанное оружие)$/i;
    for (const section of sections) {
      const title = String(section.title || "").trim();
      if (/^source$|^источник$|^получение$/i.test(title)) {
        const row = flatRow(
          module,
          `weapon-source-${section.index}`,
          "Source",
          1,
          20,
          10
        );
        if (row) rows.push(row);
      } else if (/^forging$|^ковка$/i.test(title)) {
        // Forging tables are paid like Cooking/Alchemy/Forging: 50 / 40 each.
        const row = flatRow(
          module,
          `weapon-forging-${section.index}`,
          "Forging",
          1,
          50,
          40
        );
        if (row) rows.push(row);
      } else if (/^related weapons$|^связанное оружие$/i.test(title)) {
        const row = flatRow(
          module,
          `weapon-related-${section.index}`,
          "Related Weapons",
          1,
          20,
          10
        );
        if (row) rows.push(row);
      }
    }
    // Keep other Properties subsections (Banners, etc.) on the generic path.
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
          flatRow(
            module,
            "affiliation-mentions",
            "Mentions",
            count,
            40,
            30,
            "mention"
          )
        ]
      : null;
  }

  // ------------------------------------------------------------------ //
  // Domains.  Rates, section names and type ids live in
  // content/scoring/domain.js (HWGC_DOMAIN); the article view, the editor
  // and the moderator audit below only count units, so the three modes
  // cannot drift apart again.
  // ------------------------------------------------------------------ //
  const DOMAIN = globalThis.HWGC_DOMAIN;

  function isAttributesTitle(...titles) {
    return titles.some((title) =>
      /^(attributes|характеристики|атрибуты)$/i.test(String(title || "").trim())
    );
  }

  // Domain type from the page JSON (the Type filter id is the same in every
  // language); the Attributes text is only a fallback for an article that
  // has no published page yet.  Unknown type: "" (Trials show a range).
  function domainTypeForAnalysis(analysis) {
    for (const page of [
      state.entryData && state.entryData.page,
      state.entryEnglish && state.entryEnglish.page
    ]) {
      const type = DOMAIN.typeFromPage(page);
      if (type) return type;
    }
    const text = ((analysis && analysis.modules) || [])
      .filter((module) => isAttributesTitle(module.titleEn, module.title))
      .map((module) => (module.content && module.content.text) || "")
      .join("\n");
    return DOMAIN.typeFromText(text);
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

  // Categories whose rates come from a section table (content/scoring/).
  // The same table drives the article view, the editor and the audit.
  const SECTION_TABLES = {
    Domain: DOMAIN,
    Firearm: globalThis.HWGC_FIREARM
  };
  function sectionTableFor(menu) {
    return SECTION_TABLES[translateMenu(menu)] || SECTION_TABLES[menu] || null;
  }

  // The section a whole module stands for (Gallery, Loot, Trials…), or null
  // for a container (Properties/Details) or an unknown module.
  function tableModuleSection(table, module, ...titles) {
    if (module && (module.abstract || String(module.id) === "0")) {
      return table.sectionFor("Icons & Description");
    }
    return table.sectionForModule(module && module.id, ...titles);
  }

  // A container without inner headings holds the domain's rewards table.
  function tableBareRewards(table, hasSections, ...titles) {
    return !hasSections && table.isContainer(...titles) ? table.sectionFor("Rewards") : null;
  }

  // [{ item, section }] to pay for one module of the article/editor analysis.
  // The parts of a module and their sections.  With `all`, sections that
  // match no table section are kept too (section: null).
  function tableItems(table, module, { all = false } = {}) {
    const own = tableModuleSection(table, module, module.titleEn, module.title);
    if (own) return [{ item: module, section: own }];
    const subsections = module.subsections || [];
    // A bare table directly in the container is the rewards table; bare text
    // is not.
    const bare = tableBareRewards(table, subsections.length > 0, module.titleEn, module.title);
    if (bare && (Number(module.tables) || 0) > 0) return [{ item: module, section: bare }];
    return subsections
      .map((item) => ({ item, section: table.sectionFor(item.titleEn, item.title) }))
      .filter((entry) => all || entry.section);
  }

  // Units of a section as published (article view).
  function tablePageUnits(item, section) {
    switch (section.unit) {
      case "row":
        // A section without a table (a list or a line of text) is one row.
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

  // Article view.  Returns rows, or false: a Domain module is never scored by
  // the generic rules.
  function tableRows(table, module, type) {
    const rows = [];
    for (const { item, section } of tableItems(table, module, { all: true })) {
      let row = null;
      if (section) {
        const key = `${item.key}|${table.name}/${section.id}`;
        const quantity = state.qty[key] != null ? state.qty[key] : tablePageUnits(item, section);
        row = tableRow(table, section, type, key, quantity);
      }
      // A section the table does not know (Related Domains) or does not pay
      // in this type (Trials of a Quest domain): the base edit reward.
      if (!row && item !== module && contentHasData(item.content)) {
        row = baseEditRow(item);
        if (row) row = { ...row, subsection: item };
      }
      if (row) rows.push(row);
    }
    return rows.length ? rows : false;
  }

  // One rule applied to an edit, the same in the editor and in the moderator
  // audit.  `delta` is a diffUnits() result, `baseContent` the content before
  // the edit, `rate` the amounts per unit.  New units are paid at the rate; a
  // change inside existing content without new units is a content edit.
  // rowFallback: a per-row section filled with text instead of a table (a
  // list of elements or characters) is one row, as in the article view.
  function ruleEditAmounts(rule, rate, delta, baseContent, { rowFallback = false } = {}) {
    let units = rule ? editorAddedUnits(rule, delta) : 0;
    if (!units && rule && rowFallback && !contentHasData(baseContent)) {
      units = editorAddedUnits({ reward: { variants: [{ unit: "flat" }] } }, delta);
    }
    if (units > 0 && rate) {
      const times = (value) => ({ min: value.min * units, max: value.max * units });
      return { rule, quantity: units, reward: times(rate.reward), localization: times(rate.localization) };
    }
    if (!hasAnyDelta(delta) || !contentHasData(delta.newContent)) return null;
    const edit = textEditAmounts();
    return {
      rule: {
        id: "content-edit",
        sections: [rule ? rule.sections[0] : "Edit"],
        reward: { variants: [{ unit: "flat", min: edit.original, max: edit.original }] },
        localization: {
          variants: [{ unit: "flat", min: edit.localization, max: edit.localization }]
        }
      },
      quantity: 1,
      reward: { min: edit.original, max: edit.original },
      localization: { min: edit.localization, max: edit.localization }
    };
  }

  function tableEditAmounts(table, section, type, delta, baseContent) {
    // A section with no rate in this type (Trials of a Quest domain) or no
    // section at all gets the base edit reward from ruleEditAmounts.
    const rule = section ? table.ruleFor(section, type) : null;
    return ruleEditAmounts(rule, rule && table.rateFor(section, type), delta, baseContent, {
      rowFallback: Boolean(section && section.unit === "row")
    });
  }

  // Base edit reward (owner, 2026-12-05): any change that no specific rate
  // pays earns this, in every mode and for new content too.  Once per changed
  // module; inside a container module (Properties/Details) once per changed
  // section.  Specific rates (the sheet, the decisions in
  // docs/scoring-notes.md) are the cases that pay more.
  const BASE_EDIT_RATE = Object.freeze({ reward: 10, localization: 10 });
  // Abstract and Attributes have their own amounts so they can change
  // independently of the base edit reward.
  const ABSTRACT_RATE = Object.freeze({ reward: 10, localization: 10 });
  const ATTRIBUTES_RATE = Object.freeze({ reward: 10, localization: 10 });

  const CONTAINER_TITLE = /^(properties|details|подробности|свойства)$/i;
  function isContainerModule(module) {
    return [module && module.titleEn, module && module.title].some((title) =>
      CONTAINER_TITLE.test(String(title || "").trim())
    );
  }

  // A row paying the base edit reward for `owner` (a module or a section).
  function baseEditRow(owner, label) {
    return flatRow(
      owner,
      "base-edit",
      label || owner.titleEn || owner.title || "Edit",
      1,
      BASE_EDIT_RATE.reward,
      BASE_EDIT_RATE.localization
    );
  }

  // Timeline (quests): not in the sheet; the team pays 100 / 100 in every
  // mode (owner, 2026-12-04).
  const TIMELINE_RATE = { reward: { min: 100, max: 100 }, localization: { min: 100, max: 100 } };
  function timelineRule() {
    return {
      id: "timeline",
      sections: ["Timeline"],
      reward: { variants: [{ unit: "flat", min: 100, max: 100 }] },
      localization: { variants: [{ unit: "flat", min: 100, max: 100 }] }
    };
  }
  function timelineEditAmounts(delta, baseContent) {
    return ruleEditAmounts(timelineRule(), TIMELINE_RATE, delta, baseContent);
  }

  // Editor, module level: a module that is one section, or a container's
  // bare rewards table.  Inner sections are scored in the subsection loop.
  function editorTableRows(table, module, type, base, moduleDelta) {
    const section =
      tableModuleSection(table, module, module.titleEn, module.title) ||
      tableBareRewards(table, (module.subsections || []).length > 0, module.titleEn, module.title);
    if (!section) return [];
    const result = tableEditAmounts(table, section, type, moduleDelta, base.content);
    if (!result) return [];
    const key = `edit|${module.key}|${result.rule.id}`;
    return [{ ...result, key, delta: moduleDelta }];
  }

  // Fallback for a subsection that has no dedicated handler: use the 2.2
  // rules exactly as the generic module loop does.
  function genericSubsectionRows(subsection, candidates, allModules) {
    const rules = findRulesForModule(subsection, candidates, allModules || []);
    const rows = [];
    for (const rule of rules) {
      const key = `${subsection.key}|${rule.id}`;
      const media = isMediaRule(rule) ? mediaAmounts(subsection) : null;
      if (isMediaRule(rule) && !media) continue;
      const quantity = media
        ? media.quantity
        : state.qty[key] != null
          ? state.qty[key]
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

  function questModuleRows(module, menu, candidates, allModules) {
    const title = String(
      module.titleEn || sectionEnglish(module.title) || ""
    ).trim();
    if (String(module.id || "") === "133") {
      return [
        flatRow(module, "quest-walkthrough", "Walkthrough", 1, 50, 40)
      ];
    }
    if (/^(quest guide|walkthrough|прохождение)$/i.test(title)) {
      return [
        flatRow(module, "quest-walkthrough", "Walkthrough", 1, 50, 40)
      ];
    }
    if (
      /^(post quest interactions|взаимодействия после задания)$/i.test(title)
    ) {
      return [
        flatRow(
          module,
          "quest-post-interactions",
          "Additional Information",
          1,
          20,
          20
        )
      ];
    }
    // Additional Information (Quick start, Character Invitation, Limited
    // Event, Post quest info): the sheet pays 20 per section, and every
    // heading opens one, whatever its level (11530: four H3 sections = 80).
    if (/^(additional information|дополнительная информация|дополнительно)$/i.test(title)) {
      const rule = ((state.data && state.data.content) || []).find(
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
          flatRow(module, "quest-info-legacy", "Properties", 1, 50, 30)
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
        row = flatRow(module, `quest-properties-${subsection.key}`, "Properties", 1, 50, 30);
      } else if (/starting location|начальная точка/.test(title) || /начальная точка/.test(raw)) {
        row = flatRow(module, `quest-start-${subsection.key}`, "Starting Location", 1, 20, 10);
      } else if (/quest objectives|цели задания/.test(title) || /цели задания/.test(raw)) {
        row = flatRow(module, `quest-objectives-${subsection.key}`, "Quest objectives", 1, 50, 50);
      } else if (/reward/.test(title) || /награ/.test(raw)) {
        const quantity = subsection.dataRows || 0;
        row = flatRow(
          module,
          `quest-rewards-${subsection.key}`,
          "Rewards (for quest chapters)",
          quantity,
          10,
          5,
          "quest"
        );
      } else if (/achievement|достижени/.test(title) || /достижени/.test(raw)) {
        const quantity = subsection.dataRows || 0;
        row = flatRow(
          module,
          `quest-achievements-${subsection.key}`,
          "Achievements",
          quantity,
          10,
          5,
          "achievement"
        );
      } else if (/(related|связанн)/.test(title) || /связанн/.test(raw)) {
        row = flatRow(
          module,
          `quest-related-${subsection.key}`,
          subsection.titleEn || "Related",
          1,
          20,
          10
        );
      } else if (menu === "Travelers' Tales" && /diary|дневник/.test(title)) {
        row = flatRow(module, `diary-${subsection.key}`, "Diary entry", 1, 10, 10);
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
      return [flatRow(module, "offering-additional", "Additional Capabilities", 1, 50, 50)];
    }
    if (/^(electrograna|электрогранум)$/i.test(moduleTitle)) {
      return [flatRow(module, "offering-electrograna", "Electrograna", 1, 20, 10)];
    }
    if (/^(miscellaneous|разное|прочее)$/i.test(moduleTitle)) {
      const tables = tableElements(moduleRoot(module) || module.content).length;
      return [
        flatRow(
          module,
          "offering-miscellaneous",
          "Miscellaneous",
          Math.max(1, tables),
          20,
          10,
          "table"
        )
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
        let orig = 100;
        let loc = 70;
        if (dataRows > 15 || (columns > 3 && dataRows > 10)) {
          orig = 200;
          loc = 140;
        } else if (dataRows >= 10) {
          orig = 150;
          loc = 100;
        }
        row = flatRow(module, `offering-${subsection.key}`, "Offering", 1, orig, loc);
      } else if (/world quest|задания мира/.test(title) || /задания мира/.test(raw)) {
        const quantity = subsection.dataRows || 0;
        row = flatRow(
          module,
          `world-quests-${subsection.key}`,
          "World Quests",
          quantity,
          10,
          5,
          "quest"
        );
      } else if (/chronicle|хроник/.test(title) || /хроник/.test(raw)) {
        row = flatRow(module, `chronicles-${subsection.key}`, "Chronicles", 1, 20, 10);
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
      // The one-cell table that holds a section heading is not content.  A
      // content table may still contain a sub-heading, so only skip a table
      // that consists solely of its heading.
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
      let heading = null;
      for (const candidate of headings) {
        if (
          candidate.compareDocumentPosition(table) &
          Node.DOCUMENT_POSITION_FOLLOWING
        ) {
          heading = candidate;
        }
      }
      const kind = enemySectionKind(
        heading ? heading.innerText || heading.textContent : ""
      );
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
      return [flatRow(module, "wildlife-loot", "Loot", 1, 20, 10)];
    }
    if (
      menu === "Wildlife" &&
      /^teyvat interactive map$|^интерактивная карта тейвата$/i.test(title)
    ) {
      return [
        flatRow(module, "wildlife-map", "Teyvat Interactive Map", 1, 10, 10)
      ];
    }
    if (
      String(module.id || "") === "30" ||
      /^additional information$/i.test(title)
    ) {
      return moduleHasContent(module)
        ? [
            flatRow(
              module,
              "enemy-additional",
              "Additional Information",
              1,
              20,
              20
            )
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
            flatRow(
              module,
              "enemy-media",
              "Media",
              media.tables || 1,
              50,
              40,
              "table"
            )
          );
        }
        if (menu === "Wildlife" && stats.has("loot")) {
          rows.push(flatRow(module, "wildlife-loot", "Loot", 1, 20, 10));
        }
        if (stats.has("guide")) {
          rows.push(flatRow(module, "enemy-guide", "Guide", 1, 100, 70));
        }
        const tutorial = stats.get("tutorial");
        if (tutorial) {
          // An image/gif-only Tutorial with a HoYoLab banner is priced as
          // Media (50 / 40), not as a text tutorial.
          if (tutorial.hasPost && tutorial.rows <= 1) {
            rows.push(
              flatRow(
                module,
                "enemy-tutorial-media",
                "Media",
                tutorial.tables || 1,
                50,
                40,
                "table"
              )
            );
          } else if (tutorial.rows > 0) {
            // A Tutorial is always paid as a Tutorial: the extension cannot
            // tell a writer-made Guide from in-game data (owner, 2026-12-04).
            rows.push(
              flatRow(
                module,
                "enemy-tutorial",
                "Tutorials",
                tutorial.rows,
                20,
                10,
                "row"
              )
            );
          }
        }
        if (stats.has("location")) {
          rows.push(flatRow(module, "enemy-location", "Location", 1, 20, 20));
        }
        if (stats.has("achievements")) {
          rows.push(
            flatRow(module, "enemy-achievements", "Achievements", 1, 20, 10)
          );
        }
        if (stats.has("music")) {
          rows.push(flatRow(module, "enemy-music", "Music", 1, 20, 10));
        }
        const animations = stats.get("animations");
        if (animations && animations.gifs) {
          rows.push(
            flatRow(
              module,
              "enemy-animations",
              "Animations",
              animations.gifs,
              10,
              5,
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
        return [flatRow(module, "enemy-tutorial-media", "Media", 1, 50, 40)];
      }
      const rows = Number(module.dataRows) || 0;
      return rows
        ? [flatRow(module, "enemy-tutorial", "Tutorials", rows, 20, 10, "row")]
        : null;
    }
    if (/^(guide|гайд)$/i.test(title)) {
      return [flatRow(module, "enemy-guide", "Guide", 1, 100, 70)];
    }
    if (/^(animations?|анимаци[яи]?)$/i.test(title)) {
      const gifs = Number(module.gifs) || 0;
      return gifs
        ? [flatRow(module, "enemy-animations", "Animations", gifs, 10, 5, "gif")]
        : null;
    }
    return null;
  }

  function dressingRows(module, menu, candidates, allModules) {
    // Wind Gliders and Outfits pay 60 for the Description; other Dressing
    // categories keep their 100 rate.
    const descriptionRate =
      /^(wind gliders?|costumes?|character outfits?|outfits?)$/i.test(
        String(menu || "").trim()
      )
        ? 60
        : 100;
    if (module.isDescription) {
      return [
        flatRow(
          module,
          "dressing-description",
          "Description",
          1,
          descriptionRate,
          descriptionRate
        )
      ].filter(Boolean);
    }
    if (isDescriptionModule(module)) {
      return [
        flatRow(
          module,
          "dressing-description",
          "Description",
          1,
          descriptionRate,
          descriptionRate
        )
      ];
    }
    if (isPropertiesModule(module)) {
      const rows = [];
      for (const subsection of module.subsections || []) {
        const tables = Number(subsection.tables) || 0;
        const textLength = Number(subsection.textLength) || 0;
        const title = subsection.titleEn || subsection.title || "";
        // Namecards and other Dressing items may have a "Related Items"
        // section: one block costs 20 / 10.
        if (isRelatedItemsTitle(title) && (tables || textLength)) {
          const row = flatRow(
            module,
            `dressing-related-items-${subsection.key}`,
            "Related Items",
            1,
            20,
            10
          );
          if (row) rows.push(row);
        }
        // Music Scores and other Dressing categories pay a shop/purchase
        // section as one 20 / 10 block.
        if (
          !isCostumeMenu(menu) &&
          isDressingShopTitle(title) &&
          (tables || textLength)
        ) {
          const row = flatRow(
            module,
            `dressing-shop-${subsection.key}`,
            "Shop",
            1,
            20,
            10
          );
          if (row) rows.push(row);
        }
        if (!isCostumeMenu(menu) || !tables) continue;
        // Outfit Properties usually contain two independent tables: the event
        // objective and the shop.  Each is paid 20 / 10 per table.
        if (isCostumeEventTitle(title)) {
          const row = flatRow(
            module,
            `costume-event-${subsection.key}`,
            "Event",
            tables,
            20,
            10,
            "table"
          );
          if (row) rows.push(row);
        } else if (isCostumeShopTitle(title)) {
          const row = flatRow(
            module,
            `costume-shop-${subsection.key}`,
            "Shop",
            tables,
            20,
            10,
            "table"
          );
          if (row) rows.push(row);
        }
      }
      if (rows.length) return rows;
      if (isCostumeMenu(menu)) {
        const tables = countTables(moduleRoot(module) || module.content);
        if (tables) {
          return [flatRow(module, "costume-shop", "Shop", tables, 20, 10, "table")].filter(Boolean);
        }
      }
      if (/^thespian tricks?$/i.test(String(menu || "").trim())) {
        const tables = countTables(moduleRoot(module) || module.content);
        if (tables) {
          return [flatRow(module, "thespian-shop", "Shop", 1, 20, 10)];
        }
      }
      // Any other Wardrobe Details module with a table is a shop/obtaining
      // block: 20 / 10 once.
      const tables = countTables(moduleRoot(module) || module.content);
      const textLength = Number(module.textLength) || 0;
      if (tables || textLength) {
        return [flatRow(module, "dressing-details", "Shop", 1, 20, 10)];
      }
    }
    return null;
  }

  function echoRows(module) {
    if (!isPropertiesModule(module)) return null;
    return [flatRow(module, "echo-challenge", "Challenge Information", 1, 50, 50)];
  }

  function recommendedCharactersRows(module) {
    const entries = ((module.content && module.content.entries) || []).filter(
      (entry) => entry && entry.name
    );
    const quantity = module.dataRows || entries.length || module.listItems || 0;
    return quantity
      ? [
          flatRow(
            module,
            "recommended-characters",
            "Recommended Characters",
            quantity,
            50,
            40,
            "character"
          )
        ]
      : null;
  }

  function currentRewardFilterIds() {
    const pages = [];
    if (state.auditData && state.auditData.newPage) pages.push(state.auditData.newPage);
    if (state.entryData && state.entryData.page) pages.push(state.entryData.page);
    if (state.entryEnglish && state.entryEnglish.page) pages.push(state.entryEnglish.page);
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

  // Every language version is scored on its own content: the teams write
  // their own pages, so nothing is borrowed from the English article.
  function moduleRoot(module) {
    return (module && module.element) || null;
  }

  function headingSections(module, options = {}) {
    const root = moduleRoot(module);
    if (!root || typeof root.querySelectorAll !== "function") return null;
    const includeTableHeadings = options.includeTableHeadings === true;
    // Teyvat's Resources and some weapon pages wrap section titles in a
    // one-cell layout table.  Those titles are still real sections; headings
    // that live inside a content table are table content, not sections.
    const headings = [...root.querySelectorAll("h1,h2,h3,h4")].filter(
      (heading) => {
        if (
          heading.closest(".entry-common-module-title") ||
          heading.closest(".ed-module-title")
        ) {
          return false;
        }
        if (includeTableHeadings) return true;
        const table = heading.closest("table");
        return !table || resourceTableIsHeadingOnly(table);
      }
    );
    if (!headings.length) return null;
    const sections = headings.map((heading, index) => ({
      index,
      level: Number(heading.tagName.charAt(1)),
      title: (heading.innerText || heading.textContent || "")
        .replace(/\s+/g, " ")
        .trim(),
      tables: [],
      images: 0,
      dataRows: 0,
      cells: 0
    }));
    const sectionIndexFor = (node) => {
      let index = -1;
      for (let i = 0; i < headings.length; i += 1) {
        if (
          headings[i].compareDocumentPosition(node) &
          Node.DOCUMENT_POSITION_FOLLOWING
        ) {
          index = i;
        }
      }
      return index;
    };
    for (const table of root.querySelectorAll("table")) {
      if (resourceTableIsHeadingOnly(table)) continue;
      const index = sectionIndexFor(table);
      if (index >= 0) sections[index].tables.push(table);
    }
    for (const image of root.querySelectorAll(
      "img, custom-image, custom-map"
    )) {
      const index = sectionIndexFor(image);
      if (index >= 0) sections[index].images += 1;
    }
    for (const section of sections) {
      section.dataRows = section.tables.reduce(
        (sum, table) => sum + resourceDataRowCount(table),
        0
      );
      section.cells = section.tables.reduce(
        (sum, table) => sum + resourceContentCellCount(table),
        0
      );
    }
    return sections;
  }

  function resourceSections(module) {
    const sections = headingSections(module, { includeTableHeadings: true });
    if (!sections) return null;
    // Build the heading hierarchy.  A parent section such as "Ковка" often
    // contains H3 item names; those item names are not separate reward
    // sections, so their tables belong to the parent.  Recognised H3 sections
    // (Dropped By, Character Ascension, …) stay separate.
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
    // A heading chosen as "part of the section above" gives its tables to
    // the nearest recognised section before it.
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
  // Picker options for an unrecognised heading: the kinds resourcesRows pays.
  const RESOURCE_SECTION_OPTIONS = [
    ["source", "Obtaining"],
    ["methods", "Ways to Obtain"],
    ["other", "Other Ways"],
    ["merchant", "Purchases"],
    ["exchange", "Exchange / Shop"],
    ["usage", "Usage"],
    ["location", "Location"],
    ["related", "Related Items"],
    ["weaponAsc", "Weapon Ascension"],
    ["charAsc", "Character Ascension"],
    ["talentAsc", "Talent Ascension"],
    ["forging", "Crafting / Forging"],
    ["cooking", "Cooking"],
    ["alchemy", "Alchemy"],
    ["transmute", "Transmutation"],
    ["conversion", "Conversion"],
    ["decor", "Furnishing Crafting"],
    ["stardust", "Stardust Exchange"],
    ["starglitter", "Starglitter Exchange"],
    ["genesis", "Genesis Crystal Exchange"],
    ["available", "Available Items"],
    ["tutorial", "Tutorials"],
    ["exploration", "Exploration Potential"],
    ["explorationAbility", "Exploration Ability"],
    ["event", "Event"],
    ["rewards", "Rewards"]
  ];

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
          flatRow(
            module,
            `resource-event-shop-event-${section.index}`,
            "Events",
            quantity,
            100,
            70
          )
        );
      } else {
        rows.push(
          flatRow(
            module,
            `resource-event-shop-${section.index}`,
            "Exchange",
            quantity,
            20,
            10
          )
        );
      }
    }
    if (rows.length) return rows;
    const tables = tableElements(moduleRoot(module) || module.content);
    return tables.length
      ? [
          flatRow(
            module,
            "resource-event-shop",
            "Exchange",
            tables.length,
            20,
            10
          )
        ]
      : null;
  }

  // ------------------------------------------------------------------ //
  // Modules scored from their markup: one rule function per kind gives the
  // rows of a module state.  The article view pays the rows of the page; the
  // editor and the audit score the old and the new state with the same
  // function and pay what each row group gained (markupEditRows).  Adding a
  // category here is how its article view, editor and audit stay in step.
  // ------------------------------------------------------------------ //

  // The component of a module: from the API (audit, article data) or from
  // the element id ("34_customize") in the editor and the article page.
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

  // Free-form modules the editor scores with its own rules: lore (words or
  // the check list), the timeline, Character Archive recommendations (added
  // weapons, sets, teams).
  function freeFormExcluded(menu, module) {
    if (moduleLoreKind({ module }, menu)) return true;
    if (isTimelineModule(module)) return true;
    return menu === "Character Archive" && isRecommendationsModule(module);
  }

  // The content of a module element: the editor wraps it in a title bar and
  // buttons.
  function moduleContentRoot(element) {
    return (element && element.querySelector && element.querySelector(".ed-module-content")) || element;
  }

  // A module as it is in another state (the old markup of an edit): the
  // content, counts and sections the rules read, rebuilt from `element`.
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
      // This state's own count, not the published page's.
      mentionRows: content.mentionRows,
      mediaRich: media.rich,
      mediaLink: media.link,
      subsections: buildSubsections(element, module.key)
    };
  }

  // Row group: the rule without its per-section index, and its label.
  function stateRowGroup(row) {
    return `${String(row.rule.id).replace(/(-\d+)+$/, "")}|${row.rule.sections[0] || ""}`;
  }

  // The section a row belongs to: its subsection, or the section key its own
  // key starts with ("module::section|rule").
  function rowSectionKey(row) {
    if (row.subsection && row.subsection.key) return row.subsection.key;
    const head = String(row.key || "").split("|")[0];
    return head.includes("::") ? head : "";
  }

  // summarize() for a rule function rows(moduleState, context).
  function stateSummary(rowsFor) {
    return (module, element, quiet = false, context = {}) => {
      if (!element) return null;
      // null: the rule does not claim this state; false: claimed, unpaid.
      const score = () => {
        const rows = rowsFor(moduleAtState(module, element), context);
        return rows === false ? [] : rows ? rows.filter(Boolean) : null;
      };
      const rows = quiet ? withoutSectionFlags(score) : score();
      if (rows == null) return null;
      return rows.map((row) => ({
        // Per section: a gain in one section does not cover another.
        group: `${stateRowGroup(row)}|${rowSectionKey(row)}`,
        key: String(row.key || ""),
        sectionKey: rowSectionKey(row),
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
      // Every other free-form module: the article view's rules, whole.
      name: "Free-form modules",
      sectionBase: true,
      claims: (menu, module) => isFreeFormModule(module) && !freeFormExcluded(menu, module),
      summarize: stateSummary((module, context) => {
        // The article view pays nothing for a module without content.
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

  function scoredFromMarkup(menu, module) {
    return Boolean(markupScorerFor(menu, module));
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
      group: resourceRowGroup(row),
      rule: row.rule,
      quantity: row.quantity,
      reward: row.reward,
      localization: row.localization
    }));
  }

  // Character Archive Lore: relationships 40 / 20 and quest descriptions
  // 80 / 60, counted in the module's markup.
  function characterLoreSummary(module, element, quiet = false) {
    if (!element) return null;
    const score = () => characterLoreRows(module, element.innerHTML || "");
    return (quiet ? withoutSectionFlags(score) : score()).map((row) => ({
      group: row.rule.id,
      rule: row.rule,
      quantity: row.quantity,
      reward: row.reward,
      localization: row.localization
    }));
  }

  /**
   * Edit rows for a module scored from its markup, or null when the scorer
   * does not claim it (or the old state is unknown: an editor baseline from
   * an older version).  summarize(module, element, quiet) gives the rows of
   * one state.
   */
  function markupEditRows(module, base, keyPrefix, summarize, context = {}, sectionBase = false) {
    const now = summarize(module, module.element, false, context);
    let oldElement = null;
    // The old state is scored again from its markup, so a heading chosen in
    // the picker after the baseline was taken is not paid as new content.
    const html = base.moduleHtml !== undefined ? base.moduleHtml : base.resourceHtml;
    let old;
    if (html !== undefined) {
      oldElement = html == null ? null : htmlElement(html);
      old = oldElement ? summarize(module, oldElement, true, context) : null;
    } else if (base.resourceRows !== undefined) old = base.resourceRows;
    else if (!contentHasData(base.content)) old = [];
    else if (base.element) {
      oldElement = base.element;
      old = summarize(module, oldElement, true, context);
    } else return null;
    if (now == null && old == null) return null;
    const sectionsOf = (element) =>
      new Map((element ? buildSubsections(moduleContentRoot(element), module.key) : []).map((item) => [item.key, item]));
    let oldSections = null;
    let newSections = null;
    const changed = (sectionKey) => {
      if (!sectionKey) {
        // A row of the whole module: in a module with sections, the change
        // of one section is that section's (sectionBaseRows).
        newSections = newSections || sectionsOf(module.element);
        if (newSections.size) return false;
        return substantialChange(
          cachedDiffUnits(base.content || emptyContent(), module.content || emptyContent(), "custom")
        );
      }
      oldSections = oldSections || sectionsOf(oldElement);
      newSections = newSections || sectionsOf(module.element);
      const before = oldSections.get(sectionKey);
      const after = newSections.get(sectionKey);
      return Boolean(before && after) && substantialChange(cachedDiffUnits(before.content, after.content, "custom"));
    };
    const rows = gainRows(now, old, keyPrefix, changed);
    if (sectionBase && isContainerModule(module)) {
      rows.push(...sectionBaseRows(module, oldElement, now, rows, keyPrefix));
    }
    return rows;
  }

  // Inside a container (Properties / Details) every changed section that no
  // rate paid for earns the base edit reward (owner, 2026-12-05).
  function sectionBaseRows(module, oldElement, now, paidRows, keyPrefix) {
    const sectionsOf = (element) =>
      element ? buildSubsections(moduleContentRoot(element), module.key) : [];
    const oldSections = new Map(sectionsOf(oldElement).map((section) => [section.key, section]));
    const gained = new Set(paidRows.map((row) => row.group));
    // A gain in a rule for the whole module (no section) covers every section.
    if ((now || []).some((row) => gained.has(row.group) && !row.sectionKey)) return [];
    const rows = [];
    for (const section of sectionsOf(module.element)) {
      const previous = oldSections.get(section.key);
      if (!contentHasData(section.content)) continue;
      if (previous && !hasAnyDelta(cachedDiffUnits(previous.content, section.content, "custom"))) continue;
      const paid = (now || []).some((row) => gained.has(row.group) && row.sectionKey === section.key);
      if (paid) continue;
      const row = baseEditRow(section);
      if (row) rows.push({ ...row, key: `${keyPrefix}|${section.key}|base-edit`, subsection: section });
    }
    return rows;
  }

  // Edit rows: what each row group of the new state gained over the old.
  // Rules paid for a section or a module as a whole (not per row, image,
  // entry…): an existing one changed substantially pays one unit again, as the
  // editor and the audit always did (editorAddedUnits).
  const PRESENCE_UNITS = new Set(["flat", "section", "module"]);
  function substantialChange(delta) {
    return Boolean(delta) && (delta.volume > 0.01 || delta.addedTextChars >= 20);
  }

  // `changed(sectionKey)`: whether that section ("" = the whole module)
  // changed substantially; without it existing presence rules pay nothing.
  function gainRows(now, old, keyPrefix, changed = null) {
    const zero = () => ({ quantity: 0, reward: 0, rewardMax: 0, loc: 0, locMax: 0 });
    const groups = new Map();
    const add = (list, side) => {
      for (const row of list || []) {
        const group = groups.get(row.group) || { rule: row.rule, sectionKey: row.sectionKey || "", old: zero(), now: zero() };
        if (side === "now") group.rule = row.rule;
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
      if (!gain("reward") && !gain("loc")) {
        const units = group.now.quantity;
        if (
          !changed ||
          units <= 0 ||
          group.old.quantity <= 0 ||
          !PRESENCE_UNITS.has(editorRuleUnit(group.rule || {})) ||
          !changed(group.sectionKey)
        ) {
          continue;
        }
        const one = (key) => Math.round(group.now[key] / units);
        rows.push({
          rule: group.rule,
          group: name,
          key: `${keyPrefix}|${name}`,
          quantity: 1,
          reward: { min: one("reward"), max: one("rewardMax") },
          localization: { min: one("loc"), max: one("locMax") }
        });
        continue;
      }
      rows.push({
        rule: group.rule,
        group: name,
        key: `${keyPrefix}|${name}`,
        quantity: Math.max(1, group.now.quantity - group.old.quantity),
        reward: { min: gain("reward"), max: gain("rewardMax") },
        localization: { min: gain("loc"), max: gain("locMax") }
      });
    }
    return rows;
  }

  function editRowsFromMarkup(menu, module, base, keyPrefix, context = {}) {
    const scorer = markupScorerFor(menu, module);
    if (!scorer) return null;
    return markupEditRows(module, base, keyPrefix, scorer.summarize, context, Boolean(scorer.sectionBase));
  }

  // A component module (attributes, skills, sets, Additional Information…)
  // as one state: the counts the rules read, all derived from its content,
  // the same way in every mode.
  function moduleAtContent(module, content) {
    const value = content || emptyContent();
    const component = moduleComponentName(module);
    const items = (value.items || []).length;
    const headings = value.headings || [];
    const isAbstract = Boolean(module.abstract || String(module.id) === "0");
    return {
      ...module,
      // The article view's name for Abstract, which the rate sheet uses.
      ...(isAbstract ? { titleEn: "Icons & Description" } : {}),
      content: value,
      // Abstract counts as content only when it has some.
      abstract: isAbstract && contentHasData(value),
      textLength: (value.text || "").length,
      images: value.imageCount || (value.images || []).length,
      videos: value.videoCount || (value.videos || []).length,
      tables: value.tables || 0,
      rows: value.rows || 0,
      dataRows: value.dataRows || 0,
      linkedRows: value.linkedRows || 0,
      linkedTables: value.linkedTables || 0,
      additionalEntries: value.additionalEntries || 0,
      mentionRows: value.mentionRows || 0,
      mediaRich: value.mediaRich || 0,
      mediaLink: value.mediaLink || 0,
      skills: component === "talent" ? items : module.skills && content === module.content ? module.skills : 0,
      galleryItems: items,
      headings,
      headingCount: headings.length,
      subsections: []
    };
  }

  // Component modules the editor scores with its own rules: the gallery
  // (lazy loading), Abstract (tags and filters), the timeline.
  function componentScored(menu, module) {
    if (!module || isFreeFormModule(module)) return false;
    // Abstract: a first fill pays the sheet (TCG 20); a later change gains
    // nothing here and gets the Abstract edit reward.
    if (module.abstract || String(module.id) === "0") return true;
    if (!moduleComponentName(module)) return false;
    if (isGalleryModule(module) || isTimelineModule(module)) return false;
    return !moduleLoreKind({ module }, menu);
  }

  function editRowsFromContent(menu, module, base, keyPrefix, context = {}) {
    if (!componentScored(menu, module)) return null;
    const rowsOf = (state) => {
      if (!moduleHasContent(state) && !(state.content.items || []).length) return [];
      const result = articleModuleRows(state, {
        menu,
        modules: context.modules || [module],
        candidates: context.candidates || [],
        domainType: context.domainType || ""
      });
      return result.rows.map((row) => ({
        group: stateRowGroup(row),
        rule: row.rule,
        quantity: row.quantity,
        reward: row.reward,
        localization: row.localization
      }));
    };
    const changed = () =>
      substantialChange(cachedDiffUnits(base.content || emptyContent(), module.content || emptyContent(), "custom"));
    return gainRows(
      rowsOf(moduleAtContent(module, module.content)),
      rowsOf(moduleAtContent(module, base.content)),
      keyPrefix,
      changed
    );
  }

  function resourcesRows(module, candidates, allModules) {
    const moduleTitle = String(module.titleEn || module.title || "").trim();
    const filterIds = currentRewardFilterIds();
    const eventKind = resourceEventKind(filterIds);
    const root = moduleRoot(module);
    const allTables = root ? tableElements(root) : [];
    if (/^(event rewards?|награды события)$/i.test(moduleTitle)) {
      const count = resourceEventCount(allTables);
      return count
        ? [flatRow(module, "resource-event-rewards", "Events", count, 100, 70)]
        : null;
    }
    if (/^event rewards?\s*&\s*shop$|^награды события и магазин$/i.test(moduleTitle)) {
      const count = resourceEventCount(allTables) || 1;
      return [
        flatRow(module, "resource-event-rewards-shop", "Events", count, 100, 70)
      ];
    }
    if (/^prime ice construct archive$|^архив .*льда$/i.test(moduleTitle)) {
      return [
        flatRow(
          module,
          "resource-prime-ice",
          "Prime Ice Construct Archive",
          1,
          20,
          10
        )
      ];
    }
    if (!isPropertiesModule(module)) {
      if (/^(event shop|магазин события)$/i.test(moduleTitle)) {
        return resourceEventShopRows(module, headingSections(module) || []);
      }
      if (/^(location|местоположение)$/i.test(moduleTitle)) {
        return [flatRow(module, "resource-location-module", "Location", 1, 20, 10)];
      }
      if (
        /^(crafting|forging|ковка|создание|firearm customization|сборка оружия)$/i.test(
          moduleTitle
        )
      ) {
        return [
          flatRow(
            module,
            "resource-crafting-module",
            "Forging",
            Math.max(1, allTables.length),
            50,
            40
          )
        ];
      }
      return null;
    }
    // Special Currency (tag 4226): everything in Properties pays 10 / 10 per
    // data row, Other Ways per cell (owner, 2026-12-05; 7309 Repertoire Coins).  Each heading
    // keeps its own tables (no merging into the heading above); tables
    // before the first heading are paid too.  A title-only table pays
    // nothing.
    if (filterIds.has("4226") && isPropertiesModule(module)) {
      const currencySections = headingSections(module, { includeTableHeadings: true }) || [];
      // "Other Ways / Other Sources" keeps its wiki rate, 10 / 10 per cell,
      // as in every resource article (owner, 2026-12-05).
      const rows = currencySections
        .map((section) =>
          resourceSectionKind(section.title) === "other"
            ? flatRow(module, `resource-currency-${section.index}`, section.title, section.cells, 10, 10)
            : flatRow(module, `resource-currency-${section.index}`, section.title || "Rewards", section.dataRows, 10, 10, "row")
        )
        .filter(Boolean);
      const counted = currencySections.reduce((sum, section) => sum + section.dataRows, 0);
      const all = allTables
        .filter((table) => table.tagName === "TABLE" && !resourceTableIsHeadingOnly(table))
        .reduce((sum, table) => sum + resourceDataRowCount(table), 0);
      const loose = flatRow(module, "resource-currency-rows", "Rewards", all - counted, 10, 10, "row");
      if (loose) rows.unshift(loose);
      return rows.length ? rows : null;
    }
    const sections = resourceSections(module);
    if (!sections) {
      // Event EXP/currency articles sometimes put the reward tables in a
      // Properties module without any headings (7050/4502).
      if (eventKind === "exp" && allTables.length) {
        const count = resourceEventCount(allTables);
        return count
          ? [flatRow(module, "resource-event-body", "Events", count, 100, 70)]
          : null;
      }
      return null;
    }
    const rows = [];
    const push = (row) => {
      if (row) rows.push(row);
    };
    // A kind picked by hand is marked on the row.
    const choiceLabel = (section, label) =>
      sectionChoice(RESOURCE_FAMILY, section.title)
        ? `${label} · ${t("section.manual", "выбрано вручную")}`
        : label;
    const tableRow = (section, id, label, quantity, orig, loc, unit = "table") => {
      if (!quantity) return;
      push(flatRow(module, `${id}-${section.index}`, choiceLabel(section, label), quantity, orig, loc, unit));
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
            tableRow(section, "resource-merchant", "Purchases", 1, 20, 10);
          } else if (count > 1) {
            tableRow(section, "resource-merchant", "Purchases", count, 10, 5, "row");
          }
          break;
        }
        case "other": {
          if (section.cells) {
            tableRow(section, "resource-other", "Other Ways", section.cells, 10, 10);
          }
          break;
        }
        case "methods": {
          for (const table of section.tables) {
            if (resourceTableIsKeyValue(table)) {
              const count = resourceDataRowCount(table);
              if (count) {
                push(
                  flatRow(
                    module,
                    `resource-methods-${section.index}-${rows.length}`,
                    choiceLabel(section, "Ways to Obtain"),
                    count,
                    20,
                    10,
                    "row"
                  )
                );
              }
            } else {
              const count = resourceContentCellCount(table);
              if (count) {
                push(
                  flatRow(
                    module,
                    `resource-methods-${section.index}-${rows.length}`,
                    choiceLabel(section, "Ways to Obtain"),
                    count,
                    10,
                    10
                  )
                );
              }
            }
          }
          break;
        }
        case "source":
          tableRow(section, "resource-source", "Obtaining", section.tables.length, 20, 10);
          break;
        case "usage":
          tableRow(section, "resource-usage", "Usage", section.tables.length, 20, 10);
          break;
        case "related":
          tableRow(section, "resource-related", "Related Items", section.tables.length, 20, 10);
          break;
        case "weaponAsc":
          tableRow(section, "resource-weapon-asc", "Weapon Ascension", section.tables.length, 20, 10);
          break;
        case "charAsc":
          tableRow(section, "resource-char-asc", "Character Ascension", section.tables.length, 20, 10);
          break;
        case "talentAsc":
          tableRow(section, "resource-talent-asc", "Talent Ascension", section.tables.length, 20, 10);
          break;
        case "decor":
          tableRow(section, "resource-decor", "Furnishing Crafting", section.tables.length, 20, 10);
          break;
        case "conversion":
          tableRow(section, "resource-conversion", "Conversion", section.tables.length, 20, 10);
          break;
        case "stardust":
          tableRow(section, "resource-stardust", "Stardust Exchange", section.tables.length, 20, 10);
          break;
        case "starglitter":
          tableRow(section, "resource-starglitter", "Starglitter Exchange", section.tables.length, 20, 10);
          break;
        case "genesis":
          tableRow(section, "resource-genesis", "Genesis Crystal Exchange", section.tables.length, 20, 10);
          break;
        case "exchange":
          tableRow(section, "resource-exchange", "Exchange", section.tables.length, 20, 10);
          break;
        case "available":
          tableRow(section, "resource-available", "Available Items", section.tables.length, 20, 10);
          break;
        case "tutorial":
          // "10/Tutorial": one tutorial per table row (owner, 2026-12-05).
          tableRow(section, "resource-tutorial", "Tutorials", section.dataRows, 10, 10, "row");
          break;
        case "exploration":
          tableRow(section, "resource-exploration", "Exploration Potential", section.tables.length, 50, 40);
          break;
        case "explorationAbility":
          tableRow(
            section,
            "resource-exploration-ability",
            "Exploration Ability",
            section.tables.length || 1,
            20,
            10
          );
          break;
        case "forging":
        case "cooking":
        case "alchemy": {
          const count = section.tables.length;
          if (!count) break;
          const label =
            kind === "forging" ? "Forging" : kind === "cooking" ? "Cooking" : "Alchemy";
          if (kind === "cooking" && filterIds.has("4217")) {
            // Cooking Ingredient articles: all cooking tables together pay
            // 10 x tables / 2, localization 10 x tables / 3, rounded up to a
            // ten (sheet comment on Cooking/Alchemy/Forging; owner,
            // 2026-12-05; 1915 Butter).  Paid once, at the first section.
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
          // 50 / 40 per table; 20 / 10 per table when the article has more
          // than three tables of this kind (owner, 2026-12-05).
          const total = craftingTotals[kind] || count;
          const orig = total > 3 ? 20 : 50;
          const loc = total > 3 ? 10 : 40;
          tableRow(section, `resource-${kind}`, label, count, orig, loc);
          break;
        }
        case "transmute": {
          const count = section.dataRows;
          if (count === 1) {
            tableRow(section, "resource-transmute", "Transmutation", 1, 20, 10);
          } else if (count > 1) {
            tableRow(section, "resource-transmute", "Transmutation", count, 10, 5, "row");
          }
          break;
        }
        case "location":
          if (section.tables.length) {
            const withImage = section.images > 0;
            tableRow(
              section,
              "resource-location",
              "Location",
              section.tables.length,
              withImage ? 20 : 10,
              10
            );
          } else if (section.images) {
            tableRow(section, "resource-location", "Location", 1, 20, 10);
          }
          break;
        case "eventReward":
          tableRow(
            section,
            "resource-event-reward",
            "Events",
            section.tables.length,
            100,
            70
          );
          break;
        case "event": {
          if (eventKind === "exp") {
            const count = resourceEventCount(section.tables);
            if (count) {
              push(
                flatRow(
                  module,
                  `resource-event-${section.index}`,
                  choiceLabel(section, "Events"),
                  count,
                  100,
                  70
                )
              );
            }
          } else if (eventKind === "awaken") {
            tableRow(section, "resource-event", "Events", section.tables.length, 50, 40);
          } else if (eventKind === "item") {
            tableRow(section, "resource-event", "Exchange", section.tables.length, 20, 10);
          } else {
            tableRow(section, "resource-event", "Events", section.tables.length, 50, 40);
          }
          break;
        }
        case "rewards":
          tableRow(section, "resource-rewards", "Rewards", section.tables.length, 20, 10);
          break;
        default:
          // Content under a heading no rule knows (and no recognised section
          // above it): ask in the panel what it is.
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
    // The 2.2 Overview reward was changed from the old size tiers (100/200)
    // to 20 per functional table row (10 localization).  Keep one row per
    // functional row; do not fall back to the size-based amount.
    const rows = Math.max(1, overviewPlateCount(module));
    return flatRow(module, "overview", "Overview", rows, 20, 10, "tableRow");
  }

  // Teyvat Dictionary → Definitions → Locations (filter "Название места"):
  // the Overview/Details module is paid 20 per functional row (10 for
  // localization).
  // Other definitions keep the 100–200 size-based rate.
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

  function domShowsPlaceNameFilter() {
    if (documentShowsPlaceNameFilter(document)) return true;
    // The editor does not render the article tags; its "Preview" iframe does.
    // Read the same-origin preview document when it is open.
    for (const frame of document.querySelectorAll("iframe")) {
      try {
        if (documentShowsPlaceNameFilter(frame.contentDocument)) return true;
      } catch (_) {
        /* cross-origin or not loaded yet */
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

  function placeNameFilterState() {
    const pages = [];
    if (state.auditData && state.auditData.newPage) pages.push(state.auditData.newPage);
    if (state.entryData && state.entryData.page) pages.push(state.entryData.page);
    if (state.entryEnglish && state.entryEnglish.page) pages.push(state.entryEnglish.page);
    let known = false;
    let other = false;
    for (const page of pages) {
      if (!page || !page.filter_values) continue;
      known = true;
      if (pageHasPlaceNameFilter(page)) return "yes";
      if (pageHasOtherFilter(page)) other = true;
    }
    // The article header is authoritative: the API often returns empty filters
    // for the English version of a place article, while the page still shows
    // the "Locations" tag.
    if (domShowsPlaceNameFilter()) return "yes";
    // A known non-place filter never uses the place rate.  In the editor the
    // empty published filters are not proof (the draft filter is hidden), so
    // there the structure decides.
    if (known && other) return "no";
    // In the audit and the editor the filters can be empty while the article is
    // still a place (the English audit page only has the tag inside its entry
    // iframe, which may not be ready yet), so the structure decides there.
    if (known && !isEditorPage() && !auditIdFromUrl()) return "no";
    return "unknown";
  }

  function isLocationDefinitionArticle() {
    return placeNameFilterState() === "yes";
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

  // The Overview unit is a functional table row, not a whole table: a table
  // may hold a words-only title row plus several rows with entries.
  function overviewPlateCount(module) {
    if (module.linkedRows != null) return Number(module.linkedRows) || 0;
    // Older stored baselines only have the table count.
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

  // The wiki often titles a section by a place/person and puts a two-column
  // "name/link -> description" table under it.  In NPC, Geography, Groups and
  // Definitions articles that structure is a Relationships section even when
  // the heading itself is not "Relationships".
  function moduleLooksLikeRelationships(module, menu) {
    if (!module || !isRelationshipShapeMenu(menu || module.analysisMenu)) {
      return false;
    }
    const rows =
      Number(module.relationshipRows) ||
      (module.element ? relationshipRowsInElement(module.element) : 0);
    return rows > 0;
  }

  // A place definition's Overview is a list of functional tables (one per
  // section).  This structure, not the localised module name, identifies the
  // section.  Heading-only helper tables and editor placeholders are not
  // counted, so they cannot make the module look like prose.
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
    // Media entries with an image (image + link/date + description) form
    // their own rule; do not mistake such a module for a table-based Overview.
    // A place Overview may still count link-only fragments, so mediaLink alone
    // is not a reason to reject it.
    if ((Number(module.mediaRich) || 0) > 0) {
      return false;
    }
    // Properties/Details/Overview is the module that gets the Overview rate in
    // every supported menu (NPC, Geography, Groups, Definitions).
    if (isPropertiesModule(module) || /^(properties|details|overview)$/i.test(title)) {
      return true;
    }
    // Structural fallbacks apply to Definitions only.  A Shop or another
    // table-heavy NPC module has many linked rows but is not an Overview.
    if (!isDefinitionsMenu(menu)) return false;
    // A known place-name definition: any table in the module is an Overview
    // plate, including a small module that the structural threshold misses.
    if (isLocationDefinitionArticle() && overviewPlateCount(module) > 0) return true;
    if (isTableBasedOverview(module)) return true;
    // Large prose Overview with an unknown localised title.
    return overviewHeadingCount(module) >= 5 || (Number(module.textLength) || 0) > 5000;
  }

  function usesLocationOverviewRate(module, menu) {
    if (menu != null && !isOverviewMenu(menu)) return false;
    if (moduleLooksLikeRelationships(module, menu)) return false;
    const filter = placeNameFilterState();
    if (filter === "no") return false;
    if (isTableBasedOverview(module)) return true;
    return filter === "yes" && overviewPlateCount(module) > 0;
  }

  function overviewRuleForSize(module) {
    // Kept as a compatibility alias: the old 100/200 size tiers are cancelled
    // and every Overview now uses 20 per functional table row.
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

  function locationOverviewRow(module) {
    const plates = Math.max(1, overviewPlateCount(module));
    return flatRow(module, "overview", "Overview", plates, 20, 10, "tableRow");
  }

  function overviewRowFor(module, menu) {
    return usesLocationOverviewRate(module, menu)
      ? locationOverviewRow(module)
      : overviewRow(module);
  }

  // ------------------------------------------------------------------ //
  // The rules for one module state: the category's own rules, then the rate
  // sheet.  The article view pays these rows; the editor and the audit score
  // the old and the new state of a free-form module with the same function
  // and pay what each row group gained (MARKUP_SCORERS), so the three modes
  // share one rule source.  Returns { rows, min, max, locMin, locMax }.
  // ------------------------------------------------------------------ //
  function articleModuleRows(module, { menu, modules, candidates, domainType = "", isLoreModule = false }) {
    const analysis = { menu, modules: modules || [module] };
    const rules = module.emptyEditor ? [] : findRulesForModule(module, candidates, analysis.modules);
    const rows = [];
    let moduleMin = 0;
    let moduleMax = 0;
    let moduleLocMin = 0;
    let moduleLocMax = 0;
    let challengeAdded = false;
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
          flatRow(
            module,
            "quest-gallery",
            "Gallery",
            module.galleryItems || 1,
            10,
            10,
            "image"
          )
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
        flatRow(module, "timeline", "Timeline", 1, TIMELINE_RATE.reward.min, TIMELINE_RATE.localization.min)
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
      // Rewards 2.2: 100.  300 is the old 2.1 / HoYoWiki limit, never paid.
      special = [flatRow(module, "voice-over-full", "Voice-Over", 1, 100, 100)];
    } else if (
      isOverviewModule(module, analysis.menu) ||
      isOverviewLikeModule(module, analysis.menu)
    ) {
      special = [overviewRowFor(module, analysis.menu)].filter(Boolean);
    }

    if (special === false) {
      // The menu-specific scorer handled this module and decided it is
      // not rewarded for this domain subtype (e.g. Trials in a Quest
      // Domain).  Do not fall back to the generic rules.
    } else if (special && special.length) {
      for (const row of special) {
        moduleMin += row.reward.min;
        moduleMax += row.reward.max;
        moduleLocMin += row.localization.min;
        moduleLocMax += row.localization.max;
        rows.push(row);
      }
    } else if (isLoreModule) {
      // Covered by the Lore check-list block below.
    } else {
      // A module can contain several reward sections (Relationships,
      // Related Quests, Related Items…).  Prefer those over the generic
      // module-level rate so each section is counted separately.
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
        // "Properties-Guest Challenge" contains the generic word
        // "Properties"; do not also match "Properties-Dynamic Skin" for
        // the same challenge subsection.
        if (analysis.menu === "Character Cards") {
          const challengeTitle =
            /Character Invitation Challenge|Properties-Guest Challenge/i.test(
              subsection.titleEn || subsection.title || ""
            );
          if (challengeTitle) {
            subRules = subRules.filter((rule) => !ruleHasSection(rule, "Dynamic Skin"));
          }
        }

        // Known members of an affiliation are relationships.
        if (
          analysis.menu === "Affiliations" &&
          /known|известные/i.test(subsection.titleEn || subsection.title || "")
        ) {
          const quantity = subsection.dataRows || subsection.rows || 0;
          const row = flatRow(
            module,
            `affiliation-members-${subsection.key}`,
            "Relationships",
            quantity,
            30,
            20,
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

        // Character Cards keep the Card Shop inside Properties.
        if (
          analysis.menu === "Character Cards" &&
          /card shop|карточн\w* магазин/i.test(
            String(subsection.titleEn || subsection.title || "")
          )
        ) {
          const row = flatRow(
            module,
            `cc-shop-${subsection.key}`,
            "Shop",
            1,
            20,
            10
          );
          if (row) {
            cardShopRow = row;
          }
          continue;
        }

        // NPC properties: books are related items, visited worlds are
        // relationships (one row per world).
        if (analysis.menu === "NPC Archive") {
          const subTitle = String(
            subsection.titleEn || subsection.title || ""
          );
          if (/related books|связанные книги/i.test(subTitle)) {
            const row = flatRow(
              module,
              `npc-related-books-${subsection.key}`,
              "Related Items",
              1,
              20,
              10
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
            const row = flatRow(
              module,
              `npc-visited-worlds-${subsection.key}`,
              "Relationships",
              quantity,
              30,
              20,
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
            if (challengeAdded) continue;
            challengeAdded = true;
            const key = `${module.key}|cc-challenges`;
            const combo = {
              id: "cc-challenges",
              sections: ["Friendly Fracas + Serious Showdown"],
              reward: { variants: [{ unit: "flat", min: 150, max: 150 }] },
              localization: { variants: [{ unit: "flat", min: 100, max: 100 }] }
            };
            const reward = { min: 150, max: 150 };
            const localization = { min: 100, max: 100 };
            moduleMin += reward.min;
            moduleMax += reward.max;
            moduleLocMin += localization.min;
            moduleLocMax += localization.max;
            subsectionRows.push({
              rule: combo,
              key,
              quantity: 1,
              reward,
              localization,
              subsection
            });
            continue;
          }
          const key = `${subsection.key}|${rule.id}`;
          const media = isMediaRule(rule) ? mediaAmounts(subsection) : null;
          let quantity = media
            ? media.quantity
            : state.qty[key] != null
              ? state.qty[key]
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

      // The NPC TCG module is one paid stage even when its sub-headings
      // are localised ("Приключения: …" instead of "Adventure Challenge").
      // Keep the 80/50 stage rate next to a separately matched Guest
      // Challenge subsection.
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
          // Very large NPC shops are paid as two shops: recipes and
          // food/ingredients each get their own size tier.
          if (
            analysis.menu === "NPC Archive" &&
            ruleHasSection(rule, "Shop")
          ) {
            const parts = shopParts(module);
            if (parts.length > 1) {
              for (const part of parts) {
                const key = `${module.key}|${rule.id}|${part.key}`;
                const quantity =
                  state.qty[key] != null ? state.qty[key] : part.quantity;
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
            const combo = {
              id: "cc-challenges",
              sections: ["Friendly Fracas + Serious Showdown"],
              reward: { variants: [{ unit: "flat", min: 150, max: 150 }] },
              localization: { variants: [{ unit: "flat", min: 100, max: 100 }] }
            };
            const reward = { min: 150, max: 150 };
            const localization = { min: 100, max: 100 };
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
            : state.qty[key] != null
              ? state.qty[key]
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

      // Action Cards: the shop is a separate 20 / 10 section even though
      // the 2.2 sheet has no dedicated Action Cards shop rule.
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

      // Action Cards: Related Cards are paid per table, and the
      // localization rate follows the same table count.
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

      // Card Box: Shop and Soundtrack are separate 20 / 10 sections.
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

      // Character Cards keep the Dynamic Skin inside the Card Shop
      // table, so it never becomes a heading/subsection.  It is still a
      // separate 30 / 20 section when present.
      if (
        analysis.menu === "Character Cards" &&
        /^(properties|details|подробности)$/i.test(
          String(module.titleEn || module.title || "").trim()
        ) &&
        !rows.some((row) => ruleHasSection(row.rule, "Dynamic Skin")) &&
        moduleHasDynamicSkin(module)
      ) {
        const rule = {
          id: "cc-dynamic-skin",
          sections: ["Properties-Dynamic Skin"],
          reward: { variants: [{ unit: "flat", min: 30, max: 30 }] },
          localization: { variants: [{ unit: "flat", min: 20, max: 20 }] }
        };
        moduleMin += 30;
        moduleMax += 30;
        moduleLocMin += 20;
        moduleLocMax += 20;
        rows.push({
          rule,
          key: `${module.key}|cc-dynamic-skin`,
          quantity: 1,
          reward: { min: 30, max: 30 },
          localization: { min: 20, max: 20 }
        });
      }

      // Inside a container module scored section by section, every
      // section with content counts: one that no row covers gets the
      // base edit reward.  Last, after the category passes above.
      if (isContainerModule(module) && rows.some((row) => row.subsection)) {
        for (const subsection of module.subsections || []) {
          if (!contentHasData(subsection.content)) continue;
          const title = subsection.titleEn || subsection.title || "";
          const name = normalise(title);
          const covered = rows.some(
            (row) =>
              row.subsection === subsection ||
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

  // The result carries `sectionFlags`: headings this revision has that the
  // rules did not recognise (see flagUnrecognizedSection).
  function computeAnalysis() {
    return collectSectionFlags(computeAnalysisScored);
  }

  function computeAnalysisScored() {
    const analysis = state.analysis;
    if (!analysis) return null;
    const mode = MODES[state.mode] || MODES.first;
    const candidates = candidatesFor(analysis.menu);
    const checklistRows = checklistFor(analysis.entryId);
    const checklist = checklistScope(checklistRows);
    const checklistOnly = Boolean(checklist && checklist.kind === "game_mechanics");
    const modules = [];
    let contentMin = 0;
    let contentMax = 0;
    let localizationMin = 0;
    let localizationMax = 0;
    const warnings = [];
    const tableWarnings = currentTableColumnWarnings();
    if (tableWarnings.length) {
      warnings.push(tableColumnsWarningText(tableWarnings));
    }
    const quoteWarning = typographicQuoteWarning(
      [
        ...(analysis.modules || []).map((module) =>
          module.content && module.content.text ? module.content.text : ""
        ),
        (document.querySelector(".detail-header-common-describe") || {}).innerText || ""
      ].join("\n")
    );
    if (quoteWarning) warnings.push(quoteWarning);

    if (!candidates.length) {
      warnings.push(
        analysis.menu
          ? `${t(
              "warn.noRates",
              "Для этой категории в правилах 2.2 нет ставок."
            )} (${analysis.menu})`
          : t(
              "warn.noCategory",
              "Категория статьи не определена — выберите её вручную."
            )
      );
    }

    // Game Mechanics: the check list is the whole article reward.  The value
    // is duplicated into both variants (original and localization).
    if (checklistOnly) {
      const total = roundReward(checklistOnlyTotal(checklist));
      const label = `${checklist.sheet} — вся статья`;
      const rule = {
        id: `checklist-${checklist.sheet}`,
        sections: [label],
        reward: { variants: [{ unit: "flat", min: total, max: total }] },
        localization: { variants: [{ unit: "flat", min: total, max: total }] }
      };
      const module = {
        key: `checklist-${checklist.sheet}`,
        id: "",
        virtual: true,
        title: label,
        titleEn: checklist.sheet,
        subsections: []
      };
      modules.push({
        module,
        included: true,
        rows: [
          {
            rule,
            key: `checklist-${checklist.sheet}`,
            quantity: 1,
            reward: { min: total, max: total },
            localization: { min: total, max: total }
          }
        ],
        min: total,
        max: total,
        locMin: total,
        locMax: total,
        checklist: true
      });
      return {
        analysis,
        mode,
        candidates,
        modules,
        contentMin: total,
        contentMax: total,
        localizationMin: total,
        localizationMax: total,
        mixedMin: total,
        mixedMax: total,
        anyTranslation: false,
        totalMin: total,
        totalMax: total,
        originalMin: total,
        originalMax: total,
        checklist,
        checklistOnly: false,
        wholeArticle: true,
        warnings
      };
    }

    const specialLore = isSpecialLoreAuthor();
    const domainType =
      analysis.menu === "Domain" ? domainTypeForAnalysis(analysis) : "";
    for (const module of analysis.modules) {
      if (isQuestMenu(analysis.menu) && isDialogueModule(module)) continue;
      const included = state.include[module.key] !== false;
      const rules =
        mode.useRules && !module.emptyEditor
          ? findRulesForModule(module, candidates, analysis.modules)
          : [];
      const rows = [];
      let moduleMin = 0;
      let moduleMax = 0;
      let moduleLocMin = 0;
      let moduleLocMax = 0;
      let challengeAdded = false;
      const loreKind = moduleLoreKind({ module }, analysis.menu);
      const isLoreModule = Boolean(
        loreKind &&
          ((checklist && checklist.kind === "lore") || specialLore)
      );
      const hasContent = moduleHasContent(module);
      const staffZero =
        state.staffZero[module.key] === true ||
        state.notificationModules[module.key] === true;
      const ascendReuse = ascendReuseEnabled(module);

      if (included && hasContent && !staffZero) {
        if (!mode.useRules) {
          moduleMin = state.mode === "unpublished" ? 100 : 10;
          moduleMax = moduleMin;
          moduleLocMin = moduleMin;
          moduleLocMax = moduleMin;
        } else {
          const result = articleModuleRows(module, {
            menu: analysis.menu,
            modules: analysis.modules,
            candidates,
            domainType,
            isLoreModule
          });
          rows.push(...result.rows);
          moduleMin += result.min;
          moduleMax += result.max;
          moduleLocMin += result.locMin;
          moduleLocMax += result.locMax;
          if (!rows.length) {
            const manual = Math.max(0, Number(state.manual[module.key]) || 0);
            if (manual) {
              moduleMin += manual;
              moduleMax += manual;
              moduleLocMin += manual;
              moduleLocMax += manual;
            }
          }
        }
      }

      // Content no rate pays is still worth points: Abstract and Attributes
      // their own amounts, Gallery 10 per image, anything else the base edit
      // reward (owner, 2026-12-05).  Lore paid from the check list is filled
      // in below.
      let baseFallback = false;
      if (
        included &&
        !staffZero &&
        hasContent &&
        !rows.length &&
        mode.useRules &&
        !isLoreModule &&
        !module.fallback
      ) {
        const title = String(module.titleEn || module.title || "").trim();
        let row = null;
        if (
          module.abstract ||
          String(module.id) === "0" ||
          /^(icons?\s*(&|and)\s*description|abstract)$/i.test(title)
        ) {
          row = flatRow(module, "base-abstract", "Icons & Description", 1, ABSTRACT_RATE.reward, ABSTRACT_RATE.localization);
        } else if (isAttributesModule(module)) {
          row = flatRow(module, "base-attributes", "Attributes", 1, ATTRIBUTES_RATE.reward, ATTRIBUTES_RATE.localization);
        } else if (/^gallery$/i.test(title)) {
          row = flatRow(module, "base-10", "Gallery", module.images || module.galleryItems || 0, 10, 10, "image");
        } else {
          row = baseEditRow(module);
          baseFallback = Boolean(row);
        }
        if (row) {
          moduleMin += row.reward.min;
          moduleMax += row.reward.max;
          moduleLocMin += row.localization.min;
          moduleLocMax += row.localization.max;
          rows.push(row);
        }
      }

      // Ascend with "use existing content in another language" is a
      // localization reward, not an original one.
      if (ascendReuse && isAscendModule(module)) {
        for (const row of rows) {
          row.reward = { min: row.localization.min, max: row.localization.max };
        }
        moduleMin = moduleLocMin;
        moduleMax = moduleLocMax;
      }

      if (
        included &&
        hasContent &&
        (baseFallback || !rows.length) &&
        !module.virtual &&
        (module.textLength || 0) > 0 &&
        !module.abstract &&
        !isAttributesModule(module) &&
        !/^gallery$/i.test(String(module.titleEn || module.title || "").trim())
      ) {
        warnings.push(
          `${t("warn.unrecognized", "Раздел не распознан и не оценён")}: ${
            module.title || module.titleEn || module.id || "?"
          }`
        );
      }

      if (!moduleIsPresent(module, rows, moduleMin)) continue;

      contentMin += moduleMin;
      contentMax += moduleMax;
      localizationMin += moduleLocMin;
      localizationMax += moduleLocMax;
      modules.push({
        module,
        included,
        rows,
        manual: Math.max(0, Number(state.manual[module.key]) || 0),
        min: moduleMin,
        max: moduleMax,
        locMin: moduleLocMin,
        locMax: moduleLocMax,
        checklistLore: isLoreModule
      });
    }

    // Quests: the check list applies to the Dialogues section only.  The rest
    // of the article is counted module by module.  Dialogue value is the same
    // for the original and the localization.
    if (checklist && checklist.kind === "quest") {
      const dialogue = roundReward(checklistTotal(checklistRows, "dialogue"));
      if (dialogue > 0) {
        // Replace the rule-based dialogue reward with the check-list value;
        // adding it on top would count dialogues twice.
        const dialogueModules = modules.filter(isDialogueComputed);
        if (dialogueModules.length) {
          const weights = dialogueModules.map((row) => Math.max(1, row.max || 0));
          const weightSum = weights.reduce((sum, value) => sum + value, 0);
          let remaining = dialogue;
          dialogueModules.forEach((row, index) => {
            const value =
              index === dialogueModules.length - 1
                ? remaining
                : Math.round((dialogue * weights[index]) / weightSum);
            remaining -= value;
            contentMin -= row.min;
            contentMax -= row.max;
            localizationMin -= row.locMin;
            localizationMax -= row.locMax;
            row.rows = [
              {
                rule: {
                  id: `checklist-dialogue-${index}`,
                  sections: [t("checklist.dialogue", "Dialogue (check list)")],
                  reward: { variants: [{ unit: "flat", min: value, max: value }] },
                  localization: {
                    variants: [{ unit: "flat", min: value, max: value }]
                  }
                },
                key: "checklist-dialogue",
                quantity: 1,
                reward: { min: value, max: value },
                localization: { min: value, max: value }
              }
            ];
            row.min = value;
            row.max = value;
            row.locMin = value;
            row.locMax = value;
            row.checklist = true;
            contentMin += value;
            contentMax += value;
            localizationMin += value;
            localizationMax += value;
          });
        } else {
          const rule = {
            id: "checklist-dialogue",
            sections: [t("checklist.dialogue", "Dialogue (check list)")],
            reward: { variants: [{ unit: "flat", min: dialogue, max: dialogue }] },
            localization: { variants: [{ unit: "flat", min: dialogue, max: dialogue }] }
          };
          const module = {
            key: "checklist-dialogue",
            id: "",
            virtual: true,
            title: "Диалоги (чек-лист)",
            titleEn: "Dialogue",
            subsections: []
          };
          modules.push({
            module,
            included: true,
            rows: [
              {
                rule,
                key: "checklist-dialogue",
                quantity: 1,
                reward: { min: dialogue, max: dialogue },
                localization: { min: dialogue, max: dialogue }
              }
            ],
            min: dialogue,
            max: dialogue,
            locMin: dialogue,
            locMax: dialogue,
            checklist: true
          });
          contentMin += dialogue;
          contentMax += dialogue;
          localizationMin += dialogue;
          localizationMax += dialogue;
        }
      }
    }

    // Lore-kind sections: paid from the check list's "Lore" sheet, or by
    // words for the special lore author.  The calculation is shared with the
    // editor and the moderator audit (loreResults).
    const loreChecklist = checklist && checklist.kind === "lore" ? checklist : null;
    if (loreChecklist || specialLore) {
      const lore = loreResults(
        modules.filter(
          (item) => !item.module.virtual && item.included && moduleHasContent(item.module)
        ),
        analysis.menu,
        loreChecklist,
        specialLore
      );
      for (const result of lore) {
        const item = result.item;
        contentMin += result.reward - item.min;
        contentMax += result.reward - item.max;
        localizationMin += result.localization - item.locMin;
        localizationMax += result.localization - item.locMax;
        item.rows = [result.row];
        item.min = result.reward;
        item.max = result.reward;
        item.locMin = result.localization;
        item.locMax = result.localization;
        item.checklist = true;
      }
      const loreRows = loreChecklist
        ? checklistRows.filter((row) => !row.kind || row.kind === "lore")
        : [];
      if (loreRows.length) {
        const loreLabel = t("checklist.lore", "Lore (check list)");
        // A large text block with images is often lore even when no rule
        // matched it; ask the writer to check the Lore sheet.
        if (
          modules.some(
            (item) =>
              !item.module.virtual &&
              item.module.textLength > 1500 &&
              (item.module.images || 0) >= 3 &&
              !(item.rows || []).length
          )
        ) {
          warnings.push(
            t(
              "warn.loreHeuristic",
              "A large text block with images may be lore. Check its reward in the Lore sheet."
            )
          );
        }
        if (!lore.length && !specialLore) {
          const total = roundReward(loreRowValue(loreRows, "lore"));
          if (total > 0) {
            const rule = {
              id: "checklist-lore",
              sections: [loreLabel],
              reward: { variants: [{ unit: "flat", min: total, max: total }] },
              localization: { variants: [{ unit: "flat", min: total, max: total }] }
            };
            modules.push({
              module: {
                key: "checklist-lore",
                id: "",
                virtual: true,
                title: loreLabel,
                titleEn: "Lore",
                subsections: []
              },
              included: true,
              rows: [
                {
                  rule,
                  key: "checklist-lore",
                  quantity: 1,
                  reward: { min: total, max: total },
                  localization: { min: total, max: total }
                }
              ],
              min: total,
              max: total,
              locMin: total,
              locMax: total,
              checklist: true
            });
            contentMin += total;
            contentMax += total;
            localizationMin += total;
            localizationMax += total;
          }
        }
      }
    }

    // Invariants: one row key must be unique, and localization must never
    // exceed the original reward for the same scope.
    const seenRowKeys = new Set();
    let duplicateRows = 0;
    for (const item of modules) {
      for (const row of item.rows || []) {
        const key = row.key || `${item.module.key}|${row.rule && row.rule.id}`;
        if (seenRowKeys.has(key)) duplicateRows += 1;
        else seenRowKeys.add(key);
      }
    }
    if (duplicateRows) {
      warnings.push(
        `${t("warn.duplicateRows", "Дублирующиеся строки награды")}: ${duplicateRows}`
      );
    }
    if (localizationMin > contentMin + 0.001 || localizationMax > contentMax + 0.001) {
      warnings.push(
        t(
          "warn.localizationAboveOriginal",
          "Локализация больше оригинала — проверьте строки вручную."
        )
      );
    }

    // Per-module translation checkbox: modules marked as localization contribute
    // their localization value, the rest keep the original one.  The result is
    // one "Сумма", not a third exclusive variant.
    let mixedMin = 0;
    let mixedMax = 0;
    let anyTranslation = false;
    for (const item of modules) {
      if (!item.included) continue;
      const translation = state.translation[item.module.key] === true;
      if (translation) anyTranslation = true;
      mixedMin += translation ? item.locMin : item.min;
      mixedMax += translation ? item.locMax : item.max;
    }

    return {
      analysis,
      mode,
      candidates,
      modules,
      contentMin,
      contentMax,
      localizationMin: roundReward(localizationMin),
      localizationMax: roundReward(localizationMax),
      mixedMin: roundReward(mixedMin),
      mixedMax: roundReward(mixedMax),
      anyTranslation,
      totalMin: roundReward(contentMin),
      totalMax: roundReward(contentMax),
      originalMin: roundReward(contentMin),
      originalMax: roundReward(contentMax),
      checklist,
      checklistOnly: false,
      warnings
    };
  }

  // ------------------------------------------------------------------ //
  // Rendering
  // ------------------------------------------------------------------ //

  function styles() {
    return `
      .hwgc-rw { display:flex; flex-direction:column; flex:1; min-height:0; color:#e9eef8; }
      .hwgc-rw-head { padding:4px 10px 0; }
      .hwgc-rw-title { font-size:12px; font-weight:800; letter-spacing:.2px; }
      .hwgc-rw-sub { font-size:9px; color:#91a0ba; margin-top:1px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .hwgc-rw-bar { display:flex; gap:4px; flex-wrap:wrap; align-items:center; padding:3px 12px 4px; }
      .hwgc-rw-bar[hidden] { display:none; }
      .hwgc-rw-mode { appearance:none; border:1px solid rgba(255,255,255,.12); cursor:pointer; padding:3px 6px; border-radius:6px; color:#a9b7cc; background:rgba(255,255,255,.04); font-size:9.5px; }
      .hwgc-rw-mode.active { color:#1a2130; background:#6d82ed; border-color:#6d82ed; font-weight:700; }
      .hwgc-rw-select { appearance:none; max-width:150px; padding:3px 6px; border-radius:6px; color:#e9eef8; background:#1b2539; border:1px solid rgba(255,255,255,.12); font-size:10px; }
      .hwgc-rw-toggle { display:inline-flex; align-items:center; gap:4px; color:#aab7cc; font-size:10px; cursor:pointer; user-select:none; }
      .hwgc-rw-toggle[hidden] { display:none; }
      .hwgc-rw-toggle input { accent-color:#6d82ed; }
      .hwgc-rw-summary { display:grid; grid-template-columns:repeat(auto-fit, minmax(90px, 1fr)); gap:2px 8px; margin:0 10px 4px; padding:5px 8px; border-radius:8px; background:linear-gradient(135deg,rgba(109,130,237,.16),rgba(109,130,237,.04)); border:1px solid rgba(109,130,237,.28); }
      @media (max-width: 360px) { .hwgc-rw-summary { grid-template-columns:1fr; } }
      .hwgc-rw-total { font-size:16px; font-weight:800; color:#c7a9ff; line-height:1.1; }
      .hwgc-rw-total.sum { color:#e9eef8; }
      .hwgc-rw-total.loc { color:#9fe0b4; }
      .hwgc-rw-total small { font-size:9px; font-weight:500; color:#aab7cc; margin-left:3px; }
      .hwgc-rw-break { display:flex; flex-wrap:wrap; gap:3px 8px; margin-top:3px; font-size:9px; color:#aab7cc; grid-column:1 / -1; }
      .hwgc-rw-break b { color:#e9eef8; font-weight:700; }
      .hwgc-rw-banner { margin:0 12px 5px; padding:5px 8px; border-radius:7px; color:#c3d1ff; background:rgba(125,147,245,.12); border:1px solid rgba(125,147,245,.26); font-size:10px; }
      .hwgc-rw-banner .hwgc-rw-warning-danger { margin:2px -2px; padding:4px 6px; border-radius:6px; color:#ffdede; background:rgba(232,72,72,.28); border:1px solid rgba(255,96,96,.62); }
      .hwgc-rw-banner[hidden] { display:none; }
      .hwgc-rw-banner .hwgc-rw-section-flags { margin:2px -2px; padding:4px 6px; border-radius:6px; color:#ffe7b0; background:rgba(232,170,50,.18); border:1px solid rgba(240,180,60,.5); }
      .hwgc-rw-section-flag { display:flex; flex-wrap:wrap; align-items:center; gap:4px 8px; margin-top:4px; }
      .hwgc-rw-section-flag span { flex:1 1 140px; color:#fff3d6; }
      .hwgc-rw-section-flag small { color:#d8c49a; }
      .hwgc-rw-section-flag select { max-width:190px; }
      .hwgc-rw-list { flex:1; min-height:80px; overflow-y:auto; padding:0 10px 8px; overscroll-behavior:contain; }
      .hwgc-rw-list::-webkit-scrollbar { width:8px; }
      .hwgc-rw-list::-webkit-scrollbar-thumb { background:rgba(255,255,255,.16); border-radius:8px; }
      .hwgc-rw-mod { margin-bottom:5px; border-radius:8px; background:rgba(255,255,255,.035); border:1px solid rgba(255,255,255,.07); overflow:hidden; }
      .hwgc-rw-mod.off { opacity:.55; }
      .hwgc-rw-mod.virtual { border-style:dashed; }
      .hwgc-rw-mod.virtual .hwgc-rw-counts { color:#c7a9ff; }
      .hwgc-rw-mod-head { display:flex; align-items:center; gap:6px; padding:4px 7px; background:rgba(255,255,255,.035); border-bottom:1px solid rgba(255,255,255,.06); }
      .hwgc-rw-mod-title { font-size:11.5px; font-weight:700; min-width:0; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .hwgc-rw-mod-id { display:none; font-size:9px; color:#7886a0; margin-left:auto; white-space:nowrap; }
      .hwgc-rw-cap { font-size:9px; padding:1px 5px; border-radius:4px; color:#b9c8ff; background:rgba(109,130,237,.12); border:1px solid rgba(109,130,237,.25); white-space:nowrap; }
      .hwgc-rw-counts { padding:3px 8px; font-size:9px; color:#7f8ca3; border-bottom:1px solid rgba(255,255,255,.05); white-space:normal; overflow-wrap:anywhere; }
      .hwgc-rw-cap { padding:4px 8px; font-size:9px; color:#f0b95b; background:rgba(240,185,91,.08); }
      .hwgc-rw-empty { padding:18px 14px; text-align:center; color:#8e9bb2; font-size:10.5px; }
      .hwgc-rw-empty strong { display:block; color:#dbe4f2; font-size:13px; margin-bottom:4px; }
      .hwgc-rw-big { font-size:22px; color:#6fcf97; margin-bottom:3px; }
      .hwgc-rw-subhead { padding:4px 8px 2px; font-size:9.5px; font-weight:700; letter-spacing:.2px; color:#c7a9ff; background:rgba(199,169,255,.05); border-top:1px solid rgba(255,255,255,.05); }
      .hwgc-rw-rule { display:flex; align-items:center; gap:5px; padding:3px 7px; border-bottom:1px solid rgba(255,255,255,.045); }
      .hwgc-rw-rule:last-child { border-bottom:0; }
      .hwgc-rw-rule-main { flex:1; min-width:0; }
      .hwgc-rw-rule-name { display:block; font-size:11px; color:#dbe4f2; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
      .hwgc-rw-rate { display:block; font-size:9.5px; color:#8391a8; margin-top:0; }
      .hwgc-rw-tier { display:inline-block; margin-left:4px; color:#b9c8ff; }
      .hwgc-rw-qty { width:50px; padding:3px 4px; border-radius:5px; color:#e9eef8; background:#1b2539; border:1px solid rgba(255,255,255,.13); font-size:10px; text-align:right; }
.hwgc-rw-qty-static { min-width:22px; text-align:right; color:#c7d3ea; font-size:10px; font-variant-numeric:tabular-nums; }
      .hwgc-rw-points { width:80px; text-align:right; font-size:11px; font-weight:700; color:#c7a9ff; white-space:nowrap; }
      .hwgc-rw-points.loc { color:#9fe0b4; }
      .hwgc-rw-translation { font-size:9px; }
      .hwgc-rw-translation input { width:12px; height:12px; margin:0 3px 0 0; vertical-align:-2px; accent-color:#6d82ed; }
      .hwgc-rw-loc { font-size:9px; color:#9fe0b4; white-space:nowrap; }
      .hwgc-rw-empty-row { padding:6px 8px; font-size:10px; color:#8e9bb2; }
      .hwgc-rw-hint { display:flex; flex-wrap:wrap; align-items:center; gap:6px; padding:0 8px 8px; font-size:9px; color:#8e9bb2; }
      .hwgc-rw-hint select { max-width:190px; }
      .hwgc-rw-flags { display:flex; flex-wrap:wrap; gap:8px; padding:8px 10px 6px; }
      .hwgc-rw-flags .hwgc-rw-toggle { font-size:9px; color:#9fb0c8; }
      .hwgc-rw-manual { display:flex; align-items:center; gap:5px; padding:4px 8px; font-size:9.5px; color:#aab7cc; }
      .hwgc-rw-manual input { width:58px; }

      .hwgc-rw-foot { display:flex; gap:6px; align-items:center; justify-content:flex-end; padding:4px 12px; border-top:1px solid rgba(255,255,255,.07); }
      .hwgc-rw-foot .hwgc-rw-toggle { flex:1; }
      .hwgc-rw-btn { appearance:none; border:0; cursor:pointer; padding:4px 7px; border-radius:6px; color:#1a2130; background:linear-gradient(135deg,#9db4ff,#6d82ed); font-weight:700; font-size:10px; }
      .hwgc-rw-btn.secondary { color:#cfd8e8; background:rgba(255,255,255,.06); border:1px solid rgba(255,255,255,.1); font-weight:500; }
      .hwgc-rw-btn:hover { filter:brightness(1.06); }
      .hwgc-rw-note { font-size:9px; color:#7f8ca3; padding:0 12px 4px; }
      .hwgc-rw-note summary { cursor:pointer; color:#8e9bb2; font-size:9px; padding:2px 0; text-transform:capitalize; }
      .hwgc-rw-note-text { padding:2px 0 2px; line-height:1.4; }
      .hwgc-rw-warn { color:#7d93f5; }
      .hwgc-rw-kv { padding:2px 0; }
      .hwgc-rw-kv b { color:#dbe4f2; }
      .hwgc-rw-mod.audit { border-color:rgba(255,255,255,.1); }
      .hwgc-rw-audit-type { font-size:8.5px; text-transform:uppercase; letter-spacing:.3px; padding:1px 5px; border-radius:4px; color:#c7a9ff; background:rgba(199,169,255,.12); border:1px solid rgba(199,169,255,.25); white-space:nowrap; }
      .hwgc-rw-audit-samples { padding:3px 8px 5px; font-size:9.5px; color:#93a1b8; }
      .hwgc-rw-audit-samples summary { cursor:pointer; color:#7f8ca3; }
      .hwgc-rw-audit-samples div { margin-top:2px; white-space:normal; overflow-wrap:anywhere; line-height:1.4; }
      .hwgc-rw-audit-sections { padding:2px 8px 4px; border-top:1px solid rgba(255,255,255,.045); }
      .hwgc-rw-audit-section { display:flex; align-items:flex-start; gap:6px; padding:2px 0; font-size:9.5px; color:#b9c6da; }
      .hwgc-rw-audit-section > span:first-child { min-width:90px; color:#dbe4f2; white-space:normal; overflow-wrap:anywhere; }
      .hwgc-rw-audit-section .hwgc-rw-rate { flex:1; white-space:normal; overflow-wrap:anywhere; line-height:1.4; }
      .hwgc-rw-audit-section b { color:#c7a9ff; }
.hwgc-rw-audit-section .hwgc-rw-loc { margin-left:auto; }
      .hwgc-rw-audit-controls { display:flex; align-items:center; gap:5px; padding:5px 8px; border-top:1px solid rgba(255,255,255,.05); }
      .hwgc-rw-audit-controls .hwgc-rw-select { flex:1; max-width:none; }
      .hwgc-rw-audit-controls .hwgc-rw-qty { width:64px; }
    `;
  }

  function markup() {
    return `
      <style>${styles()}</style>
      <div class="hwgc-rw">
        <div class="hwgc-rw-head">
          <div class="hwgc-rw-title">${escapeHtml(t("reward.title", "Оценка награды"))}</div>
          <div class="hwgc-rw-sub" data-rw="sub">${escapeHtml(t("sub.reward", "Правила 2.2 · баллы"))}</div>
        </div>
        <div class="hwgc-rw-bar" data-rw="modes" hidden></div>
        <div class="hwgc-rw-bar" data-rw="controls" hidden>
          <select class="hwgc-rw-select" data-rw="history" title="${escapeHtml(t("history.label", "История оценок"))}" hidden></select>
          <select class="hwgc-rw-select" data-rw="menu" title="${escapeHtml(t("reward.menu", "Категория статьи"))}"></select>
          <label class="hwgc-rw-toggle"><input type="checkbox" data-rw="loc"> ${escapeHtml(t("res.localization", "Локализация"))}</label>
          <button class="hwgc-rw-btn secondary" data-rw-action="refresh" title="${escapeHtml(t("btn.refresh", "Обновить"))}">↻</button>
          <button class="hwgc-rw-btn secondary" data-rw-action="reset" title="${escapeHtml(t("btn.reset", "Сброс"))}">⟲</button>
          <button class="hwgc-rw-btn secondary" data-rw-action="diagnostics" hidden title="${escapeHtml(t("btn.diagnostics", "Скопировать диагностику"))}">ⓘ</button>
          <button class="hwgc-rw-btn secondary" data-rw-action="baseline" title="${escapeHtml(t("btn.baseline", "Зафиксировать базу"))}" hidden>${escapeHtml(t("btn.baseline", "База"))}</button>
        </div>
        <div class="hwgc-rw-summary" data-rw="summary"></div>
        <div class="hwgc-rw-banner" data-rw="banner" hidden></div>
        <div class="hwgc-rw-list" data-rw="list"></div>
        <details class="hwgc-rw-note" data-rw="note">
          <summary>${escapeHtml(t("rules.label", "правила"))}</summary>
          <div class="hwgc-rw-note-text" data-rw="note-text"></div>
        </details>
      </div>
    `;
  }

  function modeBar() {
    return Object.entries(MODES)
      .map(
        ([key, mode]) =>
          `<button class="hwgc-rw-mode${state.mode === key ? " active" : ""}" data-rw-mode="${key}" title="${escapeAttr(mode.label)}">${escapeHtml(mode.short)}</button>`
      )
      .join("");
  }

  function capFor(module, modeKey) {
    if (!module.cap) return null;
    return Number(module.cap[modeKey] || 0);
  }

  function rateLabel(rule, key) {
    const payload = rule.reward;
    if (!payload) return "";
    const tiers = payload.tiers || [];
    if (tiers.length) {
      const thresholds = payload.thresholds || [];
      const parts = tiers.map((tier, index) => {
        const threshold = thresholds[index];
        if (!threshold) return fmt(tier);
        const range = threshold.max == null ? `${threshold.min}+` : `${threshold.min}–${threshold.max}`;
        return `${fmt(tier)} (${range})`;
      });
      return parts.join(" / ") + (payload.note ? ` · ${payload.note}` : "");
    }
    const variants = payload.variants || [];
    if (!variants.length) return payload.raw || "";
    const selected = state.variant[key] || 0;
    const variant = variants[selected] || variants[0];
    const amount = variant.min === variant.max ? fmt(variant.min) : fmtRange(variant.min, variant.max);
    const unit = unitLabel(variant.unit);
    return `${amount} / ${unit}${variant.note ? ` · ${variant.note}` : ""}`;
  }

  function selectedVariantControl(rule, key) {
    const variants = (rule.reward && rule.reward.variants) || [];
    if (variants.length < 2) return "";
    const selected = state.variant[key] || 0;
    return `<select class="hwgc-rw-select" data-rw-kind="variant" data-rw-key="${escapeAttr(key)}" data-rw-rule="${escapeAttr(rule.id)}" title="Вариант награды">${variants
      .map(
        (variant, index) =>
          `<option value="${index}"${index === selected ? " selected" : ""}>${escapeHtml(unitLabel(variant.unit))}</option>`
      )
      .join("")}</select>`;
  }

  function tierControl(rule, key, quantity) {
    const payload = rule.reward;
    const tiers = (payload && payload.tiers) || [];
    const thresholds = (payload && payload.thresholds) || [];
    if (!tiers.length) return "";
    if (thresholds.length) {
      const index = tierIndexFor(rule, quantity);
      const threshold = thresholds[index];
      const range = threshold ? (threshold.max == null ? `${threshold.min}+` : `${threshold.min}–${threshold.max}`) : "";
      return `<span class="hwgc-rw-tier">→ ${fmt(tiers[index])}${range ? ` (${range})` : ""}</span>`;
    }
    const selected = state.tier[rule.id] || 0;
    return `<select class="hwgc-rw-select" data-rw-kind="tier" data-rw-key="${escapeAttr(key)}" data-rw-rule="${escapeAttr(rule.id)}" title="Вариант награды">${tiers
      .map(
        (tier, index) =>
          `<option value="${index}"${index === selected ? " selected" : ""}>${fmt(tier)}</option>`
      )
      .join("")}</select>`;
  }

  function numericDataAttributes(rule, quantity, points, loc) {
    const number = (value) => String(Number(value) || 0);
    const attrs = {
      "data-rw-rule-id": rule && rule.id != null ? String(rule.id) : "",
      "data-rw-qty": number(quantity),
      "data-rw-min": number(points && points.min),
      "data-rw-max": number(points && points.max),
      "data-rw-loc-min": number(loc && loc.min),
      "data-rw-loc-max": number(loc && loc.max)
    };
    return Object.entries(attrs)
      .map(([name, value]) => `${name}="${escapeAttr(value)}"`)
      .join(" ");
  }

  function ruleRow(module, rule, computed) {
    const key = `${module.key}|${rule.id}`;
    const quantity = computed.quantity;
    const payload = rule.reward;
    const tiers = (payload && payload.tiers) || [];
    const hasThresholds = ((payload && payload.thresholds) || []).length > 0;
    const translated = state.translation[module && module.key] === true;
    // A module marked as a translation is paid by its localization value
    // automatically; the writer never edits the reward by hand.
    const points =
      translated && computed.localization ? computed.localization : computed.reward;
    const loc = computed.localization || { min: 0, max: 0 };
    const locText =
      !translated && (loc.min || loc.max)
        ? `<span class="hwgc-rw-loc" data-rw-loc="${escapeAttr(key)}" title="${escapeAttr(t("res.localization", "Локализация"))}">${fmtRange(
            loc.min,
            loc.max
          )} loc</span>`
        : "";
    // Quantity is calculated by the extension; the writer cannot change it.
    const control =
      quantity > 0
        ? `<span class="hwgc-rw-qty-static" title="${escapeAttr(
            t("qty.calculated", "Количество рассчитано автоматически")
          )}">${fmt(quantity)}</span>`
        : "";
    const why = [
      rewardModeLabel(state.rewardMode),
      state.importSource
        ? `${t("import.source", "источник")}: ${
            state.importSource === "notification"
              ? t("import.notification", "уведомление")
              : state.importSource === "rejected"
                ? t("import.rejected", "отклонённая статья")
                : state.importSource
          }`
        : "",
      computed && computed.delta ? t("why.changed", "изменение") : ""
    ]
      .filter(Boolean)
      .join(" · ");

    // Machine-readable values for tests and tooling; the visible text is
    // locale-formatted ("1 050", "3,5", "100–200") and must not be parsed.
    const dataValues = numericDataAttributes(rule, quantity, points, loc);

    return `
      <div class="hwgc-rw-rule" data-rw-row="${escapeAttr(key)}" ${dataValues} title="${escapeAttr(why)}">
        <div class="hwgc-rw-rule-main">
          <span class="hwgc-rw-rule-name">${escapeHtml((rule.sections || []).join(" / ") || rule.heading || rule.id)}</span>
          <span class="hwgc-rw-rate" data-rw-rate="${escapeAttr(key)}">${escapeHtml(rateLabel(rule, key))}${tierControl(rule, key, quantity)}</span>
        </div>
        ${selectedVariantControl(rule, key)}
        ${control}
        <span class="hwgc-rw-points${translated ? " loc" : ""}" data-rw-points="${escapeAttr(key)}">${fmtRange(points.min, points.max)}</span>
        ${locText}
      </div>`;
  }

  function moduleCard(moduleComputed) {
    const module = moduleComputed.module;
    const mode = MODES[state.mode] || MODES.first;
    const included = moduleComputed.included;
    const rows = moduleComputed.rows;
    const counts = module.virtual
      ? [
          t("module.virtualDb", "модуль есть в базе HoYoWiki"),
          t("module.virtualMissing", "не найден в текущем представлении")
        ]
      : [
          `${t("counts.sections", "секций")} ${module.sections}`,
          `${t("counts.images", "изображений")} ${module.images}`,
          `${t("counts.videos", "видео")} ${module.videos}`,
          `${t("counts.tables", "таблиц")} ${module.tables}`
        ];
    if (!module.virtual) {
      if (module.rows) counts.push(`${t("counts.rows", "строк")} ${module.rows}`);
      if (module.mentionRows != null) {
        counts.push(`${t("counts.mentions", "упоминаний")} ${module.mentionRows}`);
      }
      if (module.additionalEntries != null) {
        counts.push(`${t("counts.additional", "доп. записей")} ${module.additionalEntries}`);
      }
      if (module.mediaRich != null || module.mediaLink != null) {
        counts.push(
          `${t("counts.media", "медиа")} ${(module.mediaRich || 0) + (module.mediaLink || 0)}`
        );
      }
      if (module.links) counts.push(`${t("counts.links", "ссылок")} ${module.links}`);
      if (module.gifs) counts.push(`${t("counts.gifs", "gif")} ${module.gifs}`);
      if (module.subsections && module.subsections.length) {
        counts.push(
          `${t("counts.subsections", "внутренних разделов")} ${module.subsections.length}`
        );
      }
    }

    const staffZero =
      state.staffZero[module.key] === true ||
      state.notificationModules[module.key] === true;
    const ascendReuse = ascendReuseEnabled(module);
    let body = "";
    if (staffZero) {
      body = `<div class="hwgc-rw-empty-row">${escapeHtml(
        t("staff.zero", "Контент загружен из уведомления — 0 баллов.")
      )}</div>`;
    } else if (!mode.useRules) {
      body = `<div class="hwgc-rw-empty-row">${escapeHtml(
        t("fixed.rate", "Фиксированная ставка режима")
      )}: <b>${fmt(moduleComputed.min)}</b> · ${escapeHtml(
        t("module.label", "модуль")
      )} ${escapeHtml(
        included ? t("module.included", "учтён") : t("module.excluded", "отключён")
      )}</div>`;
    } else if (rows.length) {
      let lastSubsection = null;
      body = rows
        .map((row) => {
          let subhead = "";
          if (row.subsection && row.subsection.key !== lastSubsection) {
            lastSubsection = row.subsection.key;
            subhead = `<div class="hwgc-rw-subhead">${escapeHtml(row.subsection.title)}</div>`;
          }
          return subhead + ruleRow(module, row.rule, row);
        })
        .join("");
    } else {
      const hint = state.ruleHints[module.key] || "";
      const sections = hintSectionsFor(state.analysis && state.analysis.menu);
      const hintPicker = sections.length
        ? `<div class="hwgc-rw-hint">
            <select data-rw-hint="${escapeAttr(module.key)}" title="${escapeAttr(
              t("hint.note", "Только подсказка, баллы не меняются")
            )}">
              <option value="">${escapeHtml(
                t("hint.choose", "— категория для подсказки —")
              )}</option>
              ${sections
                .map(
                  (section) =>
                    `<option value="${escapeAttr(section)}"${
                      section === hint ? " selected" : ""
                    }>${escapeHtml(section)}</option>`
                )
                .join("")}
            </select>
            <span>${escapeHtml(
              t("hint.note", "Только подсказка, баллы не меняются")
            )}</span>
            ${
              hint
                ? `<b>${escapeHtml(t("hint.selected", "Подсказка"))}: ${escapeHtml(
                    hint
                  )}</b>`
                : ""
            }
          </div>`
        : "";
      body = `<div class="hwgc-rw-empty-row">${escapeHtml(
        t(
          "reward.noRule",
          "Нет правила 2.2 для этого модуля. При необходимости добавьте баллы вручную."
        )
      )}</div>${hintPicker}`;
    }

    const manual = "";
    const cap = capFor(module, state.mode);
    const overflow = cap && moduleComputed.min > cap ? moduleComputed.min - cap : 0;
    const capNote = overflow
      ? `<div class="hwgc-rw-cap">${escapeHtml(
          t(
            "cap.overflow",
            "Лимит сайта: {cap}. Остаток {overflow} перенесите в свободный модуль."
          )
            .replace("{cap}", fmt(cap))
            .replace("{overflow}", fmt(overflow))
        )}</div>`
      : "";

    return `
      <article class="hwgc-rw-mod${included ? "" : " off"}${module.virtual ? " virtual" : ""}" data-rw-module="${escapeAttr(module.key)}">
        <div class="hwgc-rw-mod-head">
          <label class="hwgc-rw-toggle"><input type="checkbox" data-rw-kind="include" data-rw-key="${escapeAttr(module.key)}"${included ? " checked" : ""}></label>
          <span class="hwgc-rw-mod-title">${escapeHtml(module.title)}</span>
        </div>
        <div class="hwgc-rw-flags">
          <label class="hwgc-rw-toggle hwgc-rw-translation" title="${escapeAttr(t("toggle.translationHint", "Использован перевод: награда модуля считается локализационной"))}"><input type="checkbox" data-rw-kind="translation" data-rw-key="${escapeAttr(module.key)}"${state.translation[module.key] === true ? " checked" : ""}> ${escapeHtml(t("toggle.translationShort", "перевод"))}</label>
          ${
            isAscendModule(module)
              ? `<label class="hwgc-rw-toggle"><input type="checkbox" data-rw-kind="ascend-reuse" data-rw-key="${escapeAttr(module.key)}"${ascendReuse ? " checked" : ""}> ${escapeHtml(t("toggle.ascend", "контент с другого языка"))}</label>`
              : ""
          }
          ${
            Boolean(
              moduleLoreKind(
                { module },
                state.analysis && state.analysis.menu
              )
            ) ||
            (state.analysis &&
              state.analysis.menu === "Nations" &&
              /^archon quests$/i.test(String(module.titleEn || "").trim()))
              ? `<label class="hwgc-rw-toggle"><input type="checkbox" data-rw-kind="special-lore"${isSpecialLoreAuthor() ? " checked" : ""}> ${escapeHtml(t("toggle.lore", "Lore by words (ID 237301566)"))}</label>`
              : ""
          }
        </div>
        <div class="hwgc-rw-counts">${counts.join(" · ")}</div>
        ${capNote}
        ${body}
        ${manual}
      </article>`;
  }

  function editorDeltaSummary(delta, module) {
    const parts = [];
    if (delta.images.added.length) {
      parts.push(`+${delta.images.added.length} ${t("delta.images", "изобр.")}`);
    }
    if (delta.entries.added.length) {
      parts.push(`+${delta.entries.added.length} ${t("delta.entries", "записей")}`);
    }
    if (delta.addedRows) parts.push(`+${delta.addedRows} ${t("delta.rows", "строк")}`);
    if (delta.addedTables) {
      parts.push(`+${delta.addedTables} ${t("delta.tables", "таблиц")}`);
    }
    if (delta.headings.added.length) {
      parts.push(`+${delta.headings.added.length} ${t("counts.sections", "разделов")}`);
    }
    const loreKind = module
      ? moduleLoreKind({ module }, state.analysis && state.analysis.menu)
      : "";
    if (loreKind) {
      // Lore is paid by words, so the character count is not useful here.
      const words = addedLoreWords(delta);
      if (words) parts.push(`+${words} ${t("delta.words", "слов")}`);
    } else if (delta.addedTextChars) {
      parts.push(`+${delta.addedTextChars} ${t("delta.chars", "симв.")}`);
    }
    return parts.join(" · ") || t("delta.none", "без добавлений");
  }

  function editorModuleCard(moduleComputed) {
    const module = moduleComputed.module;
    const translation = state.translation[module.key] === true;
    let lastSubsection = null;
    const rows = moduleComputed.rows
      .map((row) => {
        let subhead = "";
        if (row.subsection && row.subsection.key !== lastSubsection) {
          lastSubsection = row.subsection.key;
          subhead = `<div class="hwgc-rw-subhead">${escapeHtml(row.subsection.title)}</div>`;
        }
        return subhead + ruleRow(module, row.rule, row);
      })
      .join("");
    return `
      <article class="hwgc-rw-mod" data-rw-module="${escapeAttr(module.key)}">
        <div class="hwgc-rw-mod-head">
          <span class="hwgc-rw-mod-title">${escapeHtml(module.title)}</span>
        </div>
        <div class="hwgc-rw-flags">
          <label class="hwgc-rw-toggle hwgc-rw-translation" title="${escapeAttr(t("toggle.translationHint", "Использован перевод: награда модуля считается локализационной"))}"><input type="checkbox" data-rw-kind="translation" data-rw-key="${escapeAttr(module.key)}"${translation ? " checked" : ""}> ${escapeHtml(t("toggle.translationShort", "перевод"))}</label>
          ${
            moduleLoreKind({ module }, state.analysis && state.analysis.menu)
              ? `<label class="hwgc-rw-toggle"><input type="checkbox" data-rw-kind="special-lore" data-rw-key="${escapeAttr(
                  module.key
                )}"${isSpecialLoreAuthor() ? " checked" : ""}> ${escapeHtml(
                  t("toggle.lore", "Lore by words (ID 237301566)")
                )}</label>`
              : ""
          }
        </div>
        <div class="hwgc-rw-counts">${escapeHtml(editorDeltaSummary(moduleComputed.delta, moduleComputed.module))}</div>
        ${rows}
      </article>`;
  }

  function renderEditorDelta() {
    const host = state.host;
    if (!host) return;
    setArticleChrome(true);
    const computed = computeEditorDelta();
    const summary = host.querySelector("[data-rw='summary']");
    const banner = host.querySelector("[data-rw='banner']");
    const list = host.querySelector("[data-rw='list']");
    const sub = host.querySelector("[data-rw='sub']");
    const note = host.querySelector("[data-rw='note-text']");
    const modes = host.querySelector("[data-rw='modes']");
    const menu = host.querySelector("[data-rw='menu']");
    const locLabel = host.querySelector("[data-rw='loc']")?.closest("label");
    const baselineButton = host.querySelector("[data-rw-action='baseline']");
    const status = state.shadow?.querySelector("[data-role='status']");

    if (modes) {
      modes.innerHTML = `
        <button class="hwgc-rw-mode active" data-rw-action="editor-delta">${escapeHtml(
          t("editor.current", "Текущая правка")
        )}</button>
        <button class="hwgc-rw-mode" data-rw-action="editor-total">${escapeHtml(
          t("editor.whole", "Вся статья")
        )}</button>`;
    }
    if (menu) menu.hidden = true;
    if (locLabel) locLabel.hidden = true;
    state.loc = true;
    if (baselineButton) baselineButton.hidden = false;
    if (status) status.textContent = t("editor.status", "Редактор · награда за правку");

    if (!computed) {
      summary.innerHTML = `<div class="hwgc-rw-note">${escapeHtml(
        t("editor.collecting", "Собираю базовое состояние статьи…")
      )}</div>`;
      list.innerHTML = "";
      return;
    }

    const uiLang = (window.__HWGC_I18N__ && window.__HWGC_I18N__.lang) || "en-us";
    const baselineText = new Date(computed.baselineAt).toLocaleString(uiLang);
    sub.textContent = [
      computed.analysis.title || `entry ${computed.analysis.entryId}`,
      computed.analysis.menu || "",
      t("editor.current", "редактор · текущая правка"),
      `${t("editor.baseline", "база")} ${baselineText}`
    ]
      .filter(Boolean)
      .join(" · ");

    const summaryTotal = computed.anyTranslation
      ? `<div class="hwgc-rw-total sum" data-rw-min="${Number(computed.mixedMin) || 0}" data-rw-max="${Number(computed.mixedMax) || 0}">${fmtRange(
          computed.mixedMin,
          computed.mixedMax
        )}<small>${escapeHtml(t("res.sum", "Сумма"))}</small></div>`
      : "";
    summary.innerHTML = `
      ${summaryTotal}
      <div class="hwgc-rw-total orig" data-rw-min="${Number(computed.totalMin) || 0}" data-rw-max="${Number(computed.totalMax) || 0}">${fmtRange(
          computed.totalMin,
          computed.totalMax
        )}<small>${escapeHtml(t("res.original", "Оригинал"))}</small></div>
      <div class="hwgc-rw-total loc" data-rw-min="${Number(computed.localizationMin) || 0}" data-rw-max="${Number(computed.localizationMax) || 0}">${fmtRange(
          computed.localizationMin,
          computed.localizationMax
        )}<small>${escapeHtml(t("res.localization", "Локализация"))}</small></div>
      <div class="hwgc-rw-break">
        <span>${escapeHtml(t("editor.modules", "Модулей с добавлениями"))}: <b>${computed.modules.length}</b></span>
        <span>${escapeHtml(t("editor.baseline", "База"))}: <b>${escapeHtml(
          baselineText
        )}</b></span>
      </div>`;

    // The site's "Самооценка редактора" dialog scores the current submission.
    // Compare it with the reward for the current edit: computeEditorDelta
    // stores the edit total in totalMin, not originalMin.
    const editReward = Number(computed.totalMin) || 0;
    state.lastEditReward = editReward;
    state.siteExpected = editReward;
    const warnings = [...computed.warnings];
    fillBanner(banner, warnings, computed);
    updateSiteWarning();

    list.innerHTML = computed.modules.length
      ? computed.modules.map(editorModuleCard).join("")
      : `<div class="hwgc-rw-empty">
           <div class="hwgc-rw-big">0</div>
           <strong>${escapeHtml(t("editor.empty", "Пока ничего не добавлено"))}</strong>
           ${escapeHtml(
             t(
               "editor.emptyHint",
               "Награда за текущую правку — 0 баллов. Начните добавлять контент; полную оценку статьи можно посмотреть кнопкой «Вся статья»."
             )
           )}
         </div>`;

    note.textContent = t(
      "editor.note",
      "Считается только то, что появилось после фиксации базы. Кнопка «База» заново фиксирует текущее состояние и обнуляет награду за правку."
    );
  }

  function computeExpected() {
    const qty = state.qty;
    const manual = state.manual;
    state.qty = Object.create(null);
    state.manual = Object.create(null);
    try {
      return computeAnalysis();
    } finally {
      state.qty = qty;
      state.manual = manual;
    }
  }

  // The site has its own "Самооценка редактора" dialog where the editor or
  // moderator types the final reward.  Read its total so the panel can warn
  // as soon as the chosen reward becomes much higher than the calculated one.
  // The site has its own score dialog: "Самооценка редактора" in the writer's
  // editor and "Оценка повторной проверки" in the moderator's audit.  HoYoWiki
  // renders it as `.ed-scores-pop`, whose class names contain neither "dialog"
  // nor "modal", so the popup must be matched explicitly.
  const SITE_SCORE_LABELS =
    /Самооценка редактора|Оценка повторной проверки|Итоговый результат|Мой результат|итоговый балл|self[- ]?assessment|re-?check score|audit score|my result|final result|total score/i;
  const SITE_TOTAL_LABELS = [
    /Итоговый результат\s*:?\s*([\d][\d\s.,]*)/i,
    /Итоговый балл\s*:?\s*([\d][\d\s.,]*)/i,
    /Оценка повторной проверки\s*:?\s*([\d][\d\s.,]*)/i,
    /Оценка проверки\s*:?\s*([\d][\d\s.,]*)/i,
    /Final result\s*:?\s*([\d][\d\s.,]*)/i,
    /Re-?check score\s*:?\s*([\d][\d\s.,]*)/i,
    /Audit score\s*:?\s*([\d][\d\s.,]*)/i,
    /Total score\s*:?\s*([\d][\d\s.,]*)/i,
    /Total result\s*:?\s*([\d][\d\s.,]*)/i,
    /My result\s*:?\s*([\d][\d\s.,]*)/i,
    /Мой результат\s*:?\s*([\d][\d\s.,]*)/i
  ];

  function siteDialogs() {
    const nodes = new Set([
      ...document.querySelectorAll(".ed-scores-pop"),
      ...document.querySelectorAll(
        "[class*='dialog'], [class*='modal'], [role='dialog'], [class*='assessment']"
      )
    ]);
    // The writer's popup does not always use the same class names as the
    // audit one.  Find its container from the score slider: the topmost
    // ancestor that still contains a score label is the dialog.
    for (const input of document.querySelectorAll(
      "input.ed-number-input-inner, .ed-number-input input"
    )) {
      let node = input;
      let best = null;
      for (let depth = 0; depth < 12 && node && node !== document.body; depth += 1) {
        if (SITE_SCORE_LABELS.test(node.innerText || "")) best = node;
        node = node.parentElement;
      }
      if (best) nodes.add(best);
    }
    return [...nodes];
  }

  function siteDialogVisible(element) {
    if (!element || !element.isConnected) return false;
    const rect = element.getBoundingClientRect();
    if (rect.width < 80 || rect.height < 10) return false;
    const style = getComputedStyle(element);
    return (
      style.display !== "none" &&
      style.visibility !== "hidden" &&
      style.opacity !== "0"
    );
  }

  function siteAssessmentTotal() {
    for (const dialog of siteDialogs()) {
      if (!siteDialogVisible(dialog)) continue;
      const text = dialog.innerText || "";
      if (!SITE_SCORE_LABELS.test(text)) continue;
      for (const pattern of SITE_TOTAL_LABELS) {
        const regex = new RegExp(pattern.source, "gi");
        let match;
        let found = false;
        let value = 0;
        // The dialog title repeats the label ("Оценка повторной проверки") and
        // has no number after it; the real total is further down.  Keep the
        // last number for the label; an explicit 0 is a real value.
        while ((match = regex.exec(text))) {
          const digits = Number(String(match[1]).replace(/[^\d]/g, ""));
          if (!Number.isFinite(digits)) continue;
          found = true;
          if (digits > 0) value = digits;
        }
        if (found) return value;
      }
      // The writer's dialog can keep the total only in the slider input, so
      // read the number fields as a last resort.
      let inputValue = 0;
      for (const input of dialog.querySelectorAll("input")) {
        const value = Number(String(input.value || "").replace(/[^\d]/g, ""));
        if (Number.isFinite(value) && value > inputValue) inputValue = value;
      }
      if (inputValue) return inputValue;
    }
    return 0;
  }

  // Cheap change detector for the live check: the dialog text changes when the
  // slider moves, and number inputs change without text mutations.
  function siteAssessmentSignature() {
    const parts = [];
    for (const dialog of siteDialogs()) {
      if (!siteDialogVisible(dialog)) continue;
      const text = dialog.innerText || "";
      if (!SITE_SCORE_LABELS.test(text)) continue;
      parts.push(text.replace(/\s+/g, " ").slice(0, 400));
      for (const input of dialog.querySelectorAll("input")) {
        parts.push(String(input.value));
      }
    }
    return parts.join("|");
  }

  function siteDialogIsOpen() {
    for (const dialog of siteDialogs()) {
      if (!siteDialogVisible(dialog)) continue;
      if (SITE_SCORE_LABELS.test(dialog.innerText || "")) return true;
    }
    return false;
  }

  function siteAboveWarning(expected) {
    const site = siteAssessmentTotal();
    if (!site) return "";
    const exp = Math.max(0, Number(expected) || 0);
    // A positive score with nothing to pay for is also "above the expected".
    if (exp > 0 && site <= exp * 1.1 + 0.001) return "";
    return String(
      t(
        "warn.siteAbove",
        "На сайте выбрана награда {site}, это выше ожидаемой награды. Проверьте, не завышена ли оценка."
      )
    ).replace("{site}", fmt(site));
  }

  // Patch only the site warning inside the banner, so the panel is not rebuilt
  // while the writer drags the slider in the site dialog.
  function updateSiteWarning() {
    if (!state.active || !state.mounted || !state.host) return;
    const banner = state.host.querySelector("[data-rw='banner']");
    if (!banner) return;
    const expected =
      isEditorPage() && state.editorView === "delta"
        ? Number(state.lastEditReward) || 0
        : Number(state.siteExpected) || 0;
    const warning = siteDialogIsOpen() ? siteAboveWarning(expected) : "";
    // The docked side panel mirrors the page panel, so a change must be pushed
    // to it.  Compare against the last value, not the DOM: each re-render
    // rebuilds the banner, and notifying from the DOM would loop forever.
    const changed = warning !== state.siteWarningText;
    state.siteWarningText = warning;
    let node = banner.querySelector("[data-rw-site-warning]");
    if (!warning) {
      if (node) node.remove();
      if (!banner.querySelector(".hwgc-rw-warning")) banner.hidden = true;
      if (changed) notifyPanelUpdated();
      return;
    }
    if (!node) {
      node = document.createElement("div");
      node.setAttribute("data-rw-site-warning", "1");
      banner.appendChild(node);
    }
    node.className = "hwgc-rw-warning hwgc-rw-warning-site hwgc-rw-warning-danger";
    if (node.dataset.text !== warning) {
      node.textContent = `• ${warning}`;
      node.dataset.text = warning;
    }
    banner.hidden = false;
    if (changed) notifyPanelUpdated();
  }

  function notifyPanelUpdated() {
    state.rewardRevision += 1;
    try {
      chrome.runtime
        .sendMessage({ type: "HWGC_REWARD_UPDATED" })
        .catch(() => {});
    } catch (_) {
      /* extension context invalidated */
    }
  }

  function scheduleSiteWarningCheck() {
    clearTimeout(state.siteCheckTimer);
    state.siteCheckTimer = setTimeout(
      guard("site-warning", () => {
        if (!state.active || !state.mounted) return;
        state.siteSignature = siteAssessmentSignature();
        updateSiteWarning();
      }),
      120
    );
  }

  function warningList(computed) {
    const warnings = [...computed.warnings];
    if (!computed.analysis.entryId) {
      warnings.push(
        t(
          "warn.notArticle",
          "Это не страница статьи HoYoWiki (entry/…). Откройте статью и обновите расчёт."
        )
      );
    }
    if (computed.analysis.fallback) {
      warnings.push(
        t(
          "warn.fallback",
          "Стандартная структура модулей не найдена — показана общая оценка по странице."
        )
      );
    }
    if (computed.analysis.edit) {
      warnings.push(
        t(
          "warn.edit",
          "Режим редактирования: количества берутся из редактора, проверьте спорные разделы вручную."
        )
      );
    }
    if (!computed.wholeArticle) {
      const expected = computeExpected();
      if (
        expected &&
        expected.originalMin > 0 &&
        computed.originalMin > expected.originalMin * 1.1 + 0.001
      ) {
        warnings.push(
          t(
            "warn.above",
            "Вы уверены, что хотите выбрать награду выше ожидаемой? Выбранная награда более чем на 10% превышает оригинальную."
          )
        );
      }
    }
    return warnings;
  }

  function renderSummary(computed) {
    const host = state.host;
    if (!host) return;
    const summary = host.querySelector("[data-rw='summary']");
    const banner = host.querySelector("[data-rw='banner']");
    const list = host.querySelector("[data-rw='list']");
    const sub = host.querySelector("[data-rw='sub']");
    const note = host.querySelector("[data-rw='note-text']");
    const menuSelect = host.querySelector("[data-rw='menu']");
    // Diagnostics are a maintainer tool: keep them out of the regular UI.
    const diagnosticsButton = host.querySelector("[data-rw-action='diagnostics']");
    if (diagnosticsButton) diagnosticsButton.hidden = !isSpecialLoreAuthor();

    if (!computed) {
      summary.innerHTML = `<div class="hwgc-rw-note">${escapeHtml(t("reward.noData", "Нет данных для расчёта."))}</div>`;
      list.innerHTML = "";
      return;
    }

    const { analysis } = computed;
    sub.textContent = [
      analysis.title || `entry ${analysis.entryId || "?"}`,
      analysis.menu || t("category.none", "категория не определена"),
      analysis.edit ? t("view.edit", "редактирование") : t("view.view", "просмотр"),
      `${t("rules.label", "правила")} ${state.data.version}`
    ].join(" · ");

    const menuOptions = new Set(Object.keys(state.data.menus));
    if (analysis.menu) menuOptions.add(analysis.menu);
    menuSelect.innerHTML = [
      `<option value=""${analysis.menu ? "" : " selected"}>${escapeHtml(
        t("category.placeholder", "— выберите категорию —")
      )}</option>`,
      ...[...menuOptions]
        .sort((a, b) => a.localeCompare(b, "ru"))
        .map(
          (menu) =>
            `<option value="${escapeAttr(menu)}"${menu === analysis.menu ? " selected" : ""}>${escapeHtml(menu)}</option>`
        )
    ].join("");

    if (computed.checklistOnly) {
      summary.innerHTML = `
        <div class="hwgc-rw-total loc" data-rw-min="${Number(computed.localizationMin) || 0}" data-rw-max="${Number(computed.localizationMax) || 0}">${fmtRange(
          computed.localizationMin,
          computed.localizationMax
        )}<small>${escapeHtml(t("res.localization", "локализация"))}</small></div>
        <div class="hwgc-rw-break">
          <span>${escapeHtml(t("checklist.full", "Полная награда статьи из чек-листа"))}</span>
          <span>${escapeHtml(
            t("checklist.noOriginal", "Оригинал для этих статей не рассчитывается")
          )}</span>
          <span>${escapeHtml(t("res.modules", "Модулей"))}: <b>${computed.modules.filter((row) => row.included).length}</b></span>
        </div>`;
    } else {
      // The original and the full localization totals are always visible.
      // When modules are marked as localization, the mixed "Сумма" is shown in
      // addition, but it never replaces the localization total.
      summary.innerHTML = `
        ${
          computed.anyTranslation
            ? `<div class="hwgc-rw-total sum" data-rw-min="${Number(computed.mixedMin) || 0}" data-rw-max="${Number(computed.mixedMax) || 0}">${fmtRange(
          computed.mixedMin,
          computed.mixedMax
        )}<small>${escapeHtml(t("res.sum", "Сумма"))}</small></div>`
            : ""
        }
        <div class="hwgc-rw-total orig" data-rw-min="${Number(computed.originalMin) || 0}" data-rw-max="${Number(computed.originalMax) || 0}">${fmtRange(
          computed.originalMin,
          computed.originalMax
        )}<small>${escapeHtml(t("res.original", "оригинал"))}</small></div>
        <div class="hwgc-rw-total loc" data-rw-min="${Number(computed.localizationMin) || 0}" data-rw-max="${Number(computed.localizationMax) || 0}">${fmtRange(
          computed.localizationMin,
          computed.localizationMax
        )}<small>${escapeHtml(t("res.localization", "локализация"))}</small></div>`;
    }

    const warnings = warningList(computed);
    state.siteExpected = Number(computed.originalMin) || 0;
    fillBanner(banner, warnings, computed);
    updateSiteWarning();

    const loadingModules =
      (!state.analysis || !(state.analysis.modules || []).length) &&
      state.lateRetryCount < 5;
    const emptyText = loadingModules
      ? t("reward.loading", "Загружаю правила 2.2, чек-лист и данные статьи…")
      : t(
          "reward.noModules",
          "Модули статьи не найдены. Откройте статью HoYoWiki (entry/…) и нажмите «Обновить»."
        );
    list.innerHTML = computed.modules.length
      ? computed.modules.map(moduleCard).join("")
      : `<div class="hwgc-rw-empty-row">${escapeHtml(emptyText)}</div>`;

    renderHistoryControl();

    const updated =
      state.data.checklistMeta && state.data.checklistMeta.generated_at
        ? new Date(state.data.checklistMeta.generated_at).toLocaleDateString()
        : "";
    note.textContent = [
      t(
        "res.note",
        "Оригинал и локализация — взаимоисключающие варианты, их нельзя суммировать. Если отдельной ставки локализации нет, она равна оригинальной. Награда округляется до 10; потолки HoYoWiki не применяются."
      ),
      updated ? `${t("res.checklist", "чек-лист")}: ${updated}` : ""
    ]
      .filter(Boolean)
      .join(" · ");
  }

  // The toolbar only makes sense for an open article.  Keep it hidden on the
  // home page and other non-article pages so the panel does not offer actions
  // that cannot work yet.
  function setArticleChrome(visible) {
    const host = state.host;
    if (!host) return;
    for (const selector of ["[data-rw='controls']", "[data-rw='modes']"]) {
      const element = host.querySelector(selector);
      if (element) element.hidden = !visible;
    }
  }

  function render() {
    if (!state.host) return;
    if (!entryIdFromUrl() && !auditIdFromUrl()) {
      setArticleChrome(false);
      const summary = state.host.querySelector("[data-rw='summary']");
      const list = state.host.querySelector("[data-rw='list']");
      if (summary) {
        summary.innerHTML = `<div class="hwgc-rw-note">${escapeHtml(
          t("empty.noArticle", "Статья не открыта. Откройте статью HoYoWiki.")
        )}</div>`;
      }
      if (list) list.innerHTML = "";
      return;
    }
    setArticleChrome(true);
    const menu = state.host.querySelector("[data-rw='menu']");
    if (menu) menu.hidden = false;
    const locLabel = state.host.querySelector("[data-rw='loc']")?.closest("label");
    if (locLabel) locLabel.hidden = true;
    state.loc = true;
    const baselineButton = state.host.querySelector("[data-rw-action='baseline']");
    if (baselineButton) baselineButton.hidden = true;
    const editor = isEditorPage();
    const status = state.shadow?.querySelector("[data-role='status']");
    if (status) {
      status.textContent = editor
        ? t("status.editor", "Редактор · вся статья")
        : t("status.reward", "Rewards 2.2 · чек-лист");
    }
    const modes = state.host.querySelector("[data-rw='modes']");
    modes.innerHTML =
      (editor
        ? `<button class="hwgc-rw-mode" data-rw-action="editor-delta">${escapeHtml(
            t("editor.current", "Текущая правка")
          )}</button>`
        : "") + modeBar();
    state.rewardMode = detectRewardMode();
    const computed = computeAnalysis();
    renderSummary(computed);
    const sub = state.host.querySelector("[data-rw='sub']");
    if (sub && computed) {
      const importLabel =
        state.importSource === "notification"
          ? t("import.notification", "уведомление")
          : state.importSource === "rejected"
            ? t("import.rejected", "отклонённая статья")
            : state.importSource;
      sub.textContent = [
        computed.analysis.title || `entry ${computed.analysis.entryId}`,
        computed.analysis.menu || "",
        editor ? t("status.editor", "Редактор · вся статья") : "",
        rewardModeLabel(state.rewardMode),
        importLabel ? `${t("import.source", "источник")}: ${importLabel}` : "",
        `${t("rules.label", "правила")} ${state.data.version}`
      ]
        .filter(Boolean)
        .join(" · ");
    }
  }

  function refreshEditorComputed() {
    const computed = computeEditorDelta();
    if (!computed || !state.host) return computed;
    const summary = state.host.querySelector("[data-rw='summary']");
    if (summary) {
      const orig = summary.querySelector(".hwgc-rw-total.orig");
      if (orig) {
        orig.innerHTML = `${fmtRange(
          computed.totalMin,
          computed.totalMax
        )}<small>${escapeHtml(t("res.original", "Оригинал"))}</small>`;
      }
      const loc = summary.querySelector(".hwgc-rw-total.loc");
      if (loc) {
        loc.innerHTML = `${fmtRange(
          computed.localizationMin,
          computed.localizationMax
        )}<small>${escapeHtml(t("res.localization", "Локализация"))}</small>`;
      }
      const sum = summary.querySelector(".hwgc-rw-total.sum");
      if (sum) {
        sum.innerHTML = `${fmtRange(
          computed.mixedMin,
          computed.mixedMax
        )}<small>${escapeHtml(t("res.sum", "Сумма"))}</small>`;
      }
    }
    const list = state.host.querySelector("[data-rw='list']");
    for (const moduleComputed of computed.modules) {
      const translated = state.translation[moduleComputed.module.key] === true;
      for (const row of moduleComputed.rows) {
        const points = list?.querySelector(`[data-rw-points="${CSS.escape(row.key)}"]`);
        if (!points) continue;
        const value =
          translated && row.localization ? row.localization : row.reward;
        points.textContent = fmtRange(value.min, value.max);
        points.classList.toggle("loc", translated);
      }
    }
    const banner = state.host.querySelector("[data-rw='banner']");
    if (banner) {
      fillBanner(banner, computed.warnings, computed);
    }
    return computed;
  }

  function refreshComputed() {
    const computed = computeAnalysis();
    if (!computed || !state.host) return computed;
    // Update the totals and each row without rebuilding the inputs.
    const summary = state.host.querySelector("[data-rw='summary']");
    const list = state.host.querySelector("[data-rw='list']");
    if (!summary || !list) return computed;

    // Re-render only values, keeping focus on the active input.
    const origTotal = summary.querySelector(".hwgc-rw-total.orig");
    if (origTotal) {
      origTotal.innerHTML = `${fmtRange(
        computed.originalMin,
        computed.originalMax
      )}<small>${escapeHtml(t("res.original", "оригинал"))}</small>`;
    }
    const locTotal = summary.querySelector(".hwgc-rw-total.loc");
    if (locTotal) {
      locTotal.innerHTML = `${fmtRange(
        computed.localizationMin,
        computed.localizationMax
      )}<small>${escapeHtml(t("res.localization", "локализация"))}</small>`;
    }
    const sumTotal = summary.querySelector(".hwgc-rw-total.sum");
    if (sumTotal) {
      sumTotal.innerHTML = `${fmtRange(
        computed.mixedMin,
        computed.mixedMax
      )}<small>${escapeHtml(t("res.sum", "Сумма"))}</small>`;
    }
    const banner = state.host.querySelector("[data-rw='banner']");
    if (banner) {
      const warnings = warningList(computed);
      fillBanner(banner, warnings, computed);
    }

    for (const moduleComputed of computed.modules) {
      const translated = state.translation[moduleComputed.module.key] === true;
      for (const row of moduleComputed.rows) {
        const points = list.querySelector(`[data-rw-points="${CSS.escape(row.key)}"]`);
        if (points) {
          const value =
            translated && row.localization ? row.localization : row.reward;
          points.textContent = fmtRange(value.min, value.max);
          points.classList.toggle("loc", translated);
        }
        const rate = list.querySelector(`[data-rw-rate="${CSS.escape(row.key)}"]`);
        if (rate) {
          rate.innerHTML = `${escapeHtml(rateLabel(row.rule, row.key))}${tierControl(row.rule, row.key, row.quantity)}`;
        }
        const loc = list.querySelector(`[data-rw-loc="${CSS.escape(row.key)}"]`);
        if (loc) {
          loc.textContent =
            row.localization.min || row.localization.max
              ? `${fmtRange(row.localization.min, row.localization.max)} loc`
              : "";
        }
      }
    }

    return computed;
  }

  // ------------------------------------------------------------------ //
  // Events
  // ------------------------------------------------------------------ //

  function translationStorageKey(entryId) {
    return `hwgcTranslation:${entryId}`;
  }

  // The translation checkbox is local to the panel.  Persist it per article so
  // a moderator opening the same article in the same browser profile can see
  // which modules the writer marked as localization, and include it in the
  // copied report that can be sent to a moderator on another machine.
  async function saveTranslationFlags() {
    const entryId = entryIdFromUrl();
    if (!entryId || !chrome.storage || !chrome.storage.local) return;
    const modules = (state.analysis && state.analysis.modules ? state.analysis.modules : [])
      .filter((module) => state.translation[module.key] === true)
      .map((module) => ({
        id: String(module.id || ""),
        title: module.title || module.titleEn || ""
      }));
    try {
      await chrome.storage.local.set({
        [translationStorageKey(entryId)]: {
          flags: { ...state.translation },
          modules
        }
      });
    } catch (_) {
      /* storage may be unavailable */
    }
  }

  async function loadTranslationFlags(entryId) {
    if (!entryId || !chrome.storage || !chrome.storage.local) return;
    try {
      const key = translationStorageKey(entryId);
      const stored = await chrome.storage.local.get(key);
      const value = stored && stored[key];
      if (!value) return;
      if (value.flags && typeof value.flags === "object") {
        state.translation = { ...value.flags };
      } else if (typeof value === "object") {
        // Older builds stored the flags object directly.
        state.translation = { ...value };
      }
    } catch (_) {
      /* storage may be unavailable */
    }
  }

  async function loadAuditTranslations(entryId) {
    state.auditTranslations = { ids: new Set(), titles: new Set() };
    if (!entryId || !chrome.storage || !chrome.storage.local) return;
    try {
      const key = translationStorageKey(entryId);
      const stored = await chrome.storage.local.get(key);
      const value = stored && stored[key];
      const modules = value && Array.isArray(value.modules) ? value.modules : [];
      for (const module of modules) {
        if (module && module.id) state.auditTranslations.ids.add(String(module.id));
        if (module && module.title) {
          state.auditTranslations.titles.add(normalise(module.title));
        }
      }
    } catch (_) {
      /* storage may be unavailable */
    }
  }

  function scoreSnapshot() {
    return {
      at: Date.now(),
      mode: state.mode,
      loc: state.loc,
      qty: { ...state.qty },
      variant: { ...state.variant },
      tier: { ...state.tier },
      include: { ...state.include },
      manual: { ...state.manual },
      ascendReuse: { ...state.ascendReuse },
      staffZero: { ...state.staffZero },
      translation: { ...state.translation },
      specialLore: state.specialLore
    };
  }

  function scoreHistoryKey() {
    return `hwgcScoreHistory:${rewardPageKey()}`;
  }

  function saveScoreHistory() {
    try {
      sessionStorage.setItem(
        scoreHistoryKey(),
        JSON.stringify(state.scoreHistory.slice(-25))
      );
    } catch (_) {
      /* sessionStorage may be unavailable */
    }
  }

  function loadScoreHistory() {
    try {
      const raw = sessionStorage.getItem(scoreHistoryKey());
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed) || !parsed.length) return;
      state.scoreHistory = parsed.slice(-25);
      state.historyIndex = state.scoreHistory.length - 1;
    } catch (_) {
      /* ignore a broken snapshot */
    }
  }

  function clearScoreHistory() {
    try {
      sessionStorage.removeItem(scoreHistoryKey());
    } catch (_) {
      /* ignore */
    }
  }

  function pushScoreHistory(label) {
    const now = Date.now();
    const last = state.scoreHistory[state.scoreHistory.length - 1];
    if (last && now - last.at < 1500) return;
    state.scoreHistory.push({ ...scoreSnapshot(), label: label || "" });
    if (state.scoreHistory.length > 25) state.scoreHistory.shift();
    state.historyIndex = state.scoreHistory.length - 1;
    saveScoreHistory();
    renderHistoryControl();
  }

  function applyScoreHistory(index) {
    const snapshot = state.scoreHistory[index];
    if (!snapshot) return;
    state.mode = snapshot.mode || state.mode;
    state.loc = snapshot.loc != null ? snapshot.loc : state.loc;
    state.qty = { ...snapshot.qty };
    state.variant = { ...snapshot.variant };
    state.tier = { ...snapshot.tier };
    state.include = { ...snapshot.include };
    state.manual = { ...snapshot.manual };
    state.ascendReuse = { ...snapshot.ascendReuse };
    state.staffZero = { ...snapshot.staffZero };
    state.translation = { ...snapshot.translation };
    state.specialLore = snapshot.specialLore;
    state.historyIndex = index;
  }

  function renderHistoryControl() {
    const select = state.host && state.host.querySelector("[data-rw='history']");
    if (!select) return;
    if (!state.scoreHistory.length) {
      select.hidden = true;
      return;
    }
    select.hidden = false;
    select.innerHTML =
      `<option value="-1">${escapeHtml(
        t("history.current", "Текущая оценка")
      )}</option>` +
      state.scoreHistory
        .map((snapshot, index) => {
          const time = new Date(snapshot.at).toLocaleTimeString();
          return `<option value="${index}">${escapeHtml(
            `${time} · ${snapshot.label || ""}`
          )}</option>`;
        })
        .join("");
    select.value = String(state.historyIndex);
  }

  function onInput(event) {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) && !(target instanceof HTMLSelectElement)) return;

    const auditType = target.getAttribute("data-rw-audit-type");
    if (auditType) {
      state.auditTypes[auditType] = target.value;
      delete state.auditScores[auditType];
      renderAudit();
      return;
    }

    const kind = target.getAttribute("data-rw-kind");
    const key = target.getAttribute("data-rw-key") || "";
    if (!kind) return;
    pushScoreHistory(kind);

    if (kind === "qty") {
      state.qty[key] = clampQuantity(target.value);
    } else if (kind === "manual") {
      state.manual[key] = Math.max(0, Number(target.value) || 0);
    } else if (kind === "include") {
      state.include[key] = target.checked;
      return;
    } else if (kind === "variant") {
      state.variant[key] = Number(target.value) || 0;
      if (isEditorPage() && state.editorView === "delta") renderEditorDelta();
      else render();
      return;
    } else if (kind === "tier") {
      state.tier[target.getAttribute("data-rw-rule") || ""] = Number(target.value) || 0;
      if (isEditorPage() && state.editorView === "delta") renderEditorDelta();
      else render();
      return;
    }
    if (isEditorPage() && state.editorView === "delta") {
      refreshEditorComputed();
      return;
    }
    refreshComputed();
  }

  // Re-render whichever view the panel shows (audit, editor delta, article).
  function rerenderView() {
    if (!state.host || !state.active) return;
    if (state.audit) renderAudit();
    else if (isEditorPage() && state.editorView === "delta") renderEditorDelta();
    else render();
  }

  function onChange(event) {
    const target = event.target;
    if (!(target instanceof HTMLInputElement) && !(target instanceof HTMLSelectElement)) return;
    if (target.matches("[data-rw='history']")) {
      const index = Number(target.value);
      if (index >= 0) applyScoreHistory(index);
      if (isEditorPage() && state.editorView === "delta") renderEditorDelta();
      else render();
      return;
    }
    if (target.matches("[data-rw-section-choice]")) {
      saveSectionChoice(target.getAttribute("data-rw-section-choice"), target.value).then(rerenderView);
      return;
    }
    if (target.matches("[data-rw-hint]")) {
      state.ruleHints[target.getAttribute("data-rw-hint")] = target.value;
      render();
      return;
    }
    const kind = target.getAttribute("data-rw-kind");
    const key = target.getAttribute("data-rw-key") || "";
    if (kind) pushScoreHistory(kind);
    if (kind === "ascend-reuse") {
      state.ascendReuse[key] = target.checked;
      render();
      return;
    }
    if (kind === "staff-zero") {
      state.staffZero[key] = target.checked;
      render();
      return;
    }
    if (kind === "translation") {
      state.translation[key] = target.checked;
      saveTranslationFlags();
      if (isEditorPage() && state.editorView === "delta") renderEditorDelta();
      else render();
      return;
    }
    if (kind === "special-lore") {
      state.specialLore = target.checked;
      if (isEditorPage() && state.editorView === "delta") renderEditorDelta();
      else render();
      return;
    }
    if (kind === "include") {
      onInput(event);
      render();
    } else if (target.matches("[data-rw='loc']")) {
      state.loc = target.checked;
      if (isEditorPage() && state.editorView === "delta") renderEditorDelta();
      else render();
    } else if (target.matches("[data-rw='menu']")) {
      state.menuOverride = target.value;
      state.analysis = analysePage();
      render();
    }
  }

  async function onClick(event) {
    const mode = event.target.closest("[data-rw-mode]");
    if (mode) {
      pushScoreHistory(t("history.mode", "смена режима"));
      state.mode = mode.getAttribute("data-rw-mode") || "first";
      render();
      return;
    }
    const action = event.target.closest("[data-rw-action]");
    if (action) {
      const name = action.getAttribute("data-rw-action");
      if (name === "refresh" || name === "audit-refresh") {
        refreshView(true);
        if (name === "audit-refresh") {
          const status = state.shadow?.querySelector("[data-role='status']");
          if (status) status.textContent = `⟳ ${t("status.updated", "Обновлено")}`;
          setTimeout(
            guard("audit-refresh-status", () => {
              if (state.active) renderAudit();
            }),
            1200
          );
        }
      } else if (name === "editor-total") {
        state.editorView = "total";
        state.analysis = analysePage();
        render();
        loadEntryData(entryIdFromUrl())
          .then(() => {
            if (!state.active || state.editorView !== "total") return;
            state.analysis = analysePage();
            render();
          })
          .catch((error) => console.debug("HWGC editor total", error));
      } else if (name === "editor-delta") {
        state.editorView = "delta";
        state.analysis = analysePage();
        await ensureEditorBaseline(state.analysis);
        renderEditorDelta();
      } else if (name === "baseline") {
        state.analysis = analysePage();
        snapshotEditorBaseline(state.analysis);
        state.editorView = "delta";
        renderEditorDelta();
      } else if (name === "diagnostics") {
        const computed = computeAnalysis();
        const stored = await chrome.storage.local.get({
          glossarySuggestions: []
        });
        const payload = {
          app: "hoyowiki-grammar-checker",
          version:
            (chrome.runtime.getManifest && chrome.runtime.getManifest().version) ||
            "",
          at: new Date().toISOString(),
          url: location.href,
          entryId: entryIdFromUrl(),
          menu: (state.analysis && state.analysis.menu) || "",
          mode: state.rewardMode,
          importSource: state.importSource,
          importSession: state.importSession,
          rules: (state.data && state.data.version) || "",
          structure: state.entryEnglish ? "english-api" : "local",
          modules: (state.analysis && state.analysis.modules
            ? state.analysis.modules.length
            : 0),
          warnings: (computed && computed.warnings) || [],
          hints: state.ruleHints,
          glossarySuggestions: stored.glossarySuggestions || []
        };
        try {
          await navigator.clipboard.writeText(JSON.stringify(payload, null, 1));
          const original = action.textContent;
          action.textContent = "✓";
          setTimeout(() => {
            action.textContent = original;
          }, 1200);
        } catch (_) {
          /* clipboard may be blocked */
        }
      } else if (name === "reset") {
        if (state.audit) {
          state.auditTypes = Object.create(null);
          state.auditScores = Object.create(null);
          renderAudit();
        } else if (isEditorPage() && state.editorView === "delta") {
          state.qty = Object.create(null);
          state.variant = Object.create(null);
          state.tier = Object.create(null);
          state.scoreHistory = [];
          state.historyIndex = -1;
          clearScoreHistory();
          state.analysis = analysePage();
          renderEditorDelta();
        } else {
          resetQuantities();
          state.scoreHistory = [];
          state.historyIndex = -1;
          clearScoreHistory();
          state.analysis = analysePage();
          render();
        }
      }
      return;
    }
  }

  async function copyAuditReport() {
    const computed = computeAuditRows();
    if (!computed) return;
    const lines = [];
    lines.push("HoYoWiki — аудит и оценка награды");
    lines.push(`Статья: ${computed.entryName || "?"} (entry ${computed.entryId})`);
    lines.push(`Язык аудита: ${state.audit ? state.audit.lang : ""}`);
    lines.push(`Версии: ${computed.oldPage.version || "0"} → ${computed.newPage.version || "?"}`);
    lines.push(`URL: ${location.href}`);
    lines.push(`Дата: ${new Date().toLocaleString("ru-RU")}`);
    lines.push("");
    lines.push(`Итого предложено: ${fmt(computed.total)} баллов`);
    lines.push("");
    for (const row of computed.rows) {
      if (row.type === "Non" && !row.score) continue;
      const bounds = moduleScoreConfig(row.config, row.type);
      lines.push(
        `${row.name || `Модуль ${row.id}`} (#${row.id}): ${AUDIT_TYPES[row.type] || row.type} — ${fmt(row.score)}${bounds ? ` (лимит ${bounds.min}–${bounds.max})` : ""}`
      );
      lines.push(`  ${auditDeltaText(row.delta)}`);
      const samples = auditSampleList(row.delta);
      for (const sample of samples.slice(0, 3)) lines.push(`  + ${sample}`);
    }
    if (computed.warnings.length) {
      lines.push("");
      lines.push("Предупреждения:");
      for (const warning of computed.warnings) lines.push(`  • ${warning}`);
    }
    lines.push("");
    lines.push("Оценка предложена расширением по разнице версий; итог утверждает модератор.");
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      const button = state.host.querySelector("[data-rw-action='copy']");
      if (button) {
        const original = button.textContent;
        button.textContent = t("btn.copied", "Скопировано");
        setTimeout(() => {
          button.textContent = original;
        }, 1400);
      }
    } catch (_) {
      /* clipboard may be blocked */
    }
  }

  async function copyEditorDeltaReport() {
    const computed = computeEditorDelta();
    if (!computed) return;
    const lines = [];
    lines.push("HoYoWiki — награда за текущую правку");
    lines.push(`Статья: ${computed.analysis.title || "?"} (entry ${computed.analysis.entryId})`);
    lines.push(`Категория: ${computed.analysis.menu || "не определена"}`);
    lines.push(`База: ${new Date(computed.baselineAt).toLocaleString("ru-RU")}`);
    lines.push(`URL: ${location.href}`);
    lines.push("");
    lines.push(`Итого за правку: ${fmtRange(computed.totalMin, computed.totalMax)} баллов`);
    const localizedModules = computed.modules
      .filter((moduleComputed) => state.translation[moduleComputed.module.key] === true)
      .map((moduleComputed) => moduleComputed.module.title);
    if (localizedModules.length) {
      lines.push(`Отмечено как локализация: ${localizedModules.join(", ")}`);
    }
    lines.push("");
    for (const moduleComputed of computed.modules) {
      lines.push(`${moduleComputed.module.title}: ${fmtRange(moduleComputed.min, moduleComputed.max)}`);
      lines.push(`  ${editorDeltaSummary(moduleComputed.delta, moduleComputed.module)}`);
      for (const row of moduleComputed.rows) {
        lines.push(
          `  ${row.subsection ? `${row.subsection.title} / ` : ""}${(row.rule.sections || []).join(" / ")}: ${fmt(row.quantity)} × ${rateLabel(row.rule, row.key)} = ${fmtRange(row.reward.min, row.reward.max)}`
        );
      }
    }
    if (computed.warnings.length) {
      lines.push("");
      lines.push("Предупреждения:");
      for (const warning of computed.warnings) lines.push(`  • ${warning}`);
    }
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      const button = state.host.querySelector("[data-rw-action='copy']");
      if (button) {
        const original = button.textContent;
        button.textContent = t("btn.copied", "Скопировано");
        setTimeout(() => {
          button.textContent = original;
        }, 1400);
      }
    } catch (_) {
      /* clipboard may be blocked */
    }
  }

  async function copyReport() {
    if (state.audit) {
      await copyAuditReport();
      return;
    }
    if (isEditorPage() && state.editorView === "delta") {
      await copyEditorDeltaReport();
      return;
    }
    const computed = computeAnalysis();
    if (!computed) return;
    const { analysis } = computed;
    const lines = [];
    lines.push("HoYoWiki — оценка награды");
    lines.push(`Статья: ${analysis.title || "?"}${analysis.entryId ? ` (entry ${analysis.entryId})` : ""}`);
    lines.push(`Категория: ${analysis.menu || "не определена"}`);
    lines.push(`Режим: ${MODES[state.mode].label}`);
    lines.push(`URL: ${analysis.url}`);
    lines.push(`Дата: ${new Date().toLocaleString("ru-RU")}`);
    lines.push("");
    if (computed.checklistOnly) {
      lines.push(`Локализация (полная награда из чек-листа): ${fmtRange(computed.localizationMin, computed.localizationMax)}`);
    } else {
      lines.push(`Оригинал: ${fmtRange(computed.originalMin, computed.originalMax)}`);
      lines.push(`Локализация: ${fmtRange(computed.localizationMin, computed.localizationMax)}`);
      lines.push("Оригинал и локализация — взаимоисключающие варианты, не сумма.");
    }
    const localizedModules = computed.modules
      .filter((moduleComputed) => state.translation[moduleComputed.module.key] === true)
      .map((moduleComputed) => moduleComputed.module.title);
    if (localizedModules.length) {
      lines.push(`Отмечено как локализация: ${localizedModules.join(", ")}`);
    }
    lines.push("");
    for (const moduleComputed of computed.modules) {
      if (!moduleComputed.included) continue;
      lines.push(`${moduleComputed.module.title}${moduleComputed.module.id ? ` (модуль ${moduleComputed.module.id})` : ""}: ${fmtRange(moduleComputed.min, moduleComputed.max)}`);
      for (const row of moduleComputed.rows) {
        lines.push(
          `  ${(row.rule.sections || []).join(" / ")}: ${fmt(row.quantity)} × ${rateLabel(row.rule, row.key)} = ${fmtRange(row.reward.min, row.reward.max)} (loc ${fmtRange(row.localization.min, row.localization.max)})`
        );
      }
      if (!moduleComputed.rows.length && moduleComputed.manual) {
        lines.push(`  вручную: ${fmt(moduleComputed.manual)}`);
      }
    }
    if (computed.warnings.length) {
      lines.push("");
      lines.push("Предупреждения:");
      for (const warning of computed.warnings) lines.push(`  • ${warning}`);
    }
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      const button = state.host.querySelector("[data-rw-action='copy']");
      if (button) {
        const original = button.textContent;
        button.textContent = t("btn.copied", "Скопировано");
        setTimeout(() => {
          button.textContent = original;
        }, 1400);
      }
    } catch (_) {
      /* clipboard may be blocked */
    }
  }

  // ------------------------------------------------------------------ //
  // Mount / lifecycle
  // ------------------------------------------------------------------ //

  // Large articles mount their modules in several batches.  Wait until the
  // module count and text length stop changing so the first reward panel is
  // not rendered from a half-loaded page.
  async function waitForArticleSettled() {
    if (isEditorPage()) return;
    // The wiki shows a full-page account loader while it boots.  Large
    // articles keep mounting modules after that overlay disappears, so give
    // them a longer window, but never make a normal page wait 20 s.
    const booting = () =>
      Boolean(
        document.querySelector(
          ".user-model-loading:not(.hidden), #miHoYoUserModelLoading"
        )
      );
    const started = Date.now();
    let last = "";
    let stable = 0;
    while (Date.now() - started < (booting() ? 20000 : 8000)) {
      const count = document.querySelectorAll(
        ".genshin-entry-child-page-module"
      ).length;
      const textLength = (
        (document.querySelector(".genshin-entry-page") || document.body)
          .innerText || ""
      ).length;
      const signature = `${count}:${textLength}`;
      if (signature === last) {
        stable += 1;
        if (stable >= 3) return;
      } else {
        stable = 0;
        last = signature;
      }
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
  }

  function scheduleRefresh() {
    clearTimeout(state.refreshTimer);
    state.refreshTimer = setTimeout(guard("refresh", async () => {
      if (!state.active || !state.mounted) return;
      // Audit data comes from the API and does not change while the moderator
      // edits scores; re-rendering would only steal focus from the inputs.
      if (state.audit) return;
      // The site's score dialog is an overlay, not article content.  Analysing
      // the page while it is open can count its text as an edit and produce a
      // phantom reward, so let the dedicated live check handle it.
      if (siteDialogIsOpen()) return;
      if (!state.analysis) await waitForArticleSettled();
      await loadEntryData(entryIdFromUrl());
      await loadAuthorIds();
      state.analysis = analysePage();
      if (isEditorPage() && state.editorView === "delta") {
        await ensureEditorBaseline(state.analysis);
        renderEditorDelta();
      } else {
        render();
      }
      state.rewardRevision += 1;
      if (!isEditorPage() && entryIdFromUrl()) {
        const rendered = state.host.querySelectorAll(".hwgc-rw-mod").length;
        if (rendered) state.lateRetryCount = 0;
        else scheduleLateRetry();
      }
      chrome.runtime
        .sendMessage({ type: "HWGC_REWARD_UPDATED" })
        .catch(() => {});
    }), 700);
  }

  // A very large article can be analysed before its last modules finish
  // painting, producing an empty list even though the page is fine.  Retry a
  // few times instead of leaving a stale "no modules" panel.
  function scheduleLateRetry() {
    if (state.lateRetryTimer) return;
    state.lateRetryCount = (state.lateRetryCount || 0) + 1;
    if (state.lateRetryCount > 5) return;
    state.lateRetryTimer = setTimeout(guard("late-retry", () => {
      state.lateRetryTimer = null;
      if (!state.active || !state.mounted || state.audit) return;
      if (siteDialogIsOpen()) return;
      state.analysis = analysePage();
      render();
      state.rewardRevision += 1;
      if (!state.host.querySelectorAll(".hwgc-rw-mod").length) {
        scheduleLateRetry();
      }
    }), 1500);
  }

  function refreshEditorAfterConfirm() {
    try {
      if (!isEditorPage() || !state.active || !state.mounted) return;
      state.analysis = analysePage();
      if (state.editorView === "delta") {
        ensureEditorBaseline(state.analysis)
          .then(() => {
            if (!state.active) return;
            renderEditorDelta();
            state.rewardRevision += 1;
            chrome.runtime
              .sendMessage({ type: "HWGC_REWARD_UPDATED" })
              .catch(() => {});
          })
          .catch((error) => console.debug("HWGC editor refresh", error));
      } else {
        render();
        state.rewardRevision += 1;
        chrome.runtime
          .sendMessage({ type: "HWGC_REWARD_UPDATED" })
          .catch(() => {});
      }
    } catch (error) {
      console.debug("HWGC editor refresh", error);
    }
  }

  // Localised labels differ on all 15 wiki languages, so match the common
  // words for "notification" and "load" instead of Russian only.
  const NOTIFICATION_PANEL_TEXT =
    /уведомлен|notification|benachrichtigung|notificaci|notifica|通知|お知らせ|알림|notificação|การแจ้งเตือน|thông báo|bildirim|ilmoitus/i;
  const LOAD_ACTION_LABEL =
    /^(загрузить|load|charger|laden|cargar|carica|caricare|加载|載入|불러오기|โหลด|tải|yükle|завантажити|indir)(\s|$)/i;

  function notificationPanelOpen(button) {
    let node = button;
    for (let depth = 0; depth < 8 && node; depth += 1) {
      if (node === document.body || node === document.documentElement) break;
      const text = node.innerText || "";
      if (text.length <= 3000 && NOTIFICATION_PANEL_TEXT.test(text)) {
        return true;
      }
      node = node.parentElement;
    }
    return false;
  }

  function snapshotNotificationBaseline() {
    state.analysis = analysePage();
    state.notificationBaseline = {
      modules: Object.fromEntries(
        (state.analysis.modules || []).map((module) => [
          module.key,
          {
            content: module.content || emptyContent(),
            subsections: Object.fromEntries(
              (module.subsections || []).map((subsection) => [
                subsection.key,
                { content: subsection.content || emptyContent() }
              ])
            )
          }
        ])
      )
    };
  }

  // Content loaded from the staff notification is not the writer's work: mark
  // every module that changed after «Загрузить» so its reward becomes 0.
  function markNotificationModules() {
    const base = state.notificationBaseline;
    if (!base) return;
    if (state.draftMode || state.draftPreImport || isDraftOrRejectedEditor()) return;
    const analysis = analysePage();
    const marked = { ...state.notificationModules };
    for (const module of analysis.modules || []) {
      const before = base.modules[module.key];
      let changed = !before;
      if (before) {
        changed = hasAnyDelta(
          diffUnits(before.content, module.content || emptyContent(), editorKind(module))
        );
        if (!changed) {
          for (const subsection of module.subsections || []) {
            const baseSubsection = before.subsections[subsection.key];
            if (
              !baseSubsection ||
              hasAnyDelta(
                diffUnits(
                  baseSubsection.content || emptyContent(),
                  subsection.content || emptyContent(),
                  "custom"
                )
              )
            ) {
              changed = true;
              break;
            }
          }
        }
      }
      if (changed) marked[module.key] = true;
    }
    state.notificationModules = marked;
    state.analysis = analysis;
    if (state.editorBaseline && state.editorBaseline.entryId === analysis.entryId) {
      state.editorBaseline.notification = { ...marked };
      saveEditorBaseline(state.editorBaseline);
    }
    if (state.active) {
      if (isEditorPage() && state.editorView === "delta") renderEditorDelta();
      else render();
    }
  }

  function handleNotificationLoadClick(target) {
    let button = target.closest("button, [role='button'], [class*='btn'], .et-button");
    if (!button) {
      const own = (target.innerText || target.textContent || "").replace(/\s+/g, " ").trim();
      if (!/^(загрузить|load)(\s|$)/i.test(own)) return false;
      button = target;
    }
    const label = (button.innerText || button.textContent || "")
      .replace(/\s+/g, " ")
      .trim();
    if (!/^(загрузить|load)(\s|$)/i.test(label)) return false;
    if (!notificationPanelOpen(button)) return false;
    state.importSource = "notification";
    state.importSession = {
      at: Date.now(),
      source: "notification"
    };
    snapshotNotificationBaseline();
    setTimeout(guard("notification", markNotificationModules), 500);
    setTimeout(guard("notification", markNotificationModules), 1200);
    setTimeout(guard("notification", markNotificationModules), 2600);
    setTimeout(guard("editor-refresh", refreshEditorAfterConfirm), 400);
    setTimeout(guard("editor-refresh", refreshEditorAfterConfirm), 1200);
    setTimeout(guard("editor-refresh", refreshEditorAfterConfirm), 2400);
    return true;
  }

  function draftImportPromptOpen() {
    const dialog = document.querySelector(
      "[class*='dialog'], [class*='modal'], [role='dialog'], [class*='popup']"
    );
    const text = `${dialog ? dialog.innerText || "" : ""} ${
      document.body ? document.body.innerText || "" : ""
    }`;
    return /не прошла проверку|импортировать повторно|did not pass|import again|re-import|nicht bestanden|no pasó|n'a pas passé|non ha superato|未通过|통과하지|ไม่ผ่าน|không vượt qua|geçmedi|не пройшла/i.test(
      text
    );
  }

  // "Внимание! Поданная статья не прошла проверку. Импортировать повторно
  // для редактирования?" — pressing «Использовать» loads the rejected version.
  // Remember the editor before the import, then score what the import changed.
  function handleDraftImportClick(target) {
    let button = target.closest("button, [role='button'], [class*='btn'], .et-button");
    if (!button) {
      // Some dialogs use a plain div for the action.
      const own = (target.innerText || target.textContent || "")
        .replace(/\s+/g, " ")
        .trim();
      if (
        !/^(использовать|use|import|import again|verwenden|usar|utiliser|utilizza|使用|사용|ใช้|dùng|kullan|застосувати)$/i.test(
          own
        )
      ) {
        return false;
      }
      button = target;
    }
    const label = (button.innerText || button.textContent || "")
      .replace(/\s+/g, " ")
      .trim();
    if (
      !/^(использовать|use|import|import again|verwenden|usar|utiliser|utilizza|使用|사용|ใช้|dùng|kullan|застосувати)$/i.test(
        label
      )
    ) {
      return false;
    }
    if (!draftImportPromptOpen()) return false;
    state.importSource = "rejected";
    state.importSession = {
      at: Date.now(),
      source: "rejected",
      beforeAt: (state.editorBaseline && state.editorBaseline.at) || null
    };
    state.draftMode = true;
    // The rejected article is the writer's own work: do not treat its modules
    // as staff notification content (that would zero Abstract, Attributes and
    // Additional Information).
    state.notificationModules = Object.create(null);
    if (state.editorBaseline) {
      state.editorBaseline.notification = {};
      saveEditorBaseline(state.editorBaseline);
    }
    state.analysis = analysePage();
    if (state.analysis.modules && state.analysis.modules.length) {
      snapshotEditorBaseline(state.analysis);
    }
    // Mark the current state as the pre-import version.  Every module loaded
    // by the draft is compared with it, not with the published API — even when
    // the module did not exist before the import.
    state.draftPreImport = true;
    setTimeout(guard("editor-refresh", refreshEditorAfterConfirm), 400);
    setTimeout(guard("editor-refresh", refreshEditorAfterConfirm), 1200);
    setTimeout(guard("editor-refresh", refreshEditorAfterConfirm), 2400);
    return true;
  }

  function onEditorConfirmClick(event) {
    if (!isEditorPage()) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    // The site's own score dialog has a "Подтвердить" button too; it must not
    // confirm the writer's module.
    if (target.closest(".ed-scores-pop, [class*='scores-pop']")) return;
    if (handleNotificationLoadClick(target)) return;
    if (handleDraftImportClick(target)) return;
    // The pencil starts an edit session: remember the module as it is now.
    const editButton = target.closest(".ed-module-btn-edit");
    if (editButton) {
      const moduleElement = editButton.closest(".ed-module");
      if (moduleElement) {
        captureEditorEdit(moduleElement);
        setEditorOpen(moduleElement, true);
      }
      return;
    }
    // Module and section ("child block") buttons: inside an .ed-module, or
    // inside a child block of the article header (the character story).
    const button = target.closest(".ed-module .et-button, .ed-module-header-child .et-button");
    if (!button) return;
    const label = (button.innerText || "").replace(/\s+/g, " ").trim();
    const isConfirm =
      button.getAttribute("level") === "1" ||
      /Подтвердить|Confirm|Apply|Применить|Готово/i.test(label);
    const isCancel =
      button.getAttribute("level") === "3" || /Отменить|Cancel/i.test(label);
    if (!isConfirm && !isCancel) return;
    const child = button.closest(".ed-module-header-child");
    const moduleElement = child || button.closest(".ed-module");
    if (!moduleElement) return;
    setEditorOpen(button.closest(".ed-module") || moduleElement, false);
    if (isConfirm) {
      markEditorConfirmed(moduleElement);
      // The editor commits the module after the click handler; check twice so
      // both immediate and API-backed updates are picked up.
      setTimeout(guard("editor-refresh", refreshEditorAfterConfirm), 200);
      setTimeout(guard("editor-refresh", refreshEditorAfterConfirm), 900);
      setTimeout(guard("editor-refresh", refreshEditorAfterConfirm), 1600);
    } else {
      const module = editorModuleForElement(moduleElement);
      if (module) delete state.editorEdits[module.key];
      setTimeout(guard("editor-refresh", refreshEditorAfterConfirm), 300);
    }
  }

  function resetQuantities() {
    state.qty = Object.create(null);
    state.variant = Object.create(null);
    state.tier = Object.create(null);
    state.include = Object.create(null);
    state.manual = Object.create(null);
    state.ascendReuse = Object.create(null);
    state.staffZero = Object.create(null);
    state.translation = Object.create(null);
    state.specialLore = null;
    state.menuOverride = "";
    state.audit = null;
    state.auditData = null;
    state.auditRows = [];
    state.auditTypes = Object.create(null);
    state.auditScores = Object.create(null);
    state.auditOpen = Object.create(null);
  }

  function installNetworkImportObserver() {
    if (state.networkObserver) return;
    state.networkObserver = true;
    try {
      const script = document.createElement("script");
      script.textContent = `(() => {
        if (window.__hwgcNetImportInstalled) return;
        window.__hwgcNetImportInstalled = true;
        const report = (url, body) => {
          try {
            window.postMessage({
              __hwgc: "net-import",
              url: String(url || ""),
              body: String(body || "")
            }, "*");
          } catch (_) {}
        };
        const originalFetch = window.fetch;
        if (typeof originalFetch === "function") {
          window.fetch = function (input, init) {
            try {
              const url = typeof input === "string" ? input : input && input.url;
              const body = init && init.body;
              if (/import|draft|reject|notification|staff|apply|restore/i.test(String(url || "") + " " + String(body || ""))) {
                report(url, body);
              }
            } catch (_) {}
            return originalFetch.apply(this, arguments);
          };
        }
        const originalOpen = XMLHttpRequest.prototype.open;
        const originalSend = XMLHttpRequest.prototype.send;
        XMLHttpRequest.prototype.open = function (method, url) {
          this.__hwgcUrl = url;
          return originalOpen.apply(this, arguments);
        };
        XMLHttpRequest.prototype.send = function (body) {
          try {
            if (/import|draft|reject|notification|staff|apply|restore/i.test(String(this.__hwgcUrl || "") + " " + String(body || ""))) {
              report(this.__hwgcUrl, body);
            }
          } catch (_) {}
          return originalSend.apply(this, arguments);
        };
      })();`;
      (document.head || document.documentElement).appendChild(script);
      script.remove();
    } catch (_) {
      /* CSP may block inline page scripts; DOM detection still works. */
    }
    window.addEventListener(
      "message",
      guard("network-import", (event) => {
        if (!event.data || event.data.__hwgc !== "net-import") return;
        const url = String(event.data.url || "").toLowerCase();
        const body = String(event.data.body || "").toLowerCase();
        const combined = `${url} ${body}`;
        if (/notification|staff|уведом|стафф/.test(combined)) {
          state.importSource = "notification";
        } else if (/reject|draft|отклон|чернов/.test(combined)) {
          state.importSource = "rejected";
        } else if (/import|apply|restore|восстанов|применить/.test(combined)) {
          state.importSource = "article";
        } else {
          return;
        }
        state.importSession = {
          at: Date.now(),
          source: state.importSource
        };
        console.debug("HWGC network import", state.importSource, url);
      }),
      true
    );
  }

  function watch() {
    installNetworkImportObserver();
    if (state.observer) return;
    state.observer = new MutationObserver(
      guard("page-observer", (mutations) => {
        if (!state.active) return;
        const relevant = mutations.some((mutation) => {
          const target = mutation.target;
          return !(target && target.nodeType === 1 && target.closest && target.closest("#hwgc-root"));
        });
        if (relevant) scheduleRefresh();
      })
    );
    state.observer.observe(document.documentElement, { childList: true, subtree: true });
    // Column dragging changes <col style="width:…"> without adding nodes.
    // Re-render so the table-column warning appears immediately.
    if (!state.tableObserver) {
      let tableTimer = null;
      state.tableObserver = new MutationObserver(
        guard("table-observer", (mutations) => {
          if (!state.active) return;
          const changed = mutations.some((mutation) => {
            const target = mutation.target;
            if (!(target instanceof Element)) return false;
            if (target.closest && target.closest("#hwgc-root")) return false;
            const tag = target.tagName;
            return (
              tag === "COL" ||
              tag === "COLGROUP" ||
              tag === "TABLE" ||
              tag === "TD" ||
              tag === "TH" ||
              (target.closest && Boolean(target.closest("table")))
            );
          });
          if (!changed) return;
          clearTimeout(tableTimer);
          tableTimer = setTimeout(
            guard("table-columns", () => {
              if (!state.active || !state.mounted || state.audit) return;
              if (siteDialogIsOpen()) return;
              state.analysis = analysePage();
              if (isEditorPage() && state.editorView === "delta") {
                renderEditorDelta();
              } else {
                render();
              }
              state.rewardRevision += 1;
              chrome.runtime
                .sendMessage({ type: "HWGC_REWARD_UPDATED" })
                .catch(() => {});
            }),
            250
          );
        })
      );
      state.tableObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["style"],
        subtree: true
      });
    }
    document.addEventListener("click", guard("editor-click", onEditorConfirmClick), true);
    // The site's "Самооценка редактора" dialog opens after "Подать на проверку".
    // Its slider changes a value, not the DOM structure, so the panel must be
    // told to re-read it: otherwise the over-score warning appears only on the
    // next full refresh.
    document.addEventListener("input", scheduleSiteWarningCheck, true);
    document.addEventListener("change", scheduleSiteWarningCheck, true);
    document.addEventListener("click", scheduleSiteWarningCheck, true);
    document.addEventListener("keyup", scheduleSiteWarningCheck, true);
    if (!state.siteObserver) {
      state.siteObserver = new MutationObserver(
        guard("site-observer", (mutations) => {
          if (!state.active) return;
          const relevant = mutations.some((mutation) => {
            const target = mutation.target;
            return !(
              target &&
              target.nodeType === 1 &&
              target.closest &&
              target.closest("#hwgc-root")
            );
          });
          if (relevant) scheduleSiteWarningCheck();
        })
      );
      state.siteObserver.observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ["style", "class", "aria-valuenow", "value"]
      });
    }
    setInterval(
      guard("tick", () => {
        // Safety net for sliders that only repaint (no DOM mutation/event).
        const siteSignature = siteAssessmentSignature();
        if (siteSignature !== state.siteSignature) {
          state.siteSignature = siteSignature;
          updateSiteWarning();
        }
        const pageKey = rewardPageKey();
        if (pageKey === state.lastPageKey) return;
        state.lastPageKey = pageKey;
        const entry = entryIdFromUrl();
        if (entry !== state.lastEntryId) {
          state.lastEntryId = entry;
          state.editorBaseline = null;
          state.editorSettled = false;
          state.editorEdits = Object.create(null);
          state.editorOpen = Object.create(null);
          state.editorConfirmed = Object.create(null);
          state.confirmedRewards = Object.create(null);
          state.notificationModules = Object.create(null);
          state.notificationBaseline = null;
          state.draftMode = false;
          state.editorView = "delta";
          state.importSource = "";
          state.importSession = null;
          state.diffCache.clear();
          state.ruleHints = Object.create(null);
          state.scoreHistory = [];
          state.historyIndex = -1;
          state.englishRetryCount = 0;
          clearTimeout(state.englishRetryTimer);
          state.englishRetryTimer = null;
          state.lateRetryCount = 0;
          clearTimeout(state.lateRetryTimer);
          state.lateRetryTimer = null;
          state.siteWarningText = "";
        }
        resetQuantities();
        if (state.active) onShow();
      }),
      900
    );
  }

  function mount() {
    const shadow = document.querySelector("#hwgc-root")?.shadowRoot;
    const host = shadow && shadow.querySelector("[data-role='reward-view']");
    if (!shadow || !host) return false;
    if (host.dataset.mounted === "1") return true;

    host.dataset.mounted = "1";
    host.innerHTML = markup();
    state.shadow = shadow;
    state.host = host;
    state.mounted = true;

    host.addEventListener("input", guard("panel-input", onInput));
    host.addEventListener("change", guard("panel-change", onChange));
    host.addEventListener("click", guard("panel-click", onClick));
    watch();
    return true;
  }

  async function refreshChecklistIfNeeded() {
    try {
      const response = await chrome.runtime.sendMessage({
        type: "REFRESH_CHECKLIST",
        maxAgeMs: 6 * 60 * 60 * 1000
      });
      if (!response || !response.ok || response.cached) return;
      const stored = await chrome.storage.local.get([
        "translationChecklist",
        "translationChecklistMeta"
      ]);
      if (!stored.translationChecklist || !state.data) return;
      state.data.checklist = stored.translationChecklist.by_entry || {};
      state.data.checklistMeta = stored.translationChecklistMeta || null;
      if (state.active && !state.audit) {
        state.analysis = analysePage();
        if (isEditorPage() && state.editorView === "delta") {
          await ensureEditorBaseline(state.analysis);
          renderEditorDelta();
        } else {
          render();
        }
      }
    } catch (_) {
      /* background may be unavailable */
    }
  }

  async function onShow() {
    if (!mount()) return;
    state.active = true;
    // Show the toolbar immediately on article pages; on the home page it stays
    // hidden until an article is opened.
    setArticleChrome(Boolean(entryIdFromUrl() || auditIdFromUrl()));
    const pageKey = rewardPageKey();
    if (state.lastPageKey !== pageKey) {
      const entry = entryIdFromUrl();
      if (entry !== state.lastEntryId) {
        state.lastEntryId = entry;
        state.editorBaseline = null;
        state.editorSettled = false;
        state.editorEdits = Object.create(null);
        state.editorOpen = Object.create(null);
        state.editorConfirmed = Object.create(null);
        state.confirmedRewards = Object.create(null);
        state.notificationModules = Object.create(null);
        state.notificationBaseline = null;
        state.draftMode = false;
        state.editorView = "delta";
        state.importSource = "";
        state.importSession = null;
        state.diffCache.clear();
        state.ruleHints = Object.create(null);
        state.scoreHistory = [];
        state.historyIndex = -1;
        state.englishRetryCount = 0;
        clearTimeout(state.englishRetryTimer);
        state.englishRetryTimer = null;
        state.lateRetryCount = 0;
        clearTimeout(state.lateRetryTimer);
        state.lateRetryTimer = null;
        state.siteWarningText = "";
      }
      state.lastPageKey = pageKey;
      resetQuantities();
      loadScoreHistory();
      loadTranslationFlags(entryIdFromUrl());
    }
    if (!state.data) {
      state.host.querySelector("[data-rw='list']").innerHTML =
        `<div class="hwgc-rw-empty-row">${escapeHtml(
          t(
            "reward.loading",
            "Загружаю правила 2.2, чек-лист и данные статьи…"
          )
        )}</div>`;
      try {
        await ensureData();
        refreshChecklistIfNeeded();
      } catch (error) {
        state.host.querySelector("[data-rw='banner']").hidden = false;
        state.host.querySelector("[data-rw='banner']").textContent = `${t(
          "error.loadData",
          "Не удалось загрузить данные"
        )}: ${error.message}`;
        return;
      }
    }

    const audit = detectAudit();
    if (audit) {
      state.audit = audit;
      if (
        !state.auditData ||
        state.auditData.auditId !== audit.auditId ||
        state.auditData.lang !== audit.lang
      ) {
        state.host.querySelector("[data-rw='summary']").innerHTML =
          `<div class="hwgc-rw-note">Загружаю старую и новую версии статьи…</div>`;
        state.host.querySelector("[data-rw='list']").innerHTML = "";
        try {
          await loadAuditData(audit);
          await loadAuthorIds();
          await loadAuditTranslations(
            (state.auditData && state.auditData.entryId) || audit.entryId
          );
        } catch (error) {
          state.host.querySelector("[data-rw='banner']").hidden = false;
          state.host.querySelector("[data-rw='banner']").innerHTML =
            `<div>• ${escapeHtml(
              t("error.loadData", "Не удалось загрузить данные")
            )}: ${escapeHtml(error.message)}</div>`;
          state.host.querySelector("[data-rw='list']").innerHTML =
            `<div class="hwgc-rw-empty-row">${escapeHtml(
              t("error.loadData", "Не удалось загрузить данные")
            )}</div>`;
          return;
        }
      }
      renderAudit();
      return;
    }

    state.audit = null;
    if (isEditorPage()) {
      // While the site's own score dialog is open, keep the frozen analysis:
      // its text must not be counted as writer edits.
      if (siteDialogIsOpen() && state.analysis) {
        if (state.editorView === "delta") renderEditorDelta();
        else render();
        return;
      }
      state.analysis = analysePage();
      await ensureEditorBaseline(state.analysis);
      if (state.editorView === "delta") {
        renderEditorDelta();
        // The delta is DOM-based; enrich with API data in the background so
        // the panel opens immediately.
        loadEntryData(entryIdFromUrl())
          .then((data) => {
            if (!data || !state.active) return;
            state.analysis = analysePage();
            ensureEditorBaseline(state.analysis)
              .then(() => {
                if (!state.active) return;
                if (state.editorView === "delta") renderEditorDelta();
                else render();
              })
              .catch((error) => console.debug("HWGC editor baseline", error));
          })
          .catch((error) => console.debug("HWGC editor data", error));
        return;
      }
    }
    await loadEntryData(entryIdFromUrl());
      await loadAuthorIds();
    state.analysis = analysePage();
    render();
  }

  async function refreshView(force = false) {
    if (state.audit) {
      if (force) {
        state.host.querySelector("[data-rw='summary']").innerHTML =
          `<div class="hwgc-rw-note">Загружаю старую и новую версии статьи…</div>`;
        state.host.querySelector("[data-rw='list']").innerHTML = "";
        try {
          await loadAuditData(state.audit);
          await loadAuthorIds();
        } catch (error) {
          state.host.querySelector("[data-rw='banner']").hidden = false;
          state.host.querySelector("[data-rw='banner']").innerHTML =
            `<div>• ${escapeHtml(
              t("error.loadData", "Не удалось загрузить данные")
            )}: ${escapeHtml(error.message)}</div>`;
          return;
        }
      }
      renderAudit();
      return;
    }
    await loadEntryData(entryIdFromUrl());
      await loadAuthorIds();
    state.analysis = analysePage();
    if (isEditorPage() && state.editorView === "delta") {
      await ensureEditorBaseline(state.analysis);
      renderEditorDelta();
      return;
    }
    render();
    const entryId = entryIdFromUrl();
    if (
      !isEditorPage() &&
      entryId &&
      !(state.analysis.modules || []).length
    ) {
      scheduleLateRetry();
    }
    if (
      entryId &&
      !/^en(?:-|$)/i.test(pageLang()) &&
      (!state.entryEnglish || state.entryEnglishKey !== entryId)
    ) {
      scheduleEnglishRetry(entryId);
    }
  }

  function onHide() {
    state.active = false;
  }

  window.__HWGC_REWARD__ = {
    mount,
    onShow: guard("show", onShow),
    onHide: guard("hide", onHide),
    revision: () => state.rewardRevision,
    refresh: guard("view", () => {
      if (!state.active) return;
      return refreshView(false);
    })
  };

  // Remember the current article so SPA transitions within the same entry do
  // not reset the reward or discard the baseline.
  state.lastPageKey = rewardPageKey();
  state.lastEntryId = entryIdFromUrl();

  // Section choices made in another tab or removed in the settings page.
  try {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local" || !changes[SECTION_CHOICES_KEY]) return;
      const value = changes[SECTION_CHOICES_KEY].newValue;
      const next = value && typeof value === "object" ? value : {};
      if (JSON.stringify(next) === JSON.stringify({ ...state.sectionChoices })) return;
      state.sectionChoices = Object.assign(Object.create(null), next);
      rerenderView();
    });
  } catch (_) {
    /* storage events are unavailable outside the extension */
  }

  // On an editor page, remember the initial article as the baseline before
  // the panel is opened.  The editor loads asynchronously, so wait for modules.
  if (isEditorPage()) {
    const timer = setInterval(async () => {
      if (state.editorBaseline) {
        clearInterval(timer);
        return;
      }
      if (!document.querySelector(".ed-module")) return;
      try {
        await ensureData();
        await loadEntryData(entryIdFromUrl());
      await loadAuthorIds();
        state.analysis = analysePage();
        await ensureEditorBaseline(state.analysis);
        clearInterval(timer);
      } catch (_) {
        /* try again on the next tick */
      }
    }, 800);
    setTimeout(() => clearInterval(timer), 20000);
  }

  // If the panel is already present, mount immediately; content.js also calls
  // mount() after it creates the panel.
  if (document.querySelector("#hwgc-root")?.shadowRoot) mount();
})();
