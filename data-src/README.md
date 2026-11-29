# Исходные данные для расширения

Здесь лежат большие однофайловые версии справочников. В само расширение они
**не попадают**: Firefox-валидатор AMO отказывается разбирать файлы больше
5 МБ, поэтому `tools/split_large_data.py` делит их на части в
`extension/data/`.

- `glossary.json` — глоссарий EN-RU (`tools/build_glossary.py`).
- `ru_words.json` — слова из официального дампа 1.0–7.0 EN-RU.

После изменения этих файлов:

```powershell
python tools/split_large_data.py
```

Скрипт создаёт:

- `extension/data/glossary-1.json`, `glossary-2.json`
- `extension/data/ru_words-1.json`, `ru_words-2.json`

и удаляет однофайловые копии из `extension/data/`.
