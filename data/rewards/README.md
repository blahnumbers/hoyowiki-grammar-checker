# Rewards.xlsx — разобранные правила

`rewards_rules.json` — структурированная копия таблицы Rewards.xlsx (сам xlsx в репозиторий не кладётся).

## Что внутри

- `sheets[0]` — скрытый лист **Reward 2.1** (`工作表1`);
- `sheets[1]` — актуальный видимый лист **Reward 2.2** (`工作表2`).

Каждый лист:

```json
{
  "title": "工作表2",
  "state": "visible",
  "tables": [
    {
      "header_row": 16,
      "heading": "The following is the most basic entry content...",
      "columns": ["", "Categories", "Subcategories", "Sections", "Reward", "Localisation Reward"],
      "rules": [
        {
          "row": 23,
          "category": "Characters",
          "subcategory": "Character Archive\nNPC",
          "section": "Icon & Description\nAttributes",
          "reward": "10/Section",
          "localization": "-"
        }
      ]
    }
  ],
  "stats": {
    "tables": 4,
    "rules": 110,
    "with_localization": 67,
    "categories": {}
  }
}
```

## Важные поля

- `category` / `subcategory` — уже протянуты из объединённых ячеек.
- `section` — раздел статьи.
- `reward` — обычная награда в баллах (может быть `20/Section`, `50 per weapon`, `150-500` и т. п.).
- `localization` — локализационная награда; `-` означает, что её нет.
- `row` — номер строки в Excel, чтобы можно было быстро найти исходник.

## Актуальные данные

Для работы используйте лист **2.2**:

```python
import json

data = json.load(open("data/rewards/rewards_rules.json", encoding="utf-8"))
sheet = next(s for s in data["sheets"] if s["state"] == "visible")
rules = [rule for table in sheet["tables"] for rule in table["rules"]]
```

Дополнительные файлы:

- `rewards_dump.txt` — полный текстовый дамп непустых ячеек;
- `rewards_inspect.json` — первые строки и merged-диапазоны для разведки;
- `max_scores.json` — наблюдаемые максимумы по 733 статьям HoYoWiki:
  `entry_page_id → menu → module_id → FirstTimeEditing / AddNewContent /
  ErrorCorrection / UnpublishedContent`;
- `max_scores.md` — те же максимумы в читаемом виде.

## Данные для расширения

Калькулятор наград в `extension/content/reward.js` читает два компактных файла:

- `extension/data/rewards_rules_normalized.json` — правила 2.2, разобранные
  на числовые ставки, диапазоны и tier-варианты;
- `extension/data/reward_caps.json` — `entry_page_id → menu`, список модулей
  статьи и их потолки, плюс агрегаты по категориям.

Пересборка:

```powershell
python tools/normalize_rewards.py
python tools/build_reward_caps.py
```

Скрипты пересборки исходников находятся в `tools/`:

```powershell
python tools/parse_rewards.py "C:\path\to\Rewards.xlsx"
python tools/dump_rewards.py
python tools/inspect_rewards.py
```

Путь к xlsx передаётся обязательным аргументом `parse_rewards.py` (необязательно
`--out` для другого выходного файла). Полный текст комментариев к ячейкам
(threaded comments) читается прямо из xlsx и сохраняется в `comments` у правила
той же строки. Ставок подземелий (Domains) в таблице нет: они в
`extension/content/scoring/domain.js`. Идентификаторы правил в нормализованном файле
не зависят от номера строки: `2.2/<подкатегории>/<секции>`.

Важно: `max_scores.json` не генерируется этим репозиторием. Это срез данных
живой HoYoWiki; при обновлении правил или появлении новых статей его нужно
собрать заново.
